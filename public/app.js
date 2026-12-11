const $ = (s) => document.querySelector(s);
const ICO_DISCORD = '<svg class="ico-discord" viewBox="0 0 24 24"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.4 8 10.4s2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.5 2.2-2.5 2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Z"/></svg>';

let eu = { user: null, admin: false };
let listaBots = [];
let editando = null; // { bot, avatar, banner }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, tipo = 'ok') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${tipo}`;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.add('escondido'), 4500);
}

// ---------- usuário ----------
async function carregarUsuario() {
  const r = await fetch('/api/me');
  const d = await r.json();
  eu = d;

  const area = $('#area-usuario');
  const acoes = $('#hero-acoes');

  if (d.user) {
    area.innerHTML = `
      <div class="usuario-chip">
        <img src="${esc(d.user.avatar)}" alt="" />
        <span class="nome-chip">${esc(d.user.nome)}</span>
        ${d.admin ? '<span class="tag-dono">DONO</span>' : ''}
      </div>
      <a class="btn btn-sec btn-peq" href="/auth/logout">Sair</a>`;
    acoes.innerHTML = `
      <a class="btn btn-pri" href="#grade">Ver os bots</a>
      ${d.convite ? `<a class="btn btn-sec" href="${esc(d.convite)}" target="_blank" rel="noopener">Abrir servidor</a>` : ''}`;
  } else {
    area.innerHTML = `<a class="btn btn-discord btn-peq" href="/auth/login">${ICO_DISCORD} Entrar</a>`;
    acoes.innerHTML = `<a class="btn btn-discord" href="/auth/login">${ICO_DISCORD} Entrar com Discord</a>`;
  }

  const aviso = $('#aviso');
  const msgs = {
    entrou: ['✅ Login feito! Você foi adicionado ao nosso servidor do Discord.', ''],
    ja_estava: ['✅ Login feito! Você já está no nosso servidor.', ''],
    falhou: ['⚠️ Login feito, mas não conseguimos te colocar no servidor. Avise um administrador.', 'ruim'],
  };
  if (msgs[d.entrou]) {
    aviso.textContent = msgs[d.entrou][0];
    aviso.className = `aviso ${msgs[d.entrou][1]}`;
  }
  if (new URLSearchParams(location.search).get('erro') === 'login') {
    aviso.textContent = '⚠️ Não foi possível entrar com o Discord. Tente de novo.';
    aviso.className = 'aviso ruim';
    history.replaceState(null, '', '/');
  }
}

// ---------- bots ----------
async function carregarBots() {
  try {
    const r = await fetch('/api/bots');
    const d = await r.json();
    listaBots = d.bots;
    const online = listaBots.filter((b) => b.status === 'online').length;
    $('#hero-online').textContent = online;
    if (eu.admin) {
      const info = $('#info-admin');
      info.textContent = `${online}/${listaBots.length} online · RAM ${d.ram} MB`;
      info.classList.remove('escondido');
    }
    desenhar();
  } catch {
    /* tenta de novo no próximo ciclo */
  }
}

function desenhar() {
  const g = $('#grade');
  if (!listaBots.length) {
    g.innerHTML = '<div class="vazio">Nenhum bot configurado ainda.</div>';
    return;
  }
  g.innerHTML = listaBots
    .map((b) => {
      const textoStatus = { online: 'Online', offline: 'Offline', reconectando: 'Reconectando', conectando: 'Conectando' }[b.status] || b.status;
      const banner = b.banner ? `style="background-image:url('${esc(b.banner)}')"` : b.accentColor ? `style="background:${esc(b.accentColor)}"` : '';
      return `
      <article class="card">
        <div class="card-banner" ${banner}></div>
        <div class="card-corpo">
          <div class="card-avatar-wrap">
            <img class="card-avatar" src="${esc(b.avatar || '')}" alt="" onerror="this.style.visibility='hidden'" />
            <span class="status-dot ${esc(b.status)}" title="${esc(textoStatus)}"></span>
          </div>
          <div class="card-nome">${esc(b.username)} <span class="tag-bot">BOT</span></div>
          <div class="card-arroba">@${esc(b.username)}</div>
          <p class="card-bio ${b.bio ? '' : 'vazia'}">${b.bio ? esc(b.bio) : 'Sem bio ainda.'}</p>
          <div class="card-rodape">
            <div class="card-stats">
              <span><b>${esc(textoStatus)}</b></span>
              ${b.ping != null && b.ping >= 0 ? `<span><b>${b.ping}</b> ms</span>` : ''}
              <span><b>${b.servidores}</b> serv.</span>
            </div>
            ${eu.admin ? `<button class="btn btn-sec btn-peq" data-editar="${b.slot}" ${b.status !== 'online' ? 'disabled title="Bot offline"' : ''}>Editar</button>` : ''}
          </div>
        </div>
      </article>`;
    })
    .join('');
}

