// 🛡️ Segurança + Backup (bot de tag #6641, achado sozinho pela tag)
// - /backup ativar|agora|desativar  → salva a estrutura do servidor num canal (.json)
// - /construir                       → recria o que sumiu a partir do último backup
// - /seguranca status|ligar          → anti-nuke, anti-spam e anti-link
// Só o dono do servidor e o dono da BOTS STORE usam esses comandos.
//
// Bots de log: um bot que manda muita mensagem NUM canal só nunca é punido.
// Bot só é silenciado se espalhar a mesma mensagem por vários canais,
// marcar @everyone várias vezes, mandar convite de servidor ou link +18.

const crypto = require('crypto');
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder,
  MessageFlags, ChannelType, PermissionFlagsBits: P, AuditLogEvent: A, OverwriteType,
} = require('discord.js');
const store = require('./store');
const cfg = require('./config');

const EF = MessageFlags.Ephemeral;
const COR = 0xed4245;
let nossosIds = () => new Set();

// ---------------- config por servidor ----------------
function S(gid) {
  store.data.seg = store.data.seg || {};
  const s = (store.data.seg[gid] = store.data.seg[gid] || {});
  s.prot = { antinuke: true, antispam: true, antilink: true, ...(s.prot || {}) };
  s.punidos = s.punidos || {};
  return s;
}
const ehDonoLoja = (u) => cfg.ADMIN_IDS.includes(u.id) || cfg.ADMIN_USERNAMES.includes(String(u.username).toLowerCase());
const podeUsar = (i) => i.guild?.ownerId === i.user.id || ehDonoLoja(i.user);
function imune(guild, user, member) {
  if (!user) return true;
  if (user.id === guild.ownerId || user.id === guild.client.user.id || ehDonoLoja(user)) return true;
  if (nossosIds().has(user.id)) return true;
  return false;
}

// ================= BACKUP =================
const PERIGOSAS = P.Administrator | P.ManageGuild | P.ManageChannels | P.ManageRoles | P.BanMembers | P.KickMembers | P.ManageWebhooks | P.ModerateMembers | P.MentionEveryone;

async function montarBackup(guild) {
  await guild.roles.fetch();
  await guild.channels.fetch();
  const roles = [...guild.roles.cache.values()].sort((a, b) => b.position - a.position).map((r) => ({
    id: r.id, nome: r.name, cor: r.color, separado: r.hoist, mencionavel: r.mentionable, perms: r.permissions.bitfield.toString(),
    pos: r.position, gerenciado: r.managed, everyone: r.id === guild.id, emoji: r.unicodeEmoji || null,
  }));
  const canais = [...guild.channels.cache.values()].filter((c) => !c.isThread()).sort((a, b) => a.rawPosition - b.rawPosition).map((c) => ({
    id: c.id, nome: c.name, tipo: c.type, pai: c.parentId || null, pos: c.rawPosition,
    topico: c.topic || null, nsfw: !!c.nsfw, lento: c.rateLimitPerUser || 0, bitrate: c.bitrate || null, limite: c.userLimit || 0,
    perms: [...(c.permissionOverwrites?.cache.values() || [])].map((o) => ({ id: o.id, tipo: o.type, allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString() })),
  }));
  // cargos de cada membro (pra devolver se um cargo for apagado)
  const membros = {};
  try {
    const ms = await guild.members.fetch({ time: 60000 });
    for (const m of ms.values()) {
      const rs = m.roles.cache.filter((r) => r.id !== guild.id && !r.managed).map((r) => r.id);
      if (rs.length) membros[m.id] = rs;
    }
  } catch {}
  return { v: 1, servidor: { id: guild.id, nome: guild.name }, em: Date.now(), roles, canais, membros };
}
const hashDe = (b) => crypto.createHash('sha1').update(JSON.stringify({ r: b.roles, c: b.canais, m: b.membros })).digest('hex');

