// Ticket "pro" (BOT12): painéis editáveis, atendimento numerado, Assumir / Renomear /
// Marcar resolvido (com transcript) / Mais ações, tempo de espera e permissões por cargo.
// + /cargos (lista todos os cargos do servidor) só pro dono do servidor e o dono da BOTS STORE.

const crypto = require('crypto');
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
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const cfgGlobal = require('./config');
const store = require('./store');
const permcat = require('./permcat');

const EF = MessageFlags.Ephemeral;
const COR = 0x5865f2;
const PADRAO = 'FAVOR DONO DO SERVIDOR CONFIGURAR AQUI';
const novoId = () => crypto.randomBytes(3).toString('hex');

// ================= COMANDOS =================
const opPainel = { type: 3, name: 'painel', description: 'Qual painel', required: true, autocomplete: true };
const opOpcao = { type: 3, name: 'opcao', description: 'Qual opção', required: true, autocomplete: true };

const COMANDOS = [
  {
    name: 'ticket',
    description: 'Sistema de atendimento',
    dm_permission: false,
    default_member_permissions: String(P.ManageGuild),
    options: [
      {
        type: 2,
        name: 'painel',
        description: 'Criar e editar painéis',
        options: [
          {
            type: 1,
            name: 'criar',
            description: 'Cria um painel novo',
            options: [
              { type: 3, name: 'nome', description: 'Nome interno (ex: Central, Revogação)', required: true, max_length: 40 },
              { type: 3, name: 'estilo', description: 'Menu de opções ou botão', required: false, choices: [{ name: 'Menu de opções', value: 'menu' }, { name: 'Botões', value: 'botao' }] },
            ],
          },
          {
            type: 1,
            name: 'editar',
            description: 'Edita título, texto, cor, banner e estilo de um painel',
            options: [
              opPainel,
              { type: 3, name: 'cor', description: 'Cor em hex (ex: #5865f2)', required: false, max_length: 7 },
              { type: 11, name: 'banner', description: 'Imagem do painel (até 2 MB)', required: false },
              { type: 5, name: 'tirar_banner', description: 'Remover o banner', required: false },
              { type: 3, name: 'estilo', description: 'Menu de opções ou botões', required: false, choices: [{ name: 'Menu de opções', value: 'menu' }, { name: 'Botões', value: 'botao' }] },
            ],
          },
          {
            type: 1,
            name: 'opcao',
            description: 'Adiciona uma opção (assunto) no painel',
            options: [
              opPainel,
              { type: 3, name: 'nome', description: 'Assunto (ex: Revogação de banimento)', required: true, max_length: 80 },
              { type: 3, name: 'descricao', description: 'Descrição no menu', required: false, max_length: 100 },
              { type: 3, name: 'emoji', description: 'Emoji', required: false, max_length: 60 },
              { type: 7, name: 'categoria', description: 'Categoria onde abre', required: false, channel_types: [4] },
              { type: 3, name: 'prefixo', description: 'Começo do nome do canal (ex: revogacao)', required: false, max_length: 20 },
              { type: 3, name: 'cor_botao', description: 'Cor do botão (estilo botões)', required: false, choices: [{ name: 'Verde', value: 'verde' }, { name: 'Azul', value: 'azul' }, { name: 'Cinza', value: 'cinza' }, { name: 'Vermelho', value: 'vermelho' }] },
            ],
          },
          {
            type: 1,
            name: 'editar-opcao',
            description: 'Edita uma opção do painel',
            options: [
              opPainel,
              opOpcao,
              { type: 3, name: 'nome', description: 'Novo assunto', required: false, max_length: 80 },
              { type: 3, name: 'descricao', description: 'Nova descrição', required: false, max_length: 100 },
              { type: 3, name: 'emoji', description: 'Novo emoji', required: false, max_length: 60 },
              { type: 7, name: 'categoria', description: 'Nova categoria', required: false, channel_types: [4] },
              { type: 3, name: 'prefixo', description: 'Novo começo do nome do canal', required: false, max_length: 20 },
              { type: 3, name: 'cor_botao', description: 'Cor do botão', required: false, choices: [{ name: 'Verde', value: 'verde' }, { name: 'Azul', value: 'azul' }, { name: 'Cinza', value: 'cinza' }, { name: 'Vermelho', value: 'vermelho' }] },
            ],
          },
          { type: 1, name: 'remover-opcao', description: 'Remove uma opção do painel', options: [opPainel, opOpcao] },
          {
            type: 1,
            name: 'postar',
            description: 'Posta o painel (depois ele se atualiza sozinho)',
            options: [opPainel, { type: 7, name: 'canal', description: 'Onde postar (padrão: este canal)', required: false, channel_types: [0, 5] }],
          },
          { type: 1, name: 'apagar', description: 'Apaga um painel', options: [opPainel] },
        ],
      },
      {
        type: 1,
        name: 'permissao',
        description: 'Define se um cargo VÊ e/ou ATENDE os tickets (sem cargo = mostra a lista)',
        options: [
          { type: 8, name: 'cargo', description: 'Cargo', required: false },
          { type: 5, name: 'ver', description: 'Pode ver os tickets?', required: false },
          { type: 5, name: 'atender', description: 'Pode atender (assumir, renomear, finalizar)?', required: false },
        ],
      },
      {
        type: 1,
        name: 'config',
        description: 'Canal de logs/transcripts, categoria padrão e tempo de espera',
        options: [
          { type: 7, name: 'logs', description: 'Canal onde vão os transcripts', required: false, channel_types: [0] },
          { type: 7, name: 'categoria', description: 'Categoria padrão dos tickets', required: false, channel_types: [4] },
          { type: 4, name: 'espera', description: 'Minutos de espera pra abrir outro ticket (0 = sem espera)', required: false, min_value: 0, max_value: 1440 },
          { type: 4, name: 'fechar_em', description: 'Segundos até apagar o canal ao finalizar', required: false, min_value: 5, max_value: 300 },
        ],
      },
      { type: 1, name: 'resumo', description: 'Mostra toda a configuração' },
    ],
  },
  {
    name: 'cargos',
    description: 'Lista todos os cargos do servidor (só o dono)',
    dm_permission: false,
    options: [{ type: 5, name: 'publico', description: 'Mostrar pra todo mundo no canal?', required: false }],
  },
];
const NOMES = new Set(COMANDOS.map((c) => c.name));

