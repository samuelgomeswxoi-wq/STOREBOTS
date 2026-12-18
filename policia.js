// /montarpf — monta o servidor da POLÍCIA FEDERAL (bot 13 por padrão, veja BOTS_POLICIA):
// cargos na ordem certa, categorias, canais e todas as permissões.
// Pode rodar de novo quantas vezes quiser: só cria o que falta e corrige as permissões.

const {
  PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
} = require('discord.js');
const store = require('./store');

const EF = MessageFlags.Ephemeral;

// ---------------- permissões ----------------
const BASE = [
  P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AddReactions, P.AttachFiles, P.EmbedLinks,
  P.UseExternalEmojis, P.UseExternalStickers, P.Connect, P.Speak, P.Stream, P.UseVAD,
  P.UseApplicationCommands, P.ChangeNickname, P.CreatePublicThreads, P.SendMessagesInThreads,
];
const LIDER = [P.ManageMessages, P.MuteMembers, P.MoveMembers, P.DeafenMembers, P.PrioritySpeaker];
const COMANDO_PERMS = [...LIDER, P.ModerateMembers, P.ManageNicknames, P.ManageThreads, P.KickMembers, P.MentionEveryone, P.ViewAuditLog];
const DIRECAO = [...COMANDO_PERMS, P.BanMembers, P.ManageRoles, P.ManageChannels, P.ManageEvents];
const TOPO = [...DIRECAO, P.ManageGuild, P.ManageWebhooks, P.ManageGuildExpressions];

// ---------------- cargos (de cima pra baixo) ----------------
// grupo: quem é o cargo nas regras de acesso dos canais
//   'comando'  = comando geral da PF (vê e manda em tudo)
//   'pf'       = efetivo da Polícia Federal
//   unidade    = 'acadepol' | 'cot' | 'caop' | 'gtm' | 'pfi' (lider: true = Resp/Comando/Sub)
const SEP = (k) => ({ k, nome: '===============', cor: 0x2b2d31, hoist: false, perms: [], sep: true });
const CARGOS = [
  { k: 'prefeitura', nome: '🌟 Prefeitura', cor: 0xf5c542, hoist: true, perms: [...BASE, ...TOPO], comando: true },
  { k: 'diretorgeral', nome: '👨‍✈️ Diretor Geral', cor: 0x0b2a6f, hoist: true, perms: [...BASE, ...TOPO], comando: true },
  { k: 'diretor', nome: '👨‍✈️ Diretor', cor: 0x123b8f, hoist: true, perms: [...BASE, ...DIRECAO], comando: true },
  { k: 'delegadogeral', nome: '👮 Delegado-Geral', cor: 0x1d4ed8, hoist: true, perms: [...BASE, ...DIRECAO], comando: true },
  { k: 'delegado', nome: '👮 Delegado', cor: 0x2563eb, hoist: true, perms: [...BASE, ...COMANDO_PERMS], comando: true },
  SEP('sep1'),
  { k: 'superintendente', nome: '👮 Superintendente Regional', cor: 0x3b82f6, hoist: true, perms: [...BASE, ...LIDER], pf: true, lideranca: true },
  { k: 'perito', nome: '👮 Perito-Criminal', cor: 0x60a5fa, hoist: true, perms: BASE, pf: true },
  { k: 'escrivao', nome: '👮 Escrivão', cor: 0x60a5fa, hoist: true, perms: BASE, pf: true },
  { k: 'agente1', nome: '👮 Agente I', cor: 0x93c5fd, hoist: true, perms: BASE, pf: true },
  { k: 'agente2', nome: '👮 Agente II', cor: 0x93c5fd, hoist: true, perms: BASE, pf: true },
  { k: 'agente3', nome: '👮 Agente III', cor: 0x93c5fd, hoist: true, perms: BASE, pf: true },
  { k: 'estagiario', nome: '👮 Estagiario', cor: 0xbfdbfe, hoist: true, perms: BASE, pf: true },
  SEP('sep2'),
  { k: 'acad_resp', nome: '👨‍🏫 RESP. Acadepol', cor: 0x16a34a, hoist: true, perms: [...BASE, ...LIDER], un: 'acadepol', lider: true },
  { k: 'acad_cmd', nome: '👨‍🏫 Comando Acadepol', cor: 0x22c55e, hoist: true, perms: [...BASE, ...LIDER], un: 'acadepol', lider: true },
  { k: 'acad_sub', nome: '👨‍🏫 Sub-Comando Acadepol', cor: 0x4ade80, hoist: true, perms: [...BASE, ...LIDER], un: 'acadepol', lider: true },
  { k: 'acad_sup', nome: '👨‍🏫 Supervisor Acadepol', cor: 0x86efac, hoist: true, perms: BASE, un: 'acadepol', instrutor: true },
  { k: 'acad_inst', nome: '👨‍🏫 Instrutor Acadepol', cor: 0x86efac, hoist: true, perms: BASE, un: 'acadepol', instrutor: true },
  { k: 'acad_est', nome: '👨‍🏫 Estagiario Acadepol', cor: 0xbbf7d0, hoist: false, perms: BASE, un: 'acadepol' },
  SEP('sep3'),
  { k: 'cot_resp', nome: '💀 Resp. C.O.T.', cor: 0x111111, hoist: true, perms: [...BASE, ...LIDER], un: 'cot', lider: true },
  { k: 'cot_cmd', nome: '💀 Comando C.O.T', cor: 0x1f1f1f, hoist: true, perms: [...BASE, ...LIDER], un: 'cot', lider: true },
  { k: 'cot_sub', nome: '💀 Sub-Comando C.O.T.', cor: 0x2e2e2e, hoist: false, perms: [...BASE, ...LIDER], un: 'cot', lider: true },
  { k: 'cot', nome: '💀 C.O.T.', cor: 0x404040, hoist: false, perms: BASE, un: 'cot' },
  SEP('sep4'),
  { k: 'caop_resp', nome: '🚁 Resp. C.A.O.P.', cor: 0x0e7490, hoist: true, perms: [...BASE, ...LIDER], un: 'caop', lider: true },
  { k: 'caop_cmd', nome: '🚁 Comando C.A.O.P.', cor: 0x0891b2, hoist: true, perms: [...BASE, ...LIDER], un: 'caop', lider: true },
  { k: 'caop_sub', nome: '🚁 Sub-Comando C.A.O.P.', cor: 0x06b6d4, hoist: true, perms: [...BASE, ...LIDER], un: 'caop', lider: true },
  { k: 'caop_inst', nome: '🚁 Instrutor C.A.O.P.', cor: 0x22d3ee, hoist: true, perms: BASE, un: 'caop', instrutor: true },
  { k: 'caop', nome: '🚁 C.A.O.P.', cor: 0x67e8f9, hoist: false, perms: BASE, un: 'caop' },
  SEP('sep5'),
  { k: 'gtm_resp', nome: '⚡ Resp. G.T.M.', cor: 0xca8a04, hoist: true, perms: [...BASE, ...LIDER], un: 'gtm', lider: true },
  { k: 'gtm_cmd', nome: '⚡ Comando G.T.M.', cor: 0xeab308, hoist: true, perms: [...BASE, ...LIDER], un: 'gtm', lider: true },
  { k: 'gtm_sub', nome: '⚡ Sub-Comando G.T.M.', cor: 0xfacc15, hoist: true, perms: [...BASE, ...LIDER], un: 'gtm', lider: true },
  { k: 'gtm_inst', nome: '⚡ Instrutor G.T.M.', cor: 0xfde047, hoist: false, perms: BASE, un: 'gtm', instrutor: true },
  { k: 'gtm', nome: '⚡ G.T.M.', cor: 0xfef08a, hoist: false, perms: BASE, un: 'gtm' },
  { k: 'gtm_est', nome: '⚡ Estagíario G.T.M.', cor: 0xfef9c3, hoist: false, perms: BASE, un: 'gtm' },
  SEP('sep6'),
  { k: 'pfi_resp', nome: '🕵️ Resp. P.F.I.', cor: 0x7c3aed, hoist: true, perms: [...BASE, ...LIDER], un: 'pfi', lider: true },
  { k: 'pfi_cmd', nome: '🕵️ Comando P.F.I.', cor: 0x8b5cf6, hoist: true, perms: [...BASE, ...LIDER], un: 'pfi', lider: true },
  { k: 'pfi_sub', nome: '🕵️ Sub-Comando P.F.I.', cor: 0xa78bfa, hoist: true, perms: [...BASE, ...LIDER], un: 'pfi', lider: true },
  { k: 'pfi', nome: '🕵️ P.F.I.', cor: 0xc4b5fd, hoist: true, perms: BASE, un: 'pfi' },
  { k: 'pfi_est', nome: '🕵️ Estagiario P.F.I.', cor: 0xddd6fe, hoist: false, perms: BASE, un: 'pfi' },
  SEP('sep7'),
  // cargo de todo policial: libera a área da polícia. Dê junto com a patente.
  { k: 'pd', nome: '👮 Departamento da PF 👮', cor: 0x1e40af, hoist: true, perms: BASE, pd: true, renomear: true },
  // quem fez o registro e está aguardando (ou foi recusado): vê só a primeira categoria, igual a quem não tem cargo
  { k: 'membro', nome: '👤 Membro', cor: 0x94a3b8, hoist: true, perms: BASE },
  // tags de curso e de tático (só marcação, sem permissão extra)
  { k: 'c_modulacao', nome: '📘 Curso De Modulação', cor: 0x38bdf8, hoist: false, perms: [] },
  { k: 'c_conduta', nome: '📘 Curso De Conduta', cor: 0x38bdf8, hoist: false, perms: [] },
  { k: 'c_abordagem', nome: '📘 Curso De Abordagem', cor: 0x38bdf8, hoist: false, perms: [] },
  { k: 'c_apresentacao', nome: '📘 Curso De Apresentação', cor: 0x38bdf8, hoist: false, perms: [] },
  { k: 'c_prisao', nome: '📘 Curso De Prisão', cor: 0x38bdf8, hoist: false, perms: [] },
  { k: 't_niobio', nome: 'Tatico-Niobio🧪', cor: 0x94a3b8, hoist: false, perms: [] },
  { k: 't_galinheiro', nome: 'Tatico-Galinheiro🐔', cor: 0x94a3b8, hoist: false, perms: [] },
  { k: 't_paleto', nome: 'Tatico-Paleto💶', cor: 0x94a3b8, hoist: false, perms: [] },
  { k: 't_bc', nome: 'Tatico-BC💵', cor: 0x94a3b8, hoist: false, perms: [] },
  { k: 't_acougue', nome: 'Tatico-Açougue🥩', cor: 0x94a3b8, hoist: false, perms: [] },
];

