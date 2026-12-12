// Sistemas dos bots da loja (BOT1…BOT15) pro cliente usar no servidor dele:
// /ticket, /boasvindas e /embed. A configuração fica salva por bot + servidor.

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
  Routes,
} = require('discord.js');
const store = require('./store');

const EF = MessageFlags.Ephemeral;
const COR = 0x2f8bff;
const MAX_IMG = 1024 * 1024; // imagem de boas-vindas guardada no backup: até 1 MB

// ================= COMANDOS =================
const COMANDOS = [
  {
    name: 'ticket',
    description: 'Sistema de tickets do servidor',
    dm_permission: false,
    default_member_permissions: String(P.ManageGuild),
    options: [
      {
        type: 1,
        name: 'configurar',
        description: 'Define a categoria, o cargo da equipe e o canal de logs',
        options: [
          { type: 7, name: 'categoria', description: 'Categoria onde os tickets vão abrir', required: true, channel_types: [4] },
          { type: 8, name: 'equipe', description: 'Cargo que atende os tickets', required: true },
          { type: 7, name: 'logs', description: 'Canal de logs dos tickets (opcional)', required: false, channel_types: [0] },
        ],
      },
      {
        type: 1,
        name: 'painel',
        description: 'Posta o painel com o botão de abrir ticket',
        options: [
          { type: 7, name: 'canal', description: 'Onde postar (padrão: este canal)', required: false, channel_types: [0, 5] },
          { type: 3, name: 'titulo', description: 'Título do painel', required: false, max_length: 100 },
          { type: 3, name: 'descricao', description: 'Texto do painel (use \\n pra pular linha)', required: false, max_length: 1000 },
          { type: 3, name: 'botao', description: 'Texto do botão', required: false, max_length: 40 },
          { type: 11, name: 'imagem', description: 'Imagem do painel', required: false },
        ],
      },
    ],
  },
  {
    name: 'boasvindas',
    description: 'Sistema de entrada e saída de membros',
    dm_permission: false,
    default_member_permissions: String(P.ManageGuild),
    options: [
      {
        type: 1,
        name: 'configurar',
        description: 'Define os canais de entrada e saída',
        options: [
          { type: 7, name: 'entrada', description: 'Canal das mensagens de entrada', required: true, channel_types: [0, 5] },
          { type: 7, name: 'saida', description: 'Canal das mensagens de saída (opcional)', required: false, channel_types: [0, 5] },
          { type: 8, name: 'cargo', description: 'Cargo automático pra quem entra (opcional)', required: false },
          { type: 3, name: 'mensagem', description: 'Texto. Use {membro} {servidor} {total}', required: false, max_length: 500 },
          { type: 11, name: 'imagem', description: 'Imagem/banner da mensagem (até 1 MB)', required: false },
        ],
      },
      { type: 1, name: 'testar', description: 'Manda uma mensagem de teste com você' },
      { type: 1, name: 'desativar', description: 'Desliga as mensagens de entrada e saída' },
    ],
  },
  {
    name: 'embed',
    description: 'Cria ou edita mensagens em embed',
    dm_permission: false,
    default_member_permissions: String(P.ManageMessages),
    options: [
      {
        type: 1,
        name: 'criar',
        description: 'Cria uma mensagem em embed',
        options: [
          { type: 7, name: 'canal', description: 'Onde mandar (padrão: este canal)', required: false, channel_types: [0, 5] },
          { type: 3, name: 'cor', description: 'Cor em hex, ex: #2f8bff', required: false, max_length: 7 },
          { type: 11, name: 'imagem', description: 'Imagem grande', required: false },
          { type: 11, name: 'miniatura', description: 'Imagem pequena no canto', required: false },
          { type: 8, name: 'cargo', description: 'Cargo pra marcar', required: false },
        ],
      },
      {
        type: 1,
        name: 'editar',
        description: 'Edita um embed que este bot mandou',
        options: [{ type: 3, name: 'link', description: 'Link da mensagem (botão direito → Copiar link)', required: true }],
      },
    ],
  },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

// ================= dados =================
function conf(bot, guildId) {
  store.data.cfgCliente = store.data.cfgCliente || {};
  const k = `${bot.slot}:${guildId}`;
  return (store.data.cfgCliente[k] = store.data.cfgCliente[k] || {});
}

const baixar = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer());
const extDe = (nome) => (String(nome).split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
const corHex = (s) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '').trim());
  return m ? parseInt(m[1], 16) : null;
};
const quebra = (s) => String(s || '').replace(/\\n/g, '\n');
const ehImagem = (a) => a && String(a.contentType || '').startsWith('image/');

