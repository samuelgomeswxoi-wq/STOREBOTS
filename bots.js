// Gerencia os bots: ligar/desligar, perfis, licenças por servidor, /ativar e edição.

const crypto = require('crypto');
const {
  Client,
  GatewayIntentBits,
  Options,
  ActivityType,
  Routes,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
  Partials,
} = require('discord.js');
const cfg = require('./config');
const store = require('./store');
const setup = require('./setup');
const comunidade = require('./comunidade');
const membros = require('./membros');
const loja = require('./loja');
const cliente = require('./cliente');
const ticketpro = require('./ticketpro');
const hosting = require('./hosting');
const seguranca = require('./seguranca');
const extras = require('./extras');
const policia = require('./policia');
seguranca.init({ nossos: () => new Set([...bots.values()].map((b) => b.id).filter(Boolean)) });

const bots = new Map(); // slot -> { slot, token, id, client, status, bio }
const pendentes = new Map(); // `${slot}:${guildId}` -> { timer, guildId, nome, slot, ate }
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- util ----------------
function idDoToken(token) {
  try {
    const id = Buffer.from(token.split('.')[0], 'base64').toString('utf8');
    return /^\d{15,25}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function principal() {
  const lista = [...bots.values()].sort((a, b) => a.slot - b.slot);
  return lista.find((b) => b.id && b.id === cfg.CLIENT_ID) || bots.get(0) || lista[0] || null;
}

// bot que fica com os comandos gerais
function botComandos() {
  return (cfg.BOT_COMANDOS && bots.get(cfg.BOT_COMANDOS)) || bots.get(0) || principal();
}

// bots que têm os sistemas de cliente (ticket, boas-vindas, embed)
const temTicketPro = (bot) => !!bot && bot.slot > 0 && cfg.BOTS_TICKETPRO.includes(bot.slot);
// bot de segurança/backup: o de tag #6641 (achado sozinho) ou BOTS_SEGURANCA
const temSeguranca = (bot) => !!bot && (cfg.BOTS_SEGURANCA.includes(bot.slot) || store.data.segSlot === bot.slot);
const temExtras = (bot) => !!bot && cfg.BOTS_EXTRAS.includes(bot.slot);
const temPolicia = (bot) => !!bot && cfg.BOTS_POLICIA.includes(bot.slot);
const temSistemas = (bot) => !!bot && bot.slot > 0 && cfg.BOTS_SISTEMAS.includes(bot.slot) && !temTicketPro(bot);

function online(bot) {
  return bot && bot.client && bot.status === 'online';
}

function traduzirErro(e) {
  const msg = e?.rawError?.message || e?.message || String(e);
  const code = e?.code || e?.rawError?.code;
  const errosCampo = JSON.stringify(e?.rawError?.errors || {});
  if (/USERNAME_RATE_LIMIT|too fast|USERNAME_TOO_MANY_USERS/i.test(errosCampo + msg))
    return 'O Discord só deixa trocar o nome 2 vezes por hora. Tente mais tarde.';
  if (/USERNAME_ALREADY_TAKEN|already taken/i.test(errosCampo + msg)) return 'Esse nome já está em uso.';
  if (/AVATAR_RATE_LIMIT/i.test(errosCampo)) return 'Trocando a foto rápido demais. Espere alguns minutos.';
  if (code === 50035) return `Dado inválido: ${errosCampo.slice(0, 200)}`;
  return msg;
}

// ---------------- cliente ----------------
// modo: 'comandos' (bot base: membros + convites), 'loja' (bots vendidos: membros) ou 'simples'
function criarCliente(modo = 'simples', { mensagens = false, conteudo = false, seg = false, ext = false, pol = false, semMembros = false } = {}) {
  const intents = [GatewayIntentBits.Guilds];
  // pol: bot da Polícia Federal precisa saber quem entra pra dar o cargo 👤 Membro
  if (modo !== 'simples' || ((seg || ext || pol) && !semMembros)) intents.push(GatewayIntentBits.GuildMembers);
  if (seg) intents.push(GatewayIntentBits.GuildWebhooks);
  if (seg || ext) intents.push(GatewayIntentBits.GuildModeration);
  if (ext && modo !== 'comandos') intents.push(GatewayIntentBits.GuildInvites);
  if (modo === 'comandos') intents.push(GatewayIntentBits.GuildInvites);
  // store.ai: ler mensagens nos canais liberados (precisa da "Intenção de conteúdo de mensagem")
  // GuildMessages não é privilegiada: sem MessageContent, o bot ainda recebe o texto quando é marcado
  if (mensagens || conteudo) intents.push(GatewayIntentBits.GuildMessages);
  if (conteudo) intents.push(GatewayIntentBits.MessageContent);
  return new Client({
    intents,
    partials: modo !== 'simples' || seg || ext || pol ? [Partials.GuildMember, Partials.User] : [],
    makeCache: Options.cacheWithLimits({
      ...Options.DefaultMakeCacheSettings,
      MessageManager: 0,
      PresenceManager: 0,
      ReactionManager: 0,
      ThreadManager: 0,
      GuildEmojiManager: 0,
      GuildStickerManager: 0,
      VoiceStateManager: 0,
      GuildMemberManager: { maxSize: 0, keepOverLimit: (m) => m.id === m.client.user.id },
    }),
    presence: {
      status: 'online',
      activities: cfg.STATUS_TEXTO ? [{ name: cfg.STATUS_TEXTO, type: ActivityType.Playing }] : [],
    },
  });
}

const COMANDOS = [
  {
    name: 'ativar',
    description: 'Ativa os bots da BOTS STORE neste servidor com uma key',
    dm_permission: false,
    default_member_permissions: String(PermissionFlagsBits.ManageGuild),
    options: [{ type: 3, name: 'chave', description: 'Sua key (ex: BS-XXXX-XXXX-XXXX)', required: true }],
  },
  {
    name: 'licenca',
    description: 'Mostra até quando os bots estão ativos neste servidor',
    dm_permission: false,
  },
];

// só no bot principal
const COMANDOS_PRINCIPAL = [
  {
    name: 'ligar',
    description: 'Monta o servidor da BOTS STORE: cargos, categorias, canais e permissões',
    dm_permission: false,
    default_member_permissions: String(PermissionFlagsBits.Administrator),
  },
  {
    name: 'gerarkey',
    description: 'Gera uma key da BOTS STORE (precisa do cargo PERM KEY)',
    dm_permission: false,
    options: [
      { type: 4, name: 'dias', description: 'Duração em dias (0 = permanente)', required: true, min_value: 0, max_value: 3650 },
      { type: 4, name: 'usos', description: 'Em quantos servidores pode ser usada (padrão 1)', required: false, min_value: 1, max_value: 100 },
      { type: 3, name: 'nota', description: 'Observação (ex: nome do cliente)', required: false, max_length: 100 },
    ],
  },
];

const ehDonoDiscord = (user) => cfg.ADMIN_IDS.includes(user.id) || cfg.ADMIN_USERNAMES.includes(String(user.username).toLowerCase());

function idsCargosDoMembro(member) {
  if (!member) return [];
  if (Array.isArray(member.roles)) return member.roles;
  return member._roles || member.roles?.cache?.map((r) => r.id) || [];
}

function cargoMembro(guild) {
  const def = setup.CARGOS.find((c) => c.k === 'membro');
  return guild ? setup.acharCargo(guild, def)?.id || null : null;
}

async function registrarComandos(bot) {
  try {
    const segCmds = [...(temSeguranca(bot) ? seguranca.COMANDOS : []), ...(temExtras(bot) ? extras.COMANDOS : []), ...(temPolicia(bot) ? policia.COMANDOS : [])];
    const lojaCmds = temTicketPro(bot) ? ticketpro.COMANDOS : temSistemas(bot) ? cliente.COMANDOS : [];
    const body = bot === botComandos() ? [...COMANDOS, ...COMANDOS_PRINCIPAL, ...comunidade.COMANDOS, ...membros.COMANDOS, ...loja.COMANDOS, ...require('./ia').COMANDOS, ...hosting.COMANDOS, ...lojaCmds, ...segCmds] : [...COMANDOS, ...lojaCmds, ...segCmds];
    await bot.client.rest.put(Routes.applicationCommands(bot.client.user.id), { body });
  } catch (e) {
    console.error(`[bot ${bot.slot}] não registrei os comandos: ${e.message}`);
  }
}

async function carregarPerfil(bot) {
  if (!online(bot)) return;
  try {
    await bot.client.user.fetch(true);
    const app = await bot.client.rest.get(Routes.currentApplication());
    bot.bio = app.description || '';
    const u = bot.client.user;
    store.data.perfis[bot.slot] = {
      id: u.id,
      username: u.username,
      avatar: u.displayAvatarURL({ size: 256, extension: 'png' }),
      banner: u.bannerURL?.({ size: 1024 }) || null,
      accentColor: u.hexAccentColor || null,
      bio: bot.bio,
    };
    store.salvar();
  } catch (e) {
    console.error(`[bot ${bot.slot}] não consegui ler o perfil: ${e.message}`);
  }
}

async function ligar(bot) {
  if (bot.client) return;
  const ehComandos = bot === botComandos();
  const modo = bot.semMembros ? 'simples' : ehComandos ? 'comandos' : temSistemas(bot) ? 'loja' : 'simples';
  const ehSeg = temSeguranca(bot);
  const conteudo = (ehComandos || ehSeg) && !bot.semConteudo;
  const ehExt = temExtras(bot);
  const ehPol = temPolicia(bot);
  const extra = modo !== 'simples' || conteudo || ((ehSeg || ehExt || ehPol) && !bot.semMembros);
  const client = criarCliente(modo, { mensagens: ehComandos || ehSeg, conteudo, seg: ehSeg, ext: ehExt, pol: ehPol, semMembros: bot.semMembros });
  bot.client = client;
  bot.status = 'conectando';

  const atual = () => bot.client === client;

  client.once('clientReady', async () => {
    if (!atual()) return;
    // achou o bot de segurança pela tag: religa com as permissões que ele precisa
    if (!ehSeg && client.user.discriminator === cfg.SEGURANCA_TAG && !cfg.BOTS_SEGURANCA.length) {
      store.data.segSlot = bot.slot; store.salvar();
      console.log(`[bot ${bot.slot}] ${client.user.tag} é o bot de segurança — religando com anti-nuke/backup`);
      bot.client = null; client.destroy(); return ligar(bot);
    }
    if (ehSeg && !cfg.BOTS_SEGURANCA.length && client.user.discriminator !== cfg.SEGURANCA_TAG) {
      store.data.segSlot = null; store.salvar();
      bot.client = null; client.destroy(); return ligar(bot);
    }
    bot.status = 'online';
    bot.id = client.user.id;
    console.log(`[bot ${bot.slot || 'OFICIAL'}] online como ${client.user.tag}`);
    await carregarPerfil(bot);
    registrarComandos(bot);
    for (const g of client.guilds.cache.values()) verificarServidor(bot, g, false);
  });
  client.on('guildCreate', (g) => atual() && verificarServidor(bot, g, true));
  if (modo === 'loja') {
    client.on('guildMemberAdd', (m) => atual() && cliente.entrou(bot, m).catch((e) => console.error(`[bot ${bot.slot} entrada]`, e.message)));
    client.on('guildMemberRemove', (m) => atual() && cliente.saiu(bot, m).catch((e) => console.error(`[bot ${bot.slot} saída]`, e.message)));
  }
  if (modo === 'comandos') {
    const ctxM = { principal };
    client.once('clientReady', () => { for (const g of client.guilds.cache.values()) membros.carregarConvites(g); });
    client.on('guildMemberAdd', (m) => atual() && membros.entrou(m, ctxM).catch((e) => console.error('[entrada]', e.message)));
    client.on('guildMemberRemove', (m) => atual() && membros.saiu(m, ctxM).catch((e) => console.error('[saída]', e.message)));
    client.on('inviteCreate', (inv) => atual() && membros.carregarConvites(inv.guild));
    client.on('inviteDelete', (inv) => atual() && setTimeout(() => membros.carregarConvites(inv.guild), 3000));
  }
  if (ehSeg) seguranca.ligarEventos(client, atual);
  if (ehExt) extras.ligarEventos(client, atual);
  // Polícia Federal: quem entra no servidor já ganha 👤 Membro
  if (ehPol && !bot.semMembros) client.on('guildMemberAdd', (m) => atual() && policia.entrou(m).catch((e) => console.error(`[bot ${bot.slot} PF entrada]`, e.message)));
  if (ehComandos) client.on('messageCreate', (m) => atual() && require('./ia').mensagemDiscord(m).catch((e) => console.error('[store.ai]', e.message)));
  client.on('guildDelete', (g) => limparPendente(bot.slot, g.id));
  client.on('interactionCreate', (i) => atual() && tratarComando(bot, i).catch((e) => avisarErro(bot, i, e)));
  client.on('shardDisconnect', () => atual() && (bot.status = 'offline'));
  client.on('shardReconnecting', () => atual() && (bot.status = 'reconectando'));
  client.on('shardResume', () => atual() && (bot.status = 'online'));
  client.on('error', (e) => console.error(`[bot ${bot.slot}] erro: ${e.message}`));

  try {
    await client.login(bot.token);
  } catch (e) {
    if (atual()) bot.client = null;
    client.destroy();
    if (e.code === 'TokenInvalid') {
      bot.status = 'token inválido';
      console.error(`[bot ${bot.slot}] token inválido.`);
      return;
    }
    if (extra && /disallowed intents|DisallowedIntents|privileged intent|4014/i.test(`${e.code} ${e.message}`)) {
      if (conteudo) {
        bot.semConteudo = true;
        console.error(`[bot ${bot.slot || 'OFICIAL'}] "Intenção de conteúdo de mensagem" desligada no Developer Portal. A store.ai só vai responder quando for marcada.`);
      } else {
        bot.semMembros = true;
        console.error(`[bot ${bot.slot || 'OFICIAL'}] "Server Members Intent" está desligada no Developer Portal. Ligando sem entrada/saída/convites.`);
      }
      return ligar(bot);
    }
    bot.status = 'erro';
    console.error(`[bot ${bot.slot}] falha no login: ${e.message}. Tentando em 60s.`);
    setTimeout(() => {
      if (!bot.client && !store.data.desativados.includes(bot.slot)) ligar(bot);
    }, 60_000);
  }
}

function desligar(bot) {
  const c = bot.client;
  bot.client = null;
  if (c) c.destroy();
  bot.status = 'desativado';
  for (const [k, p] of pendentes) if (p.slot === bot.slot) { clearTimeout(p.timer); pendentes.delete(k); }
}

async function definirAtivo(slot, ativo) {
  const bot = bots.get(slot);
  if (!bot) throw new Error('Bot não encontrado.');
  if (!ativo && bot === principal()) throw new Error('O bot principal (do login) não pode ser desativado.');
  if (!ativo && bot === botComandos()) throw new Error('O bot dos comandos não pode ser desativado. Troque o BOT_COMANDOS antes.');
  const lista = new Set(store.data.desativados);
  if (ativo) {
    lista.delete(slot);
    store.data.desativados = [...lista];
    store.salvar();
    await ligar(bot);
  } else {
    lista.add(slot);
    store.data.desativados = [...lista];
    store.salvar();
    desligar(bot);
  }
}

// ---------------- licenças ----------------
function autorizado(guildId) {
  if (guildId === cfg.GUILD_ID || cfg.SERVIDORES_LIBERADOS.includes(guildId)) return true;
  const l = store.data.licencas[guildId];
  return !!l && (!l.expiraEm || l.expiraEm > Date.now());
}

function limparPendente(slot, guildId) {
  const k = `${slot}:${guildId}`;
  const p = pendentes.get(k);
  if (p) clearTimeout(p.timer);
  pendentes.delete(k);
}

function limparPendentesServidor(guildId) {
  for (const [k, p] of pendentes) if (p.guildId === guildId) { clearTimeout(p.timer); pendentes.delete(k); }
}

function canalParaAvisar(guild) {
  const me = guild.members.me;
  if (!me) return null;
  const pode = (c) => c && c.type === ChannelType.GuildText && c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]);
  if (pode(guild.systemChannel)) return guild.systemChannel;
  return guild.channels.cache.filter(pode).sort((a, b) => a.position - b.position).first() || null;
}