const quem = {
  comando: CARGOS.filter((c) => c.comando).map((c) => c.k),
  pf: CARGOS.filter((c) => c.comando || c.pf || c.pd || c.un).map((c) => c.k),
  lideranca: CARGOS.filter((c) => c.comando || c.lideranca).map((c) => c.k),
  un: (u) => CARGOS.filter((c) => c.un === u).map((c) => c.k),
  unLider: (u) => CARGOS.filter((c) => c.un === u && c.lider).map((c) => c.k),
  unInstrutor: (u) => CARGOS.filter((c) => c.un === u && (c.lider || c.instrutor)).map((c) => c.k),
};

// ---------------- canais ----------------
// acesso: quem VÊ (ver) e quem ESCREVE/FALA (falar). '@everyone' = todo mundo do servidor.
const ESTRUTURA = [
  {
    categoria: null, // canais soltos no topo (os do modo Comunidade)
    canais: [
      { nome: 'rules', ver: ['@everyone'], falar: 'comando' },
      { nome: 'moderator-only', ver: 'comando', falar: 'comando' },
    ],
  },
  {
    categoria: '🔔・Bem Vindos',
    ver: ['@everyone'], falar: 'comando',
    canais: [
      { nome: '「🔔」bem-vindos', painel: 'boasvindas' },
      { nome: '「❗」registro', painel: 'registro' },
      { nome: '「🎫」atendimento', painel: 'ticket' },
    ],
  },
  {
    categoria: '❕・Principal',
    ver: 'pf', falar: 'comando',
    canais: [
      { nome: '「📢」comunicados' },
      { nome: '「❗」punições' },
      { nome: '「📌」material-de-estudo', falar: ['comando', ...quem.un('acadepol')] },
      { nome: '「🔊」reunião', voz: true, falar: 'pf' },
    ],
  },
  {
    categoria: '❕・Administrativo',
    ver: 'pf', falar: 'comando',
    canais: [
      { nome: '「🚨」código' },
      { nome: '「📚」manual-de-conduta' },
      { nome: '「📝」código-penal' },
      { nome: '「👔」fardamento-masculino' },
      { nome: '「👩‍🦰」fardamento-feminino' },
      { nome: '「⬆️」promoções' },
      { nome: '「⬇️」rebaixamentos' },
      { nome: '「✉️」exonerações' },
    ],
  },
  {
    categoria: '👮・Departamento Policial',
    ver: 'pf', falar: 'pf',
    canais: [
      { nome: '「💬」chat-comando', ver: 'lideranca', falar: 'lideranca' },
      { nome: '「💬」chat-policia' },
      { nome: '「🎬」mídia' },
      { nome: '「📘」solicitar-curso', falar: 'comando', painel: 'curso' },
      { nome: '「🔊」rádio 1', voz: true },
      { nome: '「🔊」rádio 2', voz: true },
      { nome: '「🔊」rádio 3', voz: true },
      { nome: 'radio-comando', voz: true, ver: 'lideranca', falar: 'lideranca' },
    ],
  },
  {
    categoria: '💀・C.O.T.',
    ver: ['comando', ...quem.un('cot')], falar: ['comando', ...quem.un('cot')],
    canais: [
      { nome: '「💀」chat-cot' },
      { nome: '「💀」avisos-cot', falar: ['comando', ...quem.unLider('cot')] },
      { nome: '「💀」hierarquia-cot', falar: ['comando', ...quem.unLider('cot')] },
    ],
  },
  {
    categoria: '🚁・ C.A.O.P.',
    ver: ['comando', ...quem.un('caop')], falar: ['comando', ...quem.un('caop')],
    canais: [
      { nome: '「🚁」chat-caop' },
      { nome: '「🚁」avisos-caop', falar: ['comando', ...quem.unLider('caop')] },
    ],
  },
  {
    categoria: '⚡・ G.T.M.',
    ver: ['comando', ...quem.un('gtm')], falar: ['comando', ...quem.un('gtm')],
    canais: [
      { nome: '「⚡」hierarquia', falar: ['comando', ...quem.unLider('gtm')] },
      { nome: '「⚡」avisos-gtm', falar: ['comando', ...quem.unLider('gtm')] },
      { nome: '「⚡」chat-gtm' },
      { nome: '「⚡」fardamento-gtm', falar: ['comando', ...quem.unLider('gtm')] },
      { nome: '「⚡」registro-curso', falar: ['comando', ...quem.unInstrutor('gtm')] },
    ],
  },
  {
    categoria: '🕵️・ P.F.I.',
    ver: ['comando', ...quem.un('pfi')], falar: ['comando', ...quem.un('pfi')],
    canais: [
      { nome: '「🕵️」chat-pfi' },
      { nome: '「🕵️」avisos-pfi', falar: ['comando', ...quem.unLider('pfi')] },
    ],
  },
  {
    categoria: '🎫・Tickets',
    ver: 'comando', falar: 'comando', tickets: true,
    canais: [
      { nome: '「📁」logs-tickets', logTickets: true },
    ],
  },
  {
    categoria: '👨‍🏫 ・ Acadepol',
    ver: ['comando', ...quem.un('acadepol')], falar: ['comando', ...quem.un('acadepol')],
    canais: [
      { nome: '「👨‍🏫」chat-acadepol' },
      { nome: '「👨‍🏫」aviso-acadepol', falar: ['comando', ...quem.unLider('acadepol')] },
      { nome: '🧩・ᴀᴘʀᴏᴠᴀʀ-ᴛᴀɢ', falar: ['comando', ...quem.unInstrutor('acadepol')] },
      { nome: '「👨‍🏫」registro-cursos', falar: ['comando', ...quem.unInstrutor('acadepol')] },
    ],
  },
];

const LER = [P.ViewChannel, P.ReadMessageHistory];
const ESCREVER = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.AddReactions, P.AttachFiles, P.EmbedLinks];
const FALAR_VOZ = [P.Connect, P.Speak, P.Stream, P.UseVAD];
const TODO_ESCREVER = [...ESCREVER, ...FALAR_VOZ];
const BOT_PERMS = [P.ViewChannel, P.ReadMessageHistory, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ManageChannels, P.ManageRoles, P.Connect];

const lista = (v) => (Array.isArray(v) ? v.flatMap(lista) : quem[v] && typeof quem[v] !== 'function' ? quem[v] : [v]);