// ================= TICKET =================
const RX = /ct\|(\d+)\|(\d+)/;
const lerTicket = (ch) => {
  const m = RX.exec(ch?.topic || '');
  return m ? { dono: m[1], atendente: m[2] !== '0' ? m[2] : null } : null;
};
const topico = (d) => `🎫 Ticket · não edite: ct|${d.dono}|${d.atendente || '0'}`;

function ehEquipe(i, c) {
  if (i.memberPermissions?.has(P.ManageChannels)) return true;
  const roles = Array.isArray(i.member?.roles) ? i.member.roles : i.member?._roles || [];
  return !!c.ticket?.equipe && roles.includes(c.ticket.equipe);
}

async function logTicket(guild, c, texto) {
  const ch = c.ticket?.logs && guild.channels.cache.get(c.ticket.logs);
  if (ch) await ch.send({ content: texto, allowedMentions: { parse: [] } }).catch(() => {});
}

async function ticketCmd(bot, i) {
  const c = conf(bot, i.guildId);
  const sub = i.options.getSubcommand();

  if (sub === 'configurar') {
    const cat = i.options.getChannel('categoria', true);
    const equipe = i.options.getRole('equipe', true);
    const logs = i.options.getChannel('logs');
    c.ticket = { categoria: cat.id, equipe: equipe.id, logs: logs?.id || null };
    store.salvar();
    return i.reply({
      content: `✅ Tickets configurados!\n**Categoria:** ${cat.name}\n**Equipe:** <@&${equipe.id}>\n**Logs:** ${logs ? `<#${logs.id}>` : 'nenhum'}\n\nAgora use \`/ticket painel\` no canal onde quer o botão.`,
      flags: EF,
      allowedMentions: { parse: [] },
    });
  }

  if (sub === 'painel') {
    if (!c.ticket) return i.reply({ content: 'Configure primeiro com `/ticket configurar`.', flags: EF });
    const canal = i.options.getChannel('canal') || i.channel;
    const img = i.options.getAttachment('imagem');
    await i.deferReply({ flags: EF });
    const embed = new EmbedBuilder()
      .setColor(COR)
      .setTitle(i.options.getString('titulo') || '🎫 Atendimento')
      .setDescription(quebra(i.options.getString('descricao')) || 'Precisa de ajuda? Clique no botão abaixo pra abrir um ticket.\nUm canal privado vai abrir só pra você e a equipe.');
    const files = [];
    if (ehImagem(img)) {
      const n = `painel.${extDe(img.name)}`;
      files.push({ attachment: await baixar(img.url), name: n });
      embed.setImage(`attachment://${n}`);
    }
    await canal.send({
      embeds: [embed],
      files,
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ct:abrir').setLabel(i.options.getString('botao') || 'Abrir ticket').setEmoji('📩').setStyle(ButtonStyle.Primary))],
    });
    return i.editReply(`✅ Painel postado em ${canal}.`);
  }
}

async function pedirMotivo(bot, i) {
  const c = conf(bot, i.guildId);
  if (!c.ticket) return i.reply({ content: 'Os tickets ainda não foram configurados neste servidor.', flags: EF });
  const ja = i.guild.channels.cache.find((ch) => ch.type === ChannelType.GuildText && lerTicket(ch)?.dono === i.user.id);
  if (ja) return i.reply({ content: `Você já tem um ticket aberto: ${ja}`, flags: EF });
  await i.showModal(
    new ModalBuilder()
      .setCustomId('ct:motivo')
      .setTitle('Abrir ticket')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('motivo').setLabel('Qual o motivo do ticket?').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500)
        )
      )
  );
}