async function salvarBackup(guild, canal, motivo = 'manual') {
  const b = await montarBackup(guild);
  const s = S(guild.id);
  const h = hashDe(b);
  if (motivo === 'auto' && s.hash === h) return null; // nada mudou
  const nome = `backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  const e = new EmbedBuilder().setColor(0x57f287).setTitle('💾 Backup do servidor')
    .setDescription(`**${b.roles.length}** cargos · **${b.canais.length}** canais/categorias · cargos de **${Object.keys(b.membros).length}** membros`
      + `\nSe algo sumir, use **/construir** pra refazer.\n-# ${motivo === 'auto' ? 'automático' : 'manual'} • ${new Date(b.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
  const msg = await canal.send({ embeds: [e], files: [new AttachmentBuilder(Buffer.from(JSON.stringify(b)), { name: nome })] });
  s.canal = canal.id; s.msg = msg.id; s.hash = h; s.em = b.em;
  store.salvar();
  return { msg, b };
}

async function lerUltimoBackup(guild) {
  const s = S(guild.id);
  if (!s.canal) return null;
  const canal = await guild.channels.fetch(s.canal).catch(() => null);
  if (!canal) return null;
  let msg = s.msg ? await canal.messages.fetch(s.msg).catch(() => null) : null;
  if (!msg) {
    const ult = await canal.messages.fetch({ limit: 50 }).catch(() => null);
    msg = ult?.find((m) => m.author.id === guild.client.user.id && m.attachments.some((a) => /^backup-.*\.json$/.test(a.name)));
  }
  const at = msg?.attachments.find((a) => /^backup-.*\.json$/.test(a.name));
  if (!at) return null;
  const r = await fetch(at.url);
  return r.ok ? r.json() : null;
}

// backup automático a cada 6h (só se mudou algo)
function agendarBackups(client) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      const s = S(g.id);
      if (!s.canal || s.auto === false) continue;
      const canal = await g.channels.fetch(s.canal).catch(() => null);
      if (canal) await salvarBackup(g, canal, 'auto').catch((e) => console.error('[backup auto]', e.message));
    }
  }, 6 * 3600 * 1000).unref();
}