function overwrites(guild, ids, ver, falar, voz, botId) {
  const m = new Map();
  const add = (id, allow = [], deny = [], type = 0) => {
    if (!id) return;
    const y = m.get(id) || { id, type, allow: [], deny: [] };
    y.allow.push(...allow); y.deny.push(...deny); m.set(id, y);
  };
  const everyone = guild.roles.everyone.id;
  const verL = lista(ver), falarL = lista(falar);
  const idDe = (k) => (k === '@everyone' ? everyone : ids[k]);
  // quem não está na lista de "ver" não vê; quem vê mas não está em "falar" só lê/ouve
  if (!verL.includes('@everyone')) add(everyone, [], [P.ViewChannel, P.Connect]);
  else add(everyone, [...LER, ...(voz ? [P.Connect] : [])], falarL.includes('@everyone') ? [] : TODO_ESCREVER);
  for (const k of verL) if (k !== '@everyone') add(idDe(k), [...LER, ...(voz ? [P.Connect] : [])], falarL.includes(k) ? [] : TODO_ESCREVER);
  for (const k of falarL) add(idDe(k), [...LER, ...(voz ? FALAR_VOZ : ESCREVER)]);
  // o comando geral sempre vê e fala em tudo
  for (const k of quem.comando) add(ids[k], [...LER, ...TODO_ESCREVER]);
  add(botId, BOT_PERMS, [], 1);
  // não deixa a mesma permissão em allow e deny ao mesmo tempo (allow ganha)
  for (const y of m.values()) { const a = new Set(y.allow); y.allow = [...a]; y.deny = [...new Set(y.deny)].filter((p) => !a.has(p)); }
  return [...m.values()];
}

// ---------------- montar ----------------
const salvo = (gid) => {
  const s = ((store.data.pf ||= {})[gid] ||= { cargos: {}, canais: {} });
  s.paineisCanal ||= {}; s.cfg ||= {}; s.pend ||= { rg: {}, cr: {} }; s.tickets ||= {}; s.ticketN ||= 0;
  return s;
};
const mesmoNome = (a, b) => String(a).toLowerCase().replace(/\s+/g, '-') === String(b).toLowerCase().replace(/\s+/g, '-');

async function montar(guild, me, progresso = () => {}) {
  const rel = { cargosCriados: 0, cargosAtualizados: 0, canaisCriados: 0, canaisAtualizados: 0, avisos: [] };
  if (!me.permissions.has(P.Administrator)) {
    throw new Error(`O cargo do bot precisa ter **Administrador** e ficar no **topo** da lista de cargos.\nConfigurações do servidor → Cargos → **${me.roles.highest.name}** → ligue Administrador e arraste pro topo. Depois use /montarpf de novo.`);
  }
  const s = salvo(guild.id);
  const topo = me.roles.highest.position;
  await guild.roles.fetch().catch(() => {});

  // ---- cargos ----
  progresso('👮 Criando e ajustando os cargos…');
  const ids = {};
  const usados = new Set();
  let posAlvo = topo - 1;
  for (const def of CARGOS) {
    let role = s.cargos[def.k] && guild.roles.cache.get(s.cargos[def.k]);
    if (!role) role = guild.roles.cache.find((r) => !r.managed && !usados.has(r.id) && (r.name === def.nome || (def.k === 'pd' && r.name === '👮 Police Department 👮')) && r.position < topo);
    try {
      if (!role) {
        role = await guild.roles.create({ name: def.nome, color: def.cor, hoist: def.hoist, permissions: def.perms, mentionable: !def.sep, reason: 'PF /montarpf' });
        rel.cargosCriados++;
      } else if (role.position >= topo) {
        rel.avisos.push(`Não mexi em **${role.name}**: está acima do cargo do bot.`);
      } else {
        await role.edit({ permissions: def.perms, hoist: def.hoist, ...(def.renomear && role.name !== def.nome ? { name: def.nome } : {}), reason: 'PF /montarpf' });
        rel.cargosAtualizados++;
      }
    } catch (e) { rel.avisos.push(`Cargo ${def.nome}: ${e.message}`); }
    if (role) { ids[def.k] = role.id; s.cargos[def.k] = role.id; usados.add(role.id); }
  }
  // ordem: de cima pra baixo, logo abaixo do cargo do bot
  try {
    const ordem = CARGOS.map((c) => ids[c.k]).filter(Boolean).map((id) => guild.roles.cache.get(id)).filter((r) => r && r.position < topo);
    await guild.roles.setPositions(ordem.map((r, i) => ({ role: r.id, position: Math.max(1, topo - 1 - i) })));
  } catch (e) { rel.avisos.push(`Ordem dos cargos: ${e.message}`); }
  store.salvar();

  // ---- @everyone seguro ----
  // se o @everyone tiver Administrador (ou permissões de gerência), quem não tem cargo vê e mexe em tudo
  const PERIGO = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.KickMembers, P.BanMembers, P.ManageMessages, P.MentionEveryone, P.ModerateMembers, P.ManageWebhooks, P.ViewAuditLog, P.ManageNicknames, P.ManageThreads, P.ManageEvents, P.ManageGuildExpressions];
  const ev = guild.roles.everyone;
  if (PERIGO.some((p) => ev.permissions.has(p, false))) {
    const tinhaAdm = ev.permissions.has(P.Administrator, false);
    try {
      await ev.setPermissions(ev.permissions.remove(PERIGO), 'PF /montarpf: @everyone sem poderes de staff');
      rel.avisos.unshift(tinhaAdm ? '🚨 O **@everyone tinha Administrador** (por isso quem não tem cargo via tudo). **Removi.**' : 'O @everyone tinha permissões de staff. Removi.');
    } catch (e) { rel.avisos.unshift(`🚨 O @everyone tem Administrador/permissões de staff e não consegui tirar: ${e.message}`); }
  }
  const comAdm = guild.roles.cache.filter((r) => r.id !== ev.id && !r.managed && r.permissions.has(P.Administrator));
  if (comAdm.size) rel.avisos.push(`Cargos com **Administrador** (veem TODOS os canais): ${comAdm.map((r) => r.name).slice(0, 8).join(', ')}. Se algum deles é dado pra todo mundo, tire o Administrador dele.`);

  // ---- canais ----
  progresso('📂 Criando categorias, canais e permissões…');
  await guild.channels.fetch().catch(() => {});
  const ocupados = new Set();
  const acharCanal = (k, nome, tipos, parentId) =>
    (s.canais[k] && guild.channels.cache.get(s.canais[k])) ||
    guild.channels.cache.find((c) => tipos.includes(c.type) && !ocupados.has(c.id) && mesmoNome(c.name, nome) && (parentId === undefined || c.parentId === parentId || !c.parentId)) ||
    null;

  const catIds = [];
  for (const cat of ESTRUTURA) {
    let categoria = null;
    if (cat.categoria) {
      const k = 'cat:' + cat.categoria;
      categoria = acharCanal(k, cat.categoria, [ChannelType.GuildCategory]);
      const ov = overwrites(guild, ids, cat.ver, cat.falar, false, me.id);
      try {
        if (!categoria) { categoria = await guild.channels.create({ name: cat.categoria, type: ChannelType.GuildCategory, permissionOverwrites: ov, reason: 'PF /montarpf' }); rel.canaisCriados++; }
        else { await categoria.permissionOverwrites.set(ov, 'PF /montarpf'); rel.canaisAtualizados++; }
        s.canais[k] = categoria.id; ocupados.add(categoria.id); catIds.push(categoria.id);
        if (cat.tickets) s.catTickets = categoria.id;
      } catch (e) { rel.avisos.push(`Categoria ${cat.categoria}: ${e.message}`); continue; }
    }
    for (const ch of cat.canais) {
      const tipo = ch.voz ? ChannelType.GuildVoice : ChannelType.GuildText;
      const k = `ch:${cat.categoria || '-'}:${ch.nome}`;
      let canal = acharCanal(k, ch.nome, [tipo], categoria ? categoria.id : undefined);
      const ov = overwrites(guild, ids, ch.ver || cat.ver, ch.falar || cat.falar, !!ch.voz, me.id);
      const extra = !ch.voz && ch.lento ? { rateLimitPerUser: ch.lento } : {};
      try {
        if (!canal) {
          canal = await guild.channels.create({ name: ch.nome, type: tipo, parent: categoria?.id, permissionOverwrites: ov, reason: 'PF /montarpf', ...extra });
          rel.canaisCriados++;
        } else {
          await canal.edit({ ...(categoria ? { parent: categoria.id } : {}), permissionOverwrites: ov, reason: 'PF /montarpf', ...extra });
          rel.canaisAtualizados++;
        }
        s.canais[k] = canal.id; ocupados.add(canal.id);
        if (ch.painel) s.paineisCanal[ch.painel] = canal.id;
        if (ch.logTickets) s.logTickets = canal.id;
      } catch (e) { rel.avisos.push(`Canal ${ch.nome}: ${e.message}`); }
    }
  }
  try { await guild.channels.setPositions(catIds.map((id, i) => ({ channel: id, position: 10 + i }))); } catch {}
  // canais que já existiam nas categorias da PF (e não estão na lista) ficam com as permissões da categoria
  let sincronizados = 0;
  for (const c of guild.channels.cache.values()) {
    if (!c.parentId || !catIds.includes(c.parentId) || ocupados.has(c.id) || c.parentId === s.catTickets) continue;
    try { await c.lockPermissions(); sincronizados++; } catch (e) { rel.avisos.push(`Canal ${c.name}: ${e.message}`); }
  }
  if (sincronizados) rel.avisos.push(`${sincronizados} canal(is) extra(s) nas categorias da PF agora seguem as permissões da categoria (veja se tem canal repetido pra apagar).`);
  configPadrao(guild.id);
  progresso('🧾 Enviando os painéis…');
  for (const tipo of ['boasvindas', 'registro', 'curso', 'ticket']) {
    const r = await garantirPainel(guild, tipo).catch((e) => ({ erro: e.message }));
    if (r?.enviado) rel.paineis = (rel.paineis || 0) + 1;
    if (r?.erro) rel.avisos.push(`Painel ${tipo}: ${r.erro}`);
  }
  progresso('👤 Dando o cargo Membro pra quem está sem cargo…');
  await darMembroATodos(guild, rel);
  store.salvar();
  return rel;
}