// ================= dados =================
function conf(bot, guildId) {
  store.data.ticketPro = store.data.ticketPro || {};
  const k = `${bot.slot}:${guildId}`;
  const c = (store.data.ticketPro[k] = store.data.ticketPro[k] || {});
  c.ver = c.ver || [];
  c.atender = c.atender || [];
  c.espera = c.espera ?? 15;
  c.fecharEm = c.fecharEm ?? 30;
  c.cooldown = c.cooldown || {};
  if (!c.paineis) {
    const id = novoId();
    c.paineis = {
      [id]: {
        id,
        nome: 'Central',
        titulo: '🎫 Central de Atendimento',
        texto: PADRAO,
        placeholder: 'Escolha o tipo de atendimento',
        cor: COR,
        estilo: 'menu',
        banner: null,
        opcoes: [{ id: novoId(), nome: 'Atendimento Geral', descricao: PADRAO, emoji: '📩', categoria: null, prefixo: 'atendimento', corBotao: 'verde' }],
        posts: [],
      },
    };
  }
  return c;
}

const ehDonoLoja = (u) => cfgGlobal.ADMIN_IDS.includes(u.id) || cfgGlobal.ADMIN_USERNAMES.includes(String(u.username).toLowerCase());
const cargosDe = (i) => (Array.isArray(i.member?.roles) ? i.member.roles : i.member?._roles || []);
function podeAtender(i, c) {
  if (i.guild?.ownerId === i.user.id || ehDonoLoja(i.user) || i.memberPermissions?.has(P.ManageGuild)) return true;
  return cargosDe(i).some((r) => c.atender.includes(r));
}

const corHex = (s) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '').trim());
  return m ? parseInt(m[1], 16) : null;
};
const ehImagem = (a) => a && String(a.contentType || '').startsWith('image/');
const baixar = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer());
const extDe = (n) => (String(n).split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Só aceita emoji de verdade: unicode (🎫) ou do servidor (<:nome:id>). Texto tipo ":cupom:" é ignorado.
const RX_UNI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)(?:[\uFE0F\u200D\p{Emoji_Modifier}\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3])*$/u;
const emojiDe = (t) => {
  const s = String(t || '').trim();
  if (!s) return undefined;
  const m = /^<(a?):(\w+):(\d+)>$/.exec(s);
  if (m) return { id: m[3], name: m[2], animated: !!m[1] };
  return RX_UNI.test(s) ? s : undefined;
};
const ESTILO_BOTAO = { verde: ButtonStyle.Success, azul: ButtonStyle.Primary, cinza: ButtonStyle.Secondary, vermelho: ButtonStyle.Danger };

// Promessa com limite de tempo: se o Discord travar (limite de taxa, upload lento), avisa em vez de ficar "pensando".
const comLimite = (prom, ms, msg) => Promise.race([prom, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

// ================= painel =================
function montarPainel(p) {
  const e = new EmbedBuilder().setColor(p.cor ?? COR).setTitle(p.titulo || PADRAO).setDescription(p.texto || PADRAO);
  const files = [];
  if (p.banner?.dados) {
    const n = `painel.${p.banner.ext || 'png'}`;
    files.push({ attachment: Buffer.from(p.banner.dados, 'base64'), name: n });
    e.setImage(`attachment://${n}`);
  }
  const components = [];
  if (p.opcoes.length) {
    if (p.estilo === 'botao') {
      for (let k = 0; k < p.opcoes.length && components.length < 5; k += 5) {
        components.push(
          new ActionRowBuilder().addComponents(
            ...p.opcoes.slice(k, k + 5).map((o) => {
              const b = new ButtonBuilder().setCustomId(`tp:btn:${p.id}:${o.id}`).setLabel(o.nome.slice(0, 80)).setStyle(ESTILO_BOTAO[o.corBotao] || ButtonStyle.Success);
              const em = emojiDe(o.emoji);
              if (em) b.setEmoji(em);
              return b;
            })
          )
        );
      }
    } else {
      components.push(
        new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`tp:sel:${p.id}`)
            .setPlaceholder((p.placeholder || 'Escolha uma opção').slice(0, 150))
            .addOptions(
              p.opcoes.slice(0, 25).map((o) => {
                const op = { label: o.nome.slice(0, 100), value: o.id };
                if (o.descricao) op.description = o.descricao.slice(0, 100);
                const em = emojiDe(o.emoji);
                if (em) op.emoji = em;
                return op;
              })
            )
        )
      );
    }
  }
  return { embeds: [e], files, components, attachments: [] };
}

async function atualizarPosts(guild, p) {
  const ficam = [];
  let n = 0;
  for (const post of p.posts || []) {
    const ch = guild.channels.cache.get(post.canalId);
    const msg = ch && (await ch.messages.fetch(post.msgId).catch(() => null));
    if (!msg) continue;
    ficam.push(post);
    if (await comLimite(msg.edit(montarPainel(p)), 20_000, 'tempo').then(() => true).catch(() => false)) n++;
  }
  p.posts = ficam;
  return n;
}