// ================= CONSTRUIR =================
const construindo = new Set();
async function construir(guild, b, progresso) {
  construindo.add(guild.id);
  const r = { cargos: 0, canais: 0, perms: 0, membros: 0, erros: [] };
  try {
    await guild.roles.fetch(); await guild.channels.fetch();
    const mapa = new Map([[b.servidor.id, guild.id]]); // id antigo -> id atual
    const meuTopo = guild.members.me.roles.highest.position;
    // 1) cargos
    for (const x of b.roles) {
      if (x.everyone) {
        const ev = guild.roles.everyone;
        if (ev.permissions.bitfield.toString() !== x.perms) await ev.setPermissions(BigInt(x.perms)).catch((e) => r.erros.push(`@everyone: ${e.message}`));
        continue;
      }
      let atual = guild.roles.cache.get(x.id) || (!x.gerenciado && guild.roles.cache.find((y) => y.name === x.nome && !y.managed));
      if (!atual && !x.gerenciado) {
        try {
          atual = await guild.roles.create({ name: x.nome, color: x.cor, hoist: x.separado, mentionable: x.mencionavel, permissions: BigInt(x.perms), unicodeEmoji: x.emoji || undefined, reason: '/construir' });
          r.cargos++;
        } catch (e) { r.erros.push(`cargo ${x.nome}: ${e.message}`); }
      } else if (atual && !atual.managed && atual.position < meuTopo && atual.permissions.bitfield.toString() !== x.perms) {
        await atual.setPermissions(BigInt(x.perms), '/construir').then(() => r.perms++).catch(() => {});
      }
      if (atual) mapa.set(x.id, atual.id);
    }
    // ordem dos cargos (até onde o bot alcança)
    const ordem = b.roles.filter((x) => !x.everyone && mapa.has(x.id)).map((x) => guild.roles.cache.get(mapa.get(x.id))).filter((x) => x && x.position < meuTopo);
    const n = ordem.length;
    await guild.roles.setPositions(ordem.map((x, k) => ({ role: x.id, position: Math.max(1, Math.min(meuTopo - 1, n - k)) }))).catch(() => {});
    progresso?.('Cargos prontos. Fazendo canais…');

    const ows = (lista) => lista.filter((o) => mapa.has(o.id) || o.tipo === OverwriteType.Member)
      .map((o) => ({ id: o.tipo === OverwriteType.Role ? mapa.get(o.id) : o.id, type: o.tipo, allow: BigInt(o.allow), deny: BigInt(o.deny) }));
    // 2) categorias, depois o resto
    const fazer = async (x) => {
      let atual = guild.channels.cache.get(x.id) || guild.channels.cache.find((c) => c.name === x.nome && c.type === x.tipo && (x.tipo === ChannelType.GuildCategory || (c.parentId || null) === (mapa.get(x.pai) || null)));
      if (!atual) {
        try {
          atual = await guild.channels.create({
            name: x.nome, type: x.tipo, parent: x.pai ? mapa.get(x.pai) : undefined, topic: x.topico || undefined, nsfw: x.nsfw,
            rateLimitPerUser: x.lento || undefined, bitrate: x.bitrate ? Math.min(x.bitrate, guild.maximumBitrate) : undefined, userLimit: x.limite || undefined,
            permissionOverwrites: ows(x.perms), reason: '/construir',
          });
          r.canais++;
        } catch (e) { r.erros.push(`canal ${x.nome}: ${e.message}`); }
      } else {
        // devolve permissões e categoria se alguém mexeu
        const agora = JSON.stringify([...atual.permissionOverwrites.cache.values()].map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()]).sort());
        const antes = ows(x.perms);
        const antesS = JSON.stringify(antes.map((o) => [o.id, o.allow.toString(), o.deny.toString()]).sort());
        if (agora !== antesS) await atual.permissionOverwrites.set(antes, '/construir').then(() => r.perms++).catch(() => {});
        const pai = x.pai ? mapa.get(x.pai) || null : null;
        if (x.tipo !== ChannelType.GuildCategory && (atual.parentId || null) !== pai) await atual.setParent(pai, { lockPermissions: false }).catch(() => {});
      }
      if (atual) mapa.set(x.id, atual.id);
    };
    for (const x of b.canais.filter((c) => c.tipo === ChannelType.GuildCategory)) await fazer(x);
    for (const x of b.canais.filter((c) => c.tipo !== ChannelType.GuildCategory)) await fazer(x);
    await guild.channels.setPositions(b.canais.filter((x) => mapa.has(x.id)).map((x) => ({ channel: mapa.get(x.id), position: x.pos }))).catch(() => {});
    progresso?.('Canais prontos. Devolvendo cargos aos membros…');

    // 3) cargos dos membros (só cargos que tinham sido apagados e foram recriados)
    const recriados = new Set(b.roles.filter((x) => mapa.has(x.id) && mapa.get(x.id) !== x.id).map((x) => x.id));
    if (recriados.size) {
      for (const [uid, rs] of Object.entries(b.membros || {})) {
        const dar = rs.filter((x) => recriados.has(x)).map((x) => mapa.get(x));
        if (!dar.length) continue;
        const m = await guild.members.fetch(uid).catch(() => null);
        const falta = m ? dar.filter((x) => !m.roles.cache.has(x)) : [];
        if (falta.length) await m.roles.add(falta, '/construir').then(() => r.membros++).catch(() => {});
      }
    }
  } finally { setTimeout(() => construindo.delete(guild.id), 10000); }
  return r;
}

