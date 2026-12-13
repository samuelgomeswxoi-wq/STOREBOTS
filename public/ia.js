const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let eu = null;
let est = null;
let convAtual = null;
let msgsAtuais = [];
let anexo = null;
let enviando = false;

function toast(msg, tipo = 'ok') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${tipo}`;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.add('escondido'), 5000);
}

async function api(url, op = {}) {
  const r = await fetch(url, { ...op, headers: { 'Content-Type': 'application/json' }, body: op.body ? JSON.stringify(op.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || `Erro ${r.status}`), { codigo: d.codigo });
  return d;
}

function mostrar(tela) {
  ['login', 'planos', 'chat', 'admin'].forEach((t) => $(`#v-${t}`).classList.toggle('escondido', t !== tela));
  $$('.nav-links a').forEach((a) => a.classList.remove('ativo'));
  const alvo = tela === 'planos' ? '[data-ir="planos"]' : tela === 'admin' ? '#nav-admin' : '.nav-links a[href="/ia"]';
  $(alvo)?.classList.add('ativo');
}

// ================= markdown simples =================
function md(texto) {
  const blocos = [];
  let t = String(texto || '').replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocos.push({ lang: lang || 'código', code: code.replace(/\n$/, '') });
    return `\u0000${blocos.length - 1}\u0000`;
  });
  t = esc(t)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/^#{1,3} (.+)$/gm, '<h3>$1</h3>');
  const linhas = t.split('\n');
  let html = '';
  let lista = null;
  let par = [];
  const fecharPar = () => { if (par.length) { html += `<p>${par.join('<br>')}</p>`; par = []; } };
  const fecharLista = () => { if (lista) { html += `</${lista}>`; lista = null; } };
  for (const l of linhas) {
    const ul = /^\s*[-•*] (.+)/.exec(l);
    const ol = /^\s*\d+[.)] (.+)/.exec(l);
    if (ul || ol) {
      fecharPar();
      const tipo = ul ? 'ul' : 'ol';
      if (lista !== tipo) { fecharLista(); html += `<${tipo}>`; lista = tipo; }
      html += `<li>${(ul || ol)[1]}</li>`;
    } else if (/^\u0000\d+\u0000$/.test(l.trim()) || /^<h3>/.test(l)) {
      fecharPar(); fecharLista(); html += l;
    } else if (!l.trim()) {
      fecharPar(); fecharLista();
    } else {
      fecharLista(); par.push(l);
    }
  }
  fecharPar(); fecharLista();
  return html.replace(/\u0000(\d+)\u0000/g, (_, n) => {
    const b = blocos[n];
    return `<div class="bloco"><div class="bloco-topo"><span>${esc(b.lang)}</span><button type="button" data-copiar>Copiar</button></div><pre><code>${esc(b.code)}</code></pre></div>`;
  });
}

// ================= render =================
function htmlMsg(m, idx) {
  if (m.r === 'u') {
    return `<div class="msg u"><div class="bolha">${m.anexoUrl ? `<img src="${esc(m.anexoUrl)}" style="max-width:220px;border-radius:10px;display:block;margin-bottom:6px" alt="">` : m.anexo ? '📎 <i>imagem</i><br>' : ''}${esc(m.t === '(imagem)' ? '' : m.t)}</div></div>`;
  }
  let imgs = '';
  if (m.web?.length) {
    imgs += `<div class="imgs">${m.web.map((w) => `<figure><a href="${esc(w.fonte)}" target="_blank" rel="noopener"><img src="${esc(w.url)}" alt="${esc(w.titulo)}" loading="lazy"></a><figcaption><a href="${esc(w.fonte)}" target="_blank" rel="noopener">${esc([w.autor, w.licenca].filter(Boolean).join(' · ') || w.titulo)}</a></figcaption></figure>`).join('')}</div>`;
  }
  if (m.geradasUrl?.length) {
    imgs += `<div class="imgs">${m.geradasUrl.map((u, k) => `<figure class="img-gerada"><img src="${u}" alt=""><figcaption><a href="${u}" download="store-ai-${k + 1}.png">⬇ Baixar</a></figcaption></figure>`).join('')}</div>`;
  } else if (m.geradas) {
    imgs += `<p class="dica" style="margin:8px 0 0">🖼️ ${m.geradas} imagem(ns) gerada(s) nesta mensagem (não ficam salvas no histórico).</p>`;
  }
  const fb = idx != null ? `<div class="fb"><button data-fb="bom" data-idx="${idx}" class="${m.fb === 'bom' ? 'on' : ''}" title="Boa resposta">👍</button><button data-fb="ruim" data-idx="${idx}" class="${m.fb === 'ruim' ? 'on' : ''}" title="Resposta ruim">👎</button></div>` : '';
  return `<div class="msg a"><div class="av">✦</div><div class="bolha">${md(m.t)}${imgs}${fb}</div></div>`;
}

