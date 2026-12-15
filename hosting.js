// ☁️ BOTS STORE HOST — hospedagem de bots pelo Discord.
// Os bots rodam no "agente de host" (no PC do dono ou numa VPS), que se
// conecta aqui por WebSocket. O Render só guarda o cadastro e manda ordens.
// As variáveis (env) NÃO ficam salvas no Render nem no backup do Discord:
// vão direto pro agente e só os NOMES delas ficam aqui.

const crypto = require('crypto');
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  MessageFlags, ChannelType, PermissionFlagsBits: P,
} = require('discord.js');
const store = require('./store');
const cfg = require('./config');

const EF = MessageFlags.Ephemeral;
const MAX_POR_PESSOA = 5;
const NOME_CANAL = '☁️┃host';
const COR = 0x5865f2;
const LING = {
  py: { nome: 'Python', emoji: '🐍', ex: 'main.py' },
  js: { nome: 'JavaScript (Node.js)', emoji: '🟨', ex: 'index.js' },
  java: { nome: 'Java', emoji: '☕', ex: 'bot.jar' },
};
const ESTADO = {
  online: '🟢 Online', iniciando: '🟡 Iniciando', instalando: '📦 Instalando dependências', parado: '🔴 Desligado',
  erro: '💥 Caiu (erro no código)', aguardando: '📤 Esperando o arquivo', desativado: '⛔ Desativado pelo dono',
  expirado: '⌛ Plano vencido', offline: '💤 Servidor de host offline',
};

// ---------------- dados ----------------
const D = () => {
  const d = store.data;
  d.hosts = d.hosts || {};
  d.keysHost = d.keysHost || {};
  d.hostCfg = d.hostCfg || { ativo: true, canais: {} };
  d.hostCfg.canais = d.hostCfg.canais || {};
  return d;
};
const ehDonoLoja = (u) => cfg.ADMIN_IDS.includes(u.id) || cfg.ADMIN_USERNAMES.includes(String(u.username).toLowerCase());
const meus = (uid) => Object.values(D().hosts).filter((h) => h.dono === uid);
const novoId = () => crypto.randomBytes(4).toString('hex');
const dataBR = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
const relativo = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;

// ---------------- conexão com o agente ----------------
let agente = null; // { ws, info, desde }
const pendentes = new Map();
const vivo = {}; // id -> { estado, desde, mem, reinicios }

function ligarServidor(server) {
  let WebSocketServer;
  try { ({ WebSocketServer } = require('ws')); } catch { console.log('[host] pacote "ws" não instalado — sistema de host desligado.'); return; }
  const wss = new WebSocketServer({ server, path: '/host-agent' });
  wss.on('connection', (ws, req) => {
    const chave = process.env.HOST_AGENT_KEY;
    if (!chave || req.headers['x-host-key'] !== chave) { ws.close(4001, 'chave errada'); return; }
    if (agente) try { agente.ws.close(4000, 'outro agente conectou'); } catch {}
    agente = { ws, info: {}, desde: Date.now() };
    console.log('[host] agente conectado');
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (raw) => { try { receber(JSON.parse(raw)); } catch (e) { console.error('[host] msg inválida', e.message); } });
    ws.on('close', () => {
      if (agente?.ws === ws) { agente = null; console.log('[host] agente desconectou'); }
      for (const [, p] of pendentes) p.rej(new Error('OFFLINE'));
      pendentes.clear();
    });
    sincronizar();
  });
  setInterval(() => wss.clients.forEach((ws) => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 30000).unref();
  setInterval(verificarVencidos, 60000).unref();
}

function receber(m) {
  if (m.req && pendentes.has(m.req)) {
    const p = pendentes.get(m.req); pendentes.delete(m.req);
    return m.ok ? p.res(m.data) : p.rej(new Error(m.erro || 'erro no agente'));
  }
  if (m.ev === 'hello') { agente.info = m.info || {}; return; }
  if (m.ev === 'status' && m.id) { vivo[m.id] = { ...(vivo[m.id] || {}), ...m.info }; return; }
  if (m.ev === 'caiu' && m.id) avisarDono(m.id, `💥 Seu bot **${D().hosts[m.id]?.nome}** caiu várias vezes seguidas e foi parado. Veja os logs em **Meus bots**.`);
}