// ================= ANTI-NUKE =================
const janelas = new Map(); // `${gid}:${uid}:${tipo}` -> [tempos]
function contar(chave, ms) {
  const agora = Date.now(); const l = (janelas.get(chave) || []).filter((t) => agora - t < ms); l.push(agora); janelas.set(chave, l); return l.length;
}
const REGRAS = {
  [A.ChannelDelete]: ['apagar', 3, 15000, 'apagou canais/categorias'],
  [A.RoleDelete]: ['apagar', 3, 15000, 'apagou cargos'],
  [A.ChannelCreate]: ['criar', 5, 15000, 'criou canais/categorias em massa'],
  [A.RoleCreate]: ['criar', 5, 15000, 'criou cargos em massa'],
  [A.MemberBanAdd]: ['banir', 3, 20000, 'baniu membros em massa'],
  [A.MemberKick]: ['banir', 3, 20000, 'expulsou membros em massa'],
  [A.WebhookCreate]: ['webhook', 3, 30000, 'criou webhooks em massa'],
  [A.ChannelUpdate]: ['editar', 6, 15000, 'editou canais em massa'],
  [A.RoleUpdate]: ['editar', 6, 15000, 'editou cargos em massa'],
};
async function auditoria(entry, guild) {
  const s = S(guild.id);
  if (!s.prot.antinuke || construindo.has(guild.id)) return;
  const regra = REGRAS[entry.action];
  if (!regra) return;
  const user = entry.executor || (entry.executorId && await guild.client.users.fetch(entry.executorId).catch(() => null));
  if (imune(guild, user)) return;
  const [tipo, max, ms, txt] = regra;
  const n = contar(`${guild.id}:${user.id}:${tipo}`, ms);
  if (n >= max) {
    janelas.delete(`${guild.id}:${user.id}:${tipo}`);
    await punir(guild, user, `🚨 ${user.bot ? 'Bot' : 'Usuário'} ${txt} (${n} em ${ms / 1000}s)`, { grave: true });
  }
}

// tira as permissões perigosas (e guarda pra devolver)
async function silenciar(guild, user, motivo, minutos) {
  const s = S(guild.id);
  const feito = [];
  const m = await guild.members.fetch(user.id).catch(() => null);
  if (!m) return feito;
  const reg = s.punidos[user.id] || { roles: [], perms: {} };
  const meuTopo = guild.members.me.roles.highest.position;
  for (const r of m.roles.cache.values()) {
    if (r.id === guild.id || r.position >= meuTopo) continue;
    if (r.managed) {
      // cargo do próprio bot: bot perde tudo (até falar); pessoa perde só as perigosas
      const bits = r.permissions.bitfield; const novo = user.bot ? 0n : bits & ~PERIGOSAS;
      if (bits !== novo) {
        reg.perms[r.id] = reg.perms[r.id] || bits.toString();
        await r.setPermissions(novo, motivo).then(() => feito.push(`permissões do cargo ${r.name} zeradas`)).catch(() => {});
      }
    } else if (user.bot || (r.permissions.bitfield & PERIGOSAS)) {
      reg.roles.push(r.id);
      await m.roles.remove(r, motivo).then(() => feito.push(`tirei ${r.name}`)).catch(() => {});
    }
  }
  if (minutos && m.moderatable) await m.timeout(minutos * 60000, motivo).then(() => feito.push(`silenciado por ${minutos >= 60 ? minutos / 60 + 'h' : minutos + ' min'}`)).catch(() => {});
  if (reg.roles.length || Object.keys(reg.perms).length) { reg.em = Date.now(); s.punidos[user.id] = reg; store.salvar(); }
  return feito;
}