function acharPainel(c, v) {
  return c.paineis[v] || Object.values(c.paineis).find((p) => p.nome.toLowerCase() === String(v).toLowerCase());
}
function acharOpcao(p, v) {
  return p?.opcoes.find((o) => o.id === v) || p?.opcoes.find((o) => o.nome.toLowerCase() === String(v).toLowerCase());
}

// ================= comandos =================
const pendentes = new Map(); // `${slot}:${user}` -> dados do modal

async function comando(bot, i) {
  if (i.commandName === 'cargos') return listarCargos(i);
  const c = conf(bot, i.guildId);
  const grupo = i.options.getSubcommandGroup(false);
  const sub = i.options.getSubcommand();

  if (grupo === 'painel') {
    if (sub === 'criar') {
      const p = { id: novoId(), nome: i.options.getString('nome', true), titulo: PADRAO, texto: PADRAO, placeholder: 'Escolha uma opção', cor: COR, estilo: i.options.getString('estilo') || 'menu', banner: null, opcoes: [], posts: [] };
      pendentes.set(`${bot.slot}:${i.user.id}`, { painel: p.id, novo: p, ate: Date.now() + 15 * 60_000 });
      return i.showModal(modalPainel(p));
    }
    const p = acharPainel(c, i.options.getString('painel', true));
    if (!p) return i.reply({ content: 'Painel não encontrado.', flags: EF });

    if (sub === 'editar') {
      const banner = i.options.getAttachment('banner');
      if (banner && !ehImagem(banner)) return i.reply({ content: 'O banner precisa ser uma imagem.', flags: EF });
      if (banner && banner.size > 2 * 1024 * 1024) return i.reply({ content: 'O banner pode ter no máximo 2 MB.', flags: EF });
      const cor = i.options.getString('cor');
      if (cor && corHex(cor) === null) return i.reply({ content: 'Cor inválida. Use `#5865f2`.', flags: EF });
      pendentes.set(`${bot.slot}:${i.user.id}`, {
        painel: p.id,
        banner: banner ? { url: banner.url, nome: banner.name } : null,
        tirar: !!i.options.getBoolean('tirar_banner'),
        cor: cor ? corHex(cor) : null,
        estilo: i.options.getString('estilo'),
        ate: Date.now() + 15 * 60_000,
      });
      return i.showModal(modalPainel(p));
    }

    await i.deferReply({ flags: EF });
    const salvar = async (txt) => {
      store.salvar();
      const n = await atualizarPosts(i.guild, p);
      store.salvar();
      return i.editReply(`${txt}${n ? `\n🔄 ${n} painel(is) atualizado(s).` : ''}`);
    };

    if (sub === 'opcao') {
      if (p.opcoes.length >= 25) return i.editReply('O máximo é 25 opções por painel.');
      const nome = i.options.getString('nome', true).trim();
      p.opcoes.push({
        id: novoId(),
        nome,
        descricao: i.options.getString('descricao') || '',
        emoji: i.options.getString('emoji') || '',
        categoria: i.options.getChannel('categoria')?.id || null,
        prefixo: slug(i.options.getString('prefixo') || nome).slice(0, 20) || 'ticket',
        corBotao: i.options.getString('cor_botao') || 'verde',
      });
      const emo = i.options.getString('emoji');
      return salvar(`✅ Opção **${nome}** adicionada no painel **${p.nome}**.${emo && !emojiDe(emo) ? `\n⚠️ O emoji \`${emo}\` não é válido e foi ignorado. Use um emoji normal (🎫) ou um do servidor.` : ''}`);
    }
    if (sub === 'editar-opcao') {
      const o = acharOpcao(p, i.options.getString('opcao', true));
      if (!o) return i.editReply('Opção não encontrada.');
      const v = (k) => i.options.getString(k);
      if (v('nome')) o.nome = v('nome').trim();
      if (v('descricao') !== null) o.descricao = v('descricao');
      if (v('emoji') !== null) o.emoji = v('emoji');
      if (i.options.getChannel('categoria')) o.categoria = i.options.getChannel('categoria').id;
      if (v('prefixo')) o.prefixo = slug(v('prefixo')).slice(0, 20) || o.prefixo;
      if (v('cor_botao')) o.corBotao = v('cor_botao');
      return salvar(`✅ Opção **${o.nome}** editada.${o.emoji && !emojiDe(o.emoji) ? `\n⚠️ O emoji \`${o.emoji}\` não é válido e foi ignorado.` : ''}`);
    }
    if (sub === 'remover-opcao') {
      const o = acharOpcao(p, i.options.getString('opcao', true));
      if (!o) return i.editReply('Opção não encontrada.');
      p.opcoes = p.opcoes.filter((x) => x !== o);
      return salvar(`🗑️ Opção **${o.nome}** removida.`);
    }
    if (sub === 'postar') {
      const ch = i.options.getChannel('canal') || i.channel;
      const me = i.guild.members.me;
      const perm = ch.permissionsFor?.(me);
      const faltam = [['ViewChannel', 'Ver canal'], ['SendMessages', 'Enviar mensagens'], ['EmbedLinks', 'Inserir links'], ['AttachFiles', 'Anexar arquivos']]
        .filter(([k]) => perm && !perm.has(P[k])).map(([, n]) => n);
      if (faltam.length) return i.editReply(`🔒 Não consigo postar em ${ch}. Falta pro meu cargo nesse canal: **${faltam.join(', ')}**.\nVá nas permissões do canal (ou da categoria) e libere isso pro cargo **${me.roles.botRole?.name || me.displayName}**.`);
      let msg;
      try {
        msg = await comLimite(ch.send(montarPainel(p)), 25_000, 'tempo');
      } catch (e) {
        console.error(`[ticketpro postar] ${i.guild.name}:`, e.message);
        const motivo = e.message === 'tempo'
          ? 'O Discord demorou demais pra aceitar a mensagem (pode ser o banner pesado ou limite de envio).'
          : `O Discord recusou: \`${String(e.message).slice(0, 180)}\``;
        return i.editReply(`⚠️ Não consegui postar o painel em ${ch}.\n${motivo}\nConfira se ele não apareceu mesmo assim; se não, tente de novo em 1 minuto${p.banner ? ' ou tire o banner com `/ticket painel editar tirar_banner:True`' : ''}.`);
      }
      p.posts.push({ canalId: ch.id, msgId: msg.id });
      store.salvar();
      const avisos = [];
      if (p.titulo === PADRAO) avisos.push('✏️ Edite o título e o texto com `/ticket painel editar`.');
      if (!c.ver.length && !c.atender.length) avisos.push('🔐 Defina quem vê e atende com `/ticket permissao`.');
      return i.editReply(`✅ Painel **${p.nome}** postado em ${ch}.${avisos.length ? '\n' + avisos.join('\n') : ''}`);
    }
    if (sub === 'apagar') {
      for (const post of p.posts) {
        const ch = i.guild.channels.cache.get(post.canalId);
        const msg = ch && (await ch.messages.fetch(post.msgId).catch(() => null));
        await msg?.delete().catch(() => {});
      }
      delete c.paineis[p.id];
      store.salvar();
      return i.editReply(`🗑️ Painel **${p.nome}** apagado.`);
    }
  }

  if (sub === 'permissao') {
    const cargo = i.options.getRole('cargo');
    if (cargo) {
      const ver = i.options.getBoolean('ver');
      const at = i.options.getBoolean('atender');
      if (ver === null && at === null) return i.reply({ content: 'Escolha `ver` e/ou `atender` (True ou False).', flags: EF });
      const set = (lista, val) => (val ? [...new Set([...lista, cargo.id])] : lista.filter((r) => r !== cargo.id));
      if (ver !== null) c.ver = set(c.ver, ver);
      if (at !== null) {
        c.atender = set(c.atender, at);
        if (at) c.ver = set(c.ver, true); // quem atende também vê
      }
      store.salvar();
    }
    return i.reply({ content: resumoPermissoes(c), flags: EF, allowedMentions: { parse: [] } });
  }

  if (sub === 'config') {
    const logs = i.options.getChannel('logs');
    const cat = i.options.getChannel('categoria');
    const espera = i.options.getInteger('espera');
    const fecharEm = i.options.getInteger('fechar_em');
    if (logs) c.logs = logs.id;
    if (cat) c.categoria = cat.id;
    if (espera !== null) c.espera = espera;
    if (fecharEm !== null) c.fecharEm = fecharEm;
    store.salvar();
    return i.reply({ content: `✅ Configuração salva.\n\n${resumo(c)}`.slice(0, 1990), flags: EF, allowedMentions: { parse: [] } });
  }

  if (sub === 'resumo') return i.reply({ content: resumo(c).slice(0, 1990), flags: EF, allowedMentions: { parse: [] } });
}