// ---------------- comandos ----------------
async function comandoMontar(i) {
  if (!i.memberPermissions?.has(P.Administrator)) return i.reply({ content: '🔒 Só administradores podem usar este comando.', flags: EF });
  await i.deferReply({ flags: EF });
  try {
    const r = await montar(i.guild, i.guild.members.me, (t) => i.editReply(t).catch(() => {}));
    const linhas = [
      '✅ **Polícia Federal montada!**',
      `👮 Cargos: **${r.cargosCriados}** criados, **${r.cargosAtualizados}** ajustados`,
      `📂 Canais e categorias: **${r.canaisCriados}** criados, **${r.canaisAtualizados}** ajustados`,
      `🧾 Painéis enviados: **${r.paineis || 0}** (os que já existiam ficaram)`,
      '',
      'Fluxo: entrou no servidor → **👤 Membro** → registro aprovado → **👮 Departamento da PF 👮** + patente. Unidades (C.O.T., C.A.O.P., G.T.M., P.F.I., Acadepol) veem só a própria categoria.',
    ];
    if (r.avisos.length) linhas.push('', '⚠️ **Avisos:**', ...r.avisos.slice(0, 10).map((a) => '• ' + a));
    await i.editReply(linhas.join('\n').slice(0, 1990));
  } catch (e) {
    await i.editReply('⚠️ ' + String(e.message || e).slice(0, 1800));
  }
}



// =====================================================================
//  SISTEMAS: painéis, registro com aprovação, cursos e postagens
// =====================================================================
const COR = { azul: 0x1d4ed8, dourado: 0xf5c542, verde: 0x22c55e, vermelho: 0xe11d48, preto: 0x111111, roxo: 0x7c3aed, cinza: 0x64748b };
const RODAPE = '👮 Polícia Federal • Departamento de Polícia RP';
const CURSOS = CARGOS.filter((c) => c.k.startsWith('c_')).map((c) => ({ k: c.k, nome: c.nome.replace(/^📘\s*/, '') }));
const ids = (gid) => salvo(gid).cargos;
const temAlgum = (m, lista) => !!m && (m.permissions?.has(P.Administrator) || lista.some((id) => m.roles?.cache?.has(id)));
const mencao = (lista) => lista.map((id) => `<@&${id}>`).join(' ');

// quem aprova / quem pode, com padrões sensatos (dá pra trocar com /pfconfig)
function configPadrao(gid) {
  const s = salvo(gid), c = s.cfg, I = s.cargos;
  const pega = (ks) => ks.map((k) => I[k]).filter(Boolean);
  const acadLid = CARGOS.filter((x) => x.un === 'acadepol' && (x.lider || x.instrutor)).map((x) => x.k);
  c.aprovaRegistro ||= pega([...quem.comando, 'superintendente', ...acadLid]);
  c.cargosRegistro ||= pega(['pd', 'estagiario']);
  c.podeCurso ||= pega(['pd']);
  c.aprovaCurso ||= pega([...quem.comando, ...acadLid]);
  c.canalAprovacao ||= s.canais['ch:👨‍🏫 ・ Acadepol:🧩・ᴀᴘʀᴏᴠᴀʀ-ᴛᴀɢ'] || null;
  c.canalCursos ||= s.canais['ch:👨‍🏫 ・ Acadepol:「👨‍🏫」registro-cursos'] || null;
  return c;
}

// ---------- painéis ----------
function painel(tipo, guild) {
  const marca = `PF•${tipo}`;
  if (tipo === 'boasvindas') {
    return {
      embeds: [new EmbedBuilder().setColor(COR.azul).setTitle(`👮 Bem-vindo(a) à ${guild.name}`)
        .setDescription(['Aqui é o **Departamento da Polícia Federal**.', '', '**1.** Leia as regras do servidor.', '**2.** Vá em **「❗」registro** e clique em **📝 Fazer registro**.', '**3.** Você já entrou como **👤 Membro**: agora é só aguardar a aprovação.', '**4.** Aprovado? Você entra no **👮 Departamento da PF 👮** com sua patente.', '', '> *Ordem · Disciplina · Honra*'].join('\n'))
        .setThumbnail(guild.iconURL({ size: 256 })).setFooter({ text: `${RODAPE} • ${marca}` })],
    };
  }
  if (tipo === 'registro') {
    return {
      embeds: [new EmbedBuilder().setColor(COR.dourado).setTitle('📋 Registro — Polícia Federal')
        .setDescription(['Quer fazer parte da corporação? Faça seu registro clicando no botão abaixo.', '', '**Você vai informar:**', '> 🪪 Nome no RP', '> 🔢 ID no jogo', '> 🎂 Idade', '> 🚓 Experiência como policial', '> 💬 Por que quer entrar', '', '⏳ Quando um superior **aprovar**, você sai de **👤 Membro** e entra no **👮 Departamento da PF 👮**, com a patente e o apelido automaticamente.'].join('\n'))
        .setFooter({ text: `${RODAPE} • ${marca}` })],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('pf:rg').setLabel('Fazer registro').setEmoji('📝').setStyle(ButtonStyle.Success))],
    };
  }
  if (tipo === 'curso') {
    const pode = configPadrao(guild.id).podeCurso;
    return {
      embeds: [new EmbedBuilder().setColor(COR.azul).setTitle('📘 Solicitar curso — Acadepol')
        .setDescription(['Escolha abaixo o curso que você quer fazer. A **Acadepol** recebe seu pedido e um instrutor entra em contato.', '', ...CURSOS.map((c) => `> 📘 **${c.nome}**`), '', `🔒 Quem pode solicitar: ${pode.length ? mencao(pode) : 'todos'}`, '✅ Ao ser aprovado no curso, você ganha a tag do curso automaticamente.'].join('\n'))
        .setFooter({ text: `${RODAPE} • ${marca}` })],
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pf:cs').setPlaceholder('📘 Escolha o curso…')
        .addOptions(CURSOS.map((c) => ({ label: c.nome, value: c.k, emoji: '📘' }))))],
    };
  }
  if (tipo === 'ticket') {
    return {
      embeds: [new EmbedBuilder().setColor(COR.azul).setTitle('🎫 Atendimento — Polícia Federal')
        .setDescription(['Precisa falar com a Polícia Federal? Escolha abaixo o **tipo de atendimento**.', '', ...Object.values(TIPOS).map((t) => `> ${t.emoji} **${t.nome}** — ${t.desc}`), '', '🔒 Seu ticket é **privado**: só você e a equipe responsável veem.', '⚠️ Abra ticket só com motivo. Denúncia falsa é punida.'].join('\n'))
        .setFooter({ text: `${RODAPE} • PF•ticket` })],
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pf:tk').setPlaceholder('🎫 Escolha o tipo de atendimento…')
        .addOptions(Object.entries(TIPOS).map(([k, t]) => ({ label: t.nome, value: k, emoji: t.emoji, description: t.desc.slice(0, 100) }))))],
    };
  }
  return null;
}

// manda o painel se ainda não tiver um do bot no canal (ou se forcar = true)
async function garantirPainel(guild, tipo, forcar = false) {
  const id = salvo(guild.id).paineisCanal[tipo];
  const canal = id && guild.channels.cache.get(id);
  if (!canal) return { erro: 'canal não encontrado (use /montarpf)' };
  const msgs = await canal.messages.fetch({ limit: 30 }).catch(() => null);
  const ja = msgs && [...msgs.values()].find((m) => m.author.id === guild.members.me.id && m.embeds[0]?.footer?.text?.includes(`PF•${tipo}`));
  if (ja && !forcar) return { enviado: false };
  if (ja && forcar) await ja.delete().catch(() => {});
  await canal.send(painel(tipo, guild));
  return { enviado: true };
}

// ---------- registro ----------
function modalRegistro() {
  const t = (id, label, estilo, ph, req = true, max = 100) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(estilo).setPlaceholder(ph).setRequired(req).setMaxLength(max));
  return new ModalBuilder().setCustomId('pf:rgm').setTitle('📋 Registro — Polícia Federal').addComponents(
    t('nome', 'Nome no RP', TextInputStyle.Short, 'Ex: Carlos Silva', true, 32),
    t('id', 'ID no jogo', TextInputStyle.Short, 'Ex: 1234', true, 20),
    t('idade', 'Idade', TextInputStyle.Short, 'Ex: 17', true, 3),
    t('exp', 'Já foi policial? Onde?', TextInputStyle.Paragraph, 'Conte sua experiência (ou escreva "não")', true, 400),
    t('motivo', 'Por que quer entrar na PF?', TextInputStyle.Paragraph, 'Fale um pouco sobre você', true, 400),
  );
}

