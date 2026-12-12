// /ligar — monta o servidor da comunidade BOTS STORE:
// cargos (cria os que faltam, acerta permissões), categorias, canais e mensagens iniciais.
// Pode rodar de novo quantas vezes quiser: só cria o que falta e corrige permissões.

const { PermissionFlagsBits: P, ChannelType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, Routes } = require('discord.js');
const cfg = require('./config');

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

// ---------------- permissões ----------------
const BASE = [
  P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AddReactions, P.AttachFiles, P.EmbedLinks,
  P.UseExternalEmojis, P.UseExternalStickers, P.Connect, P.Speak, P.Stream, P.UseVAD,
  P.UseApplicationCommands, P.ChangeNickname, P.CreatePublicThreads, P.SendMessagesInThreads,
];
const MOD = [P.ModerateMembers, P.ManageMessages, P.ManageThreads, P.ManageNicknames, P.MuteMembers, P.MoveMembers, P.KickMembers];
const ADM = [...MOD, P.BanMembers, P.ManageChannels, P.ViewAuditLog, P.MentionEveryone, P.DeafenMembers, P.ManageEvents];
const GER = [...ADM, P.ManageRoles, P.ManageGuild, P.ManageWebhooks, P.ManageGuildExpressions];

// ---------------- áreas da equipe (4 níveis cada) ----------------
const AREAS = [
  { k: 'atend', emoji: '🎧', nome: 'ATENDENTE', cor: 0x0ea5e9, ticket: true },
  { k: 'vendas', emoji: '💰', nome: 'VENDEDOR', cor: 0xeab308, ticket: true },
  { k: 'suptec', emoji: '🛠️', nome: 'SUPORTE TÉCNICO', cor: 0x14b8a6, ticket: true },
  { k: 'prog', emoji: '💻', nome: 'PROGRAMADOR', cor: 0x6366f1 },
  { k: 'design', emoji: '🎨', nome: 'DESIGNER', cor: 0xec4899 },
  { k: 'divulg', emoji: '📣', nome: 'DIVULGADOR', cor: 0xf97316 },
  { k: 'eventos', emoji: '🎉', nome: 'EVENTOS', cor: 0xa855f7 },
  { k: 'recrut', emoji: '🧲', nome: 'RECRUTADOR', cor: 0x22c55e },
  { k: 'parcer', emoji: '🤝', nome: 'PARCERIAS', cor: 0x84cc16 },
  { k: 'social', emoji: '📱', nome: 'SOCIAL MEDIA', cor: 0xf43f5e },
];
// de cima pra baixo
const NIVEIS = [
  { k: 'chefe', nome: 'CHEFE', clarear: 0, extra: () => [P.ManageMessages, P.ManageThreads, P.ModerateMembers, P.MoveMembers, P.MuteMembers, P.ViewAuditLog] },
  { k: 'senior', nome: 'SÊNIOR', clarear: 0.22, extra: () => [P.ManageMessages, P.ManageThreads] },
  { k: 'junior', nome: 'JÚNIOR', clarear: 0.42, extra: () => [] },
  { k: 'tester', nome: 'TESTER', clarear: 0.6, extra: () => [] },
];
function clarear(cor, f) {
  const r = (cor >> 16) & 255, g = (cor >> 8) & 255, b = cor & 255;
  const m = (c) => Math.round(c + (255 - c) * f);
  return (m(r) << 16) | (m(g) << 8) | m(b);
}
function gerarAreas() {
  const out = [];
  for (const a of AREAS)
    for (const n of NIVEIS)
      out.push({ k: `${a.k}_${n.k}`, nome: `${a.emoji} ${a.nome} ${n.nome}`, cor: clarear(a.cor, n.clarear), hoist: true, perms: [...BASE, ...n.extra()], area: a.k, ticket: !!a.ticket });
  return out;
}

