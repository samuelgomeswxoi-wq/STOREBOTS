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
  StringSelectMenuBuilder,
} = require('discord.js');
const store = require('./store');
const permcat = require('./permcat');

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
        name: 'painel',
        description: 'Posta o painel de tickets (se mudar algo depois, ele se atualiza sozinho)',
        options: [{ type: 7, name: 'canal', description: 'Onde postar (padrão: este canal)', required: false, channel_types: [0, 5] }],
      },
      {
        type: 1,
        name: 'aparencia',
        description: 'Edita título, texto, banner, cor e estilo do painel',
        options: [
          { type: 11, name: 'banner', description: 'Imagem/banner do painel (até 2 MB)', required: false },
          { type: 5, name: 'tirar_banner', description: 'Remover o banner atual', required: false },
          { type: 3, name: 'cor', description: 'Cor em hex, ex: #2f8bff', required: false, max_length: 7 },
          { type: 3, name: 'estilo', description: 'Menu de seleção ou botões', required: false, choices: [{ name: 'Menu de seleção', value: 'menu' }, { name: 'Botões', value: 'botoes' }] },
        ],
      },
      {
        type: 1,
        name: 'geral',
        description: 'Padrões: cargo da equipe, canal de logs e categoria',
        options: [
          { type: 8, name: 'equipe', description: 'Cargo da equipe (usado quando o tipo não tem um próprio)', required: false },
          { type: 7, name: 'logs', description: 'Canal de logs dos tickets', required: false, channel_types: [0] },
          { type: 7, name: 'categoria', description: 'Categoria padrão (quando o tipo não tem uma própria)', required: false, channel_types: [4] },
        ],
      },
      {
        type: 1,
        name: 'adicionar',
        description: 'Adiciona um tipo de ticket (ex: Denúncia, Compra)',
        options: [
          { type: 3, name: 'nome', description: 'Nome do tipo', required: true, max_length: 80 },
          { type: 3, name: 'descricao', description: 'Descrição curta que aparece no menu', required: false, max_length: 100 },
          { type: 3, name: 'emoji', description: 'Emoji (ex: 🚨)', required: false, max_length: 60 },
          { type: 7, name: 'categoria', description: 'Categoria onde esse tipo abre', required: false, channel_types: [4] },
          { type: 8, name: 'equipe', description: 'Cargo que atende esse tipo', required: false },
        ],
      },
      {
        type: 1,
        name: 'editar',
        description: 'Edita um tipo de ticket',
        options: [
          { type: 3, name: 'tipo', description: 'Qual tipo', required: true, autocomplete: true },
          { type: 3, name: 'nome', description: 'Novo nome', required: false, max_length: 80 },
          { type: 3, name: 'descricao', description: 'Nova descrição', required: false, max_length: 100 },
          { type: 3, name: 'emoji', description: 'Novo emoji', required: false, max_length: 60 },
          { type: 7, name: 'categoria', description: 'Nova categoria', required: false, channel_types: [4] },
          { type: 8, name: 'equipe', description: 'Novo cargo da equipe', required: false },
        ],
      },
      {
        type: 1,
        name: 'remover',
        description: 'Remove um tipo de ticket',
        options: [{ type: 3, name: 'tipo', description: 'Qual tipo', required: true, autocomplete: true }],
      },
      {
        type: 1,
        name: 'fechamento',
        description: 'Define quem pode fechar os tickets',
        options: [
          {
            type: 3,
            name: 'quem',
            description: 'Quem pode fechar',
            required: false,
            choices: [
              { name: 'Quem abriu + equipe (padrão)', value: 'todos' },
              { name: 'Só a equipe', value: 'equipe' },
              { name: 'Só os cargos escolhidos', value: 'cargos' },
            ],
          },
          { type: 8, name: 'cargo', description: 'Cargo pra adicionar (ou remover) da lista de quem fecha', required: false },
          { type: 5, name: 'remover', description: 'Marque pra REMOVER o cargo da lista', required: false },
        ],
      },
      { type: 1, name: 'tipos', description: 'Mostra todos os tipos e a configuração' },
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
const PADRAO_TXT = 'FAVOR DONO DO SERVIDOR CONFIGURAR AQUI';
const MAX_BANNER = 2 * 1024 * 1024;
const novoId = () => Math.random().toString(36).slice(2, 8);