function render() {
  const el = $('#msgs');
  if (!msgsAtuais.length) {
    el.innerHTML = `<div class="ia-vazio"><h2>Olá${eu?.membro?.nick ? ', ' + esc(eu.membro.nick) : ''}! 👋</h2>
      <p>Eu sou a <b>store.ai</b>. Posso conversar, criar códigos e buscar ou criar imagens.</p>
      <div class="sugestoes">
        <button data-sug="Cria um código de bot de Discord em JavaScript que responde !ping com pong">💻 Criar um código de bot</button>
        <button data-sug="Me mostra fotos de um carro esportivo azul">🔎 Buscar fotos na internet</button>
        <button data-sug="Cria uma imagem de um robô fofo azul segurando um troféu, estilo 3D">🎨 Criar uma imagem</button>
        <button data-sug="Me explica o que é uma API de um jeito simples">💡 Explicar algo</button>
      </div></div>`;
    return;
  }
  el.innerHTML = msgsAtuais.map((m, k) => htmlMsg(m, m.r === 'a' && convAtual ? k : null)).join('');
  el.scrollTop = el.scrollHeight;
}

function renderUso() {
  const p = est.plano;
  const chip = $('#plano-chip');
  chip.textContent = p.nome;
  chip.style.color = p.cor;
  if (p.msgs == null) {
    $('#uso').innerHTML = '<div class="uso-item">Ilimitado ♾️</div>';
    return;
  }
  const item = (rot, usado, max) => {
    const pct = Math.min(100, (usado / max) * 100);
    return `<div class="uso-item">${rot}: <b>${usado}/${max}</b> hoje<div class="uso-bar ${pct >= 100 ? 'cheio' : ''}"><div style="width:${pct}%"></div></div></div>`;
  };
  $('#uso').innerHTML = item('Mensagens', est.uso.msgs, p.msgs) + item('Códigos', est.uso.codigos, p.codigos);
}

async function carregarConversas() {
  const { conversas } = await api('/api/ia/conversas');
  $('#lista-conv').innerHTML =
    conversas.map((c) => `<div class="conv ${c.id === convAtual ? 'ativa' : ''}" data-conv="${c.id}"><span>${esc(c.titulo)}</span><button data-apagar="${c.id}" title="Apagar">🗑</button></div>`).join('') ||
    '<p class="dica" style="margin:4px 2px">Suas conversas aparecem aqui.</p>';
}

async function abrirConversa(id) {
  const { conversa } = await api(`/api/ia/conversas/${id}`);
  convAtual = conversa.id;
  msgsAtuais = conversa.msgs;
  render();
  carregarConversas();
  $('#ia-lado').classList.remove('aberto');
}

