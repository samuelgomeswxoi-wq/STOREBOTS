// ✨ Sistemas do BOT12: convites, portaria, verificação Roblox, acesso ao jogo,
// sorteio, votação, atualizações, spoiler, enviar mensagem, avaliar equipe e
// logs de banidos. Tudo com título, descrição, imagem, cor e rodapé editáveis.

const crypto = require('crypto');
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  UserSelectMenuBuilder, MessageFlags, ChannelType, PermissionFlagsBits: P, AuditLogEvent, AttachmentBuilder,
} = require('discord.js');
const store = require('./store');
const cfg = require('./config');

const EF = MessageFlags.Ephemeral;
const novoId = () => crypto.randomBytes(4).toString('hex');
const ehDonoLoja = (u) => cfg.ADMIN_IDS.includes(u.id) || cfg.ADMIN_USERNAMES.includes(String(u.username).toLowerCase());
const gerente = (i) => i.guild?.ownerId === i.user.id || ehDonoLoja(i.user) || i.memberPermissions?.has(P.ManageGuild);

// ---------------- textos padrão ----------------
const SISTEMAS = {
  convites: { nome: 'Convites', padrao: { titulo: '📨 Novo convite', descricao: '{convidador} convidou {usuario} e agora tem **{invites}/{total}** convites!', cor: '#5865F2', rodape: '{servidor}' } },
  portaria: { nome: 'Portaria (entrada)', padrao: { titulo: '👋 Bem-vindo(a) ao {servidor}!', descricao: 'Olá {usuario}, que bom ter você aqui! Agora somos **{membros}** membros.', cor: '#57F287', rodape: '{nome} • membro nº {membros}' } },
  verificacao: { nome: 'Verificação Roblox', padrao: { titulo: '✅ Verificação', descricao: 'Para liberar o servidor, verifique sua conta do **Roblox**.\n\n**1.** Clique em **Verificar** e coloque seu nome do Roblox\n**2.** Coloque o código que aparecer na **bio (Sobre)** do seu perfil\n**3.** Volte aqui e clique em **Confirmar**\n\n-# O código só aparece pra você e vale por 10 minutos.', cor: '#00A2FF', rodape: '{servidor}' } },
  jogo: { nome: 'Acesso ao jogo', padrao: { titulo: '🎮 Acesso ao jogo', descricao: 'Pesquise o nome abaixo no Roblox ou clique em **Jogar agora**.', cor: '#00A2FF', rodape: '{servidor}' } },
  atualizacoes: { nome: 'Atualizações', padrao: { titulo: '🆕 Atualização', descricao: '', cor: '#FEE75C', rodape: '{servidor} • atualizações' } },
  spoiler: { nome: 'Spoiler', padrao: { titulo: '👀 Spoiler', descricao: '', cor: '#EB459E', rodape: '{servidor} • spoiler' } },
  avaliacao: { nome: 'Avaliar equipe', padrao: { titulo: '⭐ Avalie nossa equipe', descricao: 'Foi bem atendido(a)? Clique no botão, escolha quem te atendeu e dê sua nota.\nSua opinião ajuda a melhorar o servidor!', cor: '#FEE75C', rodape: '{servidor}' } },
  banidos: { nome: 'Logs de banidos', padrao: { titulo: '🔨 Membro banido', descricao: '{usuario} foi banido do servidor.', cor: '#ED4245', rodape: '{servidor}' } },
  sorteio: { nome: 'Sorteio (cor/rodapé)', padrao: { titulo: '🎉 Sorteio', descricao: '', cor: '#F47FFF', rodape: '{servidor} • sorteio' } },
  votacao: { nome: 'Votação (cor/rodapé)', padrao: { titulo: '📊 Votação', descricao: '', cor: '#5865F2', rodape: '{servidor} • votação' } },
};
const ESCOLHAS = Object.entries(SISTEMAS).map(([value, s]) => ({ name: s.nome, value }));

function G(gid) {
  store.data.extras = store.data.extras || {};
  const g = (store.data.extras[gid] = store.data.extras[gid] || {});
  for (const k of Object.keys(SISTEMAS)) g[k] = g[k] || {};
  g.convites.conta = g.convites.conta || {}; g.convites.quem = g.convites.quem || {};
  g.avaliacao.notas = g.avaliacao.notas || {}; g.avaliacao.ultima = g.avaliacao.ultima || {};
  g.verificacao.vinculos = g.verificacao.vinculos || {};
  g.sorteios = g.sorteios || {}; g.votacoes = g.votacoes || {};
  return g;
}
const textos = (g, sis) => ({ ...SISTEMAS[sis].padrao, ...(g[sis].textos || {}) });

function fmt(txt, v) { return String(txt || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? String(v[k]) : m)); }
function cor(hex, pad = 0x5865f2) { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); return m ? parseInt(m[1], 16) : pad; }
const url = (u) => (/^https?:\/\/\S+$/i.test(String(u || '').trim()) ? String(u).trim() : null);
function embedDe(t, v = {}, { iconeRodape } = {}) {
  const e = new EmbedBuilder().setColor(cor(t.cor));
  if (t.titulo) e.setTitle(fmt(t.titulo, v).slice(0, 256));
  if (t.descricao) e.setDescription(fmt(t.descricao, v).slice(0, 4096));
  if (url(t.imagem)) e.setImage(url(t.imagem));
  if (t.rodape) e.setFooter({ text: fmt(t.rodape, v).slice(0, 2048), iconURL: iconeRodape || undefined });
  return e;
}
const varsBase = (guild) => ({ servidor: guild.name, membros: guild.memberCount });
function idade(ms) {
  const dias = Math.floor((Date.now() - ms) / 86400000);
  const a = Math.floor(dias / 365), m = Math.floor((dias % 365) / 30), d = dias % 30;
  return [a && `${a} ano${a > 1 ? 's' : ''}`, m && `${m} ${m > 1 ? 'meses' : 'mês'}`, !a && `${d} dia${d !== 1 ? 's' : ''}`].filter(Boolean).join(' e ') || 'hoje';
}
async function canalDe(guild, id) { return id ? guild.channels.cache.get(id) || guild.channels.fetch(id).catch(() => null) : null; }

