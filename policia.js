// /montarpf — monta o servidor da POLÍCIA FEDERAL (bot 13 por padrão, veja BOTS_POLICIA):
// cargos na ordem certa, categorias, canais e todas as permissões.
// Pode rodar de novo quantas vezes quiser: só cria o que falta e corrige as permissões.

const { PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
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
  { k: 'pd', nome: '👮 Police Department 👮', cor: 0x1e40af, hoist: false, perms: BASE, pd: true },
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
      { nome: '「🔔」bem-vindos', msg: 'boasvindas' },
      { nome: '「❗」registro', falar: ['@everyone'], lento: 30, msg: 'registro' },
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
      { nome: '「📘」solicitar-curso', lento: 60 },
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

// ---------------- mensagens ----------------
const AZUL = 0x1d4ed8;
function mensagem(tipo, guild) {
  if (tipo === 'boasvindas') {
    return { embeds: [new EmbedBuilder().setColor(AZUL).setTitle(`👮 Bem-vindo à ${guild.name}!`).setDescription('Leia as regras e faça seu **registro** no canal de registro para receber sua patente.\nDepois do registro, o comando libera sua área.')] };
  }
  if (tipo === 'registro') {
    return {
      embeds: [new EmbedBuilder().setColor(AZUL).setTitle('❗ Registro').setDescription(
        'Mande **uma mensagem** neste canal com:\n\n' +
        '**Nome no RP:**\n**ID no jogo:**\n**Idade (OOC):**\n**Já foi policial? Onde?**\n\n' +
        'Aguarde um membro do comando aprovar e dar seus cargos (**👮 Police Department 👮** + patente).'
      )],
    };
  }
  return null;
}

// ---------------- montar ----------------
const salvo = (gid) => ((store.data.pf ||= {})[gid] ||= { cargos: {}, canais: {} });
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
    if (!role) role = guild.roles.cache.find((r) => !r.managed && !usados.has(r.id) && r.name === def.nome && r.position < topo);
    try {
      if (!role) {
        role = await guild.roles.create({ name: def.nome, color: def.cor, hoist: def.hoist, permissions: def.perms, mentionable: !def.sep, reason: 'PF /montarpf' });
        rel.cargosCriados++;
      } else if (role.position >= topo) {
        rel.avisos.push(`Não mexi em **${role.name}**: está acima do cargo do bot.`);
      } else {
        await role.edit({ permissions: def.perms, hoist: def.hoist, reason: 'PF /montarpf' });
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
          const m = ch.msg && mensagem(ch.msg, guild);
          if (m) await canal.send(m).catch((e) => rel.avisos.push(`Mensagem em ${ch.nome}: ${e.message}`));
        } else {
          await canal.edit({ ...(categoria ? { parent: categoria.id } : {}), permissionOverwrites: ov, reason: 'PF /montarpf', ...extra });
          rel.canaisAtualizados++;
        }
        s.canais[k] = canal.id; ocupados.add(canal.id);
      } catch (e) { rel.avisos.push(`Canal ${ch.nome}: ${e.message}`); }
    }
  }
  try { await guild.channels.setPositions(catIds.map((id, i) => ({ channel: id, position: 10 + i }))); } catch {}
  store.salvar();
  return rel;
}

// ---------------- comando ----------------
const COMANDOS = [
  {
    name: 'montarpf',
    description: 'Monta o servidor da Polícia Federal: cargos, categorias, canais e permissões',
    default_member_permissions: String(P.Administrator),
    dm_permission: false,
  },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

async function comando(i) {
  if (!i.memberPermissions?.has(P.Administrator)) return i.reply({ content: '🔒 Só administradores podem usar este comando.', flags: EF });
  await i.deferReply({ flags: EF });
  try {
    const r = await montar(i.guild, i.guild.members.me, (t) => i.editReply(t).catch(() => {}));
    const linhas = [
      '✅ **Polícia Federal montada!**',
      `👮 Cargos: **${r.cargosCriados}** criados, **${r.cargosAtualizados}** ajustados`,
      `📂 Canais e categorias: **${r.canaisCriados}** criados, **${r.canaisAtualizados}** ajustados`,
      '',
      'Para liberar um policial: dê **👮 Police Department 👮** + a patente dele. Unidades (C.O.T., C.A.O.P., G.T.M., P.F.I., Acadepol) veem só a própria categoria.',
    ];
    if (r.avisos.length) linhas.push('', '⚠️ **Avisos:**', ...r.avisos.slice(0, 10).map((a) => '• ' + a));
    await i.editReply(linhas.join('\n').slice(0, 1990));
  } catch (e) {
    await i.editReply('⚠️ ' + String(e.message || e).slice(0, 1800));
  }
}

module.exports = { COMANDOS, NOMES, comando, montar, CARGOS, ESTRUTURA };