async function enviarRegistro(i) {
  const s = salvo(i.guildId), c = configPadrao(i.guildId);
  const f = (k) => i.fields.getTextInputValue(k).trim();
  const canal = c.canalAprovacao && i.guild.channels.cache.get(c.canalAprovacao);
  if (!canal) return i.reply({ content: '⚠️ O canal de aprovação não está configurado. Avise um superior (use `/pfconfig`).', flags: EF });
  const e = new EmbedBuilder().setColor(COR.dourado).setTitle('📋 Novo registro aguardando aprovação')
    .setThumbnail(i.user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: '👤 Membro', value: `<@${i.user.id}>`, inline: true },
      { name: '🪪 Nome no RP', value: f('nome'), inline: true },
      { name: '🔢 ID', value: f('id'), inline: true },
      { name: '🎂 Idade', value: f('idade'), inline: true },
      { name: '🚓 Experiência', value: f('exp').slice(0, 1000) },
      { name: '💬 Motivo', value: f('motivo').slice(0, 1000) },
      { name: '📌 Status', value: '⏳ Aguardando aprovação' },
    ).setFooter({ text: `${RODAPE} • reg:${i.user.id}` }).setTimestamp();
  const botoes = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`pf:rgok:${i.user.id}`).setLabel('Aprovar').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`pf:rgno:${i.user.id}`).setLabel('Reprovar').setEmoji('❌').setStyle(ButtonStyle.Danger),
  );
  const msg = await canal.send({ content: c.aprovaRegistro.length ? `🔔 ${mencao(c.aprovaRegistro)}` : null, embeds: [e], components: [botoes], allowedMentions: { roles: c.aprovaRegistro } });
  s.pend.rg[i.user.id] = msg.id; store.salvar();
  if (s.cargos.membro) await i.member.roles.add(s.cargos.membro, 'Fez o registro da PF').catch(() => {});
  return i.reply({ content: '✅ **Registro enviado!** Aguarde a aprovação.\nQuando um superior aprovar, você entra no **👮 Departamento da PF 👮** e recebe sua patente.', flags: EF });
}

async function decidirRegistro(i, ok, uid, motivo) {
  const s = salvo(i.guildId), c = configPadrao(i.guildId);
  const e = EmbedBuilder.from(i.message.embeds[0]);
  const campos = e.data.fields || [];
  const nome = campos.find((x) => x.name.includes('Nome'))?.value || '';
  const idJogo = campos.find((x) => x.name.includes('ID'))?.value || '';
  const membro = await i.guild.members.fetch(uid).catch(() => null);
  let extra = '';
  if (ok) {
    if (!membro) return i.editReply('⚠️ Esse membro não está mais no servidor.');
    const dar = c.cargosRegistro.filter((r) => i.guild.roles.cache.has(r));
    await membro.roles.add(dar, `Registro aprovado por ${i.user.tag}`);
    if (s.cargos.membro && membro.roles.cache.has(s.cargos.membro)) await membro.roles.remove(s.cargos.membro, 'Entrou no Departamento da PF').catch(() => {});
    await membro.setNickname(`${nome} | ${idJogo}`.slice(0, 32), 'Registro PF').catch(() => { extra = '\n⚠️ Não consegui trocar o apelido (cargo dele acima do bot ou é o dono).'; });
  }
  const status = ok ? `✅ **Aprovado** por <@${i.user.id}> <t:${Math.floor(Date.now() / 1000)}:R>` : `❌ **Reprovado** por <@${i.user.id}> <t:${Math.floor(Date.now() / 1000)}:R>${motivo ? `\n> ${motivo}` : ''}`;
  e.setColor(ok ? COR.verde : COR.vermelho).setTitle(ok ? '📋 Registro aprovado' : '📋 Registro reprovado')
    .setFields(campos.map((x) => (x.name.includes('Status') ? { ...x, value: status } : x)));
  await i.message.edit({ content: null, embeds: [e], components: [] });
  delete s.pend.rg[uid]; store.salvar();
  membro?.send(ok ? `✅ Seu registro em **${i.guild.name}** foi **aprovado**! Agora você faz parte do **👮 Departamento da PF 👮**.` : `❌ Seu registro em **${i.guild.name}** foi **reprovado**.${motivo ? `\nMotivo: ${motivo}` : ''}`).catch(() => {});
  return i.editReply((ok ? `✅ Registro de <@${uid}> aprovado. Cargos entregues.` : `❌ Registro de <@${uid}> reprovado.`) + extra);
}

// ---------- cursos ----------
async function pedirCurso(i, k, obs, horario) {
  const s = salvo(i.guildId), c = configPadrao(i.guildId);
  const curso = CURSOS.find((x) => x.k === k);
  const canal = c.canalCursos && i.guild.channels.cache.get(c.canalCursos);
  if (!canal) return i.reply({ content: '⚠️ O canal de cursos não está configurado. Avise um superior (use `/pfconfig`).', flags: EF });
  const e = new EmbedBuilder().setColor(COR.azul).setTitle(`📘 Pedido de curso — ${curso.nome}`)
    .setThumbnail(i.user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: '👤 Aluno', value: `<@${i.user.id}>`, inline: true },
      { name: '📘 Curso', value: curso.nome, inline: true },
      { name: '🕒 Disponibilidade', value: horario || '—' },
      { name: '💬 Observação', value: obs || '—' },
      { name: '🎓 Instrutor', value: 'Ninguém assumiu ainda' },
      { name: '📌 Status', value: '⏳ Aguardando instrutor' },
    ).setFooter({ text: `${RODAPE} • curso:${i.user.id}:${k}` }).setTimestamp();
  const botoes = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`pf:creu:${i.user.id}:${k}`).setLabel('Assumir').setEmoji('🙋').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`pf:crok:${i.user.id}:${k}`).setLabel('Aprovado no curso').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`pf:crno:${i.user.id}:${k}`).setLabel('Reprovado').setEmoji('❌').setStyle(ButtonStyle.Danger),
  );
  const msg = await canal.send({ content: c.aprovaCurso.length ? `🔔 ${mencao(c.aprovaCurso)}` : null, embeds: [e], components: [botoes], allowedMentions: { roles: c.aprovaCurso } });
  s.pend.cr[`${i.user.id}:${k}`] = msg.id; store.salvar();
  return i.reply({ content: `✅ Pedido do **${curso.nome}** enviado pra Acadepol! Um instrutor vai entrar em contato.`, flags: EF });
}

async function decidirCurso(i, acao, uid, k, motivo) {
  const s = salvo(i.guildId);
  const curso = CURSOS.find((x) => x.k === k);
  const e = EmbedBuilder.from(i.message.embeds[0]);
  const campos = e.data.fields || [];
  const set = (nome, valor) => campos.map((x) => (x.name.includes(nome) ? { ...x, value: valor } : x));
  const agora = `<t:${Math.floor(Date.now() / 1000)}:f>`;
  if (acao === 'eu') {
    e.setFields(set('Instrutor', `<@${i.user.id}>`)).setColor(COR.dourado);
    e.setFields((e.data.fields || []).map((x) => (x.name.includes('Status') ? { ...x, value: '🎓 Em andamento' } : x)));
    await i.message.edit({ embeds: [e] });
    i.guild.members.fetch(uid).then((m) => m.send(`🎓 <@${i.user.id}> assumiu seu pedido do **${curso.nome}** em **${i.guild.name}**. Fique de olho!`)).catch(() => {});
    return i.editReply(`🙋 Você assumiu o curso de <@${uid}>.`);
  }
  const ok = acao === 'ok';
  const membro = await i.guild.members.fetch(uid).catch(() => null);
  if (ok && membro) {
    const role = s.cargos[k];
    if (role) await membro.roles.add(role, `Aprovado no ${curso.nome} por ${i.user.tag}`);
  }
  let f = set('Status', ok ? `✅ **Aprovado** em ${agora}` : `❌ **Reprovado** em ${agora}${motivo ? `\n> ${motivo}` : ''}`);
  if (!campos.find((x) => x.name.includes('Instrutor'))?.value.includes('<@')) f = f.map((x) => (x.name.includes('Instrutor') ? { ...x, value: `<@${i.user.id}>` } : x));
  e.setFields(f).setColor(ok ? COR.verde : COR.vermelho).setTitle(`📘 ${ok ? 'Curso concluído' : 'Curso reprovado'} — ${curso.nome}`);
  await i.message.edit({ content: null, embeds: [e], components: [] });
  delete s.pend.cr[`${uid}:${k}`]; store.salvar();
  membro?.send(ok ? `🎓 Parabéns! Você foi **aprovado** no **${curso.nome}** em **${i.guild.name}** e ganhou a tag do curso.` : `📘 Você foi **reprovado** no **${curso.nome}** em **${i.guild.name}**.${motivo ? `\nMotivo: ${motivo}` : ''} Pode solicitar de novo depois.`).catch(() => {});
  return i.editReply(ok ? `✅ <@${uid}> aprovado no **${curso.nome}**. Tag entregue e registro salvo.` : `❌ <@${uid}> reprovado no **${curso.nome}**.`);
}

