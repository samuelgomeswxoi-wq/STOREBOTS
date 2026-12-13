// store.ai — IA da BOTS STORE (Google Gemini).
// Só responde quem o dono autorizar. Planos FREE / MÉDIO / MEGA com limite diário.
// Conversa e código: Gemini (modelo de texto). Imagens da internet: Openverse (grátis, sem chave).
// Gerar/editar imagem: Gemini (modelo de imagem, precisa de cobrança ativa no Google AI Studio).

const crypto = require('crypto');
const cfg = require('./config');
const store = require('./store');

const CHAVE = () => (process.env.GEMINI_API_KEY || '').trim();
const MODELOS_TEXTO = () => [process.env.GEMINI_MODELO, 'gemini-flash-latest', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean);
const MODELOS_IMAGEM = () => [process.env.GEMINI_MODELO_IMAGEM, 'gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'].filter(Boolean);

const PLANOS = {
  free: { nome: 'FREE', msgs: 20, codigos: 3, cor: '#94a3b8' },
  medio: { nome: 'MÉDIO', msgs: 60, codigos: 12, cor: '#38bdf8' },
  mega: { nome: 'MEGA', msgs: 1300, codigos: 50, cor: '#a855f7' },
};
const DONO = { nome: 'DONO', msgs: Infinity, codigos: Infinity, cor: '#f5c542' };

// ================= dados =================
function D() {
  const d = (store.data.ia = store.data.ia || {});
  d.usuarios = d.usuarios || {}; // userId -> { plano, desde, por }
  d.pedidos = d.pedidos || []; // { id, userId, plano, msg, em, status }
  d.canais = d.canais || []; // channelIds autorizados no Discord
  d.uso = d.uso || {}; // userId -> { dia, msgs, codigos }
  d.conversas = d.conversas || {}; // userId -> [ { id, titulo, em, msgs: [{ r, t, imgs, fb }] } ]
  d.feedback = d.feedback || []; // { userId, conv, idx, voto, comentario, trecho, em }
  return d;
}

const ehDono = (userId, username) => cfg.ADMIN_IDS.includes(userId) || (username && cfg.ADMIN_USERNAMES.includes(String(username).toLowerCase()));

function planoDe(userId, username) {
  if (ehDono(userId, username)) return { chave: 'dono', ...DONO };
  const u = D().usuarios[userId];
  return u && PLANOS[u.plano] ? { chave: u.plano, ...PLANOS[u.plano] } : null;
}

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

function uso(userId) {
  const d = D();
  const u = d.uso[userId];
  if (!u || u.dia !== hoje()) d.uso[userId] = { dia: hoje(), msgs: 0, codigos: 0 };
  return d.uso[userId];
}

function estado(userId, username) {
  const p = planoDe(userId, username);
  const u = uso(userId);
  const pedido = [...D().pedidos].reverse().find((x) => x.userId === userId) || null;
  return {
    autorizado: !!p,
    plano: p ? { chave: p.chave, nome: p.nome, cor: p.cor, msgs: Number.isFinite(p.msgs) ? p.msgs : null, codigos: Number.isFinite(p.codigos) ? p.codigos : null } : null,
    uso: { msgs: u.msgs, codigos: u.codigos },
    pedido: pedido ? { status: pedido.status, plano: pedido.plano, em: pedido.em } : null,
    planos: Object.entries(PLANOS).map(([k, v]) => ({ chave: k, ...v })),
    imagensAtivas: process.env.IA_IMAGENS !== 'nao',
    configurada: !!CHAVE(),
  };
}