async function abrirTicket(bot, i) {
  const c = conf(bot, i.guildId);
  if (!c.ticket) return i.reply({ content: 'Os tickets não estão configurados.', flags: EF });
  await i.deferReply({ flags: EF });
  const g = i.guild;
  const ja = g.channels.cache.find((ch) => ch.type === ChannelType.GuildText && lerTicket(ch)?.dono === i.user.id);
  if (ja) return i.editReply(`Você já tem um ticket aberto: ${ja}`);
  const cat = g.channels.cache.get(c.ticket.categoria);
  if (!cat) return i.editReply('A categoria de tickets foi apagada. Peça pra um admin usar `/ticket configurar` de novo.');
  const motivo = i.fields.getTextInputValue('motivo');
  const me = g.members.me.id;
  const ch = await g.channels.create({
    name: `ticket-${i.user.username}`.slice(0, 90),
    type: ChannelType.GuildText,
    parent: cat.id,
    topic: topico({ dono: i.user.id }),
    permissionOverwrites: [
      { id: g.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
      { id: i.user.id, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
      { id: c.ticket.equipe, type: 0, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
      { id: me, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.EmbedLinks] },
    ],
  });
  await ch.send({
    content: `<@${i.user.id}> <@&${c.ticket.equipe}>`,
    allowedMentions: { users: [i.user.id], roles: [c.ticket.equipe] },
    embeds: [new EmbedBuilder().setColor(COR).setTitle('🎫 Ticket aberto').setDescription(`Olá <@${i.user.id}>! A equipe já vai te atender.\n\n**Motivo:**\n> ${motivo.replace(/\n/g, '\n> ')}`).setTimestamp()],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ct:assumir').setLabel('Assumir').setEmoji('🙋').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('ct:fechar').setLabel('Fechar').setEmoji('🔒').setStyle(ButtonStyle.Danger)
      ),
    ],
  });
  await i.editReply(`✅ Ticket aberto: ${ch}`);
  logTicket(g, c, `🎫 Ticket aberto ${ch} por <@${i.user.id}> · ${motivo.slice(0, 200)}`);
}

async function assumir(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (!ehEquipe(i, c)) return i.reply({ content: 'Só a equipe pode assumir.', flags: EF });
  if (d.atendente) return i.reply({ content: `Já foi assumido por <@${d.atendente}>.`, flags: EF });
  d.atendente = i.user.id;
  await i.reply(`🙋 <@${i.user.id}> assumiu este ticket.`);
  i.channel.setTopic(topico(d)).catch(() => {});
}

async function fechar(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (i.user.id !== d.dono && !ehEquipe(i, c)) return i.reply({ content: 'Só quem abriu ou a equipe pode fechar.', flags: EF });
  await i.reply('🔒 Fechando o ticket em 5 segundos…');
  logTicket(i.guild, c, `🔒 Ticket #${i.channel.name} fechado por <@${i.user.id}> · cliente <@${d.dono}> · atendente ${d.atendente ? `<@${d.atendente}>` : '—'}`);
  const ch = i.channel;
  setTimeout(() => ch.delete('Ticket fechado').catch(() => {}), 5000);
}