function modalPainel(p) {
  const linha = (id, label, estilo, max, valor) =>
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(estilo).setRequired(id !== 'placeholder').setMaxLength(max).setValue(String(valor || '').slice(0, max)));
  return new ModalBuilder()
    .setCustomId('tp:painelM')
    .setTitle(`Painel: ${p.nome}`.slice(0, 45))
    .addComponents(
      linha('titulo', 'Título', TextInputStyle.Short, 256, p.titulo),
      linha('texto', 'Texto do painel', TextInputStyle.Paragraph, 4000, p.texto),
      linha('placeholder', 'Texto do menu (ex: Escolha uma opção)', TextInputStyle.Short, 150, p.placeholder)
    );
}

async function salvarPainelModal(bot, i) {
  const k = `${bot.slot}:${i.user.id}`;
  const pend = pendentes.get(k);
  pendentes.delete(k);
  if (!pend || pend.ate < Date.now()) return i.reply({ content: 'Demorou demais. Use o comando de novo.', flags: EF });
  await i.deferReply({ flags: EF });
  const c = conf(bot, i.guildId);
  const p = pend.novo || c.paineis[pend.painel];
  if (!p) return i.editReply('Painel não encontrado.');
  p.titulo = i.fields.getTextInputValue('titulo');
  p.texto = i.fields.getTextInputValue('texto');
  p.placeholder = i.fields.getTextInputValue('placeholder') || 'Escolha uma opção';
  if (pend.cor !== null && pend.cor !== undefined) p.cor = pend.cor;
  if (pend.estilo) p.estilo = pend.estilo;
  if (pend.tirar) p.banner = null;
  if (pend.banner) p.banner = { dados: (await baixar(pend.banner.url)).toString('base64'), ext: extDe(pend.banner.nome) };
  if (pend.novo) c.paineis[p.id] = p;
  store.salvar();
  const n = await atualizarPosts(i.guild, p);
  store.salvar();
  return i.editReply(
    pend.novo
      ? `✅ Painel **${p.nome}** criado! Agora adicione as opções com \`/ticket painel opcao\` e poste com \`/ticket painel postar\`.`
      : `✅ Painel **${p.nome}** salvo.${n ? ` 🔄 ${n} painel(is) atualizado(s).` : ''}`
  );
}