function tiposPadrao() {
  return [
    { nome: 'Atendimento Geral', emoji: '📩' },
    { nome: 'Recursos', emoji: '📦' },
    { nome: 'Comando', emoji: '🎖️' },
    { nome: 'Alistamento', emoji: '📝' },
  ].map((t) => ({ id: novoId(), nome: t.nome, descricao: PADRAO_TXT, emoji: t.emoji, categoria: null, equipe: null }));
}

// cria a configuração padrão (e converte a configuração antiga, se tiver)
function cfgTicket(c) {
  const t = c.ticket || {};
  if (!t.tipos) {
    const tipos = tiposPadrao();
    if (t.categoria) tipos[0].categoria = t.categoria;
    c.ticket = {
      titulo: PADRAO_TXT,
      texto: PADRAO_TXT,
      placeholder: 'Selecione uma opção',
      cor: COR,
      estilo: 'menu',
      banner: null,
      equipe: t.equipe || null,
      logs: t.logs || null,
      categoria: t.categoria || null,
      tipos,
      paineis: [],
    };
  }
  return c.ticket;
}

const RX = /ct\|(\d+)\|(\d+)(?:\|(\w+))?/;
const lerTicket = (ch) => {
  const m = RX.exec(ch?.topic || '');
  return m ? { dono: m[1], atendente: m[2] !== '0' ? m[2] : null, tipo: m[3] || null } : null;
};
const topico = (d, nomeTipo) => `🎫 ${nomeTipo || 'Ticket'} · não edite: ct|${d.dono}|${d.atendente || '0'}|${d.tipo || 'x'}`;

function emojiDe(txt) {
  const s = String(txt || '').trim();
  if (!s) return undefined;
  const m = /^<(a?):(\w+):(\d+)>$/.exec(s);
  if (m) return { id: m[3], name: m[2], animated: !!m[1] };
  return s;
}

function equipeDoTipo(t, tipo) {
  return tipo?.equipe || t.equipe || null;
}

function ehEquipe(i, c, tipoId) {
  if (i.memberPermissions?.has(P.ManageChannels)) return true;
  const t = cfgTicket(c);
  const tipo = t.tipos.find((x) => x.id === tipoId);
  const eq = equipeDoTipo(t, tipo);
  const roles = Array.isArray(i.member?.roles) ? i.member.roles : i.member?._roles || [];
  return !!eq && roles.includes(eq);
}

const ROTULO_FECHAR = { todos: 'quem abriu + equipe', equipe: 'só a equipe', cargos: 'só os cargos escolhidos' };

function fechamentoCfg(t) {
  t.fechar = t.fechar || { modo: 'todos', cargos: [] };
  return t.fechar;
}

function podeFechar(i, c, d) {
  if (i.memberPermissions?.has(P.ManageChannels)) return true; // admins sempre podem
  const f = fechamentoCfg(cfgTicket(c));
  const roles = Array.isArray(i.member?.roles) ? i.member.roles : i.member?._roles || [];
  const temCargo = f.cargos.some((r) => roles.includes(r));
  if (f.modo === 'cargos') return temCargo;
  if (f.modo === 'equipe') return temCargo || ehEquipe(i, c, d.tipo);
  return i.user.id === d.dono || temCargo || ehEquipe(i, c, d.tipo);
}

async function logTicket(guild, c, texto) {
  const ch = c.ticket?.logs && guild.channels.cache.get(c.ticket.logs);
  if (ch) await ch.send({ content: texto, allowedMentions: { parse: [] } }).catch(() => {});
}