// ================= BOAS-VINDAS =================
function montarEntrada(bot, guild, user, joinedTs, c) {
  const b = c.boas || {};
  const ts = Math.floor((joinedTs || Date.now()) / 1000);
  const texto = (b.mensagem || 'Seja bem-vindo(a), {membro}! Agora somos **{total}** membros.')
    .replace(/\{membro\}/g, `<@${user.id}>`)
    .replace(/\{servidor\}/g, guild.name)
    .replace(/\{total\}/g, String(guild.memberCount));
  const embed = new EmbedBuilder()
    .setColor(COR)
    .setAuthor({ name: guild.name, iconURL: guild.iconURL({ size: 128 }) || undefined })
    .setTitle(`👋 ${user.globalName || user.username} entrou!`)
    .setDescription(texto)
    .setThumbnail(user.displayAvatarURL({ size: 512 }))
    .addFields(
      { name: '👤 Nome', value: `${user.globalName || user.username}\n\`@${user.username}\``, inline: true },
      { name: '🆔 ID', value: `\`${user.id}\``, inline: true },
      { name: '📅 Entrou em', value: `<t:${ts}:f>`, inline: true },
      { name: '🗓️ Conta criada', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true }
    )
    .setFooter({ text: `Membro #${guild.memberCount}`, iconURL: guild.iconURL({ size: 64 }) || undefined })
    .setTimestamp();
  const files = [];
  if (b.imagem?.dados) {
    const n = `boasvindas.${b.imagem.ext || 'png'}`;
    files.push({ attachment: Buffer.from(b.imagem.dados, 'base64'), name: n });
    embed.setImage(`attachment://${n}`);
  } else {
    const banner = bot.client.user.bannerURL?.({ size: 1024 });
    if (banner) embed.setImage(banner);
  }
  return { content: `<@${user.id}>`, embeds: [embed], files, allowedMentions: { users: [user.id] } };
}

async function boasCmd(bot, i) {
  const c = conf(bot, i.guildId);
  const sub = i.options.getSubcommand();

  if (sub === 'configurar') {
    const entrada = i.options.getChannel('entrada', true);
    const saida = i.options.getChannel('saida');
    const cargo = i.options.getRole('cargo');
    const img = i.options.getAttachment('imagem');
    if (img && !ehImagem(img)) return i.reply({ content: 'O arquivo precisa ser uma imagem.', flags: EF });
    if (img && img.size > MAX_IMG) return i.reply({ content: 'A imagem pode ter no máximo 1 MB. Diminua e tente de novo.', flags: EF });
    await i.deferReply({ flags: EF });
    const antigo = c.boas || {};
    c.boas = {
      entrada: entrada.id,
      saida: saida?.id || null,
      cargo: cargo?.id || null,
      mensagem: quebra(i.options.getString('mensagem')) || antigo.mensagem || '',
      imagem: img ? { dados: (await baixar(img.url)).toString('base64'), ext: extDe(img.name) } : antigo.imagem || null,
    };
    store.salvar();
    let aviso = '';
    if (cargo) {
      const me = i.guild.members.me;
      if (cargo.managed || cargo.position >= me.roles.highest.position) aviso = `\n⚠️ Meu cargo precisa ficar **acima** de <@&${cargo.id}> pra eu conseguir dar ele.`;
    }
    if (bot.semMembros) aviso += '\n⚠️ A "Intenção dos membros do servidor" deste bot está desligada. Peça pro dono da BOTS STORE ligar.';
    return i.editReply({
      content: `✅ Boas-vindas configurado!\n**Entrada:** <#${entrada.id}>\n**Saída:** ${saida ? `<#${saida.id}>` : 'desligada'}\n**Cargo automático:** ${cargo ? `<@&${cargo.id}>` : 'nenhum'}${aviso}\n\nUse \`/boasvindas testar\` pra ver como fica.`,
      allowedMentions: { parse: [] },
    });
  }

  if (sub === 'testar') {
    if (!c.boas?.entrada) return i.reply({ content: 'Configure primeiro com `/boasvindas configurar`.', flags: EF });
    const canal = i.guild.channels.cache.get(c.boas.entrada);
    if (!canal) return i.reply({ content: 'O canal de entrada foi apagado. Configure de novo.', flags: EF });
    await canal.send(montarEntrada(bot, i.guild, i.user, Date.now(), c));
    return i.reply({ content: `✅ Teste mandado em ${canal}.`, flags: EF });
  }

  if (sub === 'desativar') {
    delete c.boas;
    store.salvar();
    return i.reply({ content: '🛑 Entrada e saída desativadas.', flags: EF });
  }
}