// ordem de cima pra baixo, igual ao servidor
const CARGOS = [
  { k: 'ceo', prefixo: 'ceo', nome: 'CEO (NÃO DAR A NINGUÉM)', cor: 0xffffff, hoist: true, perms: [P.Administrator] },
  { k: 'subceo', nome: 'SUB-CEO', cor: 0xf2f3f5, hoist: true, perms: [P.Administrator] },
  { k: 'dev', nome: 'DESENVOLVIMENTO', cor: 0x3f3f46, hoist: true, perms: [...BASE, ...GER] },
  { k: 'sepequipe', prefixo: 'equipe', nome: '~~~EQUIPE~~~', cor: 0x99aab5, hoist: false, perms: [] },
  { k: 'gerencia', nome: 'GERENCIA', cor: 0x8b00ff, hoist: true, perms: [...BASE, ...GER] },
  { k: 'mod', nome: 'MODERADORES', cor: 0xff0000, hoist: true, perms: [...BASE, ...MOD] },
  { k: 'sup', nome: 'SUPERVISORES', cor: 0xff7a00, hoist: true, perms: [...BASE, ...MOD, P.ViewAuditLog] },
  { k: 'adm', nome: 'ADMINISTRADORES', cor: 0xe11d1d, hoist: true, perms: [...BASE, ...ADM] },
  { k: 'separeas', prefixo: 'areas', nome: '~~~ÁREAS~~~', cor: 0x99aab5, hoist: false, perms: [] },
  ...gerarAreas(),
  { k: 'gratis', prefixo: 'clientebotgrat', nome: 'CLIENTE BOT GRÁTIS', cor: 0x1f8b4c, hoist: true, perms: [...BASE] },
  { k: 'pago', nome: 'CLIENTE BOT PAGO', cor: 0xc27c0e, hoist: true, perms: [...BASE] },
  { k: 'sepbots', prefixo: 'botsdisponiv', nome: '~~~BOTS DISPONÍVEIS~~~', cor: 0x4b00ff, hoist: true, perms: [] },
  { k: 'membro', nome: 'MEMBRO', cor: 0x1f2bff, hoist: false, perms: [...BASE] },
  { k: 'permkey', nome: 'PERM KEY 🔑', cor: 0x546e7a, hoist: false, perms: [] },
  { k: 'permban', nome: 'PERMBAN 🚫', cor: 0x546e7a, hoist: false, perms: [P.BanMembers, P.KickMembers] },
  { k: 'permcargo', nome: 'PERMCARGO 💼', cor: 0x546e7a, hoist: false, perms: [P.ManageRoles] },
  { k: 'permmod', nome: 'PERMMOD ⛔', cor: 0x546e7a, hoist: false, perms: [P.ModerateMembers, P.ManageMessages, P.MuteMembers, P.MoveMembers] },
];

function acharCargo(guild, def) {
  const alvo = norm(def.nome);
  return guild.roles.cache.find((r) => {
    if (r.managed) return false;
    const n = norm(r.name);
    return n === alvo || (def.prefixo && n.startsWith(def.prefixo));
  });
}

// ---------------- canais ----------------
// modos de acesso
const STAFF = ['ceo', 'subceo', 'dev', 'gerencia', 'mod', 'sup', 'adm'];
// toda a equipe (liderança + áreas) e quem atende ticket
const EQUIPE = [...STAFF, ...CARGOS.filter((c) => c.area).map((c) => c.k)];
const TICKET = [...STAFF, ...CARGOS.filter((c) => c.ticket).map((c) => c.k)];
const ALTA = ['ceo', 'subceo', 'dev'];
const LER = [P.ViewChannel, P.ReadMessageHistory];
const FALAR = [P.SendMessages, P.AddReactions, P.AttachFiles, P.EmbedLinks, P.Connect, P.Speak];

