// Sistemas das comunidade (rodam no "bot dos comandos"):
// tickets com avaliação, /plano, /bloquear, /desbloquear e /leitura.

const {
  PermissionFlagsBits: P,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');
const store = require('./store');
const setup = require('./setup');

const COR = 0x7c5cff;
const EF = MessageFlags.Ephemeral;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ================= COMANDOS =================
const COMANDOS = [
  {
    name: 'plano',
    description: 'Posta um plano com imagem, preço, descrição e marcação de cargo',
    dm_permission: false,
    default_member_permissions: String(P.ManageChannels),
    options: [
      { type: 11, name: 'imagem', description: 'Imagem do plano', required: false },
      { type: 8, name: 'cargo', description: 'Cargo pra marcar no post', required: false },
      { type: 7, name: 'canal', description: 'Onde postar (padrão: #planos)', required: false, channel_types: [0, 5] },
    ],
  },
  {
    name: 'painelticket',
    description: 'Posta o painel de abrir ticket neste canal',
    dm_permission: false,
    default_member_permissions: String(P.ManageChannels),
  },
  {
    name: 'bloquear',
    description: 'Bloqueia um canal: todo mundo vê, só a staff escreve',
    dm_permission: false,
    default_member_permissions: String(P.ManageChannels),
    options: [
      { type: 7, name: 'canal', description: 'Canal (padrão: este)', required: false, channel_types: [0, 2, 5] },
      { type: 3, name: 'motivo', description: 'Motivo', required: false, max_length: 200 },
    ],
  },
  {
    name: 'bk',
    description: 'Bloqueia este canal na hora (use de novo pra desbloquear)',
    dm_permission: false,
    default_member_permissions: String(P.ManageChannels),
  },
  {
    name: 'desbloquear',
    description: 'Desbloqueia um canal bloqueado com /bloquear',
    dm_permission: false,
    default_member_permissions: String(P.ManageChannels),
    options: [{ type: 7, name: 'canal', description: 'Canal (padrão: este)', required: false, channel_types: [0, 2, 5] }],
  },
  {
    name: 'leitura',
    description: 'Deixa alguém só vendo, sem poder escrever em nenhum canal',
    dm_permission: false,
    default_member_permissions: String(P.ModerateMembers),
    options: [
      {
        type: 1,
        name: 'adicionar',
        description: 'A pessoa passa a só ver os canais',
        options: [
          { type: 6, name: 'usuario', description: 'Quem', required: true },
          { type: 3, name: 'motivo', description: 'Motivo', required: false, max_length: 200 },
        ],
      },
      {
        type: 1,
        name: 'remover',
        description: 'A pessoa volta a poder escrever',
        options: [{ type: 6, name: 'usuario', description: 'Quem', required: true }],
      },
      { type: 1, name: 'lista', description: 'Mostra quem está no modo só leitura' },
    ],
  },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

// ================= UTIL =================
function idsDe(guild, chaves) {
  return setup.CARGOS.filter((c) => chaves.includes(c.k))
    .map((c) => setup.acharCargo(guild, c)?.id)
    .filter(Boolean);
}
const idsStaff = (guild) => idsDe(guild, setup.STAFF);
const idsTicket = (guild) => idsDe(guild, setup.TICKET);

function cargosDoMembro(member) {
  if (!member) return [];
  if (Array.isArray(member.roles)) return member.roles;
  return member._roles || member.roles?.cache?.map((r) => r.id) || [];
}

function ehStaff(i, ctx) {
  if (ctx.ehDonoDiscord(i.user)) return true;
  if (i.memberPermissions?.has(P.ManageMessages)) return true;
  const staff = idsTicket(i.guild);
  return cargosDoMembro(i.member).some((r) => staff.includes(r));
}

function acharTexto(guild, trecho) {
  return guild.channels.cache.find((c) => c.type === ChannelType.GuildText && setup.norm(c.name).includes(trecho));
}

async function log(guild, texto) {
  const c = acharTexto(guild, 'logs');
  if (c) await c.send({ content: texto.slice(0, 1990), allowedMentions: { parse: [] } }).catch(() => {});
}

// ================= TICKETS =================
const TIPOS = {
  compra: { label: 'Comprar', emoji: '🛒', desc: 'Quero comprar um plano ou bot' },
  suporte: { label: 'Suporte', emoji: '🛠️', desc: 'Preciso de ajuda com meu bot' },
  duvida: { label: 'Dúvida', emoji: '❓', desc: 'Tenho uma dúvida' },
};

function painelTicket() {
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(COR)
        .setTitle('🎫 Atendimento BOTS STORE')
        .setDescription(
          'Escolha abaixo o motivo do seu ticket. Um canal privado vai abrir só pra você e a equipe.\n\n' +
            Object.values(TIPOS).map((t) => `${t.emoji} **${t.label}** — ${t.desc}`).join('\n')
        ),
    ],
    components: [
      new ActionRowBuilder().addComponents(
        ...Object.entries(TIPOS).map(([k, t]) =>
          new ButtonBuilder().setCustomId(`tk:abrir:${k}`).setLabel(t.label).setEmoji(t.emoji).setStyle(k === 'compra' ? ButtonStyle.Success : ButtonStyle.Secondary)
        )
      ),
    ],
  };
}