async function entrou(bot, member) {
  const c = conf(bot, member.guild.id);
  if (!c.boas?.entrada) return;
  const g = member.guild;
  if (c.boas.cargo && !member.user.bot) {
    await g.client.rest.put(Routes.guildMemberRole(g.id, member.id, c.boas.cargo), { reason: 'Cargo automático' }).catch(() => {});
  }
  const canal = g.channels.cache.get(c.boas.entrada);
  if (canal) await canal.send(montarEntrada(bot, g, member.user, member.joinedTimestamp, c)).catch(() => {});
}

async function saiu(bot, member) {
  const c = conf(bot, member.guild.id);
  const canal = c.boas?.saida && member.guild.channels.cache.get(c.boas.saida);
  if (!canal || !member.user) return;
  const u = member.user;
  const g = member.guild;
  const embed = new EmbedBuilder()
    .setColor(0xef4444)
    .setAuthor({ name: g.name, iconURL: g.iconURL({ size: 128 }) || undefined })
    .setTitle(`🚪 ${u.globalName || u.username} saiu`)
    .setThumbnail(u.displayAvatarURL({ size: 512 }))
    .addFields(
      { name: '👤 Nome', value: `${u.globalName || u.username}\n\`@${u.username}\``, inline: true },
      { name: '🆔 ID', value: `\`${u.id}\``, inline: true },
      { name: '📅 Saiu em', value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true }
    )
    .setFooter({ text: `Agora somos ${g.memberCount} membros` })
    .setTimestamp();
  await canal.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
}

// ================= EMBED =================
const pendentesEmbed = new Map(); // `${slot}:${userId}` -> dados

function modalEmbed(id, atual = {}) {
  const linha = (cid, label, estilo, obrig, max, valor) => {
    const t = new TextInputBuilder().setCustomId(cid).setLabel(label).setStyle(estilo).setRequired(obrig).setMaxLength(max);
    if (valor) t.setValue(String(valor).slice(0, max));
    return new ActionRowBuilder().addComponents(t);
  };
  return new ModalBuilder()
    .setCustomId(id)
    .setTitle(id.startsWith('ce:edit') ? 'Editar embed' : 'Criar embed')
    .addComponents(
      linha('titulo', 'Título (opcional)', TextInputStyle.Short, false, 256, atual.title),
      linha('descricao', 'Texto', TextInputStyle.Paragraph, true, 4000, atual.description),
      linha('rodape', 'Rodapé (opcional)', TextInputStyle.Short, false, 200, atual.footer?.text)
    );
}

async function embedCmd(bot, i) {
  const sub = i.options.getSubcommand();
  if (sub === 'criar') {
    const img = i.options.getAttachment('imagem');
    const mini = i.options.getAttachment('miniatura');
    const cor = i.options.getString('cor');
    if (cor && corHex(cor) === null) return i.reply({ content: 'Cor inválida. Use no formato `#2f8bff`.', flags: EF });
    pendentesEmbed.set(`${bot.slot}:${i.user.id}`, {
      canalId: i.options.getChannel('canal')?.id || i.channelId,
      cor: corHex(cor) ?? COR,
      img: ehImagem(img) ? { url: img.url, nome: img.name } : null,
      mini: ehImagem(mini) ? { url: mini.url, nome: mini.name } : null,
      cargoId: i.options.getRole('cargo')?.id || null,
      ate: Date.now() + 15 * 60_000,
    });
    return i.showModal(modalEmbed('ce:criar'));
  }

  if (sub === 'editar') {
    const m = /channels\/(\d+)\/(\d+)\/(\d+)/.exec(i.options.getString('link', true));
    if (!m || m[1] !== i.guildId) return i.reply({ content: 'Link inválido. Clique com o botão direito na mensagem → Copiar link.', flags: EF });
    const canal = i.guild.channels.cache.get(m[2]);
    const msg = canal && (await canal.messages.fetch(m[3]).catch(() => null));
    if (!msg) return i.reply({ content: 'Não achei essa mensagem.', flags: EF });
    if (msg.author.id !== bot.client.user.id) return i.reply({ content: 'Só dá pra editar embeds que **eu** mandei.', flags: EF });
    if (!msg.embeds[0]) return i.reply({ content: 'Essa mensagem não tem embed.', flags: EF });
    return i.showModal(modalEmbed(`ce:edit:${m[2]}:${m[3]}`, msg.embeds[0].data));
  }
}