function pedir(op, dados = {}, ms = 20000) {
  if (!agente) return Promise.reject(new Error('OFFLINE'));
  const req = novoId() + novoId();
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pendentes.delete(req); rej(new Error('O servidor de host demorou pra responder.')); }, ms);
    pendentes.set(req, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
    agente.ws.send(JSON.stringify({ op, req, ...dados }));
  });
}

// Diz pro agente quais bots devem estar ligados (vale depois de reconectar).
function sincronizar() {
  if (!agente) return;
  const hosts = Object.values(D().hosts).map((h) => ({ id: h.id, ling: h.ling, main: h.main, ligado: deveRodar(h) }));
  agente.ws.send(JSON.stringify({ op: 'sync', req: null, hosts }));
}
const deveRodar = (h) => h.ligado && !h.desativado && h.expira > Date.now() && h.temArquivo;

let clienteRef = null;
async function avisarDono(id, texto) {
  const h = D().hosts[id];
  if (!h || !clienteRef) return;
  try { const u = await clienteRef.users.fetch(h.dono); await u.send(texto); } catch {}
}

async function verificarVencidos() {
  for (const h of Object.values(D().hosts)) {
    if (h.expira <= Date.now() && !h.avisouVenc) {
      h.avisouVenc = true; h.ligado = false; store.salvar();
      pedir('parar', { id: h.id }).catch(() => {});
      avisarDono(h.id, `⌛ O plano do seu bot **${h.nome}** venceu e ele foi desligado. Use uma nova **keyhost** em **Meus bots → Renovar**.`);
    }
  }
}