// ================= COMANDOS =================
const COMANDOS = [
  new SlashCommandBuilder().setName('config').setDescription('⚙️ Configura os sistemas do bot').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand((s) => s.setName('convites').setDescription('Canal que mostra quem convidou quem')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('portaria').setDescription('Canal de boas-vindas com os dados de quem entrou')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('verificacao').setDescription('Posta o painel de verificação do Roblox')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal do painel').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addRoleOption((o) => o.setName('cargo').setDescription('Cargo que a pessoa ganha ao verificar').setRequired(true))
      .addRoleOption((o) => o.setName('tirar_cargo').setDescription('Cargo que sai ao verificar (ex: Não verificado)'))
      .addBooleanOption((o) => o.setName('apelido').setDescription('Trocar o apelido pelo nome do Roblox? (padrão: sim)')))
    .addSubcommand((s) => s.setName('jogo').setDescription('Posta o painel de acesso ao jogo')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addStringOption((o) => o.setName('nome').setDescription('Nome do jogo no Roblox').setRequired(true).setMaxLength(100))
      .addStringOption((o) => o.setName('link').setDescription('Link do jogo (https://www.roblox.com/games/...)').setRequired(true)))
    .addSubcommand((s) => s.setName('atualizacoes').setDescription('Canal das atualizações')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption((o) => o.setName('marcar').setDescription('Cargo marcado em cada atualização')))
    .addSubcommand((s) => s.setName('spoiler').setDescription('Canal dos spoilers')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption((o) => o.setName('marcar').setDescription('Cargo marcado em cada spoiler')))
    .addSubcommand((s) => s.setName('avaliacao').setDescription('Painel de avaliar a equipe')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal do painel (onde avaliam)').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addChannelOption((o) => o.setName('resultados').setDescription('Canal onde as avaliações aparecem').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addRoleOption((o) => o.setName('equipe').setDescription('Só membros com esse cargo podem ser avaliados')))
    .addSubcommand((s) => s.setName('banidos').setDescription('Canal de logs de banidos')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('desligar').setDescription('Desliga um sistema')
      .addStringOption((o) => o.setName('sistema').setDescription('Qual').setRequired(true).addChoices(...ESCOLHAS.filter((e) => !['sorteio', 'votacao'].includes(e.value)))))
    .addSubcommand((s) => s.setName('ver').setDescription('Mostra o que está configurado')),
  new SlashCommandBuilder().setName('editar').setDescription('✏️ Edita título, descrição, imagem, cor e rodapé de um sistema').setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption((o) => o.setName('sistema').setDescription('Qual sistema').setRequired(true).addChoices(...ESCOLHAS)),
  new SlashCommandBuilder().setName('sorteio').setDescription('🎉 Cria um sorteio neste canal').setDefaultMemberPermissions(P.ManageGuild),
  new SlashCommandBuilder().setName('votacao').setDescription('📊 Cria uma votação neste canal').setDefaultMemberPermissions(P.ManageGuild),
  new SlashCommandBuilder().setName('atualizacao').setDescription('🆕 Posta uma atualização no canal de atualizações').setDefaultMemberPermissions(P.ManageGuild)
    .addAttachmentOption((o) => o.setName('imagem').setDescription('Imagem (opcional)')),
  new SlashCommandBuilder().setName('spoiler').setDescription('👀 Posta um spoiler no canal de spoilers').setDefaultMemberPermissions(P.ManageGuild)
    .addAttachmentOption((o) => o.setName('imagem').setDescription('Imagem (fica borrada até clicar)')),
  new SlashCommandBuilder().setName('mensagem').setDescription('💬 Envia uma mensagem pelo bot no canal que você escolher').setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption((o) => o.setName('canal').setDescription('Onde enviar').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addAttachmentOption((o) => o.setName('imagem').setDescription('Imagem (opcional)')),
  new SlashCommandBuilder().setName('listarcg').setDescription('📋 Lista todos os cargos com os membros de cada um').setDefaultMemberPermissions(P.ManageGuild)
    .addBooleanOption((o) => o.setName('pular_vazios').setDescription('Não mostrar cargos sem ninguém (padrão: mostra todos)'))
    .addBooleanOption((o) => o.setName('bots').setDescription('Mostrar cargos de bots também (padrão: não)')),
  new SlashCommandBuilder().setName('avaliacoes').setDescription('⭐ Ranking das notas da equipe'),
].map((c) => c.toJSON());
const NOMES = new Set(['listarcg', 'config', 'editar', 'sorteio', 'votacao', 'atualizacao', 'spoiler', 'mensagem', 'avaliacoes']);

const anexos = new Map(); // guarda a imagem anexada até o modal voltar

async function comando(i) {
  const g = G(i.guildId);
  const n = i.commandName;
  if (n !== 'avaliacoes' && !gerente(i)) return i.reply({ content: '🔒 Precisa da permissão **Gerenciar Servidor**.', flags: EF });

  if (n === 'config') return config(i, g);
  if (n === 'editar') return i.showModal(modalEditar(i.options.getString('sistema', true), g));
  if (n === 'sorteio') return i.showModal(modal('ex:sorteioM', 'Novo sorteio', [
    ['titulo', 'Prêmio', TextInputStyle.Short, true, 200], ['descricao', 'Descrição (regras, data...)', TextInputStyle.Paragraph, false, 3000],
    ['ganhadores', 'Quantos ganhadores?', TextInputStyle.Short, true, 2, '1'], ['imagem', 'Link da imagem (opcional)', TextInputStyle.Short, false, 500]]));
  if (n === 'votacao') return i.showModal(modal('ex:votacaoM', 'Nova votação', [
    ['titulo', 'Pergunta', TextInputStyle.Short, true, 200], ['opcoes', 'Opções (uma por linha, de 2 a 5)', TextInputStyle.Paragraph, true, 500, 'Sim\nNão'],
    ['descricao', 'Descrição (opcional)', TextInputStyle.Paragraph, false, 2000], ['imagem', 'Link da imagem (opcional)', TextInputStyle.Short, false, 500]]));
  if (n === 'atualizacao' || n === 'spoiler') {
    const sis = n === 'atualizacao' ? 'atualizacoes' : 'spoiler';
    if (!g[sis].canal) return i.reply({ content: `Configure o canal antes: **/config ${sis}**.`, flags: EF });
    const k = novoId(); anexos.set(k, i.options.getAttachment('imagem')); setTimeout(() => anexos.delete(k), 900000);
    const t = textos(g, sis);
    return i.showModal(modal(`ex:postM:${sis}:${k}`, n === 'atualizacao' ? 'Nova atualização' : 'Novo spoiler', [
      ['titulo', 'Título', TextInputStyle.Short, true, 256, t.titulo], ['descricao', 'Texto', TextInputStyle.Paragraph, true, 4000],
      ['imagem', 'Link da imagem (ou anexe no comando)', TextInputStyle.Short, false, 500]]));
  }
  if (n === 'mensagem') {
    const canal = i.options.getChannel('canal', true);
    const k = novoId(); anexos.set(k, i.options.getAttachment('imagem')); setTimeout(() => anexos.delete(k), 900000);
    return i.showModal(modal(`ex:msgM:${canal.id}:${k}`, 'Enviar mensagem', [
      ['texto', 'Texto normal (fora da caixa, opcional)', TextInputStyle.Paragraph, false, 2000], ['titulo', 'Título da caixa (opcional)', TextInputStyle.Short, false, 256],
      ['descricao', 'Descrição da caixa (opcional)', TextInputStyle.Paragraph, false, 4000], ['imagem', 'Link da imagem (opcional)', TextInputStyle.Short, false, 500],
      ['cor', 'Cor (ex: #5865F2)', TextInputStyle.Short, false, 7, '#5865F2']]));
  }
  if (n === 'listarcg') return listarCargos(i);
  if (n === 'avaliacoes') {
    const lista = Object.entries(g.avaliacao.notas).map(([id, x]) => ({ id, media: x.soma / x.n, n: x.n })).sort((a, b) => b.media - a.media || b.n - a.n).slice(0, 15);
    if (!lista.length) return i.reply({ content: 'Ninguém foi avaliado ainda.', flags: EF });
    const e = new EmbedBuilder().setColor(0xfee75c).setTitle('⭐ Ranking da equipe')
      .setDescription(lista.map((x, k) => `**${k + 1}.** <@${x.id}> — ${'⭐'.repeat(Math.round(x.media))} **${x.media.toFixed(1)}** (${x.n} avaliações)`).join('\n'));
    return i.reply({ embeds: [e] });
  }
}

// /listarcg  →  @cargo / > membros / -----
async function listarCargos(i) {
  await i.deferReply({ flags: EF });
  const guild = i.guild;
  await guild.roles.fetch();
  const membros = await guild.members.fetch().catch(() => null);
  if (!membros) return i.editReply('Não consegui ler os membros. Ligue a **Server Members Intent** do bot no Developer Portal.');
  const pular = i.options.getBoolean('pular_vazios') ?? false; const bots = i.options.getBoolean('bots') ?? false;
  const roles = [...guild.roles.cache.values()].filter((r) => r.id !== guild.id && (bots || !r.managed)).sort((a, b) => b.position - a.position);
  const LIMITE = 40; const blocos = [];
  for (const r of roles) {
    const ms = membros.filter((m) => m.roles.cache.has(r.id));
    if (pular && !ms.size) continue;
    const lista = [...ms.values()].slice(0, LIMITE).map((m) => `${m}`).join(' ');
    const resto = ms.size > LIMITE ? ` e mais ${ms.size - LIMITE}` : '';
    blocos.push(`${r}\n> ${ms.size ? lista + resto : 'nenhum membro'}\n------------------------------`);
  }
  if (!blocos.length) return i.editReply('Nenhum cargo pra listar.');
  // junta em mensagens de até 2000 caracteres
  const msgs = []; let atual = '';
  for (let b of blocos) {
    if (b.length > 1990) b = b.slice(0, 1960) + '…\n------------------------------';
    if ((atual + '\n' + b).length > 1990) { msgs.push(atual); atual = ''; }
    atual = atual ? atual + '\n' + b : b;
  }
  if (atual) msgs.push(atual);
  for (const m of msgs) await i.channel.send({ content: m, allowedMentions: { parse: [] } });
  return i.editReply(`✅ Listei **${blocos.length}** cargos em ${msgs.length} mensage${msgs.length > 1 ? 'ns' : 'm'} (ninguém foi marcado).`);
}

function modal(id, titulo, campos) {
  const m = new ModalBuilder().setCustomId(id).setTitle(titulo.slice(0, 45));
  for (const [cid, label, estilo, obrig, max, valor] of campos) {
    const t = new TextInputBuilder().setCustomId(cid).setLabel(label.slice(0, 45)).setStyle(estilo).setRequired(!!obrig).setMaxLength(max);
    if (valor) t.setValue(String(valor).slice(0, max));
    m.addComponents(new ActionRowBuilder().addComponents(t));
  }
  return m;
}
function modalEditar(sis, g) {
  const t = textos(g, sis);
  return modal(`ex:editM:${sis}`, `Editar · ${SISTEMAS[sis].nome}`, [
    ['titulo', 'Título', TextInputStyle.Short, false, 256, t.titulo], ['descricao', 'Descrição', TextInputStyle.Paragraph, false, 4000, t.descricao],
    ['imagem', 'Link da imagem (banner)', TextInputStyle.Short, false, 500, t.imagem], ['cor', 'Cor (ex: #5865F2)', TextInputStyle.Short, false, 7, t.cor],
    ['rodape', 'Rodapé', TextInputStyle.Short, false, 2048, t.rodape]]);
}

async function config(i, g) {
  const s = i.options.getSubcommand();
  if (s === 'ver') {
    const c = (x) => (x ? `<#${x}>` : '—');
    const e = new EmbedBuilder().setColor(0x5865f2).setTitle('⚙️ Sistemas').setDescription([
      `📨 **Convites:** ${c(g.convites.canal)}`, `👋 **Portaria:** ${c(g.portaria.canal)}`,
      `✅ **Verificação Roblox:** ${c(g.verificacao.canal)}${g.verificacao.cargo ? ` → <@&${g.verificacao.cargo}>` : ''}`,
      `🎮 **Jogo:** ${c(g.jogo.canal)}${g.jogo.nome ? ` · ${g.jogo.nome}` : ''}`, `🆕 **Atualizações:** ${c(g.atualizacoes.canal)}`, `👀 **Spoiler:** ${c(g.spoiler.canal)}`,
      `⭐ **Avaliação:** ${c(g.avaliacao.canal)} → ${c(g.avaliacao.resultados)}`, `🔨 **Banidos:** ${c(g.banidos.canal)}`,
      '', '-# Use **/editar** pra mudar título, descrição, imagem, cor e rodapé de cada um.',
      '-# Variáveis: {usuario} {nome} {id} {servidor} {membros} {convidador} {invites} {total} {sairam} {criacao} {idade} {entrada}',
    ].join('\n'));
    return i.reply({ embeds: [e], flags: EF });
  }
  if (s === 'desligar') {
    const sis = i.options.getString('sistema', true);
    g[sis].canal = null; store.salvar();
    return i.reply({ content: `⏹️ **${SISTEMAS[sis].nome}** desligado.`, flags: EF });
  }
  const canal = i.options.getChannel('canal', true);
  const pode = canal.permissionsFor(i.guild.members.me);
  if (!pode?.has(P.SendMessages) || !pode.has(P.EmbedLinks)) return i.reply({ content: `Não consigo enviar mensagens em ${canal}. Me dê permissão lá.`, flags: EF });
  g[s].canal = canal.id;
  if (s === 'verificacao') {
    Object.assign(g.verificacao, { cargo: i.options.getRole('cargo', true).id, tirar: i.options.getRole('tirar_cargo')?.id || null, apelido: i.options.getBoolean('apelido') ?? true });
    const r = i.guild.roles.cache.get(g.verificacao.cargo);
    if (r && r.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: `⚠️ O cargo ${r} está acima do meu. Arraste o meu cargo pra cima dele.`, flags: EF });
  }
  if (s === 'jogo') {
    const link = i.options.getString('link', true).trim();
    if (!/^https?:\/\//i.test(link)) return i.reply({ content: 'O link precisa começar com https://', flags: EF });
    Object.assign(g.jogo, { nome: i.options.getString('nome', true), link });
  }
  if (s === 'atualizacoes' || s === 'spoiler') g[s].marcar = i.options.getRole('marcar')?.id || null;
  if (s === 'avaliacao') { g.avaliacao.resultados = i.options.getChannel('resultados', true).id; g.avaliacao.equipe = i.options.getRole('equipe')?.id || null; }
  store.salvar();
  if (['verificacao', 'jogo', 'avaliacao'].includes(s)) {
    const msg = await canal.send(painel(i.guild, s, g));
    g[s].msg = msg.id; store.salvar();
    return i.reply({ content: `✅ Painel postado em ${canal}. Use **/editar** pra mudar os textos e a imagem (o painel atualiza sozinho).`, flags: EF });
  }
  return i.reply({ content: `✅ **${SISTEMAS[s].nome}** ligado em ${canal}. Use **/editar sistema:${SISTEMAS[s].nome}** pra personalizar.`, flags: EF });
}

function painel(guild, sis, g) {
  const t = textos(g, sis); const e = embedDe(t, varsBase(guild), { iconeRodape: guild.iconURL() });
  if (sis === 'verificacao') return { embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ex:verificar').setLabel('Verificar').setEmoji('✅').setStyle(ButtonStyle.Success))] };
  if (sis === 'jogo') {
    e.addFields({ name: '📋 Nome do jogo', value: '```' + (g.jogo.nome || '-').replace(/`/g, '') + '```' }, { name: '🔗 Link', value: g.jogo.link || '-' });
    return { embeds: [e], components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Jogar agora').setEmoji('🎮').setStyle(ButtonStyle.Link).setURL(g.jogo.link || 'https://www.roblox.com'),
      new ButtonBuilder().setCustomId('ex:copiar').setLabel('Copiar nome').setEmoji('📋').setStyle(ButtonStyle.Secondary))] };
  }
  if (sis === 'avaliacao') return { embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ex:avaliar').setLabel('Avaliar equipe').setEmoji('⭐').setStyle(ButtonStyle.Primary))] };
}

async function atualizarPainel(guild, sis, g) {
  if (!['verificacao', 'jogo', 'avaliacao'].includes(sis) || !g[sis].canal || !g[sis].msg) return false;
  const c = await canalDe(guild, g[sis].canal); const m = c && await c.messages.fetch(g[sis].msg).catch(() => null);
  if (!m) return false;
  await m.edit(painel(guild, sis, g)).catch(() => {}); return true;
}

// ================= ROBLOX =================
const PALAVRAS = ['apple', 'tiger', 'river', 'cloud', 'pizza', 'rocket', 'forest', 'ocean', 'banana', 'silver', 'garden', 'planet', 'thunder', 'castle', 'dragon', 'yellow', 'purple', 'orange', 'winter', 'summer', 'candle', 'pencil', 'monkey', 'turtle', 'cookie', 'mango', 'island', 'mountain', 'violet', 'shadow', 'sunset', 'rabbit'];
const pend = new Map(); // `${gid}:${uid}` -> { code, exp, rid, nome, exibicao }
const gerarCodigo = () => Array.from({ length: 4 }, () => PALAVRAS[crypto.randomInt(PALAVRAS.length)]).join(' ');
async function robloxUsuario(nome) {
  const r = await fetch('https://users.roblox.com/v1/usernames/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usernames: [nome], excludeBannedUsers: true }) });
  if (!r.ok) throw new Error(`Roblox respondeu ${r.status}. Tente de novo em instantes.`);
  return (await r.json()).data?.[0] || null;
}
async function robloxBio(id) {
  const r = await fetch(`https://users.roblox.com/v1/users/${id}`);
  if (!r.ok) throw new Error(`Roblox respondeu ${r.status}. Tente de novo em instantes.`);
  return (await r.json()).description || '';
}
const norm = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
function telaCodigo(p) {
  return {
    embeds: [new EmbedBuilder().setColor(0x00a2ff).setTitle('🔑 Seu código de verificação')
      .setDescription(`Conta: **${p.exibicao}** (@${p.nome})\n\nCopie e cole **na bio (Sobre)** do seu perfil do Roblox:\n\`\`\`${p.code}\`\`\`\n⏳ Expira ${`<t:${Math.floor(p.exp / 1000)}:R>`}\n\n**Como colocar:** roblox.com → seu perfil → ✏️ no "Sobre" → cole → Salvar.\nDepois clique em **Confirmar**.`)
      .setFooter({ text: 'Só você vê esta mensagem. Depois de verificar, pode apagar o código da bio.' })],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ex:vconf').setLabel('Confirmar').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('ex:vnovo').setLabel('Novo código').setEmoji('🔄').setStyle(ButtonStyle.Secondary))],
  };
}

// ================= COMPONENTES =================
async function componente(i) {
  const g = G(i.guildId);
  const [, acao, a, b] = i.customId.split(':');

  // ---- editar ----
  if (acao === 'editM') {
    if (!gerente(i)) return i.reply({ content: '🔒 Sem permissão.', flags: EF });
    const t = {}; for (const k of ['titulo', 'descricao', 'imagem', 'cor', 'rodape']) t[k] = i.fields.getTextInputValue(k).trim();
    if (t.imagem && !url(t.imagem)) return i.reply({ content: 'O link da imagem precisa começar com https:// (dica: mande a imagem num canal, clique com o botão direito → Copiar link).', flags: EF });
    if (t.cor && !/^#?[0-9a-f]{6}$/i.test(t.cor)) return i.reply({ content: 'Cor inválida. Use assim: #5865F2', flags: EF });
    g[a].textos = t; store.salvar();
    const atualizado = await atualizarPainel(i.guild, a, g);
    const ex = { ...varsBase(i.guild), usuario: `${i.user}`, nome: i.user.username, id: i.user.id, convidador: `${i.user}`, invites: 5, total: 7, sairam: 2, criacao: '<t:1600000000:D>', idade: '4 anos', entrada: `<t:${Math.floor(Date.now() / 1000)}:f>` };
    return i.reply({ content: `✅ **${SISTEMAS[a].nome}** salvo${atualizado ? ' e o painel foi atualizado' : ''}. Prévia:`, embeds: [embedDe(textos(g, a), ex, { iconeRodape: i.user.displayAvatarURL() })], flags: EF });
  }

  // ---- verificação ----
  if (acao === 'verificar') {
    const vg = g.verificacao;
    if (vg.cargo && i.member.roles.cache.has(vg.cargo)) return i.reply({ content: '✅ Você já está verificado(a).', flags: EF });
    return i.showModal(modal('ex:vnome', 'Verificação Roblox', [['nome', 'Seu nome de usuário do Roblox', TextInputStyle.Short, true, 20]]));
  }
  if (acao === 'vnome') {
    await i.deferReply({ flags: EF });
    const nome = i.fields.getTextInputValue('nome').trim().replace(/^@/, '');
    let u; try { u = await robloxUsuario(nome); } catch (e) { return i.editReply(`❌ ${e.message}`); }
    if (!u) return i.editReply(`❌ Não achei o usuário **${nome}** no Roblox. Confira o nome (é o @, não o apelido).`);
    const p = { code: gerarCodigo(), exp: Date.now() + 600000, rid: u.id, nome: u.name, exibicao: u.displayName };
    pend.set(`${i.guildId}:${i.user.id}`, p);
    return i.editReply(telaCodigo(p));
  }
  if (acao === 'vnovo') {
    const p = pend.get(`${i.guildId}:${i.user.id}`);
    if (!p) return i.update({ content: 'Comece de novo pelo botão **Verificar**.', embeds: [], components: [] });
    Object.assign(p, { code: gerarCodigo(), exp: Date.now() + 600000 });
    return i.update(telaCodigo(p));
  }
  if (acao === 'vconf') {
    const k = `${i.guildId}:${i.user.id}`; const p = pend.get(k);
    if (!p) return i.update({ content: 'Comece de novo pelo botão **Verificar**.', embeds: [], components: [] });
    if (Date.now() > p.exp) { pend.delete(k); return i.update({ content: '⌛ O código expirou. Clique em **Verificar** de novo pra gerar outro.', embeds: [], components: [] }); }
    await i.deferUpdate();
    let bio; try { bio = await robloxBio(p.rid); } catch (e) { return i.followUp({ content: `❌ ${e.message}`, flags: EF }); }
    if (!norm(bio).includes(norm(p.code))) {
      return i.followUp({ content: `❌ Ainda não achei o código na sua bio.\nConfira se salvou o "Sobre" e se o Roblox não trocou palavras por **####** (se trocou, clique em **Novo código**). Às vezes leva 1 minuto pra atualizar.`, flags: EF });
    }
    pend.delete(k);
    const vg = g.verificacao; const feito = [];
    const m = await i.guild.members.fetch(i.user.id);
    if (vg.cargo) await m.roles.add(vg.cargo, 'Verificação Roblox').then(() => feito.push(`cargo <@&${vg.cargo}>`)).catch(() => feito.push('⚠️ não consegui dar o cargo (meu cargo precisa ficar acima)'));
    if (vg.tirar) await m.roles.remove(vg.tirar).catch(() => {});
    if (vg.apelido !== false && m.manageable) {
      const ap = (p.exibicao !== p.nome ? `${p.exibicao} (@${p.nome})` : p.nome).slice(0, 32);
      await m.setNickname(ap, 'Verificação Roblox').then(() => feito.push(`apelido **${ap}**`)).catch(() => {});
    }
    vg.vinculos[i.user.id] = { roblox: p.rid, nome: p.nome, em: Date.now() }; store.salvar();
    return i.editReply({ content: '', embeds: [new EmbedBuilder().setColor(0x57f287).setTitle('✅ Verificado!')
      .setDescription(`Sua conta **${p.exibicao}** (@${p.nome}) foi vinculada.\n${feito.length ? `Recebeu: ${feito.join(' · ')}` : ''}\n\n-# Já pode tirar o código da sua bio.`)], components: [] });
  }

  // ---- jogo ----
  if (acao === 'copiar') return i.reply({ content: g.jogo.nome || '-', flags: EF });

  // ---- avaliação ----
  if (acao === 'avaliar') {
    return i.reply({ content: '**Quem te atendeu?**', flags: EF, components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId('ex:avQuem').setPlaceholder('Escolha o membro da equipe'))] });
  }
  if (acao === 'avQuem') {
    const alvo = i.values[0];
    if (alvo === i.user.id) return i.update({ content: 'Você não pode avaliar você mesmo 😅', components: [] });
    const mem = await i.guild.members.fetch(alvo).catch(() => null);
    if (!mem || mem.user.bot) return i.update({ content: 'Escolha um membro da equipe.', components: [] });
    if (g.avaliacao.equipe && !mem.roles.cache.has(g.avaliacao.equipe)) return i.update({ content: `${mem} não faz parte da equipe (<@&${g.avaliacao.equipe}>).`, components: [] });
    const ult = g.avaliacao.ultima[`${i.user.id}:${alvo}`];
    if (ult && Date.now() - ult < 86400000) return i.update({ content: `Você já avaliou ${mem} hoje. Pode avaliar de novo <t:${Math.floor((ult + 86400000) / 1000)}:R>.`, components: [] });
    return i.update({ content: `**Que nota você dá pra ${mem}?**`, components: [new ActionRowBuilder().addComponents(
      ...[1, 2, 3, 4, 5].map((n) => new ButtonBuilder().setCustomId(`ex:avNota:${alvo}:${n}`).setLabel(`${n}`).setEmoji('⭐').setStyle(n >= 4 ? ButtonStyle.Success : n === 3 ? ButtonStyle.Primary : ButtonStyle.Secondary)))] });
  }
  if (acao === 'avNota') {
    return i.showModal(modal(`ex:avM:${a}:${b}`, `Nota ${b} ⭐`, [['comentario', 'Comentário (opcional)', TextInputStyle.Paragraph, false, 500]]));
  }
  if (acao === 'avM') {
    const alvo = a, nota = Math.max(1, Math.min(5, Number(b) || 0)); const coment = i.fields.getTextInputValue('comentario').trim();
    const av = g.avaliacao; const x = (av.notas[alvo] = av.notas[alvo] || { soma: 0, n: 0 });
    x.soma += nota; x.n++; av.ultima[`${i.user.id}:${alvo}`] = Date.now(); store.salvar();
    const t = textos(g, 'avaliacao');
    const e = new EmbedBuilder().setColor(cor(t.cor, 0xfee75c)).setTitle('⭐ Nova avaliação')
      .setDescription(`**Equipe:** <@${alvo}>\n**Nota:** ${'⭐'.repeat(nota)}${'☆'.repeat(5 - nota)} (${nota}/5)\n**Avaliado por:** ${i.user}${coment ? `\n**Comentário:** ${coment}` : ''}`)
      .setFooter({ text: `Média: ${(x.soma / x.n).toFixed(1)} em ${x.n} avaliações` }).setTimestamp();
    const c = await canalDe(i.guild, av.resultados);
    if (c) await c.send({ embeds: [e] }).catch(() => {});
    return i.reply({ content: '💛 Obrigado pela avaliação!', flags: EF });
  }

  // ---- atualização / spoiler ----
  if (acao === 'postM') {
    const sis = a; const anexo = anexos.get(b); anexos.delete(b);
    const c = await canalDe(i.guild, g[sis].canal);
    if (!c) return i.reply({ content: 'Canal não encontrado. Configure de novo.', flags: EF });
    const t = textos(g, sis); const tit = i.fields.getTextInputValue('titulo').trim(); const txt = i.fields.getTextInputValue('descricao').trim();
    const img = url(i.fields.getTextInputValue('imagem')) || null;
    const e = embedDe({ ...t, titulo: tit, descricao: sis === 'spoiler' ? `||${txt}||` : txt, imagem: sis === 'spoiler' ? null : img || (anexo ? null : t.imagem) }, varsBase(i.guild), { iconeRodape: i.guild.iconURL() }).setTimestamp();
    const files = [];
    if (anexo) {
      const r = await fetch(anexo.url); const buf = Buffer.from(await r.arrayBuffer()); const nome = (sis === 'spoiler' ? 'SPOILER_' : '') + anexo.name.replace(/[^\w.-]/g, '_');
      files.push(new AttachmentBuilder(buf, { name: nome })); if (sis !== 'spoiler') e.setImage(`attachment://${nome}`);
    } else if (sis === 'spoiler' && img) {
      const r = await fetch(img).catch(() => null);
      if (r?.ok) files.push(new AttachmentBuilder(Buffer.from(await r.arrayBuffer()), { name: 'SPOILER_imagem.png' }));
    }
    await c.send({ content: g[sis].marcar ? `<@&${g[sis].marcar}>` : undefined, embeds: [e], files, allowedMentions: { roles: g[sis].marcar ? [g[sis].marcar] : [] } });
    return i.reply({ content: `✅ Postado em ${c}.`, flags: EF });
  }

  // ---- mensagem ----
  if (acao === 'msgM') {
    const c = await canalDe(i.guild, a); const anexo = anexos.get(b); anexos.delete(b);
    if (!c) return i.reply({ content: 'Canal não encontrado.', flags: EF });
    const f = (k) => i.fields.getTextInputValue(k).trim();
    const temCaixa = f('titulo') || f('descricao') || f('imagem') || anexo;
    if (!f('texto') && !temCaixa) return i.reply({ content: 'Escreva alguma coisa.', flags: EF });
    if (f('imagem') && !url(f('imagem'))) return i.reply({ content: 'O link da imagem precisa começar com https://', flags: EF });
    const embeds = []; const files = [];
    if (temCaixa) {
      const e = embedDe({ titulo: f('titulo'), descricao: f('descricao'), imagem: f('imagem'), cor: f('cor') }, varsBase(i.guild));
      if (anexo) { const nome = anexo.name.replace(/[^\w.-]/g, '_'); files.push(new AttachmentBuilder(Buffer.from(await (await fetch(anexo.url)).arrayBuffer()), { name: nome })); e.setImage(`attachment://${nome}`); }
      embeds.push(e);
    }
    await c.send({ content: f('texto') || undefined, embeds, files });
    return i.reply({ content: `✅ Mensagem enviada em ${c}.`, flags: EF });
  }

  // ---- sorteio ----
  if (acao === 'sorteioM') {
    const n = Math.max(1, Math.min(20, parseInt(i.fields.getTextInputValue('ganhadores'), 10) || 1));
    const img = i.fields.getTextInputValue('imagem').trim();
    if (img && !url(img)) return i.reply({ content: 'O link da imagem precisa começar com https://', flags: EF });
    const s = { id: novoId(), premio: i.fields.getTextInputValue('titulo').trim(), descricao: i.fields.getTextInputValue('descricao').trim(), imagem: img, n, part: [], vencedores: [], por: i.user.id, em: Date.now() };
    g.sorteios[s.id] = s; store.salvar();
    await i.reply({ content: '✅ Sorteio criado!', flags: EF });
    const msg = await i.channel.send(telaSorteio(i.guild, g, s));
    s.msg = msg.id; s.canal = i.channelId; store.salvar(); return;
  }
  if (acao === 'sp') {
    const s = g.sorteios[a]; if (!s) return i.reply({ content: 'Esse sorteio não existe mais.', flags: EF });
    if (s.vencedores.length) return i.reply({ content: 'Esse sorteio já foi sorteado.', flags: EF });
    const k = s.part.indexOf(i.user.id);
    if (k >= 0) s.part.splice(k, 1); else s.part.push(i.user.id);
    store.salvar();
    await i.update(telaSorteio(i.guild, g, s));
    return i.followUp({ content: k >= 0 ? '😢 Você saiu do sorteio.' : '🎉 Você está participando! Boa sorte!', flags: EF });
  }
  if (acao === 'ss' || acao === 'sr') {
    if (!gerente(i)) return i.reply({ content: '🔒 Só a administração pode sortear.', flags: EF });
    const s = g.sorteios[a]; if (!s) return i.reply({ content: 'Esse sorteio não existe mais.', flags: EF });
    const pool = s.part.filter((x) => !(acao === 'sr' && s.vencedores.includes(x)));
    if (!pool.length) return i.reply({ content: 'Ninguém (novo) participando ainda.', flags: EF });
    const venc = []; const copia = [...pool];
    while (venc.length < s.n && copia.length) venc.push(copia.splice(crypto.randomInt(copia.length), 1)[0]);
    s.vencedores = acao === 'sr' ? [...s.vencedores, ...venc] : venc; store.salvar();
    await i.update(telaSorteio(i.guild, g, s));
    return i.channel.send({ content: `🎉 Parabéns ${venc.map((x) => `<@${x}>`).join(', ')}! Você${venc.length > 1 ? 's ganharam' : ' ganhou'} **${s.premio}**!`, allowedMentions: { users: venc } });
  }

  // ---- votação ----
  if (acao === 'votacaoM') {
    const ops = i.fields.getTextInputValue('opcoes').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 5);
    if (ops.length < 2) return i.reply({ content: 'Coloque pelo menos 2 opções (uma por linha).', flags: EF });
    const img = i.fields.getTextInputValue('imagem').trim();
    if (img && !url(img)) return i.reply({ content: 'O link da imagem precisa começar com https://', flags: EF });
    const v = { id: novoId(), pergunta: i.fields.getTextInputValue('titulo').trim(), descricao: i.fields.getTextInputValue('descricao').trim(), imagem: img, ops: ops.map((x) => x.slice(0, 80)), votos: {}, aberta: true, por: i.user.id };
    g.votacoes[v.id] = v; store.salvar();
    await i.reply({ content: '✅ Votação criada!', flags: EF });
    const msg = await i.channel.send(telaVotacao(i.guild, g, v)); v.msg = msg.id; store.salvar(); return;
  }
  if (acao === 'vv') {
    const v = g.votacoes[a]; if (!v) return i.reply({ content: 'Essa votação não existe mais.', flags: EF });
    if (!v.aberta) return i.reply({ content: '🔒 Essa votação já foi encerrada.', flags: EF });
    const op = Number(b); const antes = v.votos[i.user.id];
    if (antes === op) delete v.votos[i.user.id]; else v.votos[i.user.id] = op;
    store.salvar();
    await i.update(telaVotacao(i.guild, g, v));
    return i.followUp({ content: antes === op ? '↩️ Voto retirado.' : `🗳️ Voto em **${v.ops[op]}**${antes !== undefined ? ' (trocado)' : ''}.`, flags: EF });
  }
  if (acao === 've') {
    if (!gerente(i)) return i.reply({ content: '🔒 Só a administração pode encerrar.', flags: EF });
    const v = g.votacoes[a]; if (!v) return i.reply({ content: 'Essa votação não existe mais.', flags: EF });
    v.aberta = false; store.salvar();
    return i.update(telaVotacao(i.guild, g, v));
  }
}

function telaSorteio(guild, g, s) {
  const t = textos(g, 'sorteio');
  const e = new EmbedBuilder().setColor(cor(t.cor, 0xf47fff)).setTitle(`${fmt(t.titulo, varsBase(guild))} · ${s.premio}`.slice(0, 256))
    .setDescription([...(s.descricao ? [s.descricao, ''] : []), `👥 **Participantes:** ${s.part.length}`, `🏆 **Ganhadores:** ${s.n}`,
      s.vencedores.length ? `\n🎊 **Vencedor${s.vencedores.length > 1 ? 'es' : ''}:** ${s.vencedores.map((x) => `<@${x}>`).join(', ')}` : '\nClique em **Participar**!'].filter((x) => x !== undefined).join('\n').slice(0, 4096));
  if (url(s.imagem) || url(t.imagem)) e.setImage(url(s.imagem) || url(t.imagem));
  if (t.rodape) e.setFooter({ text: fmt(t.rodape, varsBase(guild)) });
  const fim = s.vencedores.length > 0;
  return { embeds: [e], components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`ex:sp:${s.id}`).setLabel(`Participar (${s.part.length})`).setEmoji('🎉').setStyle(ButtonStyle.Success).setDisabled(fim),
    new ButtonBuilder().setCustomId(`ex:${fim ? 'sr' : 'ss'}:${s.id}`).setLabel(fim ? 'Sortear de novo' : 'Sortear').setEmoji('🎲').setStyle(fim ? ButtonStyle.Secondary : ButtonStyle.Primary))] };
}

function telaVotacao(guild, g, v) {
  const t = textos(g, 'votacao');
  const total = Object.keys(v.votos).length; const cont = v.ops.map((_, k) => Object.values(v.votos).filter((x) => x === k).length);
  const barra = (n) => { const p = total ? n / total : 0; const c = Math.round(p * 12); return `${'█'.repeat(c)}${'░'.repeat(12 - c)} ${Math.round(p * 100)}% (${n})`; };
  const max = Math.max(...cont);
  const e = new EmbedBuilder().setColor(cor(t.cor)).setTitle(`${fmt(t.titulo, varsBase(guild))} · ${v.pergunta}`.slice(0, 256))
    .setDescription([...(v.descricao ? [v.descricao, ''] : []), ...v.ops.map((o, k) => `**${k + 1}. ${o}**${!v.aberta && total && cont[k] === max ? ' 🏆' : ''}\n\`${barra(cont[k])}\``), '', `🗳️ ${total} voto${total !== 1 ? 's' : ''}${v.aberta ? '' : ' · **encerrada**'}`].filter((x) => x !== undefined).join('\n').slice(0, 4096));
  if (url(v.imagem) || url(t.imagem)) e.setImage(url(v.imagem) || url(t.imagem));
  if (t.rodape) e.setFooter({ text: fmt(t.rodape, varsBase(guild)) });
  const linha = new ActionRowBuilder().addComponents(...v.ops.map((o, k) => new ButtonBuilder().setCustomId(`ex:vv:${v.id}:${k}`).setLabel(`${k + 1}. ${o}`.slice(0, 80)).setStyle(ButtonStyle.Primary).setDisabled(!v.aberta)));
  const fim = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ex:ve:${v.id}`).setLabel(v.aberta ? 'Encerrar' : 'Encerrada').setEmoji('🔒').setStyle(ButtonStyle.Danger).setDisabled(!v.aberta));
  return { embeds: [e], components: [linha, fim] };
}

// ================= EVENTOS =================
const convitesCache = new Map(); // gid -> Map(code -> uses)
async function carregarConvites(guild) {
  try {
    const invs = await guild.invites.fetch();
    convitesCache.set(guild.id, new Map(invs.map((x) => [x.code, { uses: x.uses || 0, dono: x.inviter?.id || null }])));
  } catch {}
}

async function entrou(m) {
  const g = G(m.guild.id); const guild = m.guild;
  // ---- convites ----
  let quem = null;
  if (g.convites.canal) {
    const antes = convitesCache.get(guild.id) || new Map();
    try {
      const agora = await guild.invites.fetch();
      for (const inv of agora.values()) { const a = antes.get(inv.code); if ((inv.uses || 0) > (a?.uses || 0)) { quem = inv.inviter?.id || null; break; } }
      if (!quem) for (const [code, a] of antes) if (!agora.has(code) && a.dono) { quem = a.dono; break; } // convite de 1 uso que sumiu
      convitesCache.set(guild.id, new Map(agora.map((x) => [x.code, { uses: x.uses || 0, dono: x.inviter?.id || null }])));
    } catch {}
    const c = await canalDe(guild, g.convites.canal);
    if (c) {
      let v = { ...varsBase(guild), usuario: `${m}`, nome: m.user.username, id: m.id, convidador: 'alguém (link do servidor)', invites: 0, total: 0, sairam: 0 };
      if (quem && quem !== m.id) {
        const x = (g.convites.conta[quem] = g.convites.conta[quem] || { total: 0, sairam: 0 });
        x.total++; g.convites.quem[m.id] = quem; store.salvar();
        v = { ...v, convidador: `<@${quem}>`, invites: x.total - x.sairam, total: x.total, sairam: x.sairam };
      }
      await c.send({ embeds: [embedDe(textos(g, 'convites'), v, { iconeRodape: m.user.displayAvatarURL() }).setThumbnail(m.user.displayAvatarURL({ size: 256 }))], allowedMentions: { users: [] } }).catch(() => {});
    }
  }
  // ---- portaria ----
  if (g.portaria.canal) {
    const c = await canalDe(guild, g.portaria.canal);
    if (c) {
      const v = { ...varsBase(guild), usuario: `${m}`, nome: m.user.username, id: m.id, criacao: `<t:${Math.floor(m.user.createdTimestamp / 1000)}:D>`, idade: idade(m.user.createdTimestamp), entrada: `<t:${Math.floor(Date.now() / 1000)}:f>` };
      const e = embedDe(textos(g, 'portaria'), v, { iconeRodape: m.user.displayAvatarURL() })
        .setThumbnail(m.user.displayAvatarURL({ size: 512 }))
        .setAuthor({ name: m.user.globalName || m.user.username, iconURL: m.user.displayAvatarURL() })
        .addFields(
          { name: '👤 Nome', value: `${m.user.username}`, inline: true },
          { name: '🆔 ID', value: `\`${m.id}\``, inline: true },
          { name: '📅 Entrou em', value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true },
          { name: '🎂 Conta criada', value: `<t:${Math.floor(m.user.createdTimestamp / 1000)}:D> (${idade(m.user.createdTimestamp)})`, inline: true },
        );
      if (Date.now() - m.user.createdTimestamp < 7 * 86400000) e.addFields({ name: '⚠️ Atenção', value: 'Conta criada há menos de 7 dias.', inline: true });
      await c.send({ content: `${m}`, embeds: [e] }).catch(() => {});
    }
  }
}