// os dados do ticket ficam no tópico do canal (sobrevivem a reinícios)
const RX = /ticket\|(\d+)\|(\w+)\|(\d+)/;
function lerTicket(ch) {
  const m = RX.exec(ch?.topic || '');
  return m ? { dono: m[1], tipo: m[2], atendente: m[3] !== '0' ? m[3] : null } : null;
}
const topico = (d) => `🎫 Ticket de ${TIPOS[d.tipo]?.label || d.tipo} · não edite: ticket|${d.dono}|${d.tipo}|${d.atendente || '0'}`;

const fechando = new Map(); // channelId -> { por, timer }

async function categoriaTickets(guild, meId) {
  let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && setup.norm(c.name) === 'tickets');
  if (cat) return cat;
  return guild.channels.create({
    name: '🎫 TICKETS',
    type: ChannelType.GuildCategory,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
      ...idsTicket(guild).map((id) => ({ id, type: 0, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] })),
      { id: meId, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels] },
    ],
  });
}

async function abrirTicket(i, tipo) {
  if (!TIPOS[tipo]) tipo = 'suporte';
  await i.deferReply({ flags: EF });
  const guild = i.guild;
  const ja = guild.channels.cache.find((c) => c.type === ChannelType.GuildText && lerTicket(c)?.dono === i.user.id);
  if (ja) return i.editReply(`Você já tem um ticket aberto: ${ja}`);

  const meId = guild.members.me.id;
  const cat = await categoriaTickets(guild, meId);
  const plano = i.message?.embeds?.[0]?.title && i.customId === 'tk:abrir:compra' && !i.message.embeds[0].title.startsWith('🎫') ? i.message.embeds[0].title : null;
  const dados = { dono: i.user.id, tipo, atendente: null };
  const ch = await guild.channels.create({
    name: `${TIPOS[tipo].emoji}・${tipo}-${i.user.username}`.slice(0, 90),
    type: ChannelType.GuildText,
    parent: cat.id,
    topic: topico(dados),
    permissionOverwrites: [
      { id: guild.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
      { id: i.user.id, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks, P.AddReactions] },
      ...idsTicket(guild).map((id) => ({ id, type: 0, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] })),
      { id: meId, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.EmbedLinks, P.AttachFiles] },
    ],
  });

  await ch.send({
    content: `<@${i.user.id}>`,
    embeds: [
      new EmbedBuilder()
        .setColor(COR)
        .setTitle(`${TIPOS[tipo].emoji} Ticket de ${TIPOS[tipo].label}`)
        .setDescription(
          `Olá <@${i.user.id}>! Explique aqui o que você precisa e aguarde, a equipe já vai te atender.` +
            (plano ? `\n\n**Plano:** ${plano}` : '')
        )
        .setFooter({ text: 'Staff: clique em Assumir pra atender. Qualquer um pode fechar.' }),
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tk:assumir').setLabel('Assumir').setEmoji('🙋').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('tk:fechar').setLabel('Fechar ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger)
      ),
    ],
  });
  await i.editReply(`✅ Ticket aberto: ${ch}`);
  log(guild, `🎫 **Ticket aberto** ${ch} por <@${i.user.id}> (${TIPOS[tipo].label}${plano ? ` · ${plano}` : ''})`);
}