function verificarServidor(bot, guild, novo) {
  if (!store.estado.carregado) return; // espera os dados carregarem
  if (autorizado(guild.id)) return limparPendente(bot.slot, guild.id);
  const k = `${bot.slot}:${guild.id}`;
  if (pendentes.has(k)) return;

  const ms = cfg.TEMPO_ATIVAR * 60_000;
  if (novo) {
    const canal = canalParaAvisar(guild);
    const dono = cfg.ADMIN_USERNAMES[0] ? `@${cfg.ADMIN_USERNAMES[0]}` : 'o dono da BOTS STORE';
    canal
      ?.send(
        `🔒 **BOTS STORE**\nEste bot precisa ser ativado com uma **key** para funcionar aqui.\n` +
          `Use **/ativar** em até **${cfg.TEMPO_ATIVAR} minutos**, senão ele sai do servidor.\n` +
          `Não tem key? Fale com ${dono} no Discord.`
      )
      .catch(() => {});
  }
  const timer = setTimeout(async () => {
    pendentes.delete(k);
    if (autorizado(guild.id) || !online(bot)) return;
    const g = bot.client.guilds.cache.get(guild.id);
    if (g) {
      console.log(`[bot ${bot.slot}] saindo de "${g.name}" (${g.id}): sem licença.`);
      await g.leave().catch(() => {});
    }
  }, ms);
  pendentes.set(k, { timer, guildId: guild.id, nome: guild.name, slot: bot.slot, ate: Date.now() + ms });
}