async function saiu(m) {
  const g = G(m.guild.id); const quem = g.convites.quem[m.id];
  if (quem && g.convites.conta[quem]) { g.convites.conta[quem].sairam++; delete g.convites.quem[m.id]; store.salvar(); }
}

async function banido(ban) {
  const g = G(ban.guild.id); if (!g.banidos.canal) return;
  const c = await canalDe(ban.guild, g.banidos.canal); if (!c) return;
  await new Promise((r) => setTimeout(r, 1500)); // espera o registro de auditoria
  let por = null; let motivo = ban.reason || null;
  try {
    const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 6 });
    const e = logs.entries.find((x) => x.target?.id === ban.user.id && Date.now() - x.createdTimestamp < 60000);
    if (e) { por = e.executor; motivo = motivo || e.reason; }
  } catch {}
  const u = ban.user;
  const v = { ...varsBase(ban.guild), usuario: `${u}`, nome: u.username, id: u.id };
  const e = embedDe(textos(g, 'banidos'), v, { iconeRodape: ban.guild.iconURL() }).setThumbnail(u.displayAvatarURL({ size: 256 })).setTimestamp()
    .addFields(
      { name: '👤 Usuário', value: `${u} (${u.username})`, inline: true },
      { name: '🆔 ID', value: `\`${u.id}\``, inline: true },
      { name: '🛡️ Banido por', value: por ? `${por}` : 'desconhecido', inline: true },
      { name: '📝 Motivo', value: (motivo || 'sem motivo').slice(0, 1000) },
    );
  await c.send({ embeds: [e], allowedMentions: { users: [] } }).catch(() => {});
}

function ligarEventos(client, atual) {
  client.once('clientReady', () => { for (const g of client.guilds.cache.values()) carregarConvites(g); });
  client.on('inviteCreate', (inv) => atual() && carregarConvites(inv.guild));
  client.on('inviteDelete', (inv) => atual() && setTimeout(() => carregarConvites(inv.guild), 3000));
  client.on('guildMemberAdd', (m) => atual() && entrou(m).catch((e) => console.error('[extras entrada]', e.message)));
  client.on('guildMemberRemove', (m) => atual() && saiu(m).catch(() => {}));
  client.on('guildBanAdd', (b) => atual() && banido(b).catch((e) => console.error('[extras ban]', e.message)));
}

module.exports = { COMANDOS, NOMES, comando, componente, ligarEventos, _teste: { G, entrou, saiu, banido, telaSorteio, telaVotacao, fmt, gerarCodigo, idade } };