async function assumir(i, ctx) {
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (!ehStaff(i, ctx)) return i.reply({ content: 'Só a equipe pode assumir tickets.', flags: EF });
  if (d.atendente) return i.reply({ content: `Esse ticket já foi assumido por <@${d.atendente}>.`, flags: EF });
  d.atendente = i.user.id;
  await i.reply({ content: `🙋 <@${i.user.id}> assumiu este ticket e vai te atender.` });
  i.channel.setTopic(topico(d)).catch(() => {});
}

function apagarEm(ch, ms, motivo) {
  const f = fechando.get(ch.id);
  if (f?.timer) clearTimeout(f.timer);
  setTimeout(() => ch.delete(motivo).catch(() => {}), ms);
  fechando.delete(ch.id);
}

async function fechar(i, ctx) {
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (i.user.id !== d.dono && !ehStaff(i, ctx)) return i.reply({ content: 'Só quem abriu ou a equipe pode fechar.', flags: EF });
  if (fechando.has(i.channel.id)) return i.reply({ content: 'Esse ticket já está fechando.', flags: EF });

  const ch = i.channel;
  const timer = setTimeout(() => {
    log(ch.guild, `🔒 **Ticket fechado** #${ch.name} (sem avaliação, tempo esgotado). Cliente: <@${d.dono}>`);
    apagarEm(ch, 0, 'Ticket sem avaliação');
  }, 10 * 60_000);
  fechando.set(ch.id, { por: i.user.id, timer });

  const estrelas = new ActionRowBuilder().addComponents(
    ...[1, 2, 3, 4, 5].map((n) => new ButtonBuilder().setCustomId(`tk:nota:${n}`).setLabel(`${n}`).setEmoji('⭐').setStyle(n >= 4 ? ButtonStyle.Success : n === 3 ? ButtonStyle.Primary : ButtonStyle.Secondary))
  );
  const sair = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:fecharja').setLabel('Fechar sem avaliar').setStyle(ButtonStyle.Danger));
  await i.reply({
    content: `<@${d.dono}>`,
    embeds: [
      new EmbedBuilder()
        .setColor(COR)
        .setTitle('🔒 Ticket fechando')
        .setDescription('Como foi o seu atendimento? Escolha de **1 a 5 estrelas**.\nSe ninguém avaliar, o ticket fecha sozinho em 10 minutos.'),
    ],
    components: [estrelas, sair],
  });
}