async function sairDeTodos(guildId) {
  for (const bot of bots.values()) {
    const g = online(bot) && bot.client.guilds.cache.get(guildId);
    if (g) await g.leave().catch(() => {});
  }
  limparPendentesServidor(guildId);
}

function reavaliarServidor(guildId) {
  for (const bot of bots.values()) {
    const g = online(bot) && bot.client.guilds.cache.get(guildId);
    if (g) verificarServidor(bot, g, false);
  }
}

function verificarExpiradas() {
  const agora = Date.now();
  let mudou = false;
  for (const [gid, l] of Object.entries(store.data.licencas)) {
    if (l.expiraEm && l.expiraEm <= agora) {
      console.log(`[licença] expirou em "${l.nome}" (${gid}). Bots saindo.`);
      delete store.data.licencas[gid];
      mudou = true;
      sairDeTodos(gid);
    }
  }
  if (mudou) store.salvar();
}

// ---------------- keys ----------------
function gerarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bloco = () => Array.from(crypto.randomBytes(4), (b) => letras[b % letras.length]).join('');
  return `BS-${bloco()}-${bloco()}-${bloco()}`;
}

function criarKeys({ dias, usos, quantidade, nota }) {
  dias = Math.max(0, Math.floor(Number(dias) || 0));
  usos = Math.max(1, Math.floor(Number(usos) || 1));
  quantidade = Math.min(50, Math.max(1, Math.floor(Number(quantidade) || 1)));
  const criadas = [];
  for (let i = 0; i < quantidade; i++) {
    let codigo;
    do codigo = gerarCodigo();
    while (store.data.keys[codigo]);
    store.data.keys[codigo] = { codigo, dias, maxUsos: usos, usos: [], criadaEm: Date.now(), revogada: false, nota: String(nota || '').slice(0, 100) };
    criadas.push(store.data.keys[codigo]);
  }
  store.salvar();
  return criadas;
}

