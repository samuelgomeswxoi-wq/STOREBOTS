// Entrada, saída, rastreio de convites e metas (roda no bot dos comandos).

const { EmbedBuilder, PermissionFlagsBits: P, MessageFlags, ChannelType } = require('discord.js');
const cfg = require('./config');
const store = require('./store');
const setup = require('./setup');

const EF = MessageFlags.Ephemeral;
const DIA = 86_400_000;
const IDADE_MINIMA = 3 * DIA; // contas mais novas que isso não contam pra meta (anti-fake)

const COMANDOS = [
  {
    name: 'convites',
    description: 'Mostra quantos convites alguém tem',
    dm_permission: false,
    options: [{ type: 6, name: 'usuario', description: 'Quem (padrão: você)', required: false }],
  },
  { name: 'rankingconvites', description: 'Top 10 de quem mais convidou', dm_permission: false },
  {
    name: 'meta',
    description: 'Meta de convites: quem bater primeiro ganha',
    dm_permission: false,
    options: [
      {
        type: 1,
        name: 'definir',
        description: 'Cria uma meta nova (zera a contagem da meta)',
        options: [
          { type: 4, name: 'quantidade', description: 'Quantos convites pra bater a meta', required: true, min_value: 1, max_value: 10000 },
          { type: 3, name: 'premio', description: 'Prêmio (opcional)', required: false, max_length: 150 },
        ],
      },
      { type: 1, name: 'ver', description: 'Mostra a meta atual e o top 5' },
      { type: 1, name: 'cancelar', description: 'Cancela a meta atual' },
    ],
  },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

// ---------------- dados ----------------
function dados(guildId) {
  store.data.convites = store.data.convites || {};
  const d = (store.data.convites[guildId] = store.data.convites[guildId] || {});
  d.contagem = d.contagem || {}; // inviterId -> { total, sairam }
  d.quem = d.quem || {}; // memberId -> { por, em, conta }
  return d;
}
const validos = (c) => (c ? c.total - c.sairam : 0);

// ---------------- cache de convites ----------------
const cacheConvites = new Map(); // guildId -> Map(code -> uses)

async function carregarConvites(guild) {
  try {
    const invs = await guild.invites.fetch();
    cacheConvites.set(guild.id, new Map(invs.map((i) => [i.code, { uses: i.uses || 0, inviter: i.inviter?.id || null }])));
  } catch {
    cacheConvites.set(guild.id, cacheConvites.get(guild.id) || new Map());
  }
}

async function descobrirConvite(guild) {
  const antes = cacheConvites.get(guild.id) || new Map();
  let invs;
  try {
    invs = await guild.invites.fetch();
  } catch {
    return null;
  }
  let achado = null;
  for (const i of invs.values()) {
    const a = antes.get(i.code);
    if ((i.uses || 0) > (a?.uses || 0)) {
      achado = { code: i.code, inviter: i.inviter?.id || null };
      break;
    }
  }
  if (!achado) {
    // convite de uso único que sumiu depois de usado
    for (const [code, a] of antes) if (!invs.has(code) && a.inviter) { achado = { code, inviter: a.inviter }; break; }
  }
  cacheConvites.set(guild.id, new Map(invs.map((i) => [i.code, { uses: i.uses || 0, inviter: i.inviter?.id || null }])));
  return achado;
}

// ---------------- canais ----------------
const acharCanal = (guild, trecho) => guild.channels.cache.find((c) => c.type === ChannelType.GuildText && setup.norm(c.name).includes(trecho));

function bannerBase(principal) {
  const u = principal?.client?.user;
  return u?.bannerURL?.({ size: 1024 }) || store.data.perfis?.[principal?.slot]?.banner || `${cfg.PUBLIC_URL}/banner.png`;
}

// ---------------- eventos ----------------
async function entrou(member, ctx) {
  const guild = member.guild;
  const user = member.user;
  const d = dados(guild.id);
  const agora = Date.now();
  const contaNova = agora - user.createdTimestamp < IDADE_MINIMA;

  let convite = null;
  if (!user.bot) convite = await descobrirConvite(guild);
  const voltou = !!d.quem[user.id];
  let por = convite?.inviter || null;
  if (por === user.id) por = null;

  if (por && !voltou) {
    const c = (d.contagem[por] = d.contagem[por] || { total: 0, sairam: 0 });
    c.total++;
    d.quem[user.id] = { por, em: agora, conta: contaNova ? 'nova' : 'ok' };
    if (d.meta && !d.meta.vencedor && !contaNova) {
      d.meta.pontos = d.meta.pontos || {};
      d.meta.pontos[por] = (d.meta.pontos[por] || 0) + 1;
    }
  } else if (!voltou) {
    d.quem[user.id] = { por: null, em: agora, conta: contaNova ? 'nova' : 'ok' };
  }
  store.salvar();

  // ---- canal de entrada ----
  const canal = acharCanal(guild, 'entrada');
  if (canal) {
    const ts = Math.floor((member.joinedTimestamp || agora) / 1000);
    const origem = por ? `<@${por}> (${validos(d.contagem[por])} convites)` : convite ? 'Convite sem dono' : user.bot ? 'Bot adicionado' : 'Site / link direto';
    const embed = new EmbedBuilder()
      .setColor(0x2f8bff)
      .setAuthor({ name: guild.name, iconURL: guild.iconURL({ size: 128 }) || undefined })
      .setTitle(`👋 Bem-vindo(a), ${user.globalName || user.username}!`)
      .setDescription(`<@${user.id}> acabou de chegar! Agora somos **${guild.memberCount}** membros.\nLeia as regras e faça a verificação pelo site pra liberar os canais.`)
      .setThumbnail(user.displayAvatarURL({ size: 512 }))
      .addFields(
        { name: '👤 Nome', value: `${user.globalName || user.username}\n\`@${user.username}\``, inline: true },
        { name: '🆔 ID', value: `\`${user.id}\``, inline: true },
        { name: '📅 Entrou em', value: `<t:${ts}:f>\n<t:${ts}:R>`, inline: true },
        { name: '🗓️ Conta criada', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>${contaNova ? ' ⚠️ conta nova' : ''}`, inline: true },
        { name: '🎟️ Convidado por', value: voltou ? 'Voltou pro servidor' : origem, inline: true }
      )
      .setImage(bannerBase(ctx.principal()))
      .setFooter({ text: `Membro #${guild.memberCount}`, iconURL: guild.iconURL({ size: 64 }) || undefined })
      .setTimestamp();
    await canal.send({ content: `<@${user.id}>`, embeds: [embed], allowedMentions: { users: [user.id] } }).catch(() => {});
  }

  // ---- canal de convites ----
  const cc = acharCanal(guild, 'convites');
  if (cc && por && !voltou) {
    let txt = `🎟️ <@${user.id}> entrou convidado por <@${por}> · agora tem **${validos(d.contagem[por])}** convites.`;
    if (contaNova) txt += ' ⚠️ Conta nova: não conta pra meta.';
    if (d.meta && !d.meta.vencedor) txt += `\n🎯 Meta: **${d.meta.pontos?.[por] || 0}/${d.meta.alvo}**`;
    await cc.send({ content: txt, allowedMentions: { parse: [] } }).catch(() => {});
  }

  // ---- meta batida? ----
  if (por && d.meta && !d.meta.vencedor && (d.meta.pontos?.[por] || 0) >= d.meta.alvo) {
    d.meta.vencedor = por;
    d.meta.fim = Date.now();
    store.salvar();
    await avisarMeta(guild, por, d.meta, ctx);
  }
}

async function avisarMeta(guild, vencedor, meta, ctx) {
  const embed = new EmbedBuilder()
    .setColor(0xf5c542)
    .setTitle('🏆 META DE CONVITES BATIDA!')
    .setDescription(`<@${vencedor}> foi o primeiro a chegar em **${meta.alvo} convites**!${meta.premio ? `\n🎁 **Prêmio:** ${meta.premio}` : ''}`)
    .setTimestamp();
  const cc = acharCanal(guild, 'convites');
  if (cc) await cc.send({ content: `🎉 Parabéns <@${vencedor}>!`, embeds: [embed], allowedMentions: { users: [vencedor] } }).catch(() => {});

  // notifica o dono: DM + ping no #logs
  const avisar = new Set([guild.ownerId, ...cfg.ADMIN_IDS].filter(Boolean));
  for (const id of avisar) {
    const u = await guild.client.users.fetch(id).catch(() => null);
    await u?.send({ content: `🏆 **Meta batida no ${guild.name}!**\n<@${vencedor}> chegou em **${meta.alvo}** convites primeiro.${meta.premio ? `\nPrêmio: ${meta.premio}` : ''}` }).catch(() => {});
  }
  const logs = acharCanal(guild, 'logs');
  if (logs) await logs.send({ content: `${[...avisar].map((id) => `<@${id}>`).join(' ')} 🏆 <@${vencedor}> bateu a meta de **${meta.alvo}** convites!`, allowedMentions: { users: [...avisar] } }).catch(() => {});
}

async function saiu(member, ctx) {
  const guild = member.guild;
  const user = member.user;
  if (!user) return;
  const d = dados(guild.id);
  const q = d.quem[user.id];
  if (q?.por && d.contagem[q.por]) {
    d.contagem[q.por].sairam++;
    if (d.meta && !d.meta.vencedor && q.em >= d.meta.inicio && q.conta !== 'nova' && d.meta.pontos?.[q.por]) d.meta.pontos[q.por]--;
    store.salvar();
  }

  const canal = acharCanal(guild, 'saida');
  if (canal) {
    const agora = Math.floor(Date.now() / 1000);
    const entrouEm = member.joinedTimestamp || q?.em;
    const embed = new EmbedBuilder()
      .setColor(0xef4444)
      .setAuthor({ name: guild.name, iconURL: guild.iconURL({ size: 128 }) || undefined })
      .setTitle(`🚪 ${user.globalName || user.username} saiu do servidor`)
      .setThumbnail(user.displayAvatarURL({ size: 512 }))
      .addFields(
        { name: '👤 Nome', value: `${user.globalName || user.username}\n\`@${user.username}\``, inline: true },
        { name: '🆔 ID', value: `\`${user.id}\``, inline: true },
        { name: '📅 Saiu em', value: `<t:${agora}:f>`, inline: true },
        { name: '⏳ Tinha entrado', value: entrouEm ? `<t:${Math.floor(entrouEm / 1000)}:R>` : 'Desconhecido', inline: true },
        { name: '🎟️ Convidado por', value: q?.por ? `<@${q.por}>` : '—', inline: true }
      )
      .setFooter({ text: `Agora somos ${guild.memberCount} membros`, iconURL: guild.iconURL({ size: 64 }) || undefined })
      .setTimestamp();
    await canal.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
  }
}

// ---------------- comandos ----------------
function ehStaff(i, ctx) {
  if (ctx.ehDonoDiscord(i.user) || i.memberPermissions?.has(P.ManageGuild)) return true;
  const staff = setup.CARGOS.filter((c) => setup.STAFF.includes(c.k)).map((c) => setup.acharCargo(i.guild, c)?.id).filter(Boolean);
  const roles = Array.isArray(i.member?.roles) ? i.member.roles : i.member?._roles || [];
  return roles.some((r) => staff.includes(r));
}

function top(obj, n) {
  return Object.entries(obj || {})
    .map(([id, v]) => [id, typeof v === 'number' ? v : validos(v)])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}
const medalha = (k) => ['🥇', '🥈', '🥉'][k] || `**${k + 1}.**`;

async function comando(i, ctx) {
  const d = dados(i.guildId);

  if (i.commandName === 'convites') {
    const u = i.options.getUser('usuario') || i.user;
    const c = d.contagem[u.id] || { total: 0, sairam: 0 };
    const meta = d.meta && !d.meta.vencedor ? `\n🎯 Meta: **${d.meta.pontos?.[u.id] || 0}/${d.meta.alvo}**` : '';
    return i.reply({ content: `🎟️ <@${u.id}> tem **${validos(c)}** convites válidos (${c.total} entraram, ${c.sairam} saíram).${meta}`, allowedMentions: { parse: [] } });
  }

  if (i.commandName === 'rankingconvites') {
    const t = top(d.contagem, 10);
    const embed = new EmbedBuilder()
      .setColor(0x2f8bff)
      .setTitle('🏆 Ranking de convites')
      .setDescription(t.length ? t.map(([id, v], k) => `${medalha(k)} <@${id}> — **${v}** convites`).join('\n') : 'Ninguém convidou ninguém ainda.');
    return i.reply({ embeds: [embed], allowedMentions: { parse: [] } });
  }

  if (i.commandName === 'meta') {
    const sub = i.options.getSubcommand();
    if (sub === 'ver') {
      if (!d.meta) return i.reply({ content: 'Não tem meta ativa. A staff cria com `/meta definir`.', flags: EF });
      const t = top(d.meta.pontos, 5);
      const embed = new EmbedBuilder()
        .setColor(d.meta.vencedor ? 0xf5c542 : 0x2f8bff)
        .setTitle(`🎯 Meta: ${d.meta.alvo} convites`)
        .setDescription(
          (d.meta.vencedor ? `🏆 **Vencedor:** <@${d.meta.vencedor}>\n` : 'Quem chegar primeiro ganha!\n') +
            (d.meta.premio ? `🎁 **Prêmio:** ${d.meta.premio}\n` : '') +
            `\n${t.length ? t.map(([id, v], k) => `${medalha(k)} <@${id}> — **${v}/${d.meta.alvo}**`).join('\n') : 'Ninguém pontuou ainda.'}\n\n` +
            `_Contas com menos de 3 dias não contam. Quem sai do servidor desconta._`
        )
        .setFooter({ text: 'Começou' })
        .setTimestamp(d.meta.inicio);
      return i.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    }
    if (!ehStaff(i, ctx)) return i.reply({ content: 'Só a staff pode mexer na meta.', flags: EF });
    if (sub === 'definir') {
      const alvo = i.options.getInteger('quantidade', true);
      const premio = i.options.getString('premio') || '';
      d.meta = { alvo, premio, inicio: Date.now(), pontos: {}, vencedor: null, criadoPor: i.user.id };
      store.salvar();
      const cc = acharCanal(i.guild, 'convites');
      const embed = new EmbedBuilder()
        .setColor(0x2f8bff)
        .setTitle('🎯 NOVA META DE CONVITES!')
        .setDescription(`O primeiro a convidar **${alvo} pessoas** ganha!${premio ? `\n🎁 **Prêmio:** ${premio}` : ''}\n\nUse \`/convites\` pra ver os seus e \`/meta ver\` pro ranking.`);
      if (cc) await cc.send({ embeds: [embed] }).catch(() => {});
      return i.reply({ content: `✅ Meta criada: **${alvo}** convites.${cc ? ` Anunciada em ${cc}.` : ''}`, flags: EF });
    }
    if (sub === 'cancelar') {
      if (!d.meta) return i.reply({ content: 'Não tem meta.', flags: EF });
      d.meta = null;
      store.salvar();
      return i.reply({ content: '🗑️ Meta cancelada.', flags: EF });
    }
  }
}

module.exports = { COMANDOS, NOMES, comando, entrou, saiu, carregarConvites, cacheConvites };