const ESTRUTURA = [
  {
    categoria: '📌 INFORMAÇÕES',
    acesso: 'publico-leitura',
    canais: [
      { nome: '📢・anúncios', msg: null },
      { nome: '📜・regras', msg: 'regras' },
      { nome: '✅・verificação', msg: 'verificacao' },
      { nome: '🆕・novidades' },
      { nome: '🤖・bots-disponíveis', msg: 'bots' },
    ],
  },
  {
    categoria: '👋 BEM-VINDOS',
    acesso: 'publico-leitura',
    canais: [{ nome: '👋・entrada' }, { nome: '🚪・saída' }, { nome: '🎟️・convites', msg: 'convites' }],
  },
  {
    categoria: '💬 COMUNIDADE',
    acesso: 'membro',
    canais: [{ nome: '💬・chat-geral' }, { nome: '📸・mídia' }, { nome: '🤖・comandos' }, { nome: '💡・sugestões' }],
  },
  {
    categoria: '🛒 LOJA',
    acesso: 'membro-leitura',
    canais: [{ nome: '🛒・planos' }, { nome: '🔑・como-ativar', msg: 'ativar' }, { nome: '⭐・avaliações' }],
  },
  {
    categoria: '🎫 SUPORTE',
    acesso: 'membro',
    canais: [{ nome: '🎫・abrir-ticket', acesso: 'membro-leitura', msg: 'ticket' }, { nome: '❓・dúvidas' }, { nome: '🐛・reportar-bug' }],
  },
  {
    categoria: '🎫 TICKETS',
    acesso: 'tickets',
    canais: [],
  },
  {
    categoria: '💎 CLIENTES',
    acesso: 'clientes',
    canais: [
      { nome: '📦・atualizações', acesso: 'clientes-leitura' },
      { nome: '💎・área-vip', acesso: 'pago' },
      { nome: '🆓・área-free', acesso: 'gratis' },
    ],
  },
  {
    categoria: '🔊 VOZ',
    acesso: 'membro',
    canais: [{ nome: '🔊 Geral', voz: true }, { nome: '🎮 Jogando', voz: true }, { nome: '🎧 Música', voz: true }],
  },
  {
    categoria: '🛡️ STAFF',
    acesso: 'staff',
    canais: [
      { nome: '🛡️・chat-staff' },
      { nome: '🧾・comprovantes', acesso: 'tickets' },
      { nome: '📋・logs' },
      { nome: '🔑・keys', acesso: 'keys', msg: 'keys' },
      { nome: '🔊 Reunião', voz: true },
    ],
  },
  {
    categoria: '🔧 DESENVOLVIMENTO',
    acesso: 'alta',
    canais: [{ nome: '💻・dev-chat' }, { nome: '💾・backup-bots', backup: true }],
  },
];

function overwrites(guild, ids, acesso, meId, ehBackup, backupBotId) {
  const everyone = guild.roles.everyone.id;
  const o = [];
  const add = (id, allow = [], deny = [], type = 0) => id && o.push({ id, type, allow, deny });
  const staff = (extra = []) => EQUIPE.forEach((k) => add(ids[k], [...LER, ...FALAR, ...extra]));

  switch (acesso) {
    case 'publico-leitura':
      add(everyone, LER, [P.SendMessages, P.CreatePublicThreads, P.AddReactions]);
      staff([P.SendMessages]);
      break;
    case 'membro':
      add(everyone, [], [P.ViewChannel]);
      add(ids.membro, [...LER, ...FALAR]);
      staff();
      break;
    case 'membro-leitura':
      add(everyone, [], [P.ViewChannel]);
      add(ids.membro, LER, [P.SendMessages, P.CreatePublicThreads]);
      staff([P.SendMessages]);
      break;
    case 'clientes':
      add(everyone, [], [P.ViewChannel]);
      add(ids.pago, [...LER, ...FALAR]);
      add(ids.gratis, [...LER, ...FALAR]);
      staff();
      break;
    case 'clientes-leitura':
      add(everyone, [], [P.ViewChannel]);
      add(ids.pago, LER, [P.SendMessages]);
      add(ids.gratis, LER, [P.SendMessages]);
      staff([P.SendMessages]);
      break;
    case 'pago':
      add(everyone, [], [P.ViewChannel]);
      add(ids.pago, [...LER, ...FALAR]);
      staff();
      break;
    case 'gratis':
      add(everyone, [], [P.ViewChannel]);
      add(ids.gratis, [...LER, ...FALAR]);
      staff();
      break;
    case 'staff':
      add(everyone, [], [P.ViewChannel]);
      staff();
      break;
    case 'tickets':
      add(everyone, [], [P.ViewChannel]);
      TICKET.forEach((k) => add(ids[k], [...LER, ...FALAR]));
      break;
    case 'keys':
      add(everyone, [], [P.ViewChannel]);
      add(ids.permkey, [...LER, ...FALAR, P.UseApplicationCommands]);
      [...ALTA, 'gerencia'].forEach((k) => add(ids[k], [...LER, ...FALAR]));
      break;
    case 'alta':
      add(everyone, [], [P.ViewChannel]);
      ALTA.forEach((k) => add(ids[k], [...LER, ...FALAR]));
      break;
  }
  if (ehBackup || ['alta', 'staff', 'keys', 'tickets'].includes(acesso)) add(meId, [...LER, P.SendMessages, P.AttachFiles, P.ManageChannels], [], 1);
  if (ehBackup && backupBotId && backupBotId !== meId) add(backupBotId, [...LER, P.SendMessages, P.AttachFiles], [], 1);
  // junta overwrites repetidos do mesmo id
  const m = new Map();
  for (const x of o) {
    const y = m.get(x.id) || { id: x.id, type: x.type, allow: [], deny: [] };
    y.allow.push(...x.allow);
    y.deny.push(...x.deny);
    m.set(x.id, y);
  }
  return [...m.values()];
}