// ---------- postagens (códigos, manual, código penal...) ----------
const FORMATOS = [
  '**Como escrever bonito no texto:**',
  '`**negrito**` → **negrito**',
  '`*itálico*` → *itálico*',
  '`__sublinhado__` → __sublinhado__',
  '`~~riscado~~` → ~~riscado~~',
  '`||spoiler||` → ||spoiler||',
  '`` `código` `` → `código`',
  '`# Título` · `## Subtítulo` · `### Menor`',
  '`-# texto pequeno` → texto cinza pequeno',
  '`> citação` → barra do lado',
  '`- item` ou `1. item` → listas',
  '`[texto](https://link)` → link',
  '`<@&ID_DO_CARGO>` · `<#ID_DO_CANAL>` → menções',
  '`\\n` não precisa: aperte **Enter** pra pular linha.',
].join('\n');

const rascunhos = new Map(); // userId -> { canal, formato, cor, imagem }
function modalPost(id, titulo = '', texto = '', rodape = '', formato = 'embed') {
  const rows = [];
  if (formato === 'embed') rows.push(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('titulo').setLabel('Título (opcional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256).setValue(titulo)));
  rows.push(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('texto').setLabel('Texto (aceita **negrito**, # título…)').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000).setValue(texto)));
  if (formato === 'embed') rows.push(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('rodape').setLabel('Rodapé (opcional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200).setValue(rodape)));
  return new ModalBuilder().setCustomId(id).setTitle('📝 Mensagem da Polícia Federal').addComponents(...rows);
}
function montarPost(r, titulo, texto, rodape) {
  const files = r.imagem ? [new AttachmentBuilder(r.imagem.buf, { name: r.imagem.nome })] : [];
  if (r.formato === 'texto') {
    const partes = []; let t = texto;
    while (t.length > 2000) { let c = t.lastIndexOf('\n', 2000); if (c < 500) c = 2000; partes.push(t.slice(0, c)); t = t.slice(c); }
    partes.push(t);
    return partes.map((content, n) => ({ content, files: n === partes.length - 1 ? files : [], allowedMentions: { parse: [] } }));
  }
  const e = new EmbedBuilder().setColor(COR[r.cor] || COR.azul).setDescription(texto);
  if (titulo) e.setTitle(titulo);
  e.setFooter({ text: rodape || RODAPE }).setTimestamp();
  if (r.imagem) e.setImage(`attachment://${r.imagem.nome}`);
  return [{ embeds: [e], files, allowedMentions: { parse: [] } }];
}

// ---------- tickets ----------
const acadInstr = CARGOS.filter((x) => x.un === 'acadepol' && (x.lider || x.instrutor)).map((x) => x.k);
const TIPOS = {
  civil: {
    nome: 'Denúncia Civil', emoji: '🧑', prefixo: 'civil', desc: 'Denunciar um cidadão (civil) da cidade',
    resp: [...quem.comando, 'superintendente', 'escrivao', 'perito'],
    campos: [['quem', 'Quem você quer denunciar?', 'Nome e ID no jogo', true, 'curto'], ['oque', 'O que aconteceu?', 'Conte com detalhes: onde, quando, como', true, 'longo'], ['provas', 'Provas (links de vídeo ou print)', 'Cole os links aqui', false, 'longo']],
  },
  policia: {
    nome: 'Denúncia contra a Polícia Federal', emoji: '👮', prefixo: 'corregedoria', desc: 'Denunciar um policial da PF (vai direto pro comando)',
    resp: [...quem.comando],
    campos: [['quem', 'Qual policial? (nome, ID e patente)', 'Ex: Agente Silva, ID 1234', true, 'curto'], ['oque', 'O que ele fez?', 'Conte com detalhes: onde, quando, como', true, 'longo'], ['provas', 'Provas (links de vídeo ou print)', 'Sem prova a denúncia pode ser arquivada', false, 'longo']],
  },
  discord: {
    nome: 'Denúncia Discord', emoji: '💬', prefixo: 'discord', desc: 'Problema aqui no servidor do Discord',
    resp: [...quem.comando],
    campos: [['quem', 'Quem? (@ ou ID do Discord)', 'Ex: @fulano', true, 'curto'], ['oque', 'O que aconteceu?', 'Ofensa, spam, divulgação, invasão…', true, 'longo'], ['provas', 'Provas (links de print)', 'Cole os links aqui', false, 'longo']],
  },
  duvida: {
    nome: 'Dúvidas Gerais', emoji: '❓', prefixo: 'duvida', desc: 'Tirar dúvidas sobre a PF, cursos, registro…',
    resp: [...quem.comando, 'superintendente', ...acadInstr],
    campos: [['assunto', 'Assunto', 'Ex: registro, curso, patente…', true, 'curto'], ['oque', 'Qual é a sua dúvida?', 'Escreva sua dúvida', true, 'longo']],
  },
};
const respIds = (gid, tipo) => TIPOS[tipo].resp.map((k) => salvo(gid).cargos[k]).filter(Boolean);
const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'membro';

function modalTicket(tipo) {
  const t = TIPOS[tipo];
  return new ModalBuilder().setCustomId(`pf:tkm:${tipo}`).setTitle(`${t.emoji} ${t.nome}`.slice(0, 45)).addComponents(
    ...t.campos.map(([id, label, ph, req, estilo]) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label.slice(0, 45)).setPlaceholder(ph).setRequired(req)
      .setStyle(estilo === 'longo' ? TextInputStyle.Paragraph : TextInputStyle.Short).setMaxLength(estilo === 'longo' ? 1000 : 100))),
  );
}