function resumoPermissoes(c) {
  const linha = (l) => (l.length ? l.map((r) => `<@&${r}>`).join(', ') : '_nenhum_');
  return `🔐 **Permissões dos tickets**\n👁️ **Veem:** ${linha(c.ver)}\n🎧 **Atendem** (assumir, renomear, mais ações, finalizar): ${linha(c.atender)}\n_O dono do servidor e quem tem "Gerenciar servidor" sempre podem tudo._`;
}

function resumo(c) {
  const paineis = Object.values(c.paineis)
    .map((p) => `**${p.nome}** (${p.estilo === 'botao' ? 'botões' : 'menu'}, ${p.posts.length} postado) → ${p.opcoes.map((o) => `${o.emoji || '•'} ${o.nome}`).join(' · ') || '_sem opções_'}`)
    .join('\n');
  return (
    `⚙️ **Config:** logs ${c.logs ? `<#${c.logs}>` : '_nenhum_'} · categoria ${c.categoria ? `<#${c.categoria}>` : '_cria "🎫 ATENDIMENTOS"_'} · espera **${c.espera} min** · fecha em **${c.fecharEm}s**\n\n` +
    `${resumoPermissoes(c)}\n\n📋 **Painéis:**\n${paineis || '_nenhum_'}`
  );
}

async function autocompletar(bot, i) {
  const c = conf(bot, i.guildId);
  const f = i.options.getFocused(true);
  const q = String(f.value || '').toLowerCase();
  if (f.name === 'painel') return i.respond(Object.values(c.paineis).filter((p) => p.nome.toLowerCase().includes(q)).slice(0, 25).map((p) => ({ name: p.nome.slice(0, 100), value: p.id })));
  if (f.name === 'opcao') {
    const p = acharPainel(c, i.options.getString('painel') || '');
    return i.respond((p?.opcoes || []).filter((o) => o.nome.toLowerCase().includes(q)).slice(0, 25).map((o) => ({ name: `${o.emoji ? o.emoji + ' ' : ''}${o.nome}`.slice(0, 100), value: o.id })));
  }
  return i.respond([]);
}

// ================= /cargos =================
async function listarCargos(i) {
  if (i.guild.ownerId !== i.user.id && !ehDonoLoja(i.user)) return i.reply({ content: '🔒 Só o dono do servidor pode usar /cargos.', flags: EF });
  const publico = !!i.options.getBoolean('publico');
  const roles = [...i.guild.roles.cache.values()].filter((r) => r.id !== i.guild.id).sort((a, b) => b.position - a.position);
  const linhas = roles.map((r, k) => `\`${String(k + 1).padStart(2, '0')}\` <@&${r.id}>${r.managed ? ' 🤖' : ''}`);
  const partes = [];
  let atual = '';
  for (const l of linhas) {
    if ((atual + '\n' + l).length > 3900) { partes.push(atual); atual = ''; }
    atual += (atual ? '\n' : '') + l;
  }
  if (atual) partes.push(atual);
  const embeds = (partes.length ? partes : ['_Nenhum cargo._']).slice(0, 10).map((d, k) =>
    new EmbedBuilder().setColor(COR).setTitle(k === 0 ? `📋 Cargos de ${i.guild.name} (${roles.length})` : null).setDescription(d)
  );
  embeds[embeds.length - 1].setFooter({ text: '🤖 = cargo de bot/integração' });
  return i.reply({ embeds, allowedMentions: { parse: [] }, flags: publico ? undefined : EF });
}

// ================= ticket =================
const RX = /tp\|(\d+)\|(\d+)\|(\w+)\|(\w+)\|(\d+)/;
const lerTicket = (ch) => {
  const m = RX.exec(ch?.topic || '');
  return m ? { dono: m[1], num: m[2], opcao: m[3], painel: m[4], em: Number(m[5]) } : null;
};

function embedTicket(d, assunto, atendente, cor) {
  return new EmbedBuilder()
    .setColor(cor ?? COR)
    .setTitle(`🎫 Atendimento #${d.num}`)
    .setDescription(
      `Olá, <@${d.dono}>! Seu atendimento já está na fila da nossa equipe.\n\n` +
        `**Assunto:** ${assunto}\n**Situação:** ${atendente ? 'em atendimento' : 'aguardando atendimento'}\n**Responsável:** ${atendente ? `<@${atendente}>` : 'aguardando atendente'}\n\n` +
        'Enquanto isso, conte os detalhes com calma e envie imagens ou links que possam ajudar. Assim que alguém assumir o chamado, você será avisado aqui.'
    );
}

const botoesTicket = () =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tp:assumir').setLabel('Assumir atendimento').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tp:renomear').setLabel('Renomear').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tp:resolver').setLabel('Marcar resolvido').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tp:mais').setLabel('Mais ações').setStyle(ButtonStyle.Secondary)
  );

async function mensagemPrincipal(ch, botId) {
  const msgs = await ch.messages.fetch({ after: '0', limit: 10 }).catch(() => null);
  return msgs && [...msgs.values()].find((m) => m.author.id === botId && m.embeds[0]?.title?.startsWith('🎫 Atendimento #'));
}
const lerAtendente = (msg) => {
  const m = /\*\*Responsável:\*\* <@(\d+)>/.exec(msg?.embeds?.[0]?.description || '');
  return m ? m[1] : null;
};
const lerAssunto = (msg) => /\*\*Assunto:\*\* (.+)/.exec(msg?.embeds?.[0]?.description || '')?.[1] || 'atendimento';

