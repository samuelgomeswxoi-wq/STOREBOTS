// Recursos do site: perfil do servidor (apelido + cargo), clientes dos bots,
// pedidos, comprovantes e vitrine de servidores.

const crypto = require('crypto');
const { Routes, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const cfg = require('./config');
const store = require('./store');
const B = require('./bots');

const DIA = 86_400_000;

// ================= util =================
function botOficial() {
  const p = B.principal();
  return B.online(p) ? p : null;
}
function guildOficial() {
  const p = botOficial();
  return p && cfg.GUILD_ID ? p.client.guilds.cache.get(cfg.GUILD_ID) || null : null;
}

async function dm(userId, content) {
  const p = botOficial();
  if (!p) return false;
  const u = await p.client.users.fetch(userId).catch(() => null);
  return !!(await u?.send(content).catch(() => null));
}

async function avisarDono(content) {
  const g = guildOficial();
  const ids = new Set([...cfg.ADMIN_IDS, g?.ownerId].filter(Boolean));
  for (const id of ids) await dm(id, content);
}

// ================= perfil no servidor =================
const cachePerfil = new Map();

async function perfil(userId) {
  const c = cachePerfil.get(userId);
  if (c && c.ate > Date.now()) return c.v;
  let v = { noServidor: false };
  const g = guildOficial();
  if (g) {
    try {
      const m = await g.client.rest.get(Routes.guildMember(g.id, userId));
      const roles = (m.roles || [])
        .map((id) => g.roles.cache.get(id))
        .filter((r) => r && !r.managed && r.id !== g.id)
        .sort((a, b) => b.position - a.position);
      const top = roles[0] || null;
      const colorido = roles.find((r) => r.color) || null;
      v = {
        noServidor: true,
        nick: m.nick || m.user?.global_name || m.user?.username,
        username: m.user?.username,
        avatar: m.avatar
          ? `https://cdn.discordapp.com/guilds/${g.id}/users/${userId}/avatars/${m.avatar}.png?size=128`
          : m.user?.avatar
            ? `https://cdn.discordapp.com/avatars/${userId}/${m.user.avatar}.png?size=128`
            : null,
        cargo: top ? { nome: top.name, cor: colorido ? colorido.hexColor : null } : null,
      };
    } catch {}
  }
  cachePerfil.set(userId, { v, ate: Date.now() + 60_000 });
  return v;
}

async function resolverUsuario(texto) {
  const t = String(texto || '').trim().replace(/^<@!?(\d+)>$/, '$1').replace(/^@/, '');
  if (/^\d{15,25}$/.test(t)) return t;
  const g = guildOficial();
  if (!g || !t) return null;
  try {
    const lista = await g.client.rest.get(Routes.guildMembersSearch(g.id), { query: new URLSearchParams({ query: t, limit: '10' }) });
    const exato = lista.find((m) => m.user.username.toLowerCase() === t.toLowerCase()) || (lista.length === 1 ? lista[0] : null);
    return exato?.user.id || null;
  } catch {
    return null;
  }
}

// ================= clientes dos bots =================
const clientes = () => (store.data.clientes = store.data.clientes || {});

async function definirCliente(slot, { usuario, dias, somar, perms }) {
  const bot = B.bots.get(slot);
  if (!bot) throw new Error('Bot não encontrado.');
  if (slot === 0) throw new Error('O bot oficial não pode ser de cliente.');
  const userId = await resolverUsuario(usuario);
  if (!userId) throw new Error('Não achei esse usuário. Use o ID do Discord ou o @ exato (a pessoa precisa estar no servidor).');
  dias = Math.max(0, Number(dias) || 0);
  const atual = clientes()[slot];
  const agora = Date.now();
  let inicio = agora;
  let expiraEm = agora + dias * DIA;
  if (atual && atual.userId === userId && somar) {
    inicio = atual.inicio;
    expiraEm = Math.max(atual.expiraEm, agora) + dias * DIA;
  }
  const mesmoDono = atual && atual.userId === userId;
  clientes()[slot] = {
    userId,
    inicio,
    expiraEm,
    perms: { avatar: !!perms?.avatar, banner: !!perms?.banner, bio: !!perms?.bio },
    pedidos: mesmoDono ? atual.pedidos || [] : [],
    avisos: {},
  };
  store.salvar();
  const nome = B.publico(bot).username;
  await dm(
    userId,
    `🤖 **BOTS STORE** · Você agora é dono(a) do bot **${nome}**!\n⏰ Válido até <t:${Math.floor(expiraEm / 1000)}:f> (<t:${Math.floor(expiraEm / 1000)}:R>).\n` +
      `Entre no site pra ver o tempo e fazer pedidos: ${cfg.PUBLIC_URL}`
  );
  return clientes()[slot];
}

function removerCliente(slot) {
  delete clientes()[slot];
  store.salvar();
}

function botsDoUsuario(userId) {
  return Object.entries(clientes())
    .filter(([, c]) => c.userId === userId)
    .map(([slot, c]) => ({ slot: Number(slot), ...c }));
}

async function listaClientes() {
  const out = [];
  for (const [slot, c] of Object.entries(clientes())) {
    const bot = B.bots.get(Number(slot));
    out.push({ slot: Number(slot), bot: bot ? B.publico(bot) : null, ...c, perfil: await perfil(c.userId) });
  }
  return out.sort((a, b) => a.expiraEm - b.expiraEm);
}

async function novoPedido(userId, slot, texto) {
  const c = clientes()[slot];
  if (!c || c.userId !== userId) throw new Error('Esse bot não é seu.');
  texto = String(texto || '').trim();
  if (texto.length < 3) throw new Error('Escreva o que você quer no bot.');
  if (texto.length > 1000) throw new Error('Máximo de 1000 caracteres.');
  c.pedidos = c.pedidos || [];
  if (c.pedidos.filter((p) => p.status === 'pendente').length >= 5) throw new Error('Você já tem 5 pedidos esperando. Aguarde o dono responder.');
  const p = { id: crypto.randomBytes(3).toString('hex'), texto, status: 'pendente', em: Date.now(), resposta: '' };
  c.pedidos.unshift(p);
  c.pedidos = c.pedidos.slice(0, 50);
  store.salvar();
  const bot = B.bots.get(slot);
  await avisarDono(`📝 **Novo pedido** de <@${userId}> pro bot **${bot ? B.publico(bot).username : slot}**:\n> ${texto.slice(0, 500).replace(/\n/g, '\n> ')}\n\nResponda no site: ${cfg.PUBLIC_URL}`);
  return p;
}

async function responderPedido(slot, id, status, resposta) {
  const c = clientes()[slot];
  const p = c?.pedidos?.find((x) => x.id === id);
  if (!p) throw new Error('Pedido não encontrado.');
  if (!['feito', 'recusado', 'pendente'].includes(status)) throw new Error('Status inválido.');
  p.status = status;
  p.resposta = String(resposta || '').slice(0, 500);
  p.respondidoEm = Date.now();
  store.salvar();
  if (status !== 'pendente') {
    const bot = B.bots.get(slot);
    await dm(
      c.userId,
      `${status === 'feito' ? '✅' : '❌'} **BOTS STORE** · Seu pedido pro bot **${bot ? B.publico(bot).username : slot}** foi **${status === 'feito' ? 'feito' : 'recusado'}**.\n> ${p.texto.slice(0, 300)}` +
        (p.resposta ? `\n**Resposta:** ${p.resposta}` : '')
    );
  }
  return p;
}

function verificarClientes() {
  const agora = Date.now();
  let mudou = false;
  for (const [slot, c] of Object.entries(clientes())) {
    c.avisos = c.avisos || {};
    const bot = B.bots.get(Number(slot));
    const nome = bot ? B.publico(bot).username : `Bot ${slot}`;
    if (c.expiraEm <= agora && !c.avisos.fim) {
      c.avisos.fim = agora;
      mudou = true;
      dm(c.userId, `⏰ **BOTS STORE** · O tempo do seu bot **${nome}** acabou. Fale com a equipe pra renovar.`);
      avisarDono(`⏰ O tempo do bot **${nome}** (cliente <@${c.userId}>) acabou.`);
    } else if (c.expiraEm > agora && c.expiraEm - agora <= DIA && !c.avisos.dia) {
      c.avisos.dia = agora;
      mudou = true;
      dm(c.userId, `⚠️ **BOTS STORE** · Seu bot **${nome}** vence <t:${Math.floor(c.expiraEm / 1000)}:R>. Renove pra não perder!`);
    }
  }
  if (mudou) store.salvar();
}

// ================= comprovantes (site) =================
async function listaComprovantes() {
  const bc = B.botComandos();
  const regs = Object.values(store.data.comprovantes || {})
    .sort((a, b) => b.em - a.em)
    .slice(0, 40);
  const out = [];
  for (const r of regs) {
    let imagem = null;
    let link = null;
    if (r.staff && B.online(bc) && ['aguardando', 'pendente'].includes(r.status)) {
      try {
        const m = await bc.client.rest.get(Routes.channelMessage(r.staff.canalId, r.staff.msgId));
        imagem = m.attachments?.[0]?.url || null;
      } catch {}
    }
    if (r.staff) link = `https://discord.com/channels/${r.guildId}/${r.staff.canalId}/${r.staff.msgId}`;
    out.push({ ...r, imagem, link, perfil: await perfil(r.userId) });
  }
  return out;
}

async function decidirPeloSite(id, acao, porId) {
  const reg = store.data.comprovantes?.[id];
  if (!reg) throw new Error('Comprovante não encontrado.');
  const bc = B.botComandos();
  const guild = B.online(bc) && bc.client.guilds.cache.get(reg.guildId);
  if (!guild) throw new Error('O bot dos comandos não está nesse servidor agora.');
  return require('./loja').decidir(guild, id, acao, porId);
}

// ================= vitrine de servidores =================
let cacheVitrine = { ate: 0, dados: [] };
const convitesOk = new Map(); // code -> validoAte

function botNoServidor(guildId) {
  const lista = [...B.bots.values()].filter((b) => B.online(b) && b.client.guilds.cache.has(guildId));
  return lista.find((b) => b === B.botComandos()) || lista[0] || null;
}

async function conviteDe(guild) {
  if (guild.vanityURLCode) return `https://discord.gg/${guild.vanityURLCode}`;
  store.data.convitesVitrine = store.data.convitesVitrine || {};
  const code = store.data.convitesVitrine[guild.id];
  if (code) {
    if ((convitesOk.get(code) || 0) > Date.now()) return `https://discord.gg/${code}`;
    const inv = await guild.client.fetchInvite(code).catch(() => null);
    if (inv && inv.guild?.id === guild.id && !inv.expiresAt) {
      convitesOk.set(code, Date.now() + 30 * 60_000);
      return `https://discord.gg/${code}`;
    }
  }
  // cria um convite permanente
  const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  const pode = (c) => c && c.type === ChannelType.GuildText && me && c.permissionsFor(me)?.has([P.ViewChannel, P.CreateInstantInvite]);
  const canal = [guild.rulesChannel, guild.systemChannel, ...guild.channels.cache.filter((c) => c.type === ChannelType.GuildText).sort((a, b) => a.rawPosition - b.rawPosition).values()].find(pode);
  if (!canal) return null;
  const inv = await canal.createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: 'Vitrine BOTS STORE' }).catch(() => null);
  if (!inv) return null;
  store.data.convitesVitrine[guild.id] = inv.code;
  store.salvar();
  convitesOk.set(inv.code, Date.now() + 30 * 60_000);
  return inv.url;
}