async function abrirTicket(i, tipo) {
  const s = salvo(i.guildId), t = TIPOS[tipo], g = i.guild;
  await i.deferReply({ flags: EF });
  const aberto = Object.entries(s.tickets).find(([cid, x]) => x.uid === i.user.id && x.tipo === tipo && g.channels.cache.has(cid));
  if (aberto) return i.editReply(`⏳ Você já tem um ticket de **${t.nome}** aberto: <#${aberto[0]}>`);
  const cat = s.catTickets && g.channels.cache.get(s.catTickets);
  if (!cat) return i.editReply('⚠️ A categoria de tickets não existe. Peça pra um administrador usar `/montarpf`.');
  const resp = respIds(i.guildId, tipo);
  const VER = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks, P.AddReactions];
  const n = ++s.ticketN;
  const canal = await g.channels.create({
    name: `${t.prefixo}-${slug(i.member?.displayName || i.user.username)}-${n}`, type: ChannelType.GuildText, parent: cat.id,
    topic: `${t.emoji} ${t.nome} • aberto por ${i.user.tag} (${i.user.id})`,
    permissionOverwrites: [
      { id: g.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
      { id: i.user.id, type: 1, allow: VER },
      ...resp.map((id) => ({ id, type: 0, allow: [...VER, P.ManageMessages] })),
      { id: g.members.me.id, type: 1, allow: [...VER, P.ManageChannels, P.ManageRoles] },
    ],
    reason: `Ticket ${t.nome}`,
  });
  s.tickets[canal.id] = { uid: i.user.id, tipo, n, aberto: Date.now() };
  store.salvar();
  const e = new EmbedBuilder().setColor(tipo === 'policia' ? COR.vermelho : tipo === 'duvida' ? COR.verde : COR.dourado)
    .setTitle(`${t.emoji} ${t.nome} • #${n}`)
    .setDescription(`Olá <@${i.user.id}>! A equipe já foi avisada e vai te responder aqui.\nEnquanto isso, mande **mais detalhes ou provas** se tiver.`)
    .addFields(...t.campos.map(([id, label]) => ({ name: label.slice(0, 256), value: (i.fields.getTextInputValue(id).trim() || '—').slice(0, 1024) })), { name: '🎓 Atendente', value: 'Ninguém assumiu ainda' })
    .setThumbnail(i.user.displayAvatarURL({ size: 128 })).setFooter({ text: RODAPE }).setTimestamp();
  const botoes = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('pf:tka').setLabel('Assumir').setEmoji('🙋').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('pf:tkf').setLabel('Fechar ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  );
  await canal.send({ content: `<@${i.user.id}> ${mencao(resp)}`, embeds: [e], components: [botoes], allowedMentions: { users: [i.user.id], roles: resp } });
  return i.editReply(`✅ Ticket aberto: ${canal}`);
}

async function fecharTicket(i) {
  const s = salvo(i.guildId), info = s.tickets[i.channelId];
  await i.update({ content: '🔒 Fechando o ticket e salvando a conversa…', components: [] }).catch(() => {});
  // conversa inteira em .txt pro canal de logs
  const linhas = [];
  let antes;
  for (let v = 0; v < 10; v++) {
    const lote = await i.channel.messages.fetch({ limit: 100, before: antes }).catch(() => null);
    if (!lote || !lote.size) break;
    for (const m of lote.values()) linhas.push(`[${new Date(m.createdTimestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}] ${m.author.tag}: ${m.content || ''}${m.embeds.length ? ' [embed]' : ''}${m.attachments.size ? ' ' + [...m.attachments.values()].map((a) => a.url).join(' ') : ''}`);
    antes = lote.last().id;
  }
  linhas.reverse();
  const t = info && TIPOS[info.tipo];
  const log = s.logTickets && i.guild.channels.cache.get(s.logTickets);
  const resumo = new EmbedBuilder().setColor(COR.cinza).setTitle(`📁 Ticket fechado${t ? ` — ${t.emoji} ${t.nome} #${info.n}` : ''}`)
    .addFields(
      { name: 'Aberto por', value: info ? `<@${info.uid}>` : '—', inline: true },
      { name: 'Fechado por', value: `<@${i.user.id}>`, inline: true },
      { name: 'Mensagens', value: String(linhas.length), inline: true },
    ).setTimestamp();
  await log?.send({ embeds: [resumo], files: [new AttachmentBuilder(Buffer.from(linhas.join('\n'), 'utf8'), { name: `${i.channel.name}.txt` })] }).catch(() => {});
  if (info) i.guild.members.fetch(info.uid).then((m) => m.send(`🔒 Seu ticket **${t ? t.nome : ''}** na **${i.guild.name}** foi fechado. Obrigado por entrar em contato!`)).catch(() => {});
  delete s.tickets[i.channelId]; store.salvar();
  setTimeout(() => i.channel.delete('Ticket fechado').catch(() => {}), 4000);
}

// ---------- comandos ----------
const opCargo = (name, description) => ({ type: 8, name, description, required: false });
const opCanal = (name, description) => ({ type: 7, name, description, required: false, channel_types: [0] });
const COMANDOS = [
  { name: 'montarpf', description: 'Monta o servidor da Polícia Federal: cargos, canais, permissões e painéis', default_member_permissions: String(P.Administrator), dm_permission: false },
  {
    name: 'painelpf', description: 'Envia de novo um painel da Polícia Federal', default_member_permissions: String(P.Administrator), dm_permission: false,
    options: [{ type: 3, name: 'qual', description: 'Qual painel', required: true, choices: [{ name: '📋 Registro', value: 'registro' }, { name: '📘 Solicitar curso', value: 'curso' }, { name: '🔔 Boas-vindas', value: 'boasvindas' }, { name: '🎫 Atendimento (ticket)', value: 'ticket' }, { name: 'Todos', value: 'todos' }] }],
  },
  {
    name: 'pfconfig', description: 'Configura quem aprova registros e cursos (sem opções = mostra a configuração)', default_member_permissions: String(P.Administrator), dm_permission: false,
    options: [
      opCargo('aprovador-registro', 'Cargo que pode aprovar registros (o comando geral sempre pode)'),
      opCargo('cargo-registro', 'Patente que o aprovado ganha (junto com Departamento da PF)'),
      opCanal('canal-aprovacao', 'Canal onde chegam os registros'),
      opCargo('pode-solicitar-curso', 'Cargo que pode solicitar cursos'),
      opCargo('aprovador-curso', 'Cargo que pode aprovar cursos (o comando geral sempre pode)'),
      opCanal('canal-cursos', 'Canal onde chegam os pedidos e o registro dos cursos'),
    ],
  },
  {
    name: 'postar', description: 'Envia uma mensagem bonita (códigos, manual, comunicados…) num canal', default_member_permissions: String(P.ManageMessages), dm_permission: false,
    options: [
      { type: 7, name: 'canal', description: 'Onde enviar', required: true, channel_types: [0, 5] },
      { type: 3, name: 'formato', description: 'Caixa (embed) ou texto normal', required: false, choices: [{ name: '📦 Caixa (embed)', value: 'embed' }, { name: '📝 Texto normal', value: 'texto' }] },
      { type: 3, name: 'cor', description: 'Cor da caixa', required: false, choices: Object.keys(COR).map((c) => ({ name: c, value: c })) },
      { type: 11, name: 'imagem', description: 'Imagem (opcional)', required: false },
    ],
  },
  { name: 'editarpost', description: 'Edita uma mensagem que o bot enviou', default_member_permissions: String(P.ManageMessages), dm_permission: false, options: [{ type: 3, name: 'link', description: 'Link da mensagem (botão direito → Copiar link)', required: true }] },
  { name: 'formatos', description: 'Mostra como deixar o texto em negrito, título, citação…', dm_permission: false },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

async function comando(i) {
  const n = i.commandName;
  if (n === 'montarpf') return comandoMontar(i);
  if (n === 'formatos') return i.reply({ embeds: [new EmbedBuilder().setColor(COR.azul).setTitle('✍️ Formatos de texto').setDescription(FORMATOS)], flags: EF });
  if (n === 'painelpf') {
    await i.deferReply({ flags: EF });
    configPadrao(i.guildId);
    const tipos = i.options.getString('qual') === 'todos' ? ['boasvindas', 'registro', 'curso', 'ticket'] : [i.options.getString('qual')];
    const out = [];
    for (const t of tipos) { const r = await garantirPainel(i.guild, t, true).catch((e) => ({ erro: e.message })); out.push(r.erro ? `⚠️ ${t}: ${r.erro}` : `✅ ${t} enviado`); }
    return i.editReply(out.join('\n'));
  }
  if (n === 'pfconfig') {
    const c = configPadrao(i.guildId);
    const r = (k) => i.options.getRole(k), ch = (k) => i.options.getChannel(k);
    if (r('aprovador-registro')) c.aprovaRegistro = [r('aprovador-registro').id];
    if (r('cargo-registro')) c.cargosRegistro = [...new Set([salvo(i.guildId).cargos.pd, r('cargo-registro').id].filter(Boolean))];
    if (ch('canal-aprovacao')) c.canalAprovacao = ch('canal-aprovacao').id;
    if (r('pode-solicitar-curso')) c.podeCurso = [r('pode-solicitar-curso').id];
    if (r('aprovador-curso')) c.aprovaCurso = [r('aprovador-curso').id];
    if (ch('canal-cursos')) c.canalCursos = ch('canal-cursos').id;
    store.salvar();
    const cmd = mencao(quem.comando.map((k) => salvo(i.guildId).cargos[k]).filter(Boolean));
    const e = new EmbedBuilder().setColor(COR.dourado).setTitle('⚙️ Configuração da Polícia Federal').addFields(
      { name: '📋 Aprovam registros', value: mencao(c.aprovaRegistro) || '—' },
      { name: '🎖️ Aprovado ganha', value: mencao(c.cargosRegistro) || '—' },
      { name: '📥 Canal dos registros', value: c.canalAprovacao ? `<#${c.canalAprovacao}>` : '—' },
      { name: '📘 Podem solicitar curso', value: mencao(c.podeCurso) || 'todos' },
      { name: '🎓 Aprovam cursos', value: mencao(c.aprovaCurso) || '—' },
      { name: '📚 Canal dos cursos', value: c.canalCursos ? `<#${c.canalCursos}>` : '—' },
    ).setFooter({ text: 'O comando geral e os administradores sempre podem aprovar.' });
    return i.reply({ embeds: [e], flags: EF, allowedMentions: { parse: [] }, content: cmd ? `Comando geral: ${cmd}` : undefined });
  }
  if (n === 'postar') {
    const canal = i.options.getChannel('canal');
    const formato = i.options.getString('formato') || 'embed';
    const anexo = i.options.getAttachment('imagem');
    let imagem = null;
    if (anexo) {
      if (!/^image\//.test(anexo.contentType || '')) return i.reply({ content: '⚠️ O arquivo precisa ser uma imagem.', flags: EF });
      if (anexo.size > 8 * 1024 * 1024) return i.reply({ content: '⚠️ Imagem grande demais (máx. 8 MB).', flags: EF });
      const buf = Buffer.from(await (await fetch(anexo.url)).arrayBuffer());
      imagem = { buf, nome: 'imagem.' + ((anexo.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png') };
    }
    rascunhos.set(i.user.id, { canal: canal.id, formato, cor: i.options.getString('cor') || 'azul', imagem });
    return i.showModal(modalPost('pf:post', '', '', '', formato));
  }
  if (n === 'editarpost') {
    const m = /channels\/\d+\/(\d+)\/(\d+)/.exec(i.options.getString('link'));
    if (!m) return i.reply({ content: '⚠️ Link inválido. Clique com o botão direito na mensagem → **Copiar link da mensagem**.', flags: EF });
    const canal = i.guild.channels.cache.get(m[1]);
    const msg = canal && (await canal.messages.fetch(m[2]).catch(() => null));
    if (!msg || msg.author.id !== i.client.user.id) return i.reply({ content: '⚠️ Só dá pra editar mensagens que **este bot** enviou.', flags: EF });
    const emb = msg.embeds[0];
    const formato = emb ? 'embed' : 'texto';
    rascunhos.set(i.user.id, { canal: canal.id, msg: msg.id, formato });
    return i.showModal(modalPost('pf:edit', emb?.title || '', (emb ? emb.description : msg.content) || '', emb?.footer?.text === RODAPE ? '' : emb?.footer?.text || '', formato));
  }
}

async function componente(i) {
  const [, acao, uid, k] = i.customId.split(':');
  const c = configPadrao(i.guildId), s = salvo(i.guildId);

  // registro
  if (acao === 'rg') {
    if (s.cargos.pd && i.member.roles.cache.has(s.cargos.pd)) return i.reply({ content: '✅ Você já é registrado na Polícia Federal.', flags: EF });
    if (s.pend.rg[i.user.id]) return i.reply({ content: '⏳ Você já tem um registro aguardando aprovação. Aguarde!', flags: EF });
    return i.showModal(modalRegistro());
  }
  if (acao === 'rgm') return enviarRegistro(i);
  if (acao === 'rgok' || acao === 'rgno') {
    if (!temAlgum(i.member, [...c.aprovaRegistro, ...quem.comando.map((x) => s.cargos[x])])) return i.reply({ content: '🔒 Você não pode aprovar registros.', flags: EF });
    if (acao === 'rgno') return i.showModal(new ModalBuilder().setCustomId(`pf:rgnm:${uid}`).setTitle('❌ Reprovar registro').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setLabel('Motivo (a pessoa recebe por mensagem)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(300))));
    await i.deferReply({ flags: EF });
    return decidirRegistro(i, true, uid);
  }
  if (acao === 'rgnm') { await i.deferReply({ flags: EF }); return decidirRegistro(i, false, uid, i.fields.getTextInputValue('motivo').trim()); }

  // cursos
  if (acao === 'cs') {
    const curso = i.values[0];
    if (c.podeCurso.length && !temAlgum(i.member, c.podeCurso)) return i.reply({ content: `🔒 Só ${mencao(c.podeCurso)} pode solicitar cursos.`, flags: EF, allowedMentions: { parse: [] } });
    if (s.cargos[curso] && i.member.roles.cache.has(s.cargos[curso])) return i.reply({ content: '✅ Você já tem esse curso!', flags: EF });
    if (s.pend.cr[`${i.user.id}:${curso}`]) return i.reply({ content: '⏳ Você já pediu esse curso. Aguarde um instrutor.', flags: EF });
    const nome = CURSOS.find((x) => x.k === curso).nome;
    return i.showModal(new ModalBuilder().setCustomId(`pf:csm:${curso}`).setTitle(`📘 ${nome}`.slice(0, 45)).addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('horario').setLabel('Quando você pode fazer o curso?').setStyle(TextInputStyle.Short).setPlaceholder('Ex: hoje 20h, fim de semana à tarde').setRequired(true).setMaxLength(100)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('obs').setLabel('Observação (opcional)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(300)),
    ));
  }
  if (acao === 'csm') return pedirCurso(i, uid, i.fields.getTextInputValue('obs').trim(), i.fields.getTextInputValue('horario').trim());
  if (['creu', 'crok', 'crno'].includes(acao)) {
    if (!temAlgum(i.member, [...c.aprovaCurso, ...quem.comando.map((x) => s.cargos[x])])) return i.reply({ content: '🔒 Só instrutores podem fazer isso.', flags: EF });
    if (acao === 'crno') return i.showModal(new ModalBuilder().setCustomId(`pf:crnm:${uid}:${k}`).setTitle('❌ Reprovar no curso').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setLabel('Motivo (o aluno recebe por mensagem)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(300))));
    await i.deferReply({ flags: EF });
    return decidirCurso(i, acao === 'creu' ? 'eu' : 'ok', uid, k);
  }
  if (acao === 'crnm') { await i.deferReply({ flags: EF }); return decidirCurso(i, 'no', uid, k, i.fields.getTextInputValue('motivo').trim()); }

  // tickets
  if (acao === 'tk') return i.showModal(modalTicket(i.values[0]));
  if (acao === 'tkm') return abrirTicket(i, uid);
  if (acao === 'tka' || acao === 'tkf' || acao === 'tkfc' || acao === 'tkfn') {
    const info = s.tickets[i.channelId];
    const ehResp = info && temAlgum(i.member, respIds(i.guildId, info.tipo));
    if (acao === 'tka') {
      if (!ehResp) return i.reply({ content: '🔒 Só a equipe responsável pode assumir.', flags: EF });
      const e = EmbedBuilder.from(i.message.embeds[0]);
      e.setFields((e.data.fields || []).map((x) => (x.name.includes('Atendente') ? { ...x, value: `<@${i.user.id}>` } : x)));
      await i.message.edit({ embeds: [e] });
      return i.reply({ content: `🙋 <@${i.user.id}> assumiu este atendimento.` });
    }
    if (!ehResp && info?.uid !== i.user.id) return i.reply({ content: '🔒 Só quem abriu ou a equipe pode fechar.', flags: EF });
    if (acao === 'tkf') return i.reply({ content: 'Tem certeza que quer **fechar** este ticket? A conversa vai ser salva.', flags: EF, components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('pf:tkfc').setLabel('Sim, fechar').setEmoji('🔒').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('pf:tkfn').setLabel('Cancelar').setStyle(ButtonStyle.Secondary))] });
    if (acao === 'tkfn') return i.update({ content: 'Ok, o ticket continua aberto.', components: [] });
    return fecharTicket(i);
  }

  // postagens
  if (acao === 'post' || acao === 'edit') {
    const r = rascunhos.get(i.user.id);
    if (!r) return i.reply({ content: '⚠️ Esse formulário expirou. Use o comando de novo.', flags: EF });
    rascunhos.delete(i.user.id);
    const get = (id) => { try { return i.fields.getTextInputValue(id).trim(); } catch { return ''; } };
    const canal = i.guild.channels.cache.get(r.canal);
    await i.deferReply({ flags: EF });
    if (acao === 'edit') {
      const msg = await canal.messages.fetch(r.msg);
      const antigo = msg.embeds[0];
      if (r.formato === 'texto') await msg.edit({ content: get('texto').slice(0, 2000) });
      else {
        const e = EmbedBuilder.from(antigo).setDescription(get('texto')).setTitle(get('titulo') || null).setFooter({ text: get('rodape') || RODAPE });
        await msg.edit({ embeds: [e] });
      }
      return i.editReply(`✏️ Mensagem editada: ${msg.url}`);
    }
    let ultima = null;
    for (const parte of montarPost(r, get('titulo'), get('texto'), get('rodape'))) ultima = await canal.send(parte);
    return i.editReply(`✅ Enviado em ${canal}: ${ultima.url}\n-# Pra corrigir depois: \`/editarpost\` com o link da mensagem.`);
  }
}

// quem entra no servidor já ganha 👤 Membro (se a PF já foi montada nesse servidor)
async function entrou(m) {
  if (m.user.bot) return;
  const s = store.data.pf?.[m.guild.id];
  const membro = s?.cargos?.membro, dep = s?.cargos?.pd;
  if (!membro || !m.guild.roles.cache.has(membro)) return;
  if ((dep && m.roles.cache.has(dep)) || m.roles.cache.has(membro)) return;
  await m.roles.add(membro, 'Entrou no servidor da PF');
}

// dá 👤 Membro pra quem já está no servidor e ainda não tem nem Membro nem Departamento
async function darMembroATodos(guild, rel) {
  const s = salvo(guild.id), membro = s.cargos.membro, dep = s.cargos.pd;
  if (!membro) return;
  const todos = await guild.members.fetch().catch(() => null);
  if (!todos) { rel.avisos.push('Não consegui listar os membros pra dar **👤 Membro** a quem já está no servidor: ligue a **Server Members Intent** do bot no Discord Developer Portal.'); return; }
  let dados = 0;
  for (const m of todos.values()) {
    if (m.user.bot || m.roles.cache.has(membro) || (dep && m.roles.cache.has(dep))) continue;
    if (dados >= 500) break;
    if (await m.roles.add(membro, 'PF /montarpf: membro sem cargo').then(() => true).catch(() => false)) dados++;
  }
  if (dados) rel.avisos.push(`Dei **👤 Membro** pra ${dados} pessoa(s) que já estavam no servidor sem cargo.`);
}

module.exports = { entrou, COMANDOS, NOMES, comando, componente, montar, CARGOS, ESTRUTURA, _teste: { painel, modalRegistro, modalPost, montarPost, CURSOS, modalTicket, TIPOS } };