async function pedirComentario(i) {
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (i.user.id !== d.dono) return i.reply({ content: 'Só quem abriu o ticket pode avaliar.', flags: EF });
  const n = Number(i.customId.split(':')[2]);
  const modal = new ModalBuilder()
    .setCustomId(`tk:coment:${n}`)
    .setTitle(`Avaliação: ${'⭐'.repeat(n)}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('comentario').setLabel('Quer deixar um comentário? (opcional)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)
      )
    );
  await i.showModal(modal);
}

async function salvarAvaliacao(i, ctx) {
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Esse ticket não existe mais.', flags: EF });
  const n = Math.min(5, Math.max(1, Number(i.customId.split(':')[2]) || 5));
  const comentario = i.fields.getTextInputValue('comentario')?.trim();
  const f = fechando.get(i.channel.id);
  let atendente = d.atendente;
  if (!atendente && f?.por && f.por !== d.dono) atendente = f.por;

  const embed = new EmbedBuilder()
    .setColor(n >= 4 ? 0x22c55e : n === 3 ? 0xf59e0b : 0xef4444)
    .setAuthor({ name: `Avaliação de ${i.user.username}`, iconURL: i.user.displayAvatarURL() })
    .setTitle(`${'⭐'.repeat(n)}${'☆'.repeat(5 - n)}  ${n}/5`)
    .addFields(
      { name: '👤 Cliente', value: `<@${d.dono}>`, inline: true },
      { name: '🎧 Atendente', value: atendente ? `<@${atendente}>` : 'Não assumido', inline: true },
      { name: '🎫 Tipo', value: TIPOS[d.tipo]?.label || d.tipo, inline: true }
    )
    .setTimestamp();
  if (comentario) embed.setDescription(`> ${comentario.replace(/\n/g, '\n> ')}`);

  const canal = acharTexto(i.guild, 'avaliacoes');
  if (canal) await canal.send({ embeds: [embed] }).catch(() => {});

  await i.reply({ content: `💜 Obrigado pela avaliação! O ticket fecha em 5 segundos.` });
  log(i.guild, `🔒 **Ticket fechado** #${i.channel.name} · ${n}/5 ⭐ · Cliente <@${d.dono}> · Atendente ${atendente ? `<@${atendente}>` : '—'}`);
  apagarEm(i.channel, 5000, 'Ticket avaliado');
}

async function fecharJa(i, ctx) {
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (i.user.id !== d.dono && !ehStaff(i, ctx)) return i.reply({ content: 'Só quem abriu ou a equipe pode fechar.', flags: EF });
  await i.reply({ content: '🔒 Fechando em 3 segundos…' });
  log(i.guild, `🔒 **Ticket fechado** #${i.channel.name} sem avaliação por <@${i.user.id}>. Cliente: <@${d.dono}>`);
  apagarEm(i.channel, 3000, 'Ticket fechado');
}

// ================= PLANOS =================
const planosPendentes = new Map(); // userId -> { imagem, cargoId, canalId, ate }

async function comandoPlano(i) {
  const imagem = i.options.getAttachment('imagem');
  if (imagem && !String(imagem.contentType || '').startsWith('image/')) return i.reply({ content: 'O arquivo precisa ser uma imagem.', flags: EF });
  planosPendentes.set(i.user.id, {
    imagem: imagem ? { url: imagem.url, nome: imagem.name } : null,
    cargoId: i.options.getRole('cargo')?.id || null,
    canalId: i.options.getChannel('canal')?.id || null,
    ate: Date.now() + 15 * 60_000,
  });
  const campo = (id, label, estilo, obrig, max, ph) =>
    new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(estilo).setRequired(obrig).setMaxLength(max).setPlaceholder(ph)
    );
  const modal = new ModalBuilder()
    .setCustomId('pl:modal')
    .setTitle('Novo plano')
    .addComponents(
      campo('titulo', 'Nome do plano', TextInputStyle.Short, true, 100, 'Ex: Plano Premium'),
      campo('preco', 'Preço', TextInputStyle.Short, true, 60, 'Ex: R$ 15,00 / mês'),
      campo('descricao', 'Descrição', TextInputStyle.Paragraph, true, 1500, 'Explique o que o plano oferece'),
      campo('beneficios', 'Benefícios (um por linha, opcional)', TextInputStyle.Paragraph, false, 1000, 'Bot 24h online\nSuporte prioritário'),
      campo('botao', 'Texto do botão (opcional)', TextInputStyle.Short, false, 40, 'Comprar')
    );
  await i.showModal(modal);
}