function ativarChave(codigoBruto, guildId, nomeServidor, quem) {
  const codigo = String(codigoBruto || '').trim().toUpperCase();
  const k = store.data.keys[codigo];
  if (!k || k.revogada) return { ok: false, msg: '❌ Key inválida.' };
  if (k.usos.some((u) => u.guildId === guildId)) return { ok: false, msg: '❌ Este servidor já usou essa key. Cada key só pode ser ativada 1 vez por servidor.' };
  if (k.usos.length >= k.maxUsos) return { ok: false, msg: '❌ Essa key já foi usada o máximo de vezes.' };

  const atual = store.data.licencas[guildId];
  let expiraEm = null;
  if (k.dias > 0) {
    if (atual && !atual.expiraEm) expiraEm = null; // já era permanente
    else {
      const base = atual?.expiraEm && atual.expiraEm > Date.now() ? atual.expiraEm : Date.now();
      expiraEm = base + k.dias * 86_400_000;
    }
  }

  store.data.licencas[guildId] = { guildId, nome: nomeServidor, expiraEm, key: codigo, ativadoEm: Date.now(), por: quem };
  k.usos.push({ guildId, nome: nomeServidor, por: quem, em: Date.now() });
  store.salvar();
  limparPendentesServidor(guildId);
  console.log(`[licença] "${nomeServidor}" (${guildId}) ativou ${codigo} por ${quem}.`);

  const quando = expiraEm ? `até <t:${Math.floor(expiraEm / 1000)}:f> (<t:${Math.floor(expiraEm / 1000)}:R>)` : 'para **sempre**';
  return { ok: true, msg: `✅ **BOTS STORE ativada!** Os bots ficam liberados neste servidor ${quando}.` };
}

function liberarManual(guildId, dias) {
  dias = Math.max(0, Math.floor(Number(dias) || 0));
  let nome = guildId;
  for (const b of bots.values()) {
    const g = online(b) && b.client.guilds.cache.get(guildId);
    if (g) { nome = g.name; break; }
  }
  store.data.licencas[guildId] = { guildId, nome, expiraEm: dias ? Date.now() + dias * 86_400_000 : null, key: 'manual', ativadoEm: Date.now(), por: 'dono' };
  store.salvar();
  limparPendentesServidor(guildId);
}

async function removerLicenca(guildId, sair) {
  delete store.data.licencas[guildId];
  store.salvar();
  if (sair) await sairDeTodos(guildId);
  else reavaliarServidor(guildId);
}