function montarPainel(t) {
  const embed = new EmbedBuilder().setColor(t.cor ?? COR).setTitle(t.titulo || PADRAO_TXT).setDescription(t.texto || PADRAO_TXT);
  const files = [];
  if (t.banner?.dados) {
    const n = `banner.${t.banner.ext || 'png'}`;
    files.push({ attachment: Buffer.from(t.banner.dados, 'base64'), name: n });
    embed.setImage(`attachment://${n}`);
  }
  const components = [];
  if (!t.tipos.length) {
    embed.setFooter({ text: 'Nenhum tipo de ticket configurado. Use /ticket adicionar.' });
  } else if (t.estilo === 'botoes') {
    for (let k = 0; k < t.tipos.length && components.length < 5; k += 5) {
      components.push(
        new ActionRowBuilder().addComponents(
          ...t.tipos.slice(k, k + 5).map((x) => {
            const b = new ButtonBuilder().setCustomId(`ct:tipo:${x.id}`).setLabel(x.nome.slice(0, 80)).setStyle(ButtonStyle.Secondary);
            const e = emojiDe(x.emoji);
            if (e) b.setEmoji(e);
            return b;
          })
        )
      );
    }
  } else {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('ct:sel')
      .setPlaceholder(t.placeholder || 'Selecione uma opção')
      .addOptions(
        t.tipos.slice(0, 25).map((x) => {
          const o = { label: x.nome.slice(0, 100), value: x.id };
          if (x.descricao) o.description = x.descricao.slice(0, 100);
          const e = emojiDe(x.emoji);
          if (e) o.emoji = e;
          return o;
        })
      );
    components.push(new ActionRowBuilder().addComponents(menu));
  }
  return { embeds: [embed], files, components, attachments: [] };
}

// atualiza todos os painéis já postados
async function atualizarPaineis(guild, c) {
  const t = cfgTicket(c);
  const ficam = [];
  let ok = 0;
  for (const p of t.paineis || []) {
    const canal = guild.channels.cache.get(p.canalId);
    const msg = canal && (await canal.messages.fetch(p.msgId).catch(() => null));
    if (!msg) continue;
    ficam.push(p);
    if (await msg.edit(montarPainel(t)).then(() => true).catch(() => false)) ok++;
  }
  t.paineis = ficam;
  store.salvar();
  return ok;
}