// ================= enviar =================
async function enviar(texto) {
  if (enviando) return;
  texto = (texto ?? $('#inp-txt').value).trim();
  if (!texto && !anexo) return;
  enviando = true;
  $('#btn-enviar').disabled = true;
  const img = anexo;
  msgsAtuais.push({ r: 'u', t: texto || '(imagem)', anexoUrl: img });
  $('#inp-txt').value = '';
  ajustarAltura();
  tirarAnexo();
  render();
  $('#msgs').insertAdjacentHTML('beforeend', '<div class="msg a" id="digitando"><div class="av">✦</div><div class="bolha digitando"><span></span><span></span><span></span></div></div>');
  $('#msgs').scrollTop = $('#msgs').scrollHeight;
  try {
    const r = await api('/api/ia/chat', { method: 'POST', body: { conversaId: convAtual, texto, imagem: img } });
    convAtual = r.conversaId;
    msgsAtuais.push({ r: 'a', t: r.texto, web: r.imagensWeb, geradasUrl: r.imagensGeradas });
    est.uso = r.uso;
    renderUso();
    carregarConversas();
  } catch (e) {
    msgsAtuais.push({ r: 'a', t: `⚠️ ${e.message}` });
    if (e.codigo === 'sem_acesso') return iniciar();
  } finally {
    enviando = false;
    $('#btn-enviar').disabled = false;
    render();
  }
}

function ajustarAltura() {
  const t = $('#inp-txt');
  t.style.height = 'auto';
  t.style.height = Math.min(200, t.scrollHeight) + 'px';
}

function tirarAnexo() {
  anexo = null;
  $('#anexo-prev').classList.add('escondido');
  $('#inp-img').value = '';
}

$('#form-chat').addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
$('#inp-txt').addEventListener('input', ajustarAltura);
$('#inp-txt').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } });
$('#inp-img').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) return toast('A imagem pode ter no máximo 5 MB.', 'erro');
  const r = new FileReader();
  r.onload = () => {
    anexo = r.result;
    $('#anexo-prev').innerHTML = `<img src="${anexo}" alt=""><span class="dica" style="margin:0">Imagem anexada. Diga o que quer fazer com ela.</span><button type="button" id="btn-tirar">Tirar</button>`;
    $('#anexo-prev').classList.remove('escondido');
    $('#btn-tirar').onclick = tirarAnexo;
  };
  r.readAsDataURL(f);
});

$('#msgs').addEventListener('click', async (e) => {
  const sug = e.target.closest('[data-sug]');
  if (sug) return enviar(sug.dataset.sug);
  const cp = e.target.closest('[data-copiar]');
  if (cp) {
    await navigator.clipboard.writeText(cp.closest('.bloco').querySelector('code').textContent);
    cp.textContent = 'Copiado!';
    setTimeout(() => (cp.textContent = 'Copiar'), 1500);
    return;
  }
  const fb = e.target.closest('[data-fb]');
  if (fb && convAtual) {
    const voto = fb.dataset.fb;
    const comentario = voto === 'ruim' ? prompt('O que ficou ruim? (opcional)') || '' : '';
    try {
      await api('/api/ia/feedback', { method: 'POST', body: { conversaId: convAtual, idx: Number(fb.dataset.idx), voto, comentario } });
      msgsAtuais[Number(fb.dataset.idx)].fb = voto;
      render();
      toast('Obrigado pelo feedback! 💙');
    } catch (err) { toast(err.message, 'erro'); }
  }
});

$('#lista-conv').addEventListener('click', async (e) => {
  const ap = e.target.closest('[data-apagar]');
  if (ap) {
    e.stopPropagation();
    if (!confirm('Apagar essa conversa?')) return;
    await api(`/api/ia/conversas/${ap.dataset.apagar}`, { method: 'DELETE' });
    if (convAtual === ap.dataset.apagar) { convAtual = null; msgsAtuais = []; render(); }
    return carregarConversas();
  }
  const c = e.target.closest('[data-conv]');
  if (c) abrirConversa(c.dataset.conv);
});
$('#btn-novo').addEventListener('click', () => { convAtual = null; msgsAtuais = []; render(); carregarConversas(); $('#ia-lado').classList.remove('aberto'); });
$('#btn-menu').addEventListener('click', () => $('#ia-lado').classList.toggle('aberto'));