// ================= Gemini =================
const modeloBom = new Map(); // lembra qual modelo funcionou
const chamarTexto = (corpo) => chamar(MODELOS_TEXTO, corpo);
async function chamar(modelos, corpo) {
  let ultimo;
  const lista = modelos();
  const chave = lista.join('|');
  const ordem = modeloBom.has(chave) ? [modeloBom.get(chave), ...lista.filter((m) => m !== modeloBom.get(chave))] : lista;
  for (const m of ordem) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': CHAVE(), 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      modeloBom.set(chave, m);
      return d;
    }
    ultimo = Object.assign(new Error(d.error?.message || `erro ${r.status}`), { status: r.status });
    // chave errada: não adianta tentar outro modelo
    if (r.status === 401) throw Object.assign(new Error('chave recusada (confira a GEMINI_API_KEY no Render)'), { status: 401 });
    // modelo inexistente ou sem acesso nesse projeto: tenta o próximo
    const modeloRuim = r.status === 404 || ((r.status === 400 || r.status === 403) && /model|not (found|supported|available)|permission/i.test(ultimo.message));
    if (!modeloRuim) throw ultimo;
  }
  throw ultimo || new Error('nenhum modelo disponível');
}

const SISTEMA = (extra) =>
  [
    'Você é a **store.ai**, a inteligência artificial da BOTS STORE.',
    'Se perguntarem seu nome, diga que é a store.ai. Se perguntarem quem te criou, diga que foi a BOTS STORE. Se perguntarem qual tecnologia você usa, diga que é a store.ai da BOTS STORE, construída sobre modelos de IA de terceiros, sem dar detalhes.',
    'Responda sempre em português do Brasil, de forma clara, simpática e direta.',
    'Você pode: conversar, explicar, gerar e corrigir código (sempre dentro de blocos ``` com a linguagem), buscar imagens reais na internet, criar imagens novas e editar imagens enviadas.',
    'Use a ferramenta buscar_imagem_internet quando pedirem uma foto/imagem real de algo. Use gerar_imagem quando pedirem pra criar, desenhar ou gerar uma imagem nova. Use editar_imagem quando a pessoa enviar uma imagem e pedir pra mudar algo nela.',
    'Nunca crie conteúdo sexual, violento explícito, ilegal ou que imite pessoas reais de forma enganosa.',
    extra,
  ]
    .filter(Boolean)
    .join('\n');

const FERRAMENTAS = [
  {
    functionDeclarations: [
      {
        name: 'buscar_imagem_internet',
        description: 'Busca fotos reais na internet sobre um assunto.',
        parameters: { type: 'OBJECT', properties: { consulta: { type: 'STRING', description: 'O que buscar, de preferência em inglês' } }, required: ['consulta'] },
      },
      {
        name: 'gerar_imagem',
        description: 'Cria uma imagem nova a partir de uma descrição.',
        parameters: { type: 'OBJECT', properties: { descricao: { type: 'STRING', description: 'Descrição detalhada da imagem' } }, required: ['descricao'] },
      },
      {
        name: 'editar_imagem',
        description: 'Edita a última imagem que a pessoa enviou ou que foi gerada na conversa.',
        parameters: { type: 'OBJECT', properties: { instrucao: { type: 'STRING', description: 'O que mudar na imagem' } }, required: ['instrucao'] },
      },
    ],
  },
];