async function postarPlano(i) {
  const pend = planosPendentes.get(i.user.id);
  planosPendentes.delete(i.user.id);
  if (!pend || pend.ate < Date.now()) return i.reply({ content: 'Demorou demais. Use /plano de novo.', flags: EF });
  await i.deferReply({ flags: EF });

  const titulo = i.fields.getTextInputValue('titulo').trim();
  const preco = i.fields.getTextInputValue('preco').trim();
  const descricao = i.fields.getTextInputValue('descricao').trim();
  const beneficios = (i.fields.getTextInputValue('beneficios') || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const botao = (i.fields.getTextInputValue('botao') || '').trim() || 'Comprar';

  const canal = (pend.canalId && i.guild.channels.cache.get(pend.canalId)) || acharTexto(i.guild, 'planos') || i.channel;

  const embed = new EmbedBuilder().setColor(COR).setTitle(titulo).setDescription(descricao).addFields({ name: '💰 Preço', value: preco, inline: true }).setFooter({ text: 'BOTS STORE · clique no botão pra comprar' });
  if (beneficios.length) embed.addFields({ name: '✨ O que vem no plano', value: beneficios.map((b) => `✅ ${b}`).join('\n').slice(0, 1024) });

  const files = [];
  if (pend.imagem) {
    try {
      const r = await fetch(pend.imagem.url);
      const buf = Buffer.from(await r.arrayBuffer());
      const ext = (pend.imagem.nome.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
      files.push({ attachment: buf, name: `plano.${ext}` });
      embed.setImage(`attachment://plano.${ext}`);
    } catch {
      embed.setImage(pend.imagem.url);
    }
  }

  const msg = await canal.send({
    content: pend.cargoId ? `<@&${pend.cargoId}>` : undefined,
    allowedMentions: { roles: pend.cargoId ? [pend.cargoId] : [] },
    embeds: [embed],
    files,
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:abrir:compra').setLabel(botao).setEmoji('🛒').setStyle(ButtonStyle.Success))],
  });
  await i.editReply(`✅ Plano postado: ${msg.url}`);
}

// ================= BLOQUEAR CANAL =================
const TRAVAR = ['SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'CreatePrivateThreads', 'AddReactions', 'Speak', 'Stream', 'SendVoiceMessages'].filter((k) => P[k] !== undefined);
const objTravar = (valor) => Object.fromEntries(TRAVAR.map((k) => [k, valor]));

async function bloquear(i, ctx) {
  const ch = i.options.getChannel?.('canal') || i.channel;
  const motivo = i.options.getString?.('motivo') || null;
  store.data.bloqueios = store.data.bloqueios || {};
  if (store.data.bloqueios[ch.id]) return i.reply({ content: `${ch} já está bloqueado.`, flags: EF });
  await i.deferReply({ flags: EF });

  // guarda as permissões de antes pra voltar igualzinho no /desbloquear
  store.data.bloqueios[ch.id] = ch.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString() }));
  store.salvar();

  const staff = new Set(idsStaff(i.guild));
  const meId = i.guild.members.me.id;
  await ch.permissionOverwrites.edit(i.guild.roles.everyone.id, objTravar(false), { type: 0, reason: `Bloqueado por ${i.user.username}` });
  for (const o of ch.permissionOverwrites.cache.values()) {
    if (o.id === i.guild.roles.everyone.id || o.id === meId || staff.has(o.id)) continue;
    await ch.permissionOverwrites.edit(o.id, objTravar(false), { type: o.type }).catch(() => {});
  }
  for (const id of staff) await ch.permissionOverwrites.edit(id, { SendMessages: true, Speak: true }, { type: 0 }).catch(() => {});
  await ch.permissionOverwrites.edit(meId, { ViewChannel: true, SendMessages: true }, { type: 1 }).catch(() => {});

  if (ch.isTextBased?.()) {
    await ch
      .send({ embeds: [new EmbedBuilder().setColor(0xef4444).setTitle('🔒 Canal bloqueado').setDescription(`Só a equipe pode escrever aqui agora.${motivo ? `\n**Motivo:** ${motivo}` : ''}`)] })
      .catch(() => {});
  }
  await i.editReply(`🔒 ${ch} bloqueado. Use /desbloquear pra liberar.`);
  log(i.guild, `🔒 **Canal bloqueado** ${ch} por <@${i.user.id}>${motivo ? ` · ${motivo}` : ''}`);
}

async function desbloquear(i) {
  const ch = i.options.getChannel?.('canal') || i.channel;
  const antes = store.data.bloqueios?.[ch.id];
  if (!antes) return i.reply({ content: `${ch} não foi bloqueado pelo /bloquear.`, flags: EF });
  await i.deferReply({ flags: EF });
  await ch.permissionOverwrites.set(antes.map((o) => ({ id: o.id, type: o.type, allow: BigInt(o.allow), deny: BigInt(o.deny) })), `Desbloqueado por ${i.user.username}`);
  delete store.data.bloqueios[ch.id];
  store.salvar();
  if (ch.isTextBased?.()) await ch.send({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle('🔓 Canal desbloqueado').setDescription('Todo mundo pode escrever de novo.')] }).catch(() => {});
  await i.editReply(`🔓 ${ch} desbloqueado.`);
  log(i.guild, `🔓 **Canal desbloqueado** ${ch} por <@${i.user.id}>`);
}

// ================= SÓ LEITURA (pessoas) =================
const canaisParaLeitura = (guild) =>
  guild.channels.cache.filter((c) => c.type !== ChannelType.GuildCategory && c.permissionOverwrites && !lerTicket(c));

async function aplicarLeitura(guild, userId) {
  let n = 0;
  for (const c of canaisParaLeitura(guild).values()) {
    try {
      await c.permissionOverwrites.edit(userId, objTravar(false), { type: 1, reason: 'Modo só leitura' });
      n++;
    } catch {}
  }
  return n;
}