// ---------------- comandos ----------------
const COMANDOS = [
  new SlashCommandBuilder().setName('host').setDescription('☁️ Hospedagem de bots da BOTS STORE')
    .addSubcommand((s) => s.setName('painel').setDescription('Cria o canal de host e posta o painel (dono)')
      .addChannelOption((o) => o.setName('canal').setDescription('Usar um canal que já existe').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('arquivo').setDescription('Envia (ou atualiza) os arquivos do seu bot')
      .addStringOption((o) => o.setName('bot').setDescription('Qual bot').setRequired(true).setAutocomplete(true))
      .addAttachmentOption((o) => o.setName('arquivo').setDescription('.zip com o projeto, ou um .py / .js / .jar').setRequired(true)))
    .addSubcommandGroup((g) => g.setName('admin').setDescription('Controle do dono da BOTS STORE')
      .addSubcommand((s) => s.setName('gerarkey').setDescription('Gera uma keyhost')
        .addIntegerOption((o) => o.setName('dias').setDescription('Dias de host').setRequired(true).setMinValue(1).setMaxValue(3650))
        .addIntegerOption((o) => o.setName('usos').setDescription('Quantos bots essa key ativa (padrão 1)').setMinValue(1).setMaxValue(100)))
      .addSubcommand((s) => s.setName('lista').setDescription('Lista todos os bots hospedados'))
      .addSubcommand((s) => s.setName('desativar').setDescription('Desliga um host e bloqueia o dono de ligar')
        .addStringOption((o) => o.setName('bot').setDescription('Qual bot').setRequired(true).setAutocomplete(true))
        .addStringOption((o) => o.setName('motivo').setDescription('Motivo (vai pro dono do bot)')))
      .addSubcommand((s) => s.setName('reativar').setDescription('Libera um host desativado')
        .addStringOption((o) => o.setName('bot').setDescription('Qual bot').setRequired(true).setAutocomplete(true)))
      .addSubcommand((s) => s.setName('excluir').setDescription('Apaga um host de vez')
        .addStringOption((o) => o.setName('bot').setDescription('Qual bot').setRequired(true).setAutocomplete(true)))
      .addSubcommand((s) => s.setName('sistema').setDescription('Liga/desliga a criação de novos hosts')
        .addBooleanOption((o) => o.setName('ativo').setDescription('true = aberto, false = fechado').setRequired(true)))
      .addSubcommand((s) => s.setName('status').setDescription('Mostra se o PC/VPS de host está online'))),
].map((c) => c.toJSON());
const NOMES = new Set(['host']);

async function autocompletar(i) {
  const q = String(i.options.getFocused() || '').toLowerCase();
  const admin = i.options.getSubcommandGroup(false) === 'admin' && ehDonoLoja(i.user);
  const lista = (admin ? Object.values(D().hosts) : meus(i.user.id))
    .filter((h) => !q || h.nome.toLowerCase().includes(q) || h.id.includes(q))
    .slice(0, 25)
    .map((h) => ({ name: `${LING[h.ling].emoji} ${h.nome}${admin ? ` · ${h.donoNome}` : ''} (${h.id})`.slice(0, 100), value: h.id }));
  return i.respond(lista);
}

function noCanalCerto(i) {
  const c = D().hostCfg.canais[i.guildId];
  return !c || c === i.channelId;
}

async function comando(i) {
  clienteRef = i.client;
  const g = i.options.getSubcommandGroup(false);
  const s = i.options.getSubcommand();
  if (g === 'admin') {
    if (!ehDonoLoja(i.user)) return i.reply({ content: '🔒 Só o dono da BOTS STORE controla o host.', flags: EF });
    return admin(i, s);
  }
  if (s === 'painel') {
    if (!ehDonoLoja(i.user) && i.guild.ownerId !== i.user.id) return i.reply({ content: '🔒 Só o dono pode postar o painel de host.', flags: EF });
    await i.deferReply({ flags: EF });
    let canal = i.options.getChannel('canal');
    if (!canal) {
      canal = i.guild.channels.cache.find((c) => c.name === NOME_CANAL)
        || await i.guild.channels.create({ name: NOME_CANAL, type: ChannelType.GuildText, topic: 'Hospede seu bot 24h • tudo aqui é privado: só você vê as suas respostas',
          permissionOverwrites: [{ id: i.guild.roles.everyone.id, type: 0, deny: [P.SendMessages], allow: [P.ViewChannel, P.UseApplicationCommands, P.ReadMessageHistory] }] });
    }
    D().hostCfg.canais[i.guildId] = canal.id; store.salvar();
    await canal.send(painel());
    return i.editReply(`✅ Painel de host postado em ${canal}.`);
  }
  if (s === 'arquivo') {
    if (!noCanalCerto(i)) return i.reply({ content: `Use isso no canal <#${D().hostCfg.canais[i.guildId]}>.`, flags: EF });
    const h = D().hosts[i.options.getString('bot', true)];
    if (!h || h.dono !== i.user.id) return i.reply({ content: 'Esse bot não é seu.', flags: EF });
    if (h.desativado) return i.reply({ content: `⛔ Esse host foi desativado pelo dono da BOTS STORE.${h.motivo ? `\nMotivo: ${h.motivo}` : ''}`, flags: EF });
    if (h.expira <= Date.now()) return i.reply({ content: '⌛ O plano desse bot venceu. Renove em **Meus bots**.', flags: EF });
    const a = i.options.getAttachment('arquivo', true);
    const ext = (a.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    const ok = { py: ['zip', 'py'], js: ['zip', 'js', 'mjs', 'cjs'], java: ['zip', 'jar', 'java'] }[h.ling];
    if (!ok.includes(ext)) return i.reply({ content: `Pra ${LING[h.ling].nome} mande um ${ok.map((x) => '.' + x).join(', ')}.`, flags: EF });
    if (a.size > 25 * 1024 * 1024) return i.reply({ content: 'Arquivo grande demais (máx. 25 MB).', flags: EF });
    await i.deferReply({ flags: EF });
    try {
      await i.editReply('📥 Enviando pro servidor de host e instalando… isso pode levar até 2 minutos.');
      const r = await pedir('arquivo', { id: h.id, ling: h.ling, main: h.main, url: a.url, nome: a.name }, 240000);
      h.temArquivo = true; h.ligado = true; h.main = r?.main || h.main; store.salvar();
      return i.editReply({ content: '', ...telaHost(h, '✅ Arquivo recebido e bot ligado!' + (r?.aviso ? `\n⚠️ ${r.aviso}` : '')) });
    } catch (e) { return i.editReply(erroAgente(e)); }
  }
}

function erroAgente(e) {
  return e.message === 'OFFLINE'
    ? '💤 O servidor de host está **offline** agora (o PC/VPS está desligado ou sem internet). Tente de novo mais tarde.'
    : `❌ ${e.message}`.slice(0, 1900);
}

async function admin(i, s) {
  const d = D();
  if (s === 'gerarkey') {
    const dias = i.options.getInteger('dias', true), usos = i.options.getInteger('usos') || 1;
    const code = 'HOST-' + Array.from({ length: 3 }, () => crypto.randomBytes(3).toString('hex').toUpperCase()).join('-');
    d.keysHost[code] = { dias, usos, usados: 0, criadoPor: i.user.username, em: Date.now() };
    store.salvar();
    return i.reply({ content: `🔑 Keyhost criada:\n\`\`\`${code}\`\`\`**${dias} dias** · ativa **${usos}** bot(s).`, flags: EF });
  }
  if (s === 'sistema') {
    d.hostCfg.ativo = i.options.getBoolean('ativo', true); store.salvar();
    return i.reply({ content: d.hostCfg.ativo ? '✅ Criação de hosts **aberta**.' : '⛔ Criação de hosts **fechada** (os que já existem continuam rodando).', flags: EF });
  }
  if (s === 'status') {
    if (!agente) return i.reply({ content: '💤 Servidor de host **offline**.', flags: EF });
    const info = await pedir('info').catch(() => agente.info);
    const on = Object.values(d.hosts).filter((h) => vivo[h.id]?.estado === 'online').length;
    return i.reply({ content: `🟢 Servidor de host **online** desde ${relativo(agente.desde)}\n🖥️ ${info.sistema || '?'} · RAM livre: **${info.ramLivre || '?'}** de ${info.ramTotal || '?'}\n🤖 Bots online: **${on}** de ${Object.keys(d.hosts).length} cadastrados`, flags: EF });
  }
  if (s === 'lista') {
    const hs = Object.values(d.hosts);
    if (!hs.length) return i.reply({ content: 'Nenhum bot hospedado ainda.', flags: EF });
    const linhas = hs.map((h) => `${LING[h.ling].emoji} **${h.nome}** \`${h.id}\` · <@${h.dono}> · ${estadoDe(h)} · vence ${relativo(h.expira)}`);
    const partes = []; let atual = '';
    for (const l of linhas) { if ((atual + l).length > 3800) { partes.push(atual); atual = ''; } atual += l + '\n'; }
    partes.push(atual);
    return i.reply({ embeds: partes.slice(0, 10).map((p, k) => new EmbedBuilder().setColor(COR).setTitle(k ? null : `☁️ Hosts (${hs.length})`).setDescription(p)), flags: EF });
  }
  const h = d.hosts[i.options.getString('bot', true)];
  if (!h) return i.reply({ content: 'Host não encontrado.', flags: EF });
  if (s === 'desativar') {
    h.desativado = true; h.motivo = i.options.getString('motivo') || ''; store.salvar();
    await pedir('parar', { id: h.id }).catch(() => {});
    avisarDono(h.id, `⛔ Seu bot **${h.nome}** foi desativado pelo dono da BOTS STORE.${h.motivo ? `\nMotivo: ${h.motivo}` : ''}`);
    return i.reply({ content: `⛔ **${h.nome}** desativado e desligado.`, flags: EF });
  }
  if (s === 'reativar') {
    h.desativado = false; h.motivo = ''; store.salvar();
    if (deveRodar(h)) await pedir('iniciar', { id: h.id, ling: h.ling, main: h.main }).catch(() => {});
    avisarDono(h.id, `✅ Seu bot **${h.nome}** foi liberado de novo.`);
    return i.reply({ content: `✅ **${h.nome}** reativado.`, flags: EF });
  }
  if (s === 'excluir') {
    await pedir('excluir', { id: h.id }).catch(() => {});
    delete d.hosts[h.id]; delete vivo[h.id]; store.salvar();
    return i.reply({ content: `🗑️ **${h.nome}** excluído.`, flags: EF });
  }
}

// ---------------- telas ----------------
function painel() {
  const e = new EmbedBuilder().setColor(COR)
    .setTitle('☁️ BOTS STORE HOST')
    .setDescription([
      'Coloque seu bot do Discord **online 24h** sem precisar deixar seu PC ligado.',
      '',
      '**Como funciona**',
      '> 1️⃣ Clique em **🚀 Colocar bot online**',
      '> 2️⃣ Escolha a linguagem (Python, JavaScript ou Java)',
      '> 3️⃣ Coloque sua **keyhost**, o nome e as variáveis (TOKEN etc.)',
      '> 4️⃣ Envie os arquivos com **`/host arquivo`**',
      '',
      '🔒 **Tudo é privado:** só você vê as suas respostas. As variáveis não aparecem pra ninguém no Discord nem no site.',
      `📦 Até **${MAX_POR_PESSOA} bots** por pessoa.`,
      '🔑 Sem keyhost? Abra um ticket e compre a sua.',
    ].join('\n'))
    .setFooter({ text: 'BOTS STORE • Host' });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('hs:novo').setLabel('Colocar bot online').setEmoji('🚀').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('hs:meus').setLabel('Meus bots').setEmoji('📦').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [e], components: [row] };
}

function estadoDe(h) {
  if (h.desativado) return ESTADO.desativado;
  if (h.expira <= Date.now()) return ESTADO.expirado;
  if (!h.temArquivo) return ESTADO.aguardando;
  if (!agente) return ESTADO.offline;
  if (!h.ligado) return ESTADO.parado;
  return ESTADO[vivo[h.id]?.estado] || ESTADO.iniciando;
}

function telaHost(h, topo = '') {
  const v = vivo[h.id] || {};
  const e = new EmbedBuilder().setColor(h.desativado ? 0xed4245 : COR)
    .setTitle(`${LING[h.ling].emoji} ${h.nome}`)
    .setDescription(topo || null)
    .addFields(
      { name: 'Situação', value: estadoDe(h), inline: true },
      { name: 'Linguagem', value: LING[h.ling].nome, inline: true },
      { name: 'Arquivo principal', value: `\`${h.main}\``, inline: true },
      { name: 'Plano', value: `vence ${dataBR(h.expira)} (${relativo(h.expira)})`, inline: true },
      { name: 'Ligado desde', value: v.estado === 'online' && v.desde ? relativo(v.desde) : '—', inline: true },
      { name: 'Memória', value: v.mem ? `${v.mem} MB` : '—', inline: true },
      { name: 'Variáveis', value: h.envNomes?.length ? h.envNomes.map((n) => `\`${n}\``).join(' ') + '\n-# os valores ficam escondidos' : 'nenhuma' },
    )
    .setFooter({ text: `ID ${h.id}` });
  if (h.desativado && h.motivo) e.addFields({ name: '⛔ Motivo', value: h.motivo.slice(0, 1000) });
  const b = (id, label, emoji, style, off = false) => new ButtonBuilder().setCustomId(`hs:${id}:${h.id}`).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(off);
  const bloqueado = h.desativado || h.expira <= Date.now() || !h.temArquivo;
  return {
    embeds: [e],
    components: [
      new ActionRowBuilder().addComponents(
        b('ligar', 'Ligar', '▶️', ButtonStyle.Success, bloqueado),
        b('parar', 'Desligar', '⏹️', ButtonStyle.Danger, bloqueado),
        b('reiniciar', 'Reiniciar', '🔄', ButtonStyle.Primary, bloqueado),
        b('logs', 'Logs', '📜', ButtonStyle.Secondary, !h.temArquivo),
        b('atualizar', 'Atualizar', '🔃', ButtonStyle.Secondary),
      ),
      new ActionRowBuilder().addComponents(
        b('env', 'Variáveis', '🔐', ButtonStyle.Secondary, h.desativado),
        b('renovar', 'Renovar (keyhost)', '🔑', ButtonStyle.Secondary),
        b('excluir', 'Excluir', '🗑️', ButtonStyle.Danger),
      ),
    ],
  };
}

function modalEnv(id, titulo) {
  return new ModalBuilder().setCustomId(id).setTitle(titulo).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('env').setLabel('Variáveis (uma por linha: NOME=valor)')
      .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4000).setPlaceholder('TOKEN=seu_token_aqui\nPREFIXO=!')),
  );
}