function resumo(t) {
  const linhas = t.tipos.map((x, k) => `\`${k + 1}\` ${x.emoji || '•'} **${x.nome}** · categoria: ${x.categoria ? `<#${x.categoria}>` : '_padrão_'} · equipe: ${x.equipe ? `<@&${x.equipe}>` : '_padrão_'}`);
  return (
    `**Padrões:** equipe ${t.equipe ? `<@&${t.equipe}>` : '❌ _não definida_'} · categoria ${t.categoria ? `<#${t.categoria}>` : '_cria "🎫 TICKETS"_'} · logs ${t.logs ? `<#${t.logs}>` : '_nenhum_'}\n` +
    `**Painéis postados:** ${t.paineis.length} · **estilo:** ${t.estilo === 'botoes' ? 'botões' : 'menu'}\n` +
    `**Quem fecha:** ${ROTULO_FECHAR[fechamentoCfg(t).modo]}${fechamentoCfg(t).cargos.length ? ` (${fechamentoCfg(t).cargos.map((r) => `<@&${r}>`).join(', ')})` : ''}\n\n` +
    (linhas.join('\n') || '_Nenhum tipo. Use /ticket adicionar._')
  );
}

const pendAparencia = new Map(); // `${slot}:${user}` -> dados

async function ticketCmd(bot, i) {
  const c = conf(bot, i.guildId);
  const t = cfgTicket(c);
  const sub = i.options.getSubcommand();
  const acharTipo = () => {
    const v = i.options.getString('tipo', true);
    return t.tipos.find((x) => x.id === v) || t.tipos.find((x) => x.nome.toLowerCase() === v.toLowerCase());
  };
  const depois = async (txt) => {
    store.salvar();
    const n = await atualizarPaineis(i.guild, c);
    return i.editReply({ content: `${txt}${n ? `\n🔄 ${n} painel(is) atualizado(s).` : ''}`, allowedMentions: { parse: [] } });
  };

  if (sub === 'painel') {
    const canal = i.options.getChannel('canal') || i.channel;
    await i.deferReply({ flags: EF });
    const msg = await canal.send(montarPainel(t));
    t.paineis.push({ canalId: canal.id, msgId: msg.id });
    store.salvar();
    let aviso = '';
    if (!t.equipe && t.tipos.some((x) => !x.equipe)) aviso += '\n⚠️ Defina o cargo da equipe com `/ticket geral equipe:`.';
    if (t.titulo === PADRAO_TXT) aviso += '\n✏️ Edite o título e o texto com `/ticket aparencia`.';
    return i.editReply(`✅ Painel postado em ${canal}.${aviso}`);
  }

  if (sub === 'aparencia') {
    const banner = i.options.getAttachment('banner');
    if (banner && !ehImagem(banner)) return i.reply({ content: 'O banner precisa ser uma imagem.', flags: EF });
    if (banner && banner.size > MAX_BANNER) return i.reply({ content: 'O banner pode ter no máximo 2 MB.', flags: EF });
    const cor = i.options.getString('cor');
    if (cor && corHex(cor) === null) return i.reply({ content: 'Cor inválida. Use no formato `#2f8bff`.', flags: EF });
    pendAparencia.set(`${bot.slot}:${i.user.id}`, {
      banner: banner ? { url: banner.url, nome: banner.name } : null,
      tirar: !!i.options.getBoolean('tirar_banner'),
      cor: cor ? corHex(cor) : null,
      estilo: i.options.getString('estilo'),
      ate: Date.now() + 15 * 60_000,
    });
    const linha = (id, label, estilo, max, valor, obrig = true) =>
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(estilo).setRequired(obrig).setMaxLength(max).setValue(String(valor || '').slice(0, max)));
    return i.showModal(
      new ModalBuilder()
        .setCustomId('ct:aparencia')
        .setTitle('Aparência do painel')
        .addComponents(
          linha('titulo', 'Título', TextInputStyle.Short, 256, t.titulo),
          linha('texto', 'Texto do painel', TextInputStyle.Paragraph, 4000, t.texto),
          linha('placeholder', 'Texto do menu (ex: Selecione uma opção)', TextInputStyle.Short, 100, t.placeholder, false)
        )
    );
  }

  await i.deferReply({ flags: EF });

  if (sub === 'geral') {
    const eq = i.options.getRole('equipe');
    const logs = i.options.getChannel('logs');
    const cat = i.options.getChannel('categoria');
    if (eq) t.equipe = eq.id;
    if (logs) t.logs = logs.id;
    if (cat) t.categoria = cat.id;
    return depois(`✅ Padrões salvos.\n\n${resumo(t)}`);
  }

  if (sub === 'adicionar') {
    if (t.tipos.length >= 25) return i.editReply('O máximo é 25 tipos.');
    const tipo = {
      id: novoId(),
      nome: i.options.getString('nome', true).trim(),
      descricao: i.options.getString('descricao') || '',
      emoji: i.options.getString('emoji') || '',
      categoria: i.options.getChannel('categoria')?.id || null,
      equipe: i.options.getRole('equipe')?.id || null,
    };
    t.tipos.push(tipo);
    return depois(`✅ Tipo **${tipo.nome}** adicionado.`);
  }

  if (sub === 'editar') {
    const tipo = acharTipo();
    if (!tipo) return i.editReply('Tipo não encontrado.');
    const nome = i.options.getString('nome');
    const desc = i.options.getString('descricao');
    const emoji = i.options.getString('emoji');
    const cat = i.options.getChannel('categoria');
    const eq = i.options.getRole('equipe');
    if (nome) tipo.nome = nome.trim();
    if (desc !== null) tipo.descricao = desc;
    if (emoji !== null) tipo.emoji = emoji;
    if (cat) tipo.categoria = cat.id;
    if (eq) tipo.equipe = eq.id;
    return depois(`✅ Tipo **${tipo.nome}** editado.`);
  }

  if (sub === 'remover') {
    const tipo = acharTipo();
    if (!tipo) return i.editReply('Tipo não encontrado.');
    t.tipos = t.tipos.filter((x) => x !== tipo);
    return depois(`🗑️ Tipo **${tipo.nome}** removido.`);
  }

  if (sub === 'fechamento') {
    const f = fechamentoCfg(t);
    const quem = i.options.getString('quem');
    const cargo = i.options.getRole('cargo');
    const remover = !!i.options.getBoolean('remover');
    if (quem) f.modo = quem;
    if (cargo) {
      if (remover) f.cargos = f.cargos.filter((r) => r !== cargo.id);
      else if (!f.cargos.includes(cargo.id)) f.cargos.push(cargo.id);
    }
    store.salvar();
    let aviso = '';
    if (f.modo === 'cargos' && !f.cargos.length) aviso = '\n⚠️ Nenhum cargo na lista: só os admins (Gerenciar canais) vão conseguir fechar. Adicione com `/ticket fechamento cargo:`.';
    return i.editReply({
      content: `🔒 **Quem pode fechar:** ${ROTULO_FECHAR[f.modo]}\n**Cargos da lista:** ${f.cargos.length ? f.cargos.map((r) => `<@&${r}>`).join(', ') : 'nenhum'}\n_Admins com "Gerenciar canais" sempre podem fechar._${aviso}`,
      allowedMentions: { parse: [] },
    });
  }

  if (sub === 'tipos') return i.editReply({ content: resumo(t).slice(0, 1990), allowedMentions: { parse: [] } });
}