async function buscarInternet(consulta) {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(consulta)}&page_size=4&mature=false`;
  const r = await fetch(url, { headers: { 'User-Agent': 'BOTS-STORE/1.0' } });
  if (!r.ok) throw new Error('A busca de imagens está indisponível agora.');
  const d = await r.json();
  return (d.results || []).slice(0, 4).map((x) => ({ url: x.url, fonte: x.foreign_landing_url || x.url, titulo: x.title || consulta, autor: x.creator || '', licenca: x.license ? `CC ${String(x.license).toUpperCase()}` : '' }));
}

async function imagemGemini(texto, imagemBase) {
  if (process.env.IA_IMAGENS === 'nao') throw new Error('A criação de imagens está desligada.');
  const parts = [{ text: texto }];
  if (imagemBase) parts.push({ inlineData: { mimeType: imagemBase.mime, data: imagemBase.dados } });
  try {
    const d = await chamar(MODELOS_IMAGEM, { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } });
    const out = (d.candidates?.[0]?.content?.parts || []).filter((p) => p.inlineData).map((p) => ({ mime: p.inlineData.mimeType || 'image/png', dados: p.inlineData.data }));
    if (!out.length) throw new Error('Não consegui criar essa imagem. Tente descrever de outro jeito.');
    return out;
  } catch (e) {
    console.error('[store.ai imagem]', e.status || '', e.message);
    if (e.status || /quota|limit: 0|billing/i.test(e.message)) {
      throw new Error('A criação de imagens ainda não está disponível. Por enquanto eu consigo buscar imagens reais na internet. 😉');
    }
    throw e;
  }
}

const temCodigo = (t) => /```[\s\S]*?```/.test(t || '');
const ultimaImagem = new Map(); // `${userId}:${conv}` -> { mime, dados } (só na memória)

/**
 * Processa uma mensagem.
 * @param {object} o { userId, username, texto, imagem?: {mime, dados}, historico: [{r,t}], chaveImg, origem: 'site'|'discord' }
 * @returns { texto, imagensGeradas: [{mime,dados}], imagensWeb: [{url,fonte,titulo,autor,licenca}], codigo: bool, uso }
 */
async function responder(o) {
  if (!CHAVE()) throw new Error('A store.ai está em manutenção. Volta daqui a pouco! 🛠️');
  const plano = planoDe(o.userId, o.username);
  if (!plano) throw Object.assign(new Error('Você ainda não tem acesso à store.ai. Peça no site!'), { codigo: 'sem_acesso' });
  const u = uso(o.userId);
  if (u.msgs >= plano.msgs) throw Object.assign(new Error(`Você usou as ${plano.msgs} mensagens de hoje do plano ${plano.nome}. Volta amanhã ou peça um plano maior!`), { codigo: 'limite' });
  const semCodigo = u.codigos >= plano.codigos;

  if (o.imagem) ultimaImagem.set(o.chaveImg, o.imagem);

  const contents = [];
  for (const h of (o.historico || []).slice(-16)) contents.push({ role: h.r === 'u' ? 'user' : 'model', parts: [{ text: String(h.t || ' ').slice(0, 6000) }] });
  const parts = [{ text: o.texto || (o.imagem ? 'O que você vê nessa imagem?' : '...') }];
  if (o.imagem) parts.push({ inlineData: { mimeType: o.imagem.mime, data: o.imagem.dados } });
  contents.push({ role: 'user', parts });

  const extra = [
    o.origem === 'discord' ? 'Você está no Discord: respostas de no máximo 1800 caracteres, use markdown do Discord.' : '',
    semCodigo ? `IMPORTANTE: a pessoa já usou os ${plano.codigos} códigos de hoje do plano ${plano.nome}. NÃO escreva nenhum código; explique educadamente que o limite de códigos acabou e volta amanhã.` : '',
  ].join('\n');

  u.msgs++;
  store.salvar();

  let d;
  try {
    d = await chamarTexto({
    systemInstruction: { parts: [{ text: SISTEMA(extra) }] },
    contents,
    tools: FERRAMENTAS,
    generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
    ],
  });
  } catch (e) {
    u.msgs = Math.max(0, u.msgs - 1); // não gasta a mensagem se deu erro
    store.salvar();
    console.error('[store.ai]', e.status || '', e.message);
    if (e.status === 429) throw new Error('A store.ai está muito ocupada agora. Tenta de novo daqui a pouco! ⏳');
    if (e.status === 401) throw new Error('A store.ai está em manutenção. Volta daqui a pouco! 🛠️');
    throw new Error('Não consegui responder agora. Tenta de novo? 🙏');
  }

  const cand = d.candidates?.[0];
  const ps = cand?.content?.parts || [];
  let texto = ps.filter((p) => p.text).map((p) => p.text).join('').trim();
  const chamada = ps.find((p) => p.functionCall)?.functionCall;
  const out = { texto: '', imagensGeradas: [], imagensWeb: [], codigo: false };

  if (chamada) {
    const a = chamada.args || {};
    try {
      if (chamada.name === 'buscar_imagem_internet') {
        out.imagensWeb = await buscarInternet(a.consulta || o.texto);
        texto = texto || (out.imagensWeb.length ? `🔎 Achei estas imagens de **${a.consulta}**:` : `Não achei imagens de **${a.consulta}**. Tenta outra palavra?`);
      } else if (chamada.name === 'gerar_imagem') {
        out.imagensGeradas = await imagemGemini(a.descricao || o.texto);
        texto = texto || '🎨 Prontinho, criei essa imagem pra você:';
      } else if (chamada.name === 'editar_imagem') {
        const base = o.imagem || ultimaImagem.get(o.chaveImg);
        if (!base) texto = 'Me manda a imagem que você quer editar junto com o pedido! 📎';
        else {
          out.imagensGeradas = await imagemGemini(`Edite esta imagem: ${a.instrucao || o.texto}`, base);
          texto = texto || '✏️ Editei a imagem:';
        }
      }
    } catch (e) {
      texto = `⚠️ ${e.message}`;
    }
    if (out.imagensGeradas[0]) ultimaImagem.set(o.chaveImg, out.imagensGeradas[0]);
  }

  if (!texto) {
    texto = cand?.finishReason === 'SAFETY' ? 'Desculpa, não posso ajudar com isso. 🙏' : 'Hmm, não consegui responder agora. Tenta de novo?';
  }
  out.texto = texto;
  if (temCodigo(texto)) {
    out.codigo = true;
    u.codigos++;
    store.salvar();
  }
  out.uso = { msgs: u.msgs, codigos: u.codigos };
  return out;
}

// ================= conversas (site) =================
const MAX_CONV = 15;
const MAX_MSGS = 40;

function conversas(userId) {
  const d = D();
  return (d.conversas[userId] = d.conversas[userId] || []);
}

function listaConversas(userId) {
  return conversas(userId).map((c) => ({ id: c.id, titulo: c.titulo, em: c.em, n: c.msgs.length }));
}

function pegarConversa(userId, id) {
  return conversas(userId).find((c) => c.id === id) || null;
}

function apagarConversa(userId, id) {
  const d = D();
  d.conversas[userId] = conversas(userId).filter((c) => c.id !== id);
  store.salvar();
}

async function chatSite(user, { conversaId, texto, imagem }) {
  texto = String(texto || '').slice(0, 8000);
  let img = null;
  if (imagem) {
    const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(imagem);
    if (!m) throw new Error('Imagem inválida.');
    if (m[3].length > 7_000_000) throw new Error('A imagem pode ter no máximo 5 MB.');
    img = { mime: m[1], dados: m[3] };
  }
  if (!texto && !img) throw new Error('Escreva alguma coisa.');

  let conv = conversaId && pegarConversa(user.id, conversaId);
  const novoId = conv ? conv.id : crypto.randomBytes(5).toString('hex');
  const historico = conv ? conv.msgs.map((m) => ({ r: m.r, t: m.t })) : [];
  const r = await responder({ userId: user.id, username: user.username, texto, imagem: img, historico, chaveImg: `${user.id}:${novoId}`, origem: 'site' });
  // só cria a conversa depois que deu certo
  if (!conv) conv = { id: novoId, titulo: (texto || 'Imagem').slice(0, 48), em: Date.now(), msgs: [] };

  conv.msgs.push({ r: 'u', t: texto || '(imagem)', anexo: !!img });
  conv.msgs.push({ r: 'a', t: r.texto, web: r.imagensWeb, geradas: r.imagensGeradas.length });
  conv.msgs = conv.msgs.slice(-MAX_MSGS);
  conv.em = Date.now();
  // conversa mais recente primeiro
  const lista = conversas(user.id);
  D().conversas[user.id] = [conv, ...lista.filter((c) => c.id !== conv.id)].slice(0, MAX_CONV);
  store.salvar();
  return { conversaId: conv.id, titulo: conv.titulo, idx: conv.msgs.length - 1, ...r, imagensGeradas: r.imagensGeradas.map((x) => `data:${x.mime};base64,${x.dados}`) };
}

function feedback(user, { conversaId, idx, voto, comentario }) {
  const conv = pegarConversa(user.id, conversaId);
  const m = conv?.msgs?.[idx];
  if (!m || m.r !== 'a') throw new Error('Mensagem não encontrada.');
  m.fb = voto === 'bom' ? 'bom' : 'ruim';
  const d = D();
  d.feedback.unshift({ userId: user.id, username: user.username, conv: conv.id, idx, voto: m.fb, comentario: String(comentario || '').slice(0, 500), trecho: m.t.slice(0, 300), em: Date.now() });
  d.feedback = d.feedback.slice(0, 300);
  store.salvar();
}

// ================= acesso =================
async function pedirAcesso(user, { plano, msg }) {
  if (planoDe(user.id, user.username)) throw new Error('Você já tem acesso à store.ai.');
  if (!PLANOS[plano]) throw new Error('Escolha um plano.');
  const d = D();
  if (d.pedidos.some((p) => p.userId === user.id && p.status === 'pendente')) throw new Error('Você já tem um pedido esperando. Aguarde o dono responder.');
  const p = { id: crypto.randomBytes(4).toString('hex'), userId: user.id, username: user.username, plano, msg: String(msg || '').slice(0, 300), em: Date.now(), status: 'pendente' };
  d.pedidos.push(p);
  d.pedidos = d.pedidos.slice(-200);
  store.salvar();
  const S = require('./site');
  await S.avisarDono?.(`🤖 **Pedido de acesso à store.ai**\n<@${user.id}> quer o plano **${PLANOS[plano].nome}**.${p.msg ? `\n> ${p.msg}` : ''}\n\nAprove no site (aba store.ai): ${cfg.PUBLIC_URL}`);
  return p;
}

async function definirPlano(userId, plano, por) {
  const d = D();
  if (plano === null) delete d.usuarios[userId];
  else {
    if (!PLANOS[plano]) throw new Error('Plano inválido.');
    d.usuarios[userId] = { plano, desde: Date.now(), por };
  }
  for (const p of d.pedidos) if (p.userId === userId && p.status === 'pendente') p.status = plano ? 'aprovado' : 'recusado';
  store.salvar();
  const S = require('./site');
  await S.dm?.(
    userId,
    plano
      ? `🤖 **store.ai liberada!** Seu plano é **${PLANOS[plano].nome}** (${PLANOS[plano].msgs} mensagens e ${PLANOS[plano].codigos} códigos por dia).\nUse no site: ${cfg.PUBLIC_URL}/ia`
      : '🤖 Seu acesso à **store.ai** foi removido.'
  );
}

async function recusarPedido(id) {
  const p = D().pedidos.find((x) => x.id === id);
  if (!p) throw new Error('Pedido não encontrado.');
  p.status = 'recusado';
  store.salvar();
  const S = require('./site');
  await S.dm?.(p.userId, '🤖 Seu pedido de acesso à **store.ai** não foi aprovado desta vez.');
}

async function painelAdmin() {
  const d = D();
  const S = require('./site');
  const perfil = async (id) => (S.perfil ? await S.perfil(id).catch(() => null) : null);
  const usuarios = [];
  for (const [id, u] of Object.entries(d.usuarios)) usuarios.push({ userId: id, ...u, uso: uso(id), perfil: await perfil(id) });
  const pedidos = [];
  for (const p of d.pedidos.filter((x) => x.status === 'pendente')) pedidos.push({ ...p, perfil: await perfil(p.userId) });
  return { usuarios, pedidos, feedback: d.feedback.slice(0, 50), canais: d.canais, planos: PLANOS, configurada: !!CHAVE() };
}

// ================= Discord =================
const memoriaDiscord = new Map(); // `${canal}:${user}` -> [{r,t}]

function canalAutorizado(id) {
  return D().canais.includes(id);
}

function dividir(texto, max = 1990) {
  const out = [];
  let atual = '';
  let dentroCodigo = false;
  for (const linha of String(texto).split('\n')) {
    const proxima = atual ? `${atual}\n${linha}` : linha;
    if (proxima.length > max) {
      if (atual) out.push(dentroCodigo ? `${atual}\n\`\`\`` : atual);
      atual = (dentroCodigo ? '```\n' : '') + linha.slice(0, max - 10);
    } else atual = proxima;
    if ((linha.match(/```/g) || []).length % 2 === 1) dentroCodigo = !dentroCodigo;
  }
  if (atual) out.push(atual);
  return out;
}

async function mensagemDiscord(msg) {
  if (msg.author.bot || !msg.guild) return;
  const mencionou = msg.mentions?.users?.has(msg.client.user.id);
  if (!canalAutorizado(msg.channelId) && !mencionou) return;

  const plano = planoDe(msg.author.id, msg.author.username);
  if (!plano) {
    const r = await msg.reply({ content: `🔒 Você não tem acesso à **store.ai**. Peça o seu em ${cfg.PUBLIC_URL}/ia`, allowedMentions: { repliedUser: false } }).catch(() => null);
    if (r) setTimeout(() => r.delete().catch(() => {}), 12_000);
    return;
  }

  const texto = (msg.content || '').replace(new RegExp(`<@!?${msg.client.user.id}>`, 'g'), '').trim();
  const anexo = [...(msg.attachments?.values() || [])].find((a) => String(a.contentType || '').startsWith('image/') && a.size <= 5 * 1024 * 1024);
  if (!texto && !anexo) return;

  msg.channel.sendTyping().catch(() => {});
  const digitando = setInterval(() => msg.channel.sendTyping().catch(() => {}), 8000);
  const chave = `${msg.channelId}:${msg.author.id}`;
  try {
    let imagem = null;
    if (anexo) {
      const buf = Buffer.from(await (await fetch(anexo.url)).arrayBuffer());
      imagem = { mime: anexo.contentType.split(';')[0], dados: buf.toString('base64') };
    }
    const historico = memoriaDiscord.get(chave) || [];
    const r = await responder({ userId: msg.author.id, username: msg.author.username, texto, imagem, historico, chaveImg: chave, origem: 'discord' });
    historico.push({ r: 'u', t: texto || '(imagem)' }, { r: 'a', t: r.texto });
    memoriaDiscord.set(chave, historico.slice(-12));

    const files = r.imagensGeradas.map((x, k) => ({ attachment: Buffer.from(x.dados, 'base64'), name: `store-ai-${k + 1}.${(x.mime.split('/')[1] || 'png').replace('jpeg', 'jpg')}` }));
    const embeds = r.imagensWeb.slice(0, 4).map((w) => ({ url: w.fonte, title: w.titulo.slice(0, 200), image: { url: w.url }, color: 0x2f8bff, footer: { text: [w.autor, w.licenca].filter(Boolean).join(' · ').slice(0, 200) || 'Openverse' } }));
    const pedacos = dividir(r.texto);
    const p = plano;
    const rodape = Number.isFinite(p.msgs) ? `\n-# store.ai · ${p.nome} · ${r.uso.msgs}/${p.msgs} mensagens · ${r.uso.codigos}/${p.codigos} códigos hoje` : '';
    for (let k = 0; k < pedacos.length; k++) {
      const ultimo = k === pedacos.length - 1;
      const conteudo = ultimo && (pedacos[k] + rodape).length <= 2000 ? pedacos[k] + rodape : pedacos[k];
      const enviar = { content: conteudo, allowedMentions: { repliedUser: false, parse: [] } };
      if (ultimo) Object.assign(enviar, { files, embeds });
      if (k === 0) await msg.reply(enviar);
      else await msg.channel.send(enviar);
    }
  } catch (e) {
    await msg.reply({ content: `⚠️ ${e.message}`, allowedMentions: { repliedUser: false } }).catch(() => {});
  } finally {
    clearInterval(digitando);
  }
}

// comando /ia (só o dono)
const COMANDOS = [
  {
    name: 'ia',
    description: 'Gerencia a store.ai (só o dono)',
    dm_permission: false,
    default_member_permissions: '8',
    options: [
      {
        type: 1,
        name: 'canal',
        description: 'Libera ou tira um canal onde a store.ai responde',
        options: [
          { type: 7, name: 'canal', description: 'Canal (padrão: este)', required: false, channel_types: [0, 5] },
          { type: 5, name: 'remover', description: 'Marque pra tirar o canal', required: false },
        ],
      },
      {
        type: 1,
        name: 'autorizar',
        description: 'Dá acesso a alguém',
        options: [
          { type: 6, name: 'usuario', description: 'Quem', required: true },
          { type: 3, name: 'plano', description: 'Plano', required: true, choices: Object.entries(PLANOS).map(([k, v]) => ({ name: `${v.nome} (${v.msgs} msgs · ${v.codigos} códigos)`, value: k })) },
        ],
      },
      { type: 1, name: 'remover', description: 'Tira o acesso de alguém', options: [{ type: 6, name: 'usuario', description: 'Quem', required: true }] },
      { type: 1, name: 'lista', description: 'Mostra canais liberados e quem tem acesso' },
    ],
  },
];

async function comando(i) {
  const EF = 64;
  if (!ehDono(i.user.id, i.user.username)) return i.reply({ content: 'Só o dono da BOTS STORE pode gerenciar a store.ai.', flags: EF });
  const d = D();
  const sub = i.options.getSubcommand();
  if (sub === 'canal') {
    const c = i.options.getChannel('canal') || i.channel;
    if (i.options.getBoolean('remover')) d.canais = d.canais.filter((x) => x !== c.id);
    else if (!d.canais.includes(c.id)) d.canais.push(c.id);
    store.salvar();
    return i.reply({ content: `🤖 Canais da store.ai: ${d.canais.length ? d.canais.map((x) => `<#${x}>`).join(', ') : 'nenhum'}\n_Fora desses canais, ela só responde quando é marcada._`, flags: EF });
  }
  if (sub === 'autorizar') {
    const u = i.options.getUser('usuario', true);
    await definirPlano(u.id, i.options.getString('plano', true), i.user.id);
    return i.reply({ content: `✅ <@${u.id}> agora tem a store.ai no plano **${PLANOS[i.options.getString('plano', true)].nome}**.`, flags: EF, allowedMentions: { parse: [] } });
  }
  if (sub === 'remover') {
    const u = i.options.getUser('usuario', true);
    await definirPlano(u.id, null, i.user.id);
    return i.reply({ content: `🗑️ Acesso de <@${u.id}> removido.`, flags: EF, allowedMentions: { parse: [] } });
  }
  if (sub === 'lista') {
    const us = Object.entries(d.usuarios).map(([id, x]) => `<@${id}> · ${PLANOS[x.plano]?.nome}`);
    return i.reply({
      content: `🤖 **store.ai**\n**Status:** ${CHAVE() ? '🟢 online' : '🔴 falta a GEMINI_API_KEY no Render'}\n**Canais:** ${d.canais.map((x) => `<#${x}>`).join(', ') || 'nenhum'}\n**Com acesso (${us.length}):**\n${us.join('\n') || 'ninguém'}`.slice(0, 1990),
      flags: EF,
      allowedMentions: { parse: [] },
    });
  }
}

module.exports = {
  PLANOS,
  estado,
  responder,
  chatSite,
  listaConversas,
  pegarConversa,
  apagarConversa,
  feedback,
  pedirAcesso,
  definirPlano,
  recusarPedido,
  painelAdmin,
  mensagemDiscord,
  COMANDOS,
  NOMES: new Set(['ia']),
  comando,
  dividir,
};