// Erro em comando: em vez de ficar "pensando..." pra sempre, explica o que houve.
function explicarErro(e) {
  const t = String(e?.message || e);
  if (e?.code === 50013) {
    // o erro do Discord traz o endereço da ação que falhou: usa isso pra dizer ONDE falta permissão
    const url = String(e?.url || ''), metodo = String(e?.method || '').toUpperCase();
    const canal = /\/channels\/(\d+)/.exec(url)?.[1];
    if (/\/guilds\/\d+\/channels$/.test(url) && metodo === 'POST') return '🔒 Não consegui **criar o canal**. Na **categoria** onde ele é criado, o cargo do bot precisa de ✅ **Ver canal, Gerenciar canais e Gerenciar permissões** (um ❌ do @everyone na categoria bloqueia o bot também). Ou dê **Administrador** ao cargo do bot.';
    if (/\/members\/\d+\/roles\//.test(url)) return '🔒 Não consegui **dar ou tirar um cargo**. O cargo do bot tem que ficar **acima** desse cargo na lista de cargos, e o bot não mexe no **dono do servidor**.';
    if (/\/guilds\/\d+\/members\/\d+$/.test(url)) return '🔒 Não consegui **mexer nesse membro** (apelido, castigo...). O cargo do bot tem que estar **acima** do cargo mais alto dele, e o bot nunca mexe no **dono do servidor**.';
    if (canal && /\/permissions\//.test(url)) return `🔒 Não consegui mudar as permissões em <#${canal}>. O bot precisa de ✅ **Gerenciar permissões** nesse canal.`;
    if (canal) return `🔒 Me falta permissão em <#${canal}>. Dê ao cargo do bot ✅ **Ver canal, Enviar mensagens, Inserir links e Anexar arquivos** nesse canal (ou na categoria dele).`;
    return '🔒 Me falta permissão pra fazer isso. Coloque o cargo do bot **acima** dos outros cargos ou dê **Administrador** a ele.';
  }
  if (e?.code === 50001) return '🔒 Não consigo ver esse canal. Libere **Ver canal** pro cargo do bot nesse canal (ou na categoria).';
  if (/emoji/i.test(t)) return '😕 Um dos emojis das opções é inválido. Use um emoji normal (ex: 🎫) ou um emoji deste servidor, e corrija com `/ticket painel editar-opcao`.';
  if (e?.code === 50035) return '😕 O Discord recusou algum texto (muito longo ou inválido). Confira nomes, descrições e emojis das opções.';
  return '⚠️ Deu um erro: `' + t.slice(0, 180) + '`';
}
async function avisarErro(bot, i, e) {
  console.error(`[bot ${bot.slot}] comando: ${e?.message || e}${e?.url ? ` (${e.method} ${String(e.url).replace(/^https?:\/\/[^/]+\/api\/v\d+/, '')})` : ''}`);
  if (!i.isRepliable?.()) return;
  const content = explicarErro(e);
  if (i.deferred || i.replied) await i.editReply({ content, embeds: [], components: [] }).catch(() => {});
  else await i.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
}

async function tratarComando(bot, i) {
  if (!i.guildId) return;
  const ctx = { ehDonoDiscord };
  if (temPolicia(bot)) {
    if (i.isChatInputCommand() && policia.NOMES.has(i.commandName)) return policia.comando(i);
    if ((i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) && /^pf:/.test(i.customId)) return policia.componente(i);
  }
  if (temExtras(bot)) {
    if ((i.isButton() || i.isModalSubmit() || i.isUserSelectMenu()) && /^ex:/.test(i.customId)) return extras.componente(i);
    if (i.isChatInputCommand() && extras.NOMES.has(i.commandName)) return extras.comando(i);
  }
  if (temSeguranca(bot)) {
    if ((i.isButton()) && /^sg:/.test(i.customId)) return seguranca.componente(i);
    if (i.isChatInputCommand() && seguranca.NOMES.has(i.commandName)) return seguranca.comando(i);
  }
  if (temTicketPro(bot)) {
    if (i.isAutocomplete() && ticketpro.NOMES.has(i.commandName)) return ticketpro.autocompletar(bot, i);
    if ((i.isButton() || i.isModalSubmit() || i.isStringSelectMenu() || i.isUserSelectMenu()) && /^tp:/.test(i.customId)) return ticketpro.componente(bot, i);
    if (i.isChatInputCommand() && ticketpro.NOMES.has(i.commandName)) return ticketpro.comando(bot, i);
  }
  if (temSistemas(bot)) {
    if (i.isAutocomplete() && cliente.NOMES.has(i.commandName)) return cliente.autocompletar(bot, i);
    if ((i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) && /^(ct|ce):/.test(i.customId)) return cliente.componente(bot, i);
    if (i.isChatInputCommand() && cliente.NOMES.has(i.commandName)) return cliente.comando(bot, i);
  }
  if (bot === botComandos()) {
    if (i.isAutocomplete() && hosting.NOMES.has(i.commandName)) return hosting.autocompletar(i);
    if ((i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) && /^hs:/.test(i.customId)) return hosting.componente(i);
    if (i.isChatInputCommand() && hosting.NOMES.has(i.commandName)) return hosting.comando(i);
    if ((i.isButton() || i.isModalSubmit()) && /^(tk|pl):/.test(i.customId)) return comunidade.componente(i, ctx);
    if ((i.isButton() || i.isModalSubmit()) && /^(nt|cp|bm):/.test(i.customId)) return loja.componente(i, ctx);
    if (i.isChatInputCommand() && loja.NOMES.has(i.commandName)) return loja.comando(i, ctx);
    if (i.isChatInputCommand() && i.commandName === 'ia') return require('./ia').comando(i);
    if (i.isChatInputCommand() && comunidade.NOMES.has(i.commandName)) return comunidade.comando(i, ctx);
    if (i.isChatInputCommand() && membros.NOMES.has(i.commandName)) return membros.comando(i, ctx);
  }
  if (!i.isChatInputCommand()) return;

  if (i.commandName === 'ativar') {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
      return i.reply({ content: 'Você precisa da permissão **Gerenciar Servidor**.', flags: MessageFlags.Ephemeral });
    const r = ativarChave(i.options.getString('chave', true), i.guildId, i.guild?.name || i.guildId, i.user.username);
    return i.reply(r.ok ? { content: r.msg } : { content: r.msg, flags: MessageFlags.Ephemeral });
  }

  if (i.commandName === 'ligar' && bot === botComandos()) {
    const ehDonoServidor = i.guild?.ownerId === i.user.id;
    if (!ehDonoDiscord(i.user) && !ehDonoServidor)
      return i.reply({ content: 'Só o dono da BOTS STORE ou o dono do servidor pode usar /ligar.', flags: MessageFlags.Ephemeral });
    if (!autorizado(i.guildId)) return i.reply({ content: 'Esse servidor não está liberado.', flags: MessageFlags.Ephemeral });

    await i.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const guild = i.guild;
      const me = guild.members.me || (await guild.members.fetchMe());
      const lojaIds = [...bots.values()].filter((b) => b.slot !== 0 && online(b) && b.client.guilds.cache.has(guild.id)).map((b) => b.client.user.id);
      const r = await setup.montarServidor(guild, me, lojaIds, (txt) => i.editReply(`⏳ ${txt}`).catch(() => {}), principal()?.id);
      await comunidade.reaplicarLeitura(guild).catch(() => {});
      const linhas = [
        '✅ **Servidor montado!**',
        `**Cargos:** ${r.cargosCriados.length} criados, ${r.cargosAtualizados} com permissões ajustadas.`,
        r.cargosCriados.length ? `↳ Criados: ${r.cargosCriados.join(', ')}` : null,
        `**Canais:** ${r.canaisCriados.length} criados, ${r.canaisAtualizados} ajustados.`,
        `O cargo **~~~BOTS DISPONÍVEIS~~~** foi colocado em ${lojaIds.length} bots.`,
        r.avisos.length ? `\n⚠️ **Avisos:**\n${r.avisos.slice(0, 10).map((a) => `• ${a}`).join('\n')}` : null,
      ].filter(Boolean);
      await i.editReply(linhas.join('\n').slice(0, 1990));
    } catch (e) {
      await i.editReply(`❌ ${e.message}`.slice(0, 1990));
    }
    return;
  }

  if (i.commandName === 'gerarkey' && bot === botComandos()) {
    const defKey = setup.CARGOS.find((c) => c.k === 'permkey');
    const altos = setup.CARGOS.filter((c) => ['ceo', 'subceo', 'dev', 'gerencia'].includes(c.k));
    const cargos = idsCargosDoMembro(i.member);
    const tem = (def) => {
      const r = i.guild && setup.acharCargo(i.guild, def);
      return r && cargos.includes(r.id);
    };
    if (!ehDonoDiscord(i.user) && !tem(defKey) && !altos.some(tem))
      return i.reply({ content: 'Você precisa do cargo **PERM KEY 🔑** pra gerar keys.', flags: MessageFlags.Ephemeral });

    const [k] = criarKeys({
      dias: i.options.getInteger('dias', true),
      usos: i.options.getInteger('usos') || 1,
      quantidade: 1,
      nota: i.options.getString('nota') || `por ${i.user.username}`,
    });
    const dur = k.dias ? `${k.dias} dia${k.dias > 1 ? 's' : ''}` : 'permanente';
    return i.reply({
      content: `🔑 **Key gerada:** \`${k.codigo}\`\nDuração: **${dur}** · Usos: **${k.maxUsos}**\nO cliente ativa com \`/ativar chave:${k.codigo}\``,
      flags: MessageFlags.Ephemeral,
    });
  }

  if (i.commandName === 'licenca') {
    let txt;
    if (i.guildId === cfg.GUILD_ID || cfg.SERVIDORES_LIBERADOS.includes(i.guildId)) txt = '⭐ Este é um servidor oficial: os bots ficam aqui para sempre.';
    else {
      const l = store.data.licencas[i.guildId];
      if (!l || (l.expiraEm && l.expiraEm <= Date.now())) txt = '🔒 Este servidor não tem licença. Use **/ativar** com uma key.';
      else if (!l.expiraEm) txt = '✅ Licença **permanente**.';
      else txt = `✅ Licença ativa até <t:${Math.floor(l.expiraEm / 1000)}:f> (<t:${Math.floor(l.expiraEm / 1000)}:R>).`;
    }
    return i.reply({ content: txt, flags: MessageFlags.Ephemeral });
  }
}

// ---------------- edição ----------------
async function editarBot(bot, campos) {
  if (!online(bot)) throw new Error('Bot offline.');
  const { username, bio, avatar, banner } = campos;
  const corpo = {};
  if (typeof username === 'string' && username.trim() && username.trim() !== bot.client.user.username) {
    const nome = username.trim();
    if (nome.length < 2 || nome.length > 32) throw new Error('O nome precisa ter de 2 a 32 caracteres.');
    corpo.username = nome;
  }
  if (avatar !== undefined) corpo.avatar = avatar;
  if (banner !== undefined) corpo.banner = banner;

  try {
    if (Object.keys(corpo).length) await bot.client.rest.patch(Routes.user(), { body: corpo });
    if (typeof bio === 'string' && bio !== bot.bio) {
      if (bio.length > 400) throw new Error('A bio pode ter no máximo 400 caracteres.');
      await bot.client.rest.patch(Routes.currentApplication(), { body: { description: bio } });
    }
  } catch (e) {
    throw new Error(traduzirErro(e));
  }
  await carregarPerfil(bot);
}

async function editarVarios(slots, campos) {
  const resultados = [];
  for (const slot of slots) {
    const bot = bots.get(slot);
    const c = { ...campos };
    if (typeof c.username === 'string') c.username = c.username.replace(/\{n\}/g, String(slot));
    try {
      await editarBot(bot, c);
      resultados.push({ slot, ok: true });
    } catch (e) {
      resultados.push({ slot, ok: false, erro: e.message });
    }
    await esperar(800);
  }
  return resultados;
}

// ---------------- visões pro site ----------------
function publico(bot) {
  const c = online(bot) ? bot.client : null;
  const p = store.data.perfis[bot.slot] || {};
  return {
    slot: bot.slot,
    status: bot.status,
    principal: bot === principal(),
    comandos: bot === botComandos(),
    oficial: bot.slot === 0,
    id: c?.user.id || p.id || bot.id,
    username: c?.user.username || p.username || `Bot ${bot.slot}`,
    avatar: c ? c.user.displayAvatarURL({ size: 256, extension: 'png' }) : p.avatar || null,
    banner: c ? c.user.bannerURL?.({ size: 1024 }) || null : p.banner || null,
    accentColor: c?.user.hexAccentColor || p.accentColor || null,
    bio: c ? bot.bio : p.bio || '',
    ping: c ? c.ws.ping : null,
    servidores: c ? c.guilds.cache.size : 0,
  };
}

function servidores() {
  const mapa = new Map();
  for (const bot of bots.values()) {
    if (!online(bot)) continue;
    for (const g of bot.client.guilds.cache.values()) {
      if (!mapa.has(g.id)) mapa.set(g.id, { id: g.id, nome: g.name, icone: g.iconURL({ size: 64 }), membros: g.memberCount, bots: [] });
      mapa.get(g.id).bots.push(bot.slot);
    }
  }
  for (const [gid, l] of Object.entries(store.data.licencas)) {
    if (!mapa.has(gid)) mapa.set(gid, { id: gid, nome: l.nome, icone: null, membros: null, bots: [] });
  }
  return [...mapa.values()]
    .map((s) => {
      const l = store.data.licencas[s.id];
      const pend = [...pendentes.values()].filter((p) => p.guildId === s.id);
      let status = 'sem_licenca';
      if (s.id === cfg.GUILD_ID || cfg.SERVIDORES_LIBERADOS.includes(s.id)) status = 'oficial';
      else if (l && (!l.expiraEm || l.expiraEm > Date.now())) status = 'licenciado';
      else if (pend.length) status = 'aguardando';
      return {
        ...s,
        status,
        expiraEm: l?.expiraEm ?? null,
        key: l?.key || null,
        saiEm: pend.length ? Math.min(...pend.map((p) => p.ate)) : null,
      };
    })
    .sort((a, b) => (a.status === 'oficial' ? -1 : b.status === 'oficial' ? 1 : a.nome.localeCompare(b.nome)));
}

async function diagnostico() {
  const checks = [];
  const add = (ok, titulo, detalhe) => checks.push({ ok, titulo, detalhe });
  const p = principal();

  add(!!cfg.CLIENT_ID, 'CLIENT_ID configurado', cfg.CLIENT_ID ? cfg.CLIENT_ID : 'Falta a variável CLIENT_ID.');
  add(!!cfg.CLIENT_SECRET, 'CLIENT_SECRET configurado', cfg.CLIENT_SECRET ? 'OK' : 'Falta a variável CLIENT_SECRET.');
  add(cfg.SESSION_SECRET_DEFINIDO, 'SESSION_SECRET configurado', cfg.SESSION_SECRET_DEFINIDO ? 'OK' : 'Sem ele, todo mundo é deslogado quando o site reinicia.');
  add(!!p && p.id === cfg.CLIENT_ID, 'Bot principal é da mesma aplicação do CLIENT_ID',
    p ? (p.id === cfg.CLIENT_ID ? `TOKEN_${p.slot}` : `Nenhum TOKEN é da aplicação ${cfg.CLIENT_ID}. Use o ID do aplicativo do BOT1.`) : 'Nenhum token configurado.');
  add(online(p), 'Bot principal online', online(p) ? p.client.user.tag : `Status: ${p?.status || '-'}`);
  const bc = botComandos();
  if (online(bc) || bc?.semMembros) add(!bc.semMembros, 'Entrada, saída e convites',
    bc.semMembros ? `Ligue "Server Members Intent" no Developer Portal do ${bc.client?.user?.username || 'bot dos comandos'} (aba Bot → Privileged Gateway Intents) e reinicie o site.` : 'OK');
  add(!!process.env.GEMINI_API_KEY, 'store.ai online', process.env.GEMINI_API_KEY ? 'OK' : 'Falta a GEMINI_API_KEY no Render.');
  if (bc) add(!bc.semConteudo, 'store.ai: ler mensagens nos canais', bc.semConteudo ? 'Ligue "Intenção de conteúdo de mensagem" no Developer Portal do bot oficial. Sem ela, a store.ai só responde quando é marcada.' : 'OK');
  const semIntent = [...bots.values()].filter((b) => temSistemas(b) && b.semMembros).map((b) => `TOKEN_${b.slot}`);
  add(!semIntent.length, `Entrada/saída do ${cfg.BOTS_SISTEMAS.map((n) => 'BOT' + n).join(', ')} (/boasvindas)`,
    semIntent.length ? `Ligue "Intenção dos membros do servidor" no Developer Portal de: ${semIntent.join(', ')} e reinicie o site.` : 'OK');
  add(online(bc), 'Bot dos comandos (/ligar, tickets, /plano…)', online(bc) ? `${bc.client.user.tag} (TOKEN_${bc.slot})${cfg.BOT_COMANDOS && !bots.get(cfg.BOT_COMANDOS) ? ` · BOT_COMANDOS=${cfg.BOT_COMANDOS} não existe, usando o principal` : ''}` : `Status: ${bc?.status || '-'}`);
  add(!!cfg.GUILD_ID, 'GUILD_ID configurado', cfg.GUILD_ID || 'Falta a variável GUILD_ID.');

  let guild = null;
  if (online(p) && cfg.GUILD_ID) guild = p.client.guilds.cache.get(cfg.GUILD_ID) || null;
  add(!!guild, 'Bot principal está dentro do servidor', guild ? guild.name : 'Ele não está no servidor do GUILD_ID (ou o ID está errado). Adicione o bot principal pelo link abaixo.');

  if (guild) {
    const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
    const pode = !!me?.permissions.has(PermissionFlagsBits.CreateInstantInvite);
    add(pode, 'Bot principal tem a permissão "Criar convite"', pode ? 'OK' : 'Dê a permissão Criar convite pro cargo do bot. Sem ela ninguém é puxado pro servidor.');
  }

  if (!cfg.DATA_CHANNEL_ID) {
    add(false, 'Backup das keys no Discord', 'Sem DATA_CHANNEL_ID as keys e licenças somem quando o site reinicia.');
  } else {
    if (!store.pronto() && online(p)) await store.carregar(p.client, cfg.DATA_CHANNEL_ID, 1); // tenta de novo agora
    let det = `OK (carregado de: ${store.estado.origem})`;
    if (!store.pronto()) {
      const canal = online(p) ? p.client.channels.cache.get(cfg.DATA_CHANNEL_ID) : null;
      if (!canal) {
        det = `O canal ${cfg.DATA_CHANNEL_ID} não está em nenhum servidor onde o bot principal está. Esse ID não é do #backup-bots (copie com botão direito no canal → Copiar ID do canal).`;
      } else {
        const perms = canal.permissionsFor(canal.guild.members.me);
        const falta = [
          ['ViewChannel', 'Ver canal'],
          ['SendMessages', 'Enviar mensagens'],
          ['AttachFiles', 'Anexar arquivos'],
          ['ReadMessageHistory', 'Ler histórico de mensagens'],
        ].filter(([k]) => !perms?.has(PermissionFlagsBits[k])).map(([, n]) => n);
        det = falta.length
          ? `No canal #${canal.name}, o ${p.client.user.username} não tem: ${falta.join(', ')}. Libere nas permissões do canal e clique em "Verificar de novo".`
          : `Erro: ${store.estado.erro}`;
      }
    }
    add(store.pronto(), 'Backup das keys no Discord', det);
  }

  const convites = [...bots.values()]
    .sort((a, b) => a.slot - b.slot)
    .map((b) => {
      const info = publico(b);
      const noServidor = online(b) && cfg.GUILD_ID ? b.client.guilds.cache.has(cfg.GUILD_ID) : null;
      const perms = b === p ? '3073' : '3072'; // ver canais + mandar msg (+ criar convite no principal)
      const link = info.id
        ? `https://discord.com/oauth2/authorize?client_id=${info.id}&scope=bot%20applications.commands&permissions=${perms}` +
          (cfg.GUILD_ID ? `&guild_id=${cfg.GUILD_ID}&disable_guild_select=true` : '')
        : null;
      return { slot: b.slot, username: info.username, avatar: info.avatar, status: b.status, principal: b === p, noServidor, link };
    });

  return { checks, convites, redirect: cfg.REDIRECT_URI };
}

// ---------------- início ----------------
async function iniciar() {
  const tokens = Object.keys(process.env)
    .filter((k) => /^TOKEN_\d+$/.test(k) && process.env[k].trim())
    .map((k) => ({ slot: Number(k.slice(6)), token: process.env[k].trim() }))
    .filter((t) => t.slot > 0)
    .sort((a, b) => a.slot - b.slot);
  if (process.env.TOKEN_OFICIAL && process.env.TOKEN_OFICIAL.trim()) tokens.unshift({ slot: 0, token: process.env.TOKEN_OFICIAL.trim() });

  for (const t of tokens) bots.set(t.slot, { ...t, id: idDoToken(t.token), client: null, status: 'parado', bio: '' });
  if (!tokens.length) {
    console.warn('Nenhum TOKEN_N configurado.');
    await store.carregar(null, null);
    return;
  }

  // 1) liga o principal e carrega os dados com ele
  const p = principal();
  await ligar(p);
  for (let i = 0; i < 60 && p.status !== 'online' && p.client; i++) await esperar(500);
  await store.carregar(online(p) ? p.client : null, cfg.DATA_CHANNEL_ID);
  if (online(p)) for (const g of p.client.guilds.cache.values()) verificarServidor(p, g, false);

  // 2) liga os outros, um de cada vez
  for (const b of bots.values()) {
    if (b === p) continue;
    if (store.data.desativados.includes(b.slot)) {
      b.status = 'desativado';
      continue;
    }
    await esperar(cfg.INTERVALO_LOGIN);
    ligar(b);
  }

  setInterval(verificarExpiradas, 60_000);
  // se o backup falhou, tenta de novo a cada 2 minutos
  setInterval(() => {
    if (cfg.DATA_CHANNEL_ID && !store.pronto() && online(p)) store.carregar(p.client, cfg.DATA_CHANNEL_ID, 1);
  }, 120_000);
}

function desligarTodos() {
  for (const b of bots.values()) if (b.client) b.client.destroy();
}

module.exports = {
  bots,
  principal,
  online,
  iniciar,
  desligarTodos,
  definirAtivo,
  editarBot,
  editarVarios,
  publico,
  servidores,
  diagnostico,
  criarKeys,
  liberarManual,
  removerLicenca,
  sairDeTodos,
  ativarChave,
  cargoMembro,
  botComandos,
};