async function salvarAparencia(bot, i) {
  const k = `${bot.slot}:${i.user.id}`;
  const p = pendAparencia.get(k);
  pendAparencia.delete(k);
  if (!p || p.ate < Date.now()) return i.reply({ content: 'Demorou demais. Use /ticket aparencia de novo.', flags: EF });
  await i.deferReply({ flags: EF });
  const c = conf(bot, i.guildId);
  const t = cfgTicket(c);
  t.titulo = i.fields.getTextInputValue('titulo');
  t.texto = i.fields.getTextInputValue('texto');
  t.placeholder = i.fields.getTextInputValue('placeholder') || 'Selecione uma opção';
  if (p.cor !== null) t.cor = p.cor;
  if (p.estilo) t.estilo = p.estilo;
  if (p.tirar) t.banner = null;
  if (p.banner) t.banner = { dados: (await baixar(p.banner.url)).toString('base64'), ext: extDe(p.banner.nome) };
  store.salvar();
  const n = await atualizarPaineis(i.guild, c);
  return i.editReply(`✅ Aparência salva.${n ? ` 🔄 ${n} painel(is) atualizado(s).` : ' Use `/ticket painel` pra postar.'}`);
}

async function autocompletar(bot, i) {
  const t = cfgTicket(conf(bot, i.guildId));
  const q = String(i.options.getFocused() || '').toLowerCase();
  return i.respond(t.tipos.filter((x) => x.nome.toLowerCase().includes(q)).slice(0, 25).map((x) => ({ name: `${x.emoji ? x.emoji + ' ' : ''}${x.nome}`.slice(0, 100), value: x.id })));
}

async function pedirMotivo(bot, i, tipoId) {
  const t = cfgTicket(conf(bot, i.guildId));
  const tipo = t.tipos.find((x) => x.id === tipoId);
  if (!tipo) return i.reply({ content: 'Esse tipo de ticket não existe mais.', flags: EF });
  const ja = i.guild.channels.cache.find((ch) => ch.type === ChannelType.GuildText && lerTicket(ch)?.dono === i.user.id);
  if (ja) return i.reply({ content: `Você já tem um ticket aberto: ${ja}`, flags: EF });
  await i.showModal(
    new ModalBuilder()
      .setCustomId(`ct:motivo:${tipo.id}`)
      .setTitle(`${tipo.nome}`.slice(0, 45))
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('motivo').setLabel('Explique o motivo do seu ticket').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500)
        )
      )
  );
}

async function categoriaPadrao(guild, t) {
  const salva = t.categoria && guild.channels.cache.get(t.categoria);
  if (salva) return salva;
  const achada = guild.channels.cache.find((ch) => ch.type === ChannelType.GuildCategory && /tickets/i.test(ch.name));
  if (achada) return achada;
  // esconde do @everyone, mas libera o próprio bot (senão ele não consegue criar os tickets nela)
  const nova = await guild.channels.create({ name: '🎫 TICKETS', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: guild.roles.everyone.id, type: 0, deny: [P.ViewChannel] }, permcat.overwriteDoBot(guild.members.me.id)] });
  return nova;
}