async function categoriaPadrao(guild, c) {
  const s = c.categoria && guild.channels.cache.get(c.categoria);
  if (s) return s;
  const achada = guild.channels.cache.find((x) => x.type === ChannelType.GuildCategory && /atendimentos?|tickets?/i.test(x.name));
  if (achada) return achada;
  // a categoria esconde do @everyone, mas libera o próprio bot (senão ele não consegue criar os tickets nela)
  const nova = await guild.channels.create({ name: '🎫 ATENDIMENTOS', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: guild.roles.everyone.id, type: 0, deny: [P.ViewChannel] }, permcat.overwriteDoBot(guild.members.me.id)] });
  c.categoria = nova.id;
  store.salvar();
  return nova;
}

async function abrir(bot, i, painelId, opcaoId) {
  const c = conf(bot, i.guildId);
  const p = c.paineis[painelId];
  const o = acharOpcao(p, opcaoId);
  if (!p || !o) return i.reply({ content: 'Essa opção não existe mais.', flags: EF });
  const g = i.guild;
  const ja = g.channels.cache.find((ch) => ch.type === ChannelType.GuildText && lerTicket(ch)?.dono === i.user.id);
  if (ja) return i.reply({ content: `Você já tem um atendimento aberto: ${ja}`, flags: EF });
  const ate = c.cooldown[i.user.id] || 0;
  if (ate > Date.now()) return i.reply({ content: `⏳ Aguarde <t:${Math.floor(ate / 1000)}:R> pra abrir um novo atendimento.`, flags: EF });
  await i.deferReply({ flags: EF });

  const num = String(crypto.randomInt(10000, 99999));
  const cat = (o.categoria && g.channels.cache.get(o.categoria)) || (await categoriaPadrao(g, c));
  const acesso = await permcat.garantirCategoria(cat, g.members.me);
  if (!acesso.ok) return i.editReply(permcat.avisoCategoria(cat, acesso.falta));
  const me = g.members.me.id;
  const ov = [
    { id: g.roles.everyone.id, type: 0, deny: [P.ViewChannel] },
    { id: i.user.id, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
    { id: me, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.EmbedLinks, P.AttachFiles] },
  ];
  for (const r of new Set([...c.ver, ...c.atender])) if (g.roles.cache.has(r)) ov.push({ id: r, type: 0, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] });
  const d = { dono: i.user.id, num, opcao: o.id, painel: p.id, em: Date.now() };
  const nomeCanal = `${o.prefixo || slug(o.nome).slice(0, 12) || 'ticket'}-${num}-${slug(i.user.username) || 'user'}`.slice(0, 95);
  const ch = await g.channels.create({
    name: nomeCanal,
    type: ChannelType.GuildText,
    parent: cat.id,
    topic: `${o.emoji && !String(o.emoji).startsWith('<') ? o.emoji + ' ' : ''}${o.nome} · não edite: tp|${d.dono}|${d.num}|${d.opcao}|${d.painel}|${d.em}`,
    permissionOverwrites: ov,
  });
  const marcar = c.atender.filter((r) => g.roles.cache.has(r));
  await ch.send({
    content: `<@${i.user.id}>${marcar.length ? ' ' + marcar.map((r) => `<@&${r}>`).join(' ') : ''}`,
    allowedMentions: { users: [i.user.id], roles: marcar },
    embeds: [embedTicket(d, o.nome.toLowerCase(), null, p.cor)],
    components: [botoesTicket()],
  });
  await i.editReply(`Seu pedido de **${o.nome.toLowerCase()}** foi aberto em ${ch}. Envie os dados e as provas por lá.`);
}

async function assumir(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.reply({ content: 'Isso não é um atendimento.', flags: EF });
  if (!podeAtender(i, c)) return i.reply({ content: '🔒 Você não tem permissão pra atender.', flags: EF });
  const msg = await mensagemPrincipal(i.channel, bot.client.user.id);
  const atual = lerAtendente(msg);
  if (atual) return i.reply({ content: `Esse atendimento já está com <@${atual}>.`, flags: EF, allowedMentions: { parse: [] } });
  if (msg) await msg.edit({ embeds: [embedTicket(d, lerAssunto(msg), i.user.id, msg.embeds[0].color)], components: [botoesTicket()] }).catch(() => {});
  return i.reply({ content: `🎧 <@${i.user.id}> assumiu o atendimento, <@${d.dono}>!`, allowedMentions: { users: [d.dono] } });
}

async function pedirRenomear(bot, i) {
  if (!lerTicket(i.channel)) return i.reply({ content: 'Isso não é um atendimento.', flags: EF });
  if (!podeAtender(i, conf(bot, i.guildId))) return i.reply({ content: '🔒 Você não tem permissão.', flags: EF });
  return i.showModal(
    new ModalBuilder()
      .setCustomId('tp:renomearM')
      .setTitle('Renomear atendimento')
      .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('nome').setLabel('Novo nome do canal').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(90).setValue(i.channel.name)))
  );
}

async function renomear(i) {
  const novo = slug(i.fields.getTextInputValue('nome')).slice(0, 90);
  if (!novo) return i.reply({ content: 'Nome inválido.', flags: EF });
  await i.deferReply({ flags: EF });
  const ok = await Promise.race([i.channel.setName(novo).then(() => true).catch(() => false), new Promise((r) => setTimeout(() => r('lento'), 4000))]);
  if (ok === 'lento') return i.editReply('⏳ O Discord só deixa renomear um canal 2 vezes a cada 10 minutos. O nome vai mudar assim que liberar.');
  return i.editReply(ok ? `✏️ Canal renomeado para **${novo}**.` : 'Não consegui renomear.');
}