// ---------------- mensagens iniciais ----------------
const COR = 0x7c5cff;
function mensagem(tipo) {
  const banner = `${cfg.PUBLIC_URL}/banner.png`;
  if (tipo === 'regras') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('📜 Regras da BOTS STORE')
          .setDescription(
            [
              '**1.** Respeite todos. Sem ofensas, preconceito ou assédio.',
              '**2.** Sem spam, flood ou divulgação sem permissão.',
              '**3.** Nada de conteúdo +18, ilegal ou perturbador.',
              '**4.** Não peça cargos da equipe. Eles são dados por mérito.',
              '**5.** Keys são pessoais: não revenda nem compartilhe.',
              '**6.** Use cada canal pro seu assunto.',
              '**7.** Siga os [Termos do Discord](https://discord.com/terms).',
              '',
              'Quebrar as regras pode dar aviso, castigo ou banimento.',
            ].join('\n')
          )
          .setImage(banner),
      ],
    };
  }
  if (tipo === 'verificacao') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('✅ Verificação')
          .setDescription('Pra liberar todos os canais, entre no nosso site com sua conta do Discord.\nVocê recebe o cargo **MEMBRO** automaticamente.')
          .setImage(banner),
      ],
      components: [
        new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Entrar no site').setURL(cfg.PUBLIC_URL)),
      ],
    };
  }
  if (tipo === 'ativar') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('🔑 Como ativar seu bot')
          .setDescription(
            [
              '**1.** Compre ou receba sua key com a equipe.',
              '**2.** Adicione o bot no seu servidor.',
              '**3.** No seu servidor, use `/ativar chave:SUA-KEY`.',
              '**4.** Pronto! Use `/licenca` pra ver até quando ele fica ativo.',
              '',
              `⚠️ Sem key, o bot sai do servidor depois de **${cfg.TEMPO_ATIVAR} minutos**.`,
            ].join('\n')
          ),
      ],
    };
  }
  if (tipo === 'keys') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('🔑 Gerar keys')
          .setDescription('Quem tem o cargo **PERM KEY 🔑** pode usar `/gerarkey` aqui.\nA key aparece só pra você. Ela também fica salva no painel do site.'),
      ],
    };
  }
  if (tipo === 'ticket') return require('./comunidade').painelTicket();
  if (tipo === 'convites') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('🎟️ Convites')
          .setDescription(
            'Convide seus amigos com o seu link de convite e suba no ranking!\n\n' +
              '`/convites` — quantos você tem\n`/rankingconvites` — top 10\n`/meta ver` — meta atual e prêmio\n\n' +
              '_Quem sai do servidor desconta. Contas com menos de 3 dias não contam pra meta._'
          ),
      ],
    };
  }
  if (tipo === 'bots') {
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(COR)
          .setTitle('🤖 Bots disponíveis')
          .setDescription(`Veja todos os nossos bots online no site:\n${cfg.PUBLIC_URL}`)
          .setImage(banner),
      ],
    };
  }
  return null;
}