function lerEnv(txt) {
  const env = {}; const erros = [];
  for (const linha of String(txt || '').split(/\r?\n/)) {
    const l = linha.trim(); if (!l || l.startsWith('#')) continue;
    const k = l.indexOf('=');
    const nome = (k > 0 ? l.slice(0, k) : '').trim().replace(/^export\s+/, '');
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(nome)) { erros.push(l.slice(0, 30)); continue; }
    let val = l.slice(k + 1).trim();
    if (/^(['"]).*\1$/.test(val)) val = val.slice(1, -1);
    env[nome] = val;
  }
  return { env, erros };
}

function usarKey(code) {
  const k = D().keysHost[String(code || '').trim().toUpperCase()];
  if (!k) return { ok: false, msg: '🔑 Keyhost inválida.' };
  if (k.usados >= k.usos) return { ok: false, msg: '🔑 Essa keyhost já foi usada.' };
  return { ok: true, k };
}

// ---------------- botões / menus / modais ----------------
async function componente(i) {
  clienteRef = i.client;
  const [, acao, id] = i.customId.split(':');
  const d = D();

  if (acao === 'novo') {
    if (!d.hostCfg.ativo) return i.reply({ content: '⛔ A criação de novos hosts está fechada no momento.', flags: EF });
    if (meus(i.user.id).length >= MAX_POR_PESSOA) return i.reply({ content: `📦 Você já tem **${MAX_POR_PESSOA} bots** (o máximo). Exclua um em **Meus bots** pra criar outro.`, flags: EF });
    const menu = new StringSelectMenuBuilder().setCustomId('hs:ling').setPlaceholder('Escolha a linguagem do seu bot')
      .addOptions(Object.entries(LING).map(([v, l]) => ({ label: l.nome, value: v, emoji: l.emoji, description: `Arquivo principal ex: ${l.ex}` })));
    return i.reply({ content: '**1/3 · Qual a linguagem do seu bot?**', components: [new ActionRowBuilder().addComponents(menu)], flags: EF });
  }

  if (acao === 'ling') {
    const ling = i.values[0];
    return i.showModal(new ModalBuilder().setCustomId(`hs:criar:${ling}`).setTitle(`${LING[ling].nome} · novo bot`).addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('key').setLabel('Keyhost').setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('HOST-XXXXXX-XXXXXX-XXXXXX').setMaxLength(40)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('nome').setLabel('Nome do bot').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('main').setLabel('Arquivo principal').setStyle(TextInputStyle.Short).setRequired(true).setValue(LING[ling].ex).setMaxLength(80)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('env').setLabel('Variáveis (uma por linha: NOME=valor)')
        .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4000).setPlaceholder('TOKEN=seu_token_aqui\nPREFIXO=!')),
    ));
  }

  if (acao === 'criar') {
    const ling = id;
    if (!LING[ling]) return;
    if (!d.hostCfg.ativo) return i.reply({ content: '⛔ A criação de novos hosts está fechada no momento.', flags: EF });
    if (meus(i.user.id).length >= MAX_POR_PESSOA) return i.reply({ content: `📦 Você já tem **${MAX_POR_PESSOA} bots**.`, flags: EF });
    const main = i.fields.getTextInputValue('main').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!main || main.includes('..')) return i.reply({ content: 'Arquivo principal inválido.', flags: EF });
    const { env, erros } = lerEnv(i.fields.getTextInputValue('env'));
    if (erros.length) return i.reply({ content: `Essas linhas das variáveis estão erradas (use \`NOME=valor\`): ${erros.map((e) => `\`${e}\``).join(', ')}`, flags: EF });
    const kk = usarKey(i.fields.getTextInputValue('key'));
    if (!kk.ok) return i.reply({ content: kk.msg, flags: EF });
    if (!agente) return i.reply({ content: erroAgente(new Error('OFFLINE')), flags: EF });
    await i.deferReply({ flags: EF });
    const h = { id: novoId(), dono: i.user.id, donoNome: i.user.username, nome: i.fields.getTextInputValue('nome').trim(), ling, main,
      envNomes: Object.keys(env), criado: Date.now(), expira: Date.now() + kk.k.dias * 86400000, ligado: false, temArquivo: false, desativado: false };
    try { await pedir('criar', { id: h.id, ling, main, env }); } catch (e) { return i.editReply(erroAgente(e)); }
    kk.k.usados++; d.hosts[h.id] = h; store.salvar();
    return i.editReply({ ...telaHost(h, `✅ **Bot criado!** Plano de **${kk.k.dias} dias**.\n\n**3/3 · Agora envie os arquivos:** use \`/host arquivo bot:${h.nome}\` e anexe um **.zip** com o projeto (ou só o \`${main}\`).`
      + (ling === 'py' ? '\n-# Se tiver `requirements.txt` no zip, eu instalo as bibliotecas sozinho.' : ling === 'js' ? '\n-# Se tiver `package.json` no zip, eu rodo o `npm install` sozinho.' : '\n-# Mande o .jar já compilado (com as dependências dentro).')) });
  }

  if (acao === 'meus') {
    const hs = meus(i.user.id);
    if (!hs.length) return i.reply({ content: 'Você ainda não tem bots hospedados. Clique em **🚀 Colocar bot online**.', flags: EF });
    const menu = new StringSelectMenuBuilder().setCustomId('hs:abrir').setPlaceholder('Escolha um bot')
      .addOptions(hs.map((h) => ({ label: h.nome, value: h.id, emoji: LING[h.ling].emoji, description: estadoDe(h).replace(/^\S+\s/, '').slice(0, 100) })));
    return i.reply({ content: `📦 **Seus bots** (${hs.length}/${MAX_POR_PESSOA})`, components: [new ActionRowBuilder().addComponents(menu)], flags: EF });
  }

  const hid = acao === 'abrir' ? i.values[0] : id;
  const h = d.hosts[hid];
  if (!h) return i.reply({ content: 'Esse bot não existe mais.', flags: EF });
  if (h.dono !== i.user.id) return i.reply({ content: '🔒 Esse bot não é seu.', flags: EF });

  if (acao === 'abrir') return i.reply({ ...telaHost(h), flags: EF });
  if (acao === 'atualizar') {
    await pedir('estado', { id: h.id }).then((v) => { vivo[h.id] = { ...(vivo[h.id] || {}), ...v }; }).catch(() => {});
    return i.update(telaHost(h));
  }

  if (['ligar', 'parar', 'reiniciar'].includes(acao)) {
    if (h.desativado) return i.reply({ content: '⛔ Esse host foi desativado pelo dono da BOTS STORE.', flags: EF });
    if (h.expira <= Date.now()) return i.reply({ content: '⌛ Plano vencido. Use **Renovar**.', flags: EF });
    await i.deferUpdate();
    try {
      const op = acao === 'ligar' ? 'iniciar' : acao;
      const v = await pedir(op, { id: h.id, ling: h.ling, main: h.main }, 30000);
      if (v) vivo[h.id] = { ...(vivo[h.id] || {}), ...v };
      h.ligado = acao !== 'parar'; store.salvar();
      const msg = { ligar: '▶️ Ligando…', parar: '⏹️ Desligado.', reiniciar: '🔄 Reiniciando…' }[acao];
      return i.editReply(telaHost(h, msg));
    } catch (e) { return i.editReply(telaHost(h, erroAgente(e))); }
  }

  if (acao === 'logs') {
    await i.deferReply({ flags: EF });
    try {
      const { linhas } = await pedir('logs', { id: h.id });
      const txt = (linhas || []).join('\n').slice(-1850) || '(sem nada ainda)';
      return i.editReply(`📜 **Logs de ${h.nome}** (últimas linhas)\n\`\`\`ansi\n${txt.replace(/```/g, 'ˋˋˋ')}\n\`\`\``);
    } catch (e) { return i.editReply(erroAgente(e)); }
  }

  if (acao === 'env') return i.showModal(modalEnv(`hs:envM:${h.id}`, `Variáveis · ${h.nome}`.slice(0, 45)));
  if (acao === 'envM') {
    const { env, erros } = lerEnv(i.fields.getTextInputValue('env'));
    if (erros.length) return i.reply({ content: `Linhas erradas: ${erros.map((e) => `\`${e}\``).join(', ')}`, flags: EF });
    await i.deferReply({ flags: EF });
    try {
      await pedir('env', { id: h.id, env, reiniciar: deveRodar(h) });
      h.envNomes = Object.keys(env); store.salvar();
      return i.editReply(`🔐 Variáveis trocadas (${h.envNomes.length}).${deveRodar(h) ? ' O bot foi reiniciado.' : ''}\n-# As anteriores foram apagadas.`);
    } catch (e) { return i.editReply(erroAgente(e)); }
  }

  if (acao === 'renovar') {
    return i.showModal(new ModalBuilder().setCustomId(`hs:renovarM:${h.id}`).setTitle('Renovar plano').addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('key').setLabel('Keyhost').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40))));
  }
  if (acao === 'renovarM') {
    const kk = usarKey(i.fields.getTextInputValue('key'));
    if (!kk.ok) return i.reply({ content: kk.msg, flags: EF });
    kk.k.usados++;
    h.expira = Math.max(h.expira, Date.now()) + kk.k.dias * 86400000; h.avisouVenc = false; store.salvar();
    return i.reply({ content: `✅ Plano renovado! Agora vence ${dataBR(h.expira)}.`, flags: EF });
  }

  if (acao === 'excluir') {
    return i.reply({ content: `🗑️ Excluir **${h.nome}** de vez? Os arquivos e as variáveis são apagados e a keyhost **não** volta.`, flags: EF,
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`hs:excluirOk:${h.id}`).setLabel('Sim, excluir').setStyle(ButtonStyle.Danger))] });
  }
  if (acao === 'excluirOk') {
    await i.deferUpdate();
    try { await pedir('excluir', { id: h.id }); } catch (e) { if (e.message !== 'OFFLINE') return i.editReply({ content: erroAgente(e), components: [] }); }
    delete d.hosts[h.id]; delete vivo[h.id]; store.salvar();
    return i.editReply({ content: `🗑️ **${h.nome}** foi excluído.`, components: [] });
  }
}

module.exports = { COMANDOS, NOMES, comando, componente, autocompletar, ligarServidor, sincronizar, _teste: { lerEnv, D, vivo, estado: () => agente } };