// ================= planos =================
function renderPlanos() {
  const ped = est.pedido;
  const box = $('#pedido-status');
  if (est.autorizado) {
    box.innerHTML = `✅ Você já tem o plano <b>${esc(est.plano.nome)}</b>. <a href="/ia" style="text-decoration:underline">Abrir o chat</a>`;
    box.className = 'aviso';
  } else if (ped?.status === 'pendente') {
    box.innerHTML = `⏳ Seu pedido do plano <b>${esc(ped.plano.toUpperCase())}</b> está esperando a aprovação do dono.`;
    box.className = 'aviso ruim';
  } else if (ped?.status === 'recusado') {
    box.innerHTML = '❌ Seu último pedido não foi aprovado. Você pode pedir de novo.';
    box.className = 'aviso ruim';
  } else box.className = 'aviso escondido';
  const pendente = ped?.status === 'pendente';
  $('#grade-planos').innerHTML = est.planos
    .map((p) => `<div class="plano ${p.chave === 'mega' ? 'destaque' : ''}">${p.chave === 'mega' ? '<span class="selo-pop">MAIS COMPLETO</span>' : ''}
      <div class="nome" style="color:${p.cor}">${esc(p.nome)}</div>
      <div class="grande">${p.msgs}<small> mensagens/dia</small></div>
      <ul><li>${p.codigos} códigos por dia</li><li>Conversa, explicações e correção de código</li><li>Busca de imagens na internet</li><li>Criação e edição de imagens</li><li>Histórico salvo no site</li><li>No site e nos canais liberados do Discord</li></ul>
      ${est.autorizado || !eu?.user ? '' : `<button class="btn ${p.chave === 'mega' ? 'btn-pri' : 'btn-sec'}" data-pedir="${p.chave}" ${pendente ? 'disabled' : ''}>${pendente ? 'Pedido enviado' : 'Pedir este plano'}</button>`}
    </div>`)
    .join('');
}

$('#grade-planos').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pedir]');
  if (!b) return;
  const msg = prompt('Quer mandar alguma mensagem pro dono junto com o pedido? (opcional)') ?? null;
  if (msg === null) return;
  try {
    const r = await api('/api/ia/pedir', { method: 'POST', body: { plano: b.dataset.pedir, msg } });
    est = r.estado;
    renderPlanos();
    toast('Pedido enviado! O dono foi avisado.');
  } catch (err) { toast(err.message, 'erro'); }
});

// ================= painel do dono =================
const NOMES_PLANO = { free: 'FREE', medio: 'MÉDIO', mega: 'MEGA' };
function pessoa(p, id) {
  p = p || {};
  return `<div class="pessoa"><img src="${esc(p.avatar || '/logo.png')}" alt=""><div style="min-width:0"><div class="n">${esc(p.nick || id)}</div><div class="u">${p.username ? '@' + esc(p.username) + ' · ' : ''}${esc(id)}</div></div>${p.cargo ? `<span class="cargo-tag" style="color:${esc(p.cargo.cor || '#b5bac1')}"><i></i>${esc(p.cargo.nome)}</span>` : ''}</div>`;
}
const opcoesPlano = (sel) => Object.entries(NOMES_PLANO).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');

async function carregarAdmin() {
  try {
    const d = await api('/api/admin/ia');
    $('#adm-chave').textContent = d.configurada ? '🟢 store.ai online' : '🔴 store.ai desligada';
    $('#adm-chave').className = `badge ${d.configurada ? 'verde' : 'vermelho'}`;
    $('#adm-plano').innerHTML = opcoesPlano('free');
    $('#adm-pedidos').innerHTML =
      d.pedidos.map((p) => `<div class="adm-item">${pessoa(p.perfil, p.userId)}<span class="badge roxo">${NOMES_PLANO[p.plano]}</span>
        <div class="acoes"><select data-sel-ped="${p.id}">${opcoesPlano(p.plano)}</select>
        <button class="btn btn-pri btn-mini" data-aprovar="${p.userId}" data-ped="${p.id}">✅ Aprovar</button>
        <button class="btn btn-perigo btn-mini" data-recusar="${p.id}">Recusar</button></div>
        ${p.msg ? `<div class="txt">💬 ${esc(p.msg)}</div>` : ''}</div>`).join('') || '<div class="vazio">Nenhum pedido esperando.</div>';
    $('#adm-users').innerHTML =
      d.usuarios.map((u) => `<div class="adm-item">${pessoa(u.perfil, u.userId)}
        <span class="dica" style="margin:0">hoje: ${u.uso.msgs} msgs · ${u.uso.codigos} códigos</span>
        <div class="acoes"><select data-mudar="${u.userId}">${opcoesPlano(u.plano)}</select>
        <button class="btn btn-perigo btn-mini" data-tirar="${u.userId}">Tirar acesso</button></div></div>`).join('') || '<div class="vazio">Ninguém tem acesso ainda.</div>';
    $('#adm-fb').innerHTML =
      d.feedback.map((f) => `<div class="adm-item"><span>${f.voto === 'bom' ? '👍' : '👎'}</span><b>@${esc(f.username || f.userId)}</b><span class="dica" style="margin:0">${new Date(f.em).toLocaleString('pt-BR')}</span>
        <div class="txt">${f.comentario ? `💬 <b>${esc(f.comentario)}</b><br>` : ''}↳ ${esc(f.trecho)}</div></div>`).join('') || '<div class="vazio">Sem feedback ainda.</div>';
  } catch (e) { toast(e.message, 'erro'); }
}