// ---------------- montar ----------------
async function montarServidor(guild, me, botsDaLoja, progresso = () => {}, backupBotId = null) {
  const rel = { cargosCriados: [], cargosAtualizados: 0, canaisCriados: [], canaisAtualizados: 0, avisos: [] };

  if (!me.permissions.has(P.Administrator)) {
    throw new Error(
      `O cargo do ${me.user.username} precisa ter **Administrador**.\n` +
        `Vá em Configurações do servidor → Cargos → **${me.roles.highest.name}**, ligue Administrador e arraste esse cargo pro **topo** da lista. Depois use /ligar de novo.`
    );
  }
  const topo = me.roles.highest.position;

  // ---- cargos ----
  progresso('Criando e ajustando cargos…');
  const ids = {};
  let anterior = null;
  for (const def of CARGOS) {
    let role = acharCargo(guild, def);
    try {
      if (!role) {
        role = await guild.roles.create({ name: def.nome, color: def.cor, hoist: def.hoist, permissions: def.perms, mentionable: false, reason: 'BOTS STORE /ligar' });
        const alvo = anterior && anterior.position < topo ? anterior.position - 1 : topo - 1;
        await role.setPosition(Math.max(1, alvo)).catch(() => {});
        rel.cargosCriados.push(def.nome);
      } else if (role.position >= topo) {
        rel.avisos.push(`Não mexi em **${role.name}** porque ele está acima do meu cargo.`);
      } else {
        await role.edit({ permissions: def.perms, hoist: def.hoist, reason: 'BOTS STORE /ligar' });
        rel.cargosAtualizados++;
      }
    } catch (e) {
      rel.avisos.push(`Cargo ${def.nome}: ${e.message}`);
    }
    if (role) ids[def.k] = role.id;
    anterior = role ? guild.roles.cache.get(role.id) || role : anterior;
  }

  // cargo ~~~BOTS DISPONÍVEIS~~~ em todos os bots da loja que estão aqui
  if (ids.sepbots) {
    for (const botId of botsDaLoja) {
      await guild.client.rest.put(Routes.guildMemberRole(guild.id, botId, ids.sepbots)).catch(() => {});
    }
  }

  // ---- canais ----
  progresso('Criando categorias e canais…');
  await guild.channels.fetch().catch(() => {});
  const usados = new Set();
  const acharCanal = (nome, tipos) =>
    guild.channels.cache.find((c) => tipos.includes(c.type) && !usados.has(c.id) && norm(c.name) === norm(nome));

  for (const cat of ESTRUTURA) {
    let categoria = acharCanal(cat.categoria, [ChannelType.GuildCategory]);
    const ovCat = overwrites(guild, ids, cat.acesso, me.id, false);
    try {
      if (!categoria) {
        categoria = await guild.channels.create({ name: cat.categoria, type: ChannelType.GuildCategory, permissionOverwrites: ovCat, reason: 'BOTS STORE /ligar' });
        rel.canaisCriados.push(cat.categoria);
      } else {
        await categoria.permissionOverwrites.set(ovCat, 'BOTS STORE /ligar');
        rel.canaisAtualizados++;
      }
      usados.add(categoria.id);
    } catch (e) {
      rel.avisos.push(`Categoria ${cat.categoria}: ${e.message}`);
      continue;
    }

    for (const ch of cat.canais) {
      const tipo = ch.voz ? ChannelType.GuildVoice : ChannelType.GuildText;
      let canal = ch.backup && cfg.DATA_CHANNEL_ID ? guild.channels.cache.get(cfg.DATA_CHANNEL_ID) : null;
      if (!canal) canal = acharCanal(ch.nome, [tipo]);
      const ov = overwrites(guild, ids, ch.acesso || cat.acesso, me.id, !!ch.backup, backupBotId);
      try {
        if (!canal) {
          canal = await guild.channels.create({ name: ch.nome, type: tipo, parent: categoria.id, permissionOverwrites: ov, reason: 'BOTS STORE /ligar' });
          rel.canaisCriados.push(ch.nome);
          const m = ch.msg && mensagem(ch.msg);
          if (m) await canal.send(m).catch((e) => rel.avisos.push(`Mensagem em ${ch.nome}: ${e.message}`));
        } else {
          await canal.edit({ parent: categoria.id, permissionOverwrites: ov, reason: 'BOTS STORE /ligar' });
          rel.canaisAtualizados++;
        }
        usados.add(canal.id);
      } catch (e) {
        rel.avisos.push(`Canal ${ch.nome}: ${e.message}`);
      }
    }
  }

  // ordena as categorias na ordem da ESTRUTURA, abaixo dos canais soltos
  try {
    const cats = ESTRUTURA.map((c) => guild.channels.cache.find((x) => x.type === ChannelType.GuildCategory && norm(x.name) === norm(c.categoria))).filter(Boolean);
    await guild.channels.setPositions(cats.map((c, i) => ({ channel: c.id, position: 10 + i })));
  } catch {}

  return { ...rel, ids };
}

module.exports = { montarServidor, acharCargo, CARGOS, STAFF, EQUIPE, TICKET, AREAS, norm };