async function vitrine(forcar = false) {
  if (!forcar && cacheVitrine.ate > Date.now()) return cacheVitrine.dados;
  const out = [];
  for (const item of store.data.vitrine || []) {
    const bot = botNoServidor(item.id);
    if (!bot) {
      out.push({ id: item.id, erro: 'Nenhum bot da loja está nesse servidor.' });
      continue;
    }
    try {
      const g = await bot.client.guilds.fetch({ guild: item.id, withCounts: true, force: true });
      out.push({
        id: g.id,
        nome: g.name,
        descricao: g.description || '',
        icone: g.iconURL({ size: 256 }),
        banner: g.bannerURL({ size: 1024 }) || g.splashURL({ size: 1024 }) || null,
        membros: g.approximateMemberCount ?? g.memberCount,
        online: g.approximatePresenceCount ?? null,
        convite: await conviteDe(g),
        bots: [...B.bots.values()].filter((b) => B.online(b) && b.slot !== 0 && b.client.guilds.cache.has(g.id)).length,
      });
    } catch (e) {
      out.push({ id: item.id, erro: e.message });
    }
  }
  cacheVitrine = { ate: Date.now() + 3 * 60_000, dados: out };
  return out;
}

function addVitrine(id) {
  id = String(id || '').replace(/\D/g, '');
  if (!/^\d{15,25}$/.test(id)) throw new Error('ID de servidor inválido.');
  store.data.vitrine = store.data.vitrine || [];
  if (store.data.vitrine.some((v) => v.id === id)) throw new Error('Esse servidor já está na vitrine.');
  if (!botNoServidor(id)) throw new Error('Nenhum bot da loja está nesse servidor. Adicione um bot lá primeiro.');
  store.data.vitrine.push({ id, em: Date.now() });
  store.salvar();
  cacheVitrine.ate = 0;
}

function removerVitrine(id) {
  store.data.vitrine = (store.data.vitrine || []).filter((v) => v.id !== id);
  store.salvar();
  cacheVitrine.ate = 0;
}

function iniciar() {
  setInterval(verificarClientes, 60_000);
}

module.exports = {
  dm,
  avisarDono,
  perfil,
  resolverUsuario,
  definirCliente,
  removerCliente,
  botsDoUsuario,
  listaClientes,
  novoPedido,
  responderPedido,
  listaComprovantes,
  decidirPeloSite,
  vitrine,
  addVitrine,
  removerVitrine,
  iniciar,
};