async function punir(guild, user, motivo, { grave = false, minutos } = {}) {
  const feito = await silenciar(guild, user, motivo.replace(/[*_`]/g, ''), minutos ?? (grave ? 60 : 10));
  await alertar(guild, user, motivo, feito, grave);
}

async function alertar(guild, user, motivo, feito, grave) {
  const s = S(guild.id);
  const e = new EmbedBuilder().setColor(COR).setTitle('🛡️ Segurança agiu')
    .setDescription(`${motivo}\n\n**Quem:** ${user} (\`${user.tag || user.username}\` · ${user.id})${user.bot ? ' 🤖' : ''}\n**Feito:** ${feito.length ? feito.join(' · ') : 'mensagens apagadas'}`)
    .setTimestamp();
  const row = new ActionRowBuilder().addComponents(
    ...(grave ? [new ButtonBuilder().setCustomId('sg:construir').setLabel('Reconstruir').setEmoji('🏗️').setStyle(ButtonStyle.Primary)] : []),
    new ButtonBuilder().setCustomId(`sg:devolver:${user.id}`).setLabel('Foi engano: devolver').setEmoji('↩️').setStyle(ButtonStyle.Secondary),
  );
  const canal = s.canal && await guild.channels.fetch(s.canal).catch(() => null);
  if (canal) await canal.send({ embeds: [e], components: [row] }).catch(() => {});
  if (grave || !canal) { const dono = await guild.fetchOwner().catch(() => null); dono?.send({ content: `Servidor **${guild.name}**`, embeds: [e] }).catch(() => {}); }
}

// ================= ANTI-SPAM / ANTI-LINK =================
const RX_CONVITE = /(?:discord(?:app)?\.(?:gg|com\/invite|me)|dsc\.gg|invite\.gg|discord\.io|disboard\.org\/server\/join)\/([a-z0-9-]{2,32})/gi;
const DOMINIOS_18 = ['pornhub', 'xvideos', 'xnxx', 'xhamster', 'redtube', 'youporn', 'onlyfans', 'brazzers', 'chaturbate', 'stripchat', 'spankbang', 'rule34', 'hentai', 'nhentai', 'e-hentai', 'porn', 'sex', 'xxx', 'nsfw', 'nudes', 'fansly', 'privacy.com.br', 'camsoda', 'bongacams', 'livejasmin', 'eporner', 'tnaflix', 'motherless', 'erome', 'thothub', 'leakedzone', 'cam4'];
const RX_LINK = /https?:\/\/([^\s/]+)/gi;
const PALAVRAS_18 = /\b(18\+|\+18|nsfw|porn|nudes?|hentai|putaria|safad[ao]s?|onlyfans|packs?\s*(free|gr[aá]tis)|xxx)\b/i;
const convitesCache = new Map(); // code -> { adulto, guildId, em }

async function analisarConvite(client, code) {
  const c = convitesCache.get(code);
  if (c && Date.now() - c.em < 3600000) return c;
  const inv = await client.fetchInvite(code).catch(() => null);
  const g = inv?.guild;
  const r = { guildId: g?.id || null, adulto: !!g && (g.nsfwLevel === 1 || g.nsfwLevel === 3 || PALAVRAS_18.test(`${g.name} ${g.description || ''}`)), nome: g?.name || null, em: Date.now() };
  convitesCache.set(code, r); return r;
}
function dominio18(txt) {
  for (const m of String(txt).matchAll(RX_LINK)) {
    const h = m[1].toLowerCase();
    if (DOMINIOS_18.some((d) => h.includes(d))) return h;
  }
  return null;
}

const hist = new Map(); // `${gid}:${autor}` -> [{t, canal, txt, id}]
const avisos = new Map();
function guardar(m, chave) {
  const agora = Date.now();
  const l = (hist.get(chave) || []).filter((x) => agora - x.t < 30000);
  l.push({ t: agora, canal: m.channelId, txt: (m.content || '').trim().toLowerCase().slice(0, 300) + '|' + m.embeds.map((e) => e.title || '').join(), id: m.id, todos: m.mentions.everyone });
  hist.set(chave, l); return l;
}
async function apagarRecentes(guild, l) {
  const porCanal = {};
  for (const x of l) (porCanal[x.canal] = porCanal[x.canal] || []).push(x.id);
  for (const [cid, ids] of Object.entries(porCanal)) {
    const c = guild.channels.cache.get(cid) || await guild.channels.fetch(cid).catch(() => null);
    if (!c?.bulkDelete) continue;
    await c.bulkDelete(ids, true).catch(() => Promise.all(ids.map((id) => c.messages.delete(id).catch(() => {}))));
  }
}

async function mensagem(m) {
  if (!m.guild || m.author?.id === m.client.user.id) return;
  const guild = m.guild; const s = S(guild.id);
  if (!s.prot.antispam && !s.prot.antilink) return;
  const webhook = !!m.webhookId;
  const autor = m.author;
  if (!webhook && imune(guild, autor)) return;
  const membro = m.member;
  const staff = !webhook && !autor.bot && membro?.permissions?.has(P.Administrator);

  // ---- comandos em massa (qualquer bot): pune quem está usando ----
  const quemUsou = m.interactionMetadata?.user;
  if (s.prot.antispam && quemUsou && !imune(guild, quemUsou) && !(await guild.members.fetch(quemUsou.id).catch(() => null))?.permissions.has(P.Administrator)) {
    if (contar(`${guild.id}:${quemUsou.id}:cmd`, 10000) >= 6) {
      janelas.delete(`${guild.id}:${quemUsou.id}:cmd`);
      return punir(guild, quemUsou, '⚡ Usou comandos de bot em massa (spam de comandos)', { minutos: 10 });
    }
  }
  if (staff) return;

  const conteudo = `${m.content || ''} ${m.embeds.map((e) => `${e.title || ''} ${e.description || ''} ${e.url || ''}`).join(' ')}`;
  const chave = `${guild.id}:${webhook ? 'wh' + m.webhookId : autor.id}`;
  const l = guardar(m, chave);
  const tirarWebhook = async (motivo) => {
    const whs = await guild.fetchWebhooks().catch(() => null);
    const wh = whs?.get(m.webhookId);
    if (wh) await wh.delete(motivo).catch(() => {});
    await apagarRecentes(guild, l);
    await alertar(guild, { id: m.webhookId, toString: () => `webhook **${m.author.username}**`, username: m.author.username, bot: true }, motivo, ['webhook apagado', 'mensagens apagadas'], false);
  };

  // ---- links ----
  if (s.prot.antilink) {
    const d18 = dominio18(conteudo);
    const codigos = [...conteudo.matchAll(RX_CONVITE)].map((x) => x[1]);
    let adulto = d18 ? `link +18 (${d18})` : null;
    let convite = false;
    for (const code of codigos.slice(0, 3)) {
      const inf = await analisarConvite(m.client, code);
      if (inf.guildId === guild.id) continue; // convite do próprio servidor
      convite = true;
      if (inf.adulto) adulto = `convite de servidor +18${inf.nome ? ` (${inf.nome})` : ''}`;
    }
    if (adulto || convite) {
      await m.delete().catch(() => {});
      if (webhook) return tirarWebhook(`🔞 Webhook mandou ${adulto || 'convite de servidor'}`);
      if (adulto) return punir(guild, autor, `🔞 Mandou ${adulto}`, { grave: false, minutos: 24 * 60 });
      if (autor.bot) return punir(guild, autor, '🔗 Bot mandou convite de outro servidor', { minutos: 60 });
      const n = contar(`${guild.id}:${autor.id}:link`, 600000);
      if (n >= 3) return punir(guild, autor, '🔗 Divulgou convite de servidor 3 vezes', { minutos: 30 });
      const aviso = await m.channel.send(`${autor}, convites de outros servidores não são permitidos aqui. (${n}/3)`).catch(() => null);
      if (aviso) setTimeout(() => aviso.delete().catch(() => {}), 6000);
      return;
    }
  }
  if (!s.prot.antispam) return;

  // ---- bots e webhooks: só o que é raid (não pune bot de log) ----
  if (webhook || autor.bot) {
    const recentes = l.filter((x) => Date.now() - x.t < 10000);
    const canaisMesmoTexto = new Set(recentes.filter((x) => x.txt === recentes.at(-1).txt && x.txt.length > 1).map((x) => x.canal));
    const todos = l.filter((x) => x.todos).length;
    if (canaisMesmoTexto.size >= 3 || todos >= 3) {
      const motivo = todos >= 3 ? 'marcou @everyone/@here várias vezes' : `espalhou a mesma mensagem em ${canaisMesmoTexto.size} canais`;
      hist.delete(chave);
      if (webhook) return tirarWebhook(`🤖 Webhook ${motivo}`);
      await apagarRecentes(guild, l);
      return punir(guild, autor, `🤖 Bot ${motivo}`, { minutos: 60 });
    }
    return;
  }

  // ---- pessoas ----
  const ult6 = l.filter((x) => Date.now() - x.t < 6000).length;
  const iguais = l.filter((x) => Date.now() - x.t < 15000 && x.txt === l.at(-1).txt && x.txt.length > 1).length;
  const mencoes = m.mentions.users.size + m.mentions.roles.size;
  let motivo = null;
  if (ult6 >= 7) motivo = `mandou ${ult6} mensagens em 6s`;
  else if (iguais >= 4) motivo = 'repetiu a mesma mensagem várias vezes';
  else if (mencoes >= 6) motivo = `marcou ${mencoes} pessoas/cargos numa mensagem`;
  if (!motivo) return;
  hist.delete(chave);
  await apagarRecentes(guild, l);
  const reinc = (avisos.get(chave) || 0) + 1; avisos.set(chave, reinc); setTimeout(() => avisos.delete(chave), 3600000).unref?.();
  return punir(guild, autor, `💬 Spam: ${motivo}`, { minutos: reinc >= 2 ? 60 : 10 });
}

// ================= COMANDOS =================
const COMANDOS = [
  new SlashCommandBuilder().setName('backup').setDescription('💾 Backup da estrutura do servidor (dono)')
    .addSubcommand((s) => s.setName('ativar').setDescription('Salva o backup NESTE canal e atualiza sozinho a cada 6h'))
    .addSubcommand((s) => s.setName('agora').setDescription('Faz um backup novo agora'))
    .addSubcommand((s) => s.setName('desativar').setDescription('Para o backup automático')),
  new SlashCommandBuilder().setName('construir').setDescription('🏗️ Refaz cargos, categorias e canais que sumiram (dono)'),
  new SlashCommandBuilder().setName('seguranca').setDescription('🛡️ Proteção do servidor (dono)')
    .addSubcommand((s) => s.setName('status').setDescription('Mostra o que está ligado'))
    .addSubcommand((s) => s.setName('ligar').setDescription('Liga/desliga uma proteção')
      .addStringOption((o) => o.setName('protecao').setDescription('Qual').setRequired(true).addChoices(
        { name: 'Anti-nuke (apagar/criar em massa)', value: 'antinuke' }, { name: 'Anti-spam (mensagens e comandos)', value: 'antispam' }, { name: 'Anti-link (convites e +18)', value: 'antilink' }))
      .addBooleanOption((o) => o.setName('ligado').setDescription('true = ligado').setRequired(true))),
].map((c) => c.toJSON());
const NOMES = new Set(['backup', 'construir', 'seguranca']);

const statusTxt = (g) => {
  const s = S(g.id); const on = (v) => (v ? '🟢 ligado' : '🔴 desligado');
  return new EmbedBuilder().setColor(0x5865f2).setTitle('🛡️ Segurança do servidor').setDescription([
    `**Anti-nuke** (apagar/criar canais e cargos rápido, banir em massa): ${on(s.prot.antinuke)}`,
    `**Anti-spam** (flood, mensagens repetidas, comandos em massa, raid de bot): ${on(s.prot.antispam)}`,
    `**Anti-link** (convites de outros servidores, links e servidores +18): ${on(s.prot.antilink)}`,
    '',
    `**Backup:** ${s.canal ? `<#${s.canal}> · último ${s.em ? `<t:${Math.floor(s.em / 1000)}:R>` : '—'} · automático ${s.auto === false ? 'desligado' : 'a cada 6h'}` : 'não ativado (use /backup ativar)'}`,
    '',
    '-# Bots de log não são punidos: só bot que espalha a mesma mensagem em vários canais, marca @everyone repetido ou manda convite/+18.',
    '-# O cargo deste bot precisa ficar no topo da lista de cargos.',
  ].join('\n'));
};

async function comando(i) {
  if (!podeUsar(i)) return i.reply({ content: '🔒 Só o dono do servidor pode usar isso.', flags: EF });
  const g = i.guild;
  if (i.commandName === 'seguranca') {
    const s = S(g.id);
    if (i.options.getSubcommand() === 'ligar') { s.prot[i.options.getString('protecao', true)] = i.options.getBoolean('ligado', true); store.salvar(); }
    return i.reply({ embeds: [statusTxt(g)], flags: EF });
  }
  if (i.commandName === 'backup') {
    const sub = i.options.getSubcommand(); const s = S(g.id);
    if (sub === 'desativar') { s.auto = false; store.salvar(); return i.reply({ content: '⏸️ Backup automático desligado. Os backups antigos continuam no canal.', flags: EF }); }
    if (sub === 'agora' && !s.canal) return i.reply({ content: 'Use **/backup ativar** no canal onde quer guardar os backups primeiro.', flags: EF });
    await i.deferReply({ flags: EF });
    const canal = sub === 'ativar' ? i.channel : await g.channels.fetch(s.canal).catch(() => null);
    if (!canal) return i.editReply('Não achei o canal de backup. Use **/backup ativar** de novo.');
    if (sub === 'ativar') s.auto = true;
    const r = await salvarBackup(g, canal, 'manual');
    const publico = canal.permissionsFor(g.roles.everyone)?.has(P.ViewChannel);
    return i.editReply(`✅ Backup salvo em ${canal} (${r.b.roles.length} cargos, ${r.b.canais.length} canais).${sub === 'ativar' ? '\n🔁 Vou atualizar sozinho a cada 6h quando algo mudar.' : ''}${publico ? '\n⚠️ Esse canal é **público** — deixe ele privado (só você vê).' : ''}`);
  }
  if (i.commandName === 'construir') return pedirConstrucao(i);
}

async function pedirConstrucao(i) {
  const s = S(i.guild.id);
  if (!s.canal) return i.reply({ content: 'Não tem backup ainda. Use **/backup ativar** num canal privado.', flags: EF });
  return i.reply({
    content: `🏗️ Vou usar o último backup (${s.em ? `<t:${Math.floor(s.em / 1000)}:f>` : 'do canal de backup'}) pra **recriar o que sumiu** e **devolver permissões** que mudaram.\nNada é apagado. Confirma?`,
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('sg:construirOk').setLabel('Construir').setEmoji('🏗️').setStyle(ButtonStyle.Success))],
    flags: EF,
  });
}

async function componente(i) {
  if (!podeUsar(i)) return i.reply({ content: '🔒 Só o dono do servidor pode usar isso.', flags: EF });
  const [, acao, id] = i.customId.split(':');
  if (acao === 'construir') return pedirConstrucao(i);
  if (acao === 'construirOk') {
    await i.update({ content: '🏗️ Lendo o backup…', components: [] });
    const b = await lerUltimoBackup(i.guild).catch(() => null);
    if (!b) return i.editReply('❌ Não consegui ler o backup. Ele foi apagado do canal?');
    const r = await construir(i.guild, b, (t) => i.editReply(`🏗️ ${t}`).catch(() => {}));
    return i.editReply(`✅ **Servidor reconstruído!**\n➕ ${r.cargos} cargos e ${r.canais} canais recriados\n🔐 ${r.perms} permissões devolvidas\n👥 cargos devolvidos pra ${r.membros} membros`
      + (r.erros.length ? `\n⚠️ ${r.erros.length} erro(s): ${r.erros.slice(0, 5).join(' · ').slice(0, 900)}` : ''));
  }
  if (acao === 'devolver') {
    const s = S(i.guild.id); const reg = s.punidos[id];
    await i.deferReply({ flags: EF });
    const m = await i.guild.members.fetch(id).catch(() => null);
    if (m) {
      await m.timeout(null).catch(() => {});
      if (reg?.roles?.length) await m.roles.add(reg.roles.filter((r) => i.guild.roles.cache.has(r))).catch(() => {});
    }
    for (const [rid, bits] of Object.entries(reg?.perms || {})) await i.guild.roles.cache.get(rid)?.setPermissions(BigInt(bits)).catch(() => {});
    delete s.punidos[id]; store.salvar();
    return i.editReply(`↩️ Devolvi tudo pra <@${id}> e tirei o silenciamento.`);
  }
}

function ligarEventos(client, atual) {
  client.on('guildAuditLogEntryCreate', (e, g) => atual() && auditoria(e, g).catch((x) => console.error('[seg nuke]', x.message)));
  client.on('messageCreate', (m) => atual() && mensagem(m).catch((x) => console.error('[seg spam]', x.message)));
  client.once('clientReady', () => agendarBackups(client));
}

module.exports = { COMANDOS, NOMES, comando, componente, ligarEventos, init: (o) => { if (o.nossos) nossosIds = o.nossos; }, _teste: { montarBackup, construir, mensagem, auditoria, S, dominio18 } };