$('#v-admin').addEventListener('click', async (e) => {
  const ap = e.target.closest('[data-aprovar]');
  const rc = e.target.closest('[data-recusar]');
  const tr = e.target.closest('[data-tirar]');
  try {
    if (ap) {
      const plano = $(`[data-sel-ped="${ap.dataset.ped}"]`).value;
      await api(`/api/admin/ia/usuarios/${ap.dataset.aprovar}`, { method: 'POST', body: { plano } });
      toast('Acesso liberado! A pessoa recebeu uma DM.');
    }
    if (rc) { await api(`/api/admin/ia/pedidos/${rc.dataset.recusar}/recusar`, { method: 'POST' }); toast('Pedido recusado.'); }
    if (tr && confirm('Tirar o acesso dessa pessoa?')) { await api(`/api/admin/ia/usuarios/${tr.dataset.tirar}`, { method: 'POST', body: { plano: null } }); toast('Acesso removido.'); }
    if (ap || rc || tr) carregarAdmin();
  } catch (err) { toast(err.message, 'erro'); }
});
$('#v-admin').addEventListener('change', async (e) => {
  const s = e.target.closest('[data-mudar]');
  if (!s) return;
  try { await api(`/api/admin/ia/usuarios/${s.dataset.mudar}`, { method: 'POST', body: { plano: s.value } }); toast('Plano alterado.'); } catch (err) { toast(err.message, 'erro'); }
});
$('#adm-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api(`/api/admin/ia/usuarios/${encodeURIComponent($('#adm-user').value.trim())}`, { method: 'POST', body: { plano: $('#adm-plano').value } });
    $('#adm-user').value = '';
    toast('Acesso liberado!');
    carregarAdmin();
  } catch (err) { toast(err.message, 'erro'); }
});

// ================= navegação =================
function rotear() {
  const h = location.hash.replace('#', '');
  if (!eu?.user) return mostrar('login');
  if (h === 'admin' && eu.admin) { mostrar('admin'); return carregarAdmin(); }
  if (h === 'planos' || !est?.autorizado) { mostrar('planos'); return renderPlanos(); }
  mostrar('chat');
  renderUso();
  render();
  carregarConversas();
}
window.addEventListener('hashchange', rotear);

async function iniciar() {
  eu = await api('/api/me').catch(() => ({}));
  const m = eu.membro || {};
  $('#nav-dir').innerHTML = eu.user
    ? `<div class="nav-user"><img src="${esc(m.avatar || eu.user.avatar || '/logo.png')}" alt=""><span class="nm">${esc(m.nick || eu.user.nome)}</span>${m.cargo ? `<span class="cargo-tag" style="color:${esc(m.cargo.cor || '#b5bac1')}"><i></i>${esc(m.cargo.nome)}</span>` : ''}</div>`
    : '<a class="btn btn-discord btn-peq" href="/auth/login">Entrar</a>';
  if (eu.admin) $('#nav-admin').classList.remove('escondido');
  if (eu.user) est = await api('/api/ia/estado').catch(() => null);
  rotear();
}
iniciar();