async function abrirTicket(bot, i) {
  const c = conf(bot, i.guildId);
  const t = cfgTicket(c);
  const tipo = t.tipos.find((x) => x.id === i.customId.split(':')[2]);
  if (!tipo) return i.reply({ content: 'Esse tipo de ticket não existe mais.', flags: EF });
  await i.deferReply({ flags: EF });
  const g = i.guild;
  const ja = g.channels.cache.find((ch) => ch.type === ChannelType.GuildText && lerTicket(ch)?.dono === i.user.id);
  if (ja) return i.editReply(`Você já tem um ticket aberto: ${ja}`);
  const cat = (tipo.categoria && g.channels.cache.get(tipo.categoria)) || (await categoriaPadrao(g, t));
  const acesso = await permcat.garantirCategoria(cat, g.members.me);
  if (!acesso.ok) return i.editReply(permcat.avisoCategoria(cat, acesso.falta));
  const eq = equipeDoTipo(t, tipo);
  const motivo = i.fields.getTextInputValue('motivo');
  const me = g.members.me.id;
  const slug = tipo.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ticket';
  const ov = [
    { id: g.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
    { id: i.user.id, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
    { id: me, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.EmbedLinks] },
  ];
  if (eq) ov.push({ id: eq, type: 0, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] });
  const dados = { dono: i.user.id, tipo: tipo.id };
  const ch = await g.channels.create({ name: `${slug}-${i.user.username}`.slice(0, 90), type: ChannelType.GuildText, parent: cat.id, topic: topico(dados, tipo.nome), permissionOverwrites: ov });
  await ch.send({
    content: `<@${i.user.id}>${eq ? ` <@&${eq}>` : ''}`,
    allowedMentions: { users: [i.user.id], roles: eq ? [eq] : [] },
    embeds: [
      new EmbedBuilder()
        .setColor(t.cor ?? COR)
        .setTitle(`${tipo.emoji && !String(tipo.emoji).startsWith('<') ? tipo.emoji + ' ' : '🎫 '}${tipo.nome}`)
        .setDescription(`Olá <@${i.user.id}>! A equipe já vai te atender.\n\n**Motivo:**\n> ${motivo.replace(/\n/g, '\n> ')}`)
        .setTimestamp(),
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ct:assumir').setLabel('Assumir').setEmoji('🙋').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('ct:fechar').setLabel('Fechar').setEmoji('🔒').setStyle(ButtonStyle.Danger)
      ),
    ],
  });
  await i.editReply(`✅ Ticket aberto: ${ch}`);
  logTicket(g, c, `🎫 **${tipo.nome}** aberto ${ch} por <@${i.user.id}> · ${motivo.slice(0, 200)}`);
}

async function assumir(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (!ehEquipe(i, c, d.tipo)) return i.reply({ content: 'Só a equipe pode assumir.', flags: EF });
  if (d.atendente) return i.reply({ content: `Já foi assumido por <@${d.atendente}>.`, flags: EF });
  d.atendente = i.user.id;
  const tipo = cfgTicket(c).tipos.find((x) => x.id === d.tipo);
  await i.reply(`🙋 <@${i.user.id}> assumiu este ticket.`);
  i.channel.setTopic(topico(d, tipo?.nome)).catch(() => {});
}

async function fechar(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um ticket.', flags: EF });
  if (!podeFechar(i, c, d)) {
    const f = fechamentoCfg(cfgTicket(c));
    return i.reply({ content: `🔒 Você não pode fechar este ticket. Quem fecha: **${ROTULO_FECHAR[f.modo]}**.`, flags: EF });
  }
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
  if (i.isStringSelectMenu?.() && id === 'ct:sel') return pedirMotivo(bot, i, i.values[0]);
  if (i.isButton()) {
    if (id.startsWith('ct:tipo:')) return pedirMotivo(bot, i, id.split(':')[2]);
    if (id === 'ct:abrir') return pedirMotivo(bot, i, cfgTicket(conf(bot, i.guildId)).tipos[0]?.id);
    if (id === 'ct:assumir') return assumir(bot, i);
    if (id === 'ct:fechar') return fechar(bot, i);
  }
  if (i.isModalSubmit()) {
    if (id.startsWith('ct:motivo')) {
      if (id === 'ct:motivo') i.customId = `ct:motivo:${cfgTicket(conf(bot, i.guildId)).tipos[0]?.id}`;
      return abrirTicket(bot, i);
    }
    if (id === 'ct:aparencia') return salvarAparencia(bot, i);
    if (id === 'ce:criar') return enviarEmbed(bot, i);
    if (id.startsWith('ce:edit:')) return editarEmbed(bot, i);
  }
}

module.exports = { COMANDOS, NOMES, comando, componente, autocompletar, entrou, saiu, montarPainel, cfgTicket };