async function tirarLeitura(guild, userId) {
  let n = 0;
  for (const c of guild.channels.cache.values()) {
    const o = c.permissionOverwrites?.cache.get(userId);
    if (!o || lerTicket(c)) continue;
    try {
      await c.permissionOverwrites.edit(userId, objTravar(null), { type: 1 });
      const depois = c.permissionOverwrites.cache.get(userId);
      if (depois && depois.allow.bitfield === 0n && depois.deny.bitfield === 0n) await c.permissionOverwrites.delete(userId);
      n++;
    } catch {}
  }
  return n;
}

async function reaplicarLeitura(guild) {
  const lista = store.data.leitura?.[guild.id] || {};
  for (const uid of Object.keys(lista)) await aplicarLeitura(guild, uid);
}

async function leitura(i, ctx) {
  const sub = i.options.getSubcommand();
  store.data.leitura = store.data.leitura || {};
  const lista = (store.data.leitura[i.guildId] = store.data.leitura[i.guildId] || {});

  if (sub === 'lista') {
    const itens = Object.entries(lista);
    return i.reply({
      content: itens.length ? `🔇 **Só leitura (${itens.length}):**\n${itens.map(([id, x]) => `• <@${id}>${x.motivo ? ` — ${x.motivo}` : ''}`).join('\n')}`.slice(0, 1990) : 'Ninguém está no modo só leitura.',
      flags: EF,
      allowedMentions: { parse: [] },
    });
  }

  const alvo = i.options.getUser('usuario', true);
  if (sub === 'adicionar') {
    if (alvo.bot) return i.reply({ content: 'Não dá pra usar em bots.', flags: EF });
    if (alvo.id === i.user.id) return i.reply({ content: 'Você não pode usar em si mesmo.', flags: EF });
    if (alvo.id === i.guild.ownerId) return i.reply({ content: 'Não dá pra usar no dono do servidor.', flags: EF });
    await i.deferReply({ flags: EF });
    const motivo = i.options.getString('motivo') || '';
    lista[alvo.id] = { por: i.user.id, motivo, em: Date.now() };
    store.salvar();
    const n = await aplicarLeitura(i.guild, alvo.id);
    await i.editReply(`🔇 <@${alvo.id}> agora só pode **ver** os canais (${n} canais). Use \`/leitura remover\` pra liberar.`);
    log(i.guild, `🔇 **Só leitura** <@${alvo.id}> por <@${i.user.id}>${motivo ? ` · ${motivo}` : ''}`);
  }

  if (sub === 'remover') {
    await i.deferReply({ flags: EF });
    delete lista[alvo.id];
    store.salvar();
    const n = await tirarLeitura(i.guild, alvo.id);
    await i.editReply(`🔊 <@${alvo.id}> pode escrever de novo (${n} canais liberados).`);
    log(i.guild, `🔊 **Saiu do só leitura** <@${alvo.id}> por <@${i.user.id}>`);
  }
}

// ================= ROTEADOR =================
async function comando(i, ctx) {
  switch (i.commandName) {
    case 'plano':
      return comandoPlano(i);
    case 'painelticket':
      await i.channel.send(painelTicket());
      return i.reply({ content: '✅ Painel de ticket postado.', flags: EF });
    case 'bloquear':
      return bloquear(i, ctx);
    case 'desbloquear':
      return desbloquear(i, ctx);
    case 'bk':
      return store.data.bloqueios?.[i.channel.id] ? desbloquear(i, ctx) : bloquear(i, ctx);
    case 'leitura':
      return leitura(i, ctx);
  }
}

async function componente(i, ctx) {
  const id = i.customId || '';
  if (i.isButton()) {
    if (id.startsWith('tk:abrir:')) return abrirTicket(i, id.split(':')[2]);
    if (id === 'tk:assumir') return assumir(i, ctx);
    if (id === 'tk:fechar') return fechar(i, ctx);
    if (id.startsWith('tk:nota:')) return pedirComentario(i);
    if (id === 'tk:fecharja') return fecharJa(i, ctx);
  }
  if (i.isModalSubmit()) {
    if (id.startsWith('tk:coment:')) return salvarAvaliacao(i, ctx);
    if (id === 'pl:modal') return postarPlano(i);
  }
}

module.exports = { COMANDOS, NOMES, comando, componente, painelTicket, reaplicarLeitura, idsTicket, ehStaff, acharTexto, log };