async function pedirResolver(bot, i) {
  if (!lerTicket(i.channel)) return i.reply({ content: 'Isso não é um atendimento.', flags: EF });
  if (!podeAtender(i, conf(bot, i.guildId))) return i.reply({ content: '🔒 Só a equipe pode finalizar o atendimento.', flags: EF });
  const c = conf(bot, i.guildId);
  return i.reply({
    flags: EF,
    embeds: [
      new EmbedBuilder()
        .setColor(COR)
        .setTitle('Finalizar atendimento?')
        .setDescription(`Confirme apenas se o caso foi resolvido e o canal já pode ser encerrado.\n\nAo confirmar, o bot vai gerar o transcript, registrar o histórico no log de tickets e remover este canal após ${c.fecharEm} segundos.`),
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tp:finalizar').setLabel('Finalizar atendimento').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('tp:cancelar').setLabel('Cancelar').setStyle(ButtonStyle.Secondary)
      ),
    ],
  });
}

const escH = (s) => String(s ?? '').replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));

async function gerarTranscript(ch, d, info) {
  const todas = [];
  let antes;
  for (let k = 0; k < 10; k++) {
    const lote = await ch.messages.fetch({ limit: 100, ...(antes ? { before: antes } : {}) }).catch(() => null);
    if (!lote || !lote.size) break;
    todas.push(...lote.values());
    antes = lote.last().id;
    if (lote.size < 100) break;
  }
  todas.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const linhas = todas
    .map((m) => {
      const hora = new Date(m.createdTimestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const emb = m.embeds.map((e) => `<div class="emb"><b>${escH(e.title || '')}</b><br>${escH(e.description || '').replace(/\n/g, '<br>')}</div>`).join('');
      const anexos = [...m.attachments.values()].map((a) => (String(a.contentType || '').startsWith('image/') ? `<a href="${escH(a.url)}"><img src="${escH(a.url)}"></a>` : `<a href="${escH(a.url)}">📎 ${escH(a.name)}</a>`)).join(' ');
      return `<div class="m"><img class="av" src="${escH(m.author.displayAvatarURL({ size: 64 }))}"><div><div class="h"><b>${escH(m.member?.displayName || m.author.globalName || m.author.username)}</b> <span>${escH(hora)}</span></div><div class="t">${escH(m.content).replace(/\n/g, '<br>')}</div>${emb}${anexos}</div></div>`;
    })
    .join('\n');
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Atendimento #${d.num}</title><style>
body{background:#313338;color:#dbdee1;font-family:system-ui,sans-serif;margin:0;padding:24px}h1{font-size:20px;margin:0 0 4px}.info{color:#b5bac1;font-size:13px;margin-bottom:20px;line-height:1.6}
.m{display:flex;gap:12px;padding:8px 0;border-top:1px solid #3f4147}.av{width:40px;height:40px;border-radius:50%}.h span{color:#949ba4;font-size:12px;margin-left:6px}.t{white-space:normal;line-height:1.5}
.emb{border-left:4px solid #5865f2;background:#2b2d31;padding:8px 12px;border-radius:4px;margin-top:6px;font-size:14px}img{max-width:320px;border-radius:6px;margin-top:6px}a{color:#00a8fc}</style></head><body>
<h1>🎫 Atendimento #${d.num}</h1><div class="info">${escH(info)}</div>${linhas}</body></html>`;
  return { buf: Buffer.from(html, 'utf8'), n: todas.length };
}

async function finalizar(bot, i) {
  const c = conf(bot, i.guildId);
  const d = lerTicket(i.channel);
  if (!d) return i.update({ content: 'Esse canal não é mais um atendimento.', embeds: [], components: [] });
  if (!podeAtender(i, c)) return i.reply({ content: '🔒 Sem permissão.', flags: EF });
  await i.update({ content: `✅ Finalizando… o canal será removido em ${c.fecharEm} segundos.`, embeds: [], components: [] });
  const ch = i.channel;
  const msg = await mensagemPrincipal(ch, bot.client.user.id);
  const atendente = lerAtendente(msg);
  const assunto = lerAssunto(msg);
  const dur = Math.max(1, Math.round((Date.now() - d.em) / 60000));
  const info = `Assunto: ${assunto} · Aberto por: ${d.dono} · Responsável: ${atendente || '—'} · Finalizado por: ${i.user.username} · Duração: ${dur} min`;
  const t = await gerarTranscript(ch, d, info).catch(() => null);
  await ch.send({ content: `🔒 Atendimento finalizado por <@${i.user.id}>. Este canal será removido <t:${Math.floor(Date.now() / 1000) + c.fecharEm}:R>.`, allowedMentions: { parse: [] } }).catch(() => {});

  const resumo = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle(`📁 Atendimento #${d.num} finalizado`)
    .addFields(
      { name: 'Assunto', value: assunto, inline: true },
      { name: 'Aberto por', value: `<@${d.dono}>`, inline: true },
      { name: 'Responsável', value: atendente ? `<@${atendente}>` : '—', inline: true },
      { name: 'Finalizado por', value: `<@${i.user.id}>`, inline: true },
      { name: 'Duração', value: `${dur} min`, inline: true },
      { name: 'Mensagens', value: String(t?.n ?? '—'), inline: true }
    )
    .setTimestamp();
  const files = t ? [{ attachment: t.buf, name: `atendimento-${d.num}.html` }] : [];
  const logs = c.logs && i.guild.channels.cache.get(c.logs);
  if (logs) await logs.send({ embeds: [resumo], files, allowedMentions: { parse: [] } }).catch(() => {});
  const dono = await i.client.users.fetch(d.dono).catch(() => null);
  await dono?.send({ content: `🎫 Seu atendimento **#${d.num}** em **${i.guild.name}** foi finalizado. Segue o histórico:`, files }).catch(() => {});

  if (c.espera > 0) c.cooldown[d.dono] = Date.now() + c.espera * 60_000;
  for (const [u, ate] of Object.entries(c.cooldown)) if (ate < Date.now()) delete c.cooldown[u];
  store.salvar();
  setTimeout(() => ch.delete(`Atendimento #${d.num} finalizado`).catch(() => {}), c.fecharEm * 1000);
}

async function maisAcoes(bot, i) {
  if (!lerTicket(i.channel)) return i.reply({ content: 'Isso não é um atendimento.', flags: EF });
  if (!podeAtender(i, conf(bot, i.guildId))) return i.reply({ content: '🔒 Você não tem permissão.', flags: EF });
  return i.reply({
    flags: EF,
    components: [
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('tp:acao')
          .setPlaceholder('Escolha uma ação')
          .addOptions(
            { label: 'Adicionar membro', value: 'add', emoji: '➕', description: 'Coloca alguém neste atendimento' },
            { label: 'Remover membro', value: 'rem', emoji: '➖', description: 'Tira alguém deste atendimento' },
            { label: 'Chamar o usuário', value: 'notificar', emoji: '🔔', description: 'Manda uma DM avisando que tem resposta' },
            { label: 'Devolver pra fila', value: 'liberar', emoji: '↩️', description: 'Tira o responsável atual' }
          )
      ),
    ],
  });
}

async function escolherAcao(bot, i) {
  const c = conf(bot, i.guildId);
  if (!podeAtender(i, c)) return i.reply({ content: '🔒 Sem permissão.', flags: EF });
  const d = lerTicket(i.channel);
  if (!d) return i.update({ content: 'Esse canal não é mais um atendimento.', components: [] });
  const v = i.values[0];
  if (v === 'add' || v === 'rem') {
    return i.update({
      components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`tp:${v}U`).setPlaceholder(v === 'add' ? 'Quem adicionar?' : 'Quem remover?').setMinValues(1).setMaxValues(5))],
    });
  }
  if (v === 'notificar') {
    const u = await i.client.users.fetch(d.dono).catch(() => null);
    const ok = await u?.send(`🔔 Tem resposta no seu atendimento **#${d.num}** em **${i.guild.name}**: ${i.channel.url}`).then(() => true).catch(() => false);
    return i.update({ content: ok ? '🔔 Usuário avisado no privado.' : '⚠️ Não consegui mandar DM (privado fechado).', components: [] });
  }
  if (v === 'liberar') {
    const msg = await mensagemPrincipal(i.channel, bot.client.user.id);
    if (msg) await msg.edit({ embeds: [embedTicket(d, lerAssunto(msg), null, msg.embeds[0].color)], components: [botoesTicket()] }).catch(() => {});
    await i.update({ content: '↩️ Atendimento devolvido pra fila.', components: [] });
    return i.channel.send({ content: `↩️ O atendimento voltou pra fila. Um atendente vai assumir em breve, <@${d.dono}>.`, allowedMentions: { users: [d.dono] } }).catch(() => {});
  }
}