async function enviarEmbed(bot, i) {
  const k = `${bot.slot}:${i.user.id}`;
  const p = pendentesEmbed.get(k);
  pendentesEmbed.delete(k);
  if (!p || p.ate < Date.now()) return i.reply({ content: 'Demorou demais. Use /embed criar de novo.', flags: EF });
  await i.deferReply({ flags: EF });
  const e = new EmbedBuilder().setColor(p.cor).setDescription(i.fields.getTextInputValue('descricao'));
  const titulo = i.fields.getTextInputValue('titulo');
  const rodape = i.fields.getTextInputValue('rodape');
  if (titulo) e.setTitle(titulo);
  if (rodape) e.setFooter({ text: rodape });
  const files = [];
  if (p.img) {
    const n = `imagem.${extDe(p.img.nome)}`;
    files.push({ attachment: await baixar(p.img.url), name: n });
    e.setImage(`attachment://${n}`);
  }
  if (p.mini) {
    const n = `mini.${extDe(p.mini.nome)}`;
    files.push({ attachment: await baixar(p.mini.url), name: n });
    e.setThumbnail(`attachment://${n}`);
  }
  const canal = i.guild.channels.cache.get(p.canalId) || i.channel;
  const msg = await canal.send({
    content: p.cargoId ? `<@&${p.cargoId}>` : undefined,
    allowedMentions: { roles: p.cargoId ? [p.cargoId] : [] },
    embeds: [e],
    files,
  });
  await i.editReply(`✅ Embed enviado: ${msg.url}\nPra editar depois: \`/embed editar link:${msg.url}\``);
}

async function editarEmbed(bot, i) {
  const [, , canalId, msgId] = i.customId.split(':');
  const canal = i.guild.channels.cache.get(canalId);
  const msg = canal && (await canal.messages.fetch(msgId).catch(() => null));
  if (!msg) return i.reply({ content: 'A mensagem não existe mais.', flags: EF });
  const e = EmbedBuilder.from(msg.embeds[0]).setDescription(i.fields.getTextInputValue('descricao'));
  const titulo = i.fields.getTextInputValue('titulo');
  const rodape = i.fields.getTextInputValue('rodape');
  e.setTitle(titulo || null);
  e.setFooter(rodape ? { text: rodape } : null);
  await msg.edit({ embeds: [e, ...msg.embeds.slice(1)] });
  return i.reply({ content: `✅ Embed editado: ${msg.url}`, flags: EF });
}

// ================= roteador =================
async function comando(bot, i) {
  if (i.commandName === 'ticket') return ticketCmd(bot, i);
  if (i.commandName === 'boasvindas') return boasCmd(bot, i);
  if (i.commandName === 'embed') return embedCmd(bot, i);
}

async function componente(bot, i) {
  const id = i.customId || '';
  if (i.isButton()) {
    if (id === 'ct:abrir') return pedirMotivo(bot, i);
    if (id === 'ct:assumir') return assumir(bot, i);
    if (id === 'ct:fechar') return fechar(bot, i);
  }
  if (i.isModalSubmit()) {
    if (id === 'ct:motivo') return abrirTicket(bot, i);
    if (id === 'ce:criar') return enviarEmbed(bot, i);
    if (id.startsWith('ce:edit:')) return editarEmbed(bot, i);
  }
}

module.exports = { COMANDOS, NOMES, comando, componente, entrou, saiu };