// ---------- edição ----------
$('#grade').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-editar]');
  if (!btn) return;
  const bot = listaBots.find((b) => b.slot === Number(btn.dataset.editar));
  if (bot) abrirModal(bot);
});

function abrirModal(bot) {
  editando = { bot, avatar: undefined, banner: undefined };
  $('#inp-nome').value = bot.username;
  $('#inp-bio').value = bot.bio;
  $('#cont-bio').textContent = bot.bio.length;
  $('#prev-avatar').src = bot.avatar || '';
  pintarBanner(bot.banner);
  $('#inp-avatar').value = '';
  $('#inp-banner').value = '';
  $('#modal').classList.remove('escondido');
}

function pintarBanner(url) {
  const el = $('#prev-banner');
  el.style.backgroundImage = url ? `url('${url}')` : '';
  $('#btn-tirar-banner').classList.toggle('escondido', !url);
}

function fecharModal() {
  $('#modal').classList.add('escondido');
  editando = null;
}

function lerImagem(arquivo, limiteMB) {
  return new Promise((ok, falha) => {
    if (arquivo.size > limiteMB * 1024 * 1024) return falha(new Error(`A imagem pode ter no máximo ${limiteMB} MB.`));
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => falha(new Error('Não consegui ler a imagem.'));
    r.readAsDataURL(arquivo);
  });
}

$('#inp-avatar').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f || !editando) return;
  try {
    editando.avatar = await lerImagem(f, 8);
    $('#prev-avatar').src = editando.avatar;
  } catch (err) { toast(err.message, 'erro'); }
});

$('#inp-banner').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f || !editando) return;
  try {
    editando.banner = await lerImagem(f, 10);
    pintarBanner(editando.banner);
  } catch (err) { toast(err.message, 'erro'); }
});

$('#btn-tirar-banner').addEventListener('click', () => {
  if (!editando) return;
  editando.banner = null;
  pintarBanner(null);
});

$('#inp-bio').addEventListener('input', (e) => ($('#cont-bio').textContent = e.target.value.length));
$('#btn-cancelar').addEventListener('click', fecharModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') fecharModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editando) fecharModal(); });

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!editando) return;
  const { bot } = editando;
  const corpo = {};
  const nome = $('#inp-nome').value.trim();
  const bio = $('#inp-bio').value;
  if (nome !== bot.username) corpo.username = nome;
  if (bio !== bot.bio) corpo.bio = bio;
  if (editando.avatar !== undefined) corpo.avatar = editando.avatar;
  if (editando.banner !== undefined) corpo.banner = editando.banner;
  if (!Object.keys(corpo).length) return fecharModal();

  const btn = $('#btn-salvar');
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  try {
    const r = await fetch(`/api/bots/${bot.slot}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.erro || 'Erro ao salvar.');
    const i = listaBots.findIndex((b) => b.slot === bot.slot);
    if (i >= 0) listaBots[i] = d.bot;
    desenhar();
    fecharModal();
    toast('Bot atualizado!');
  } catch (err) {
    toast(err.message, 'erro');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar alterações';
  }
});

// ---------- início ----------
$('#ano').textContent = new Date().getFullYear();
(async () => {
  await carregarUsuario();
  await carregarBots();
  setInterval(carregarBots, 30000);
})();