async function membros(i, adicionar) {
  const ids = i.values;
  for (const id of ids) {
    if (adicionar) await i.channel.permissionOverwrites.edit(id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }, { type: 1 }).catch(() => {});
    else await i.channel.permissionOverwrites.delete(id).catch(() => {});
  }
  await i.update({ content: `${adicionar ? '➕ Adicionado(s)' : '➖ Removido(s)'}: ${ids.map((x) => `<@${x}>`).join(', ')}`, components: [] });
  if (adicionar) await i.channel.send({ content: `➕ ${ids.map((x) => `<@${x}>`).join(', ')} entrou no atendimento.`, allowedMentions: { users: ids } }).catch(() => {});
}

// ================= roteador =================
async function componente(bot, i) {
  const id = i.customId || '';
  if (i.isStringSelectMenu?.() && id.startsWith('tp:sel:')) return abrir(bot, i, id.split(':')[2], i.values[0]);
  if (i.isStringSelectMenu?.() && id === 'tp:acao') return escolherAcao(bot, i);
  if (i.isUserSelectMenu?.() && id === 'tp:addU') return membros(i, true);
  if (i.isUserSelectMenu?.() && id === 'tp:remU') return membros(i, false);
  if (i.isButton()) {
    if (id.startsWith('tp:btn:')) {
      const [, , pid, oid] = id.split(':');
      return abrir(bot, i, pid, oid);
    }
    if (id === 'tp:assumir') return assumir(bot, i);
    if (id === 'tp:renomear') return pedirRenomear(bot, i);
    if (id === 'tp:resolver') return pedirResolver(bot, i);
    if (id === 'tp:finalizar') return finalizar(bot, i);
    if (id === 'tp:cancelar') return i.update({ content: 'Cancelado.', embeds: [], components: [] });
    if (id === 'tp:mais') return maisAcoes(bot, i);
  }
  if (i.isModalSubmit()) {
    if (id === 'tp:painelM') return salvarPainelModal(bot, i);
    if (id === 'tp:renomearM') return renomear(i);
  }
}

module.exports = { COMANDOS, NOMES, comando, componente, autocompletar, montarPainel, conf };
