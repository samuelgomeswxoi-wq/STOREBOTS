const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const ICO_DISCORD = '<svg class="ico-discord" viewBox="0 0 24 24"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.4 8 10.4s2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.5 2.2-2.5 2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Z"/></svg>';
const AVATAR_PADRAO = 'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 10 10%27%3E%3Crect width=%2710%27 height=%2710%27 fill=%27%231b1e26%27/%3E%3C/svg%3E';

let eu = { user: null, admin: false };
let listaBots = [];
const selecionados = new Set();
let editando = null; // { modo: 'um'|'massa', bot?, slots?, avatar, banner }
let convitesCache = [];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dataBR = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function toast(msg, tipo = 'ok') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${tipo}`;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.add('escondido'), 5000);
}

async function api(url, opcoes = {}) {
  const r = await fetch(url, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
  return d;
}

// ================= USUÁRIO =================
async function carregarUsuario() {
  eu = await api('/api/me');
  const d = eu;

  if (d.user) {
    const m = d.membro || {};
    const cargo = m.cargo ? `<span class="cargo-tag" style="color:${esc(m.cargo.cor || '#b5bac1')}" title="${esc(m.cargo.nome)}"><i></i>${esc(m.cargo.nome)}</span>` : '';
    $('#area-usuario').innerHTML = `
      <div class="usuario-chip">
        <img src="${esc(m.avatar || d.user.avatar)}" alt="" />
        <span class="nome-chip">${esc(m.nick || d.user.nome)}</span>
        ${cargo}
        ${d.admin ? '<span class="tag-dono">DONO</span>' : ''}
      </div>
      <a class="btn btn-sec btn-peq" href="/auth/logout">Sair</a>`;
    $('#hero-acoes').innerHTML = `
      <a class="btn btn-pri" href="#painel-bots">Ver os bots</a>
      ${d.convite ? `<a class="btn btn-sec" href="${esc(d.convite)}" target="_blank" rel="noopener">Abrir servidor</a>` : ''}`;
  } else {
    $('#area-usuario').innerHTML = `<a class="btn btn-discord btn-peq" href="/auth/login">${ICO_DISCORD} Entrar</a>`;
    $('#hero-acoes').innerHTML = `<a class="btn btn-discord" href="/auth/login">${ICO_DISCORD} Entrar com Discord</a>`;
  }

  const aviso = $('#aviso');
  if (d.entrou === 'entrou' || d.entrou === 'ja_estava') {
    aviso.textContent = d.entrou === 'entrou' ? '✅ Login feito! Você foi adicionado ao nosso servidor do Discord.' : '✅ Login feito! Você já está no nosso servidor.';
    aviso.className = 'aviso';
  } else if (d.entrou === 'falhou') {
    aviso.innerHTML = d.admin
      ? `⚠️ Login feito, mas não consegui te colocar no servidor. <b>Motivo:</b> ${esc(d.motivo || 'desconhecido')} — veja a aba <b>Configuração</b>.`
      : `⚠️ Login feito, mas não conseguimos te colocar no servidor.${d.convite ? ` <a href="${esc(d.convite)}" target="_blank" rel="noopener"><b>Entre pelo convite</b></a>.` : ' Avise um administrador.'}`;
    aviso.className = 'aviso ruim';
  }
  if (new URLSearchParams(location.search).get('erro') === 'login') {
    aviso.textContent = '⚠️ Não foi possível entrar com o Discord. Tente de novo.';
    aviso.className = 'aviso ruim';
    history.replaceState(null, '', '/');
  }

  if (d.admin) {
    $('#abas').classList.remove('escondido');
    $('#barra-massa').classList.remove('escondido');
    $('#form-vitrine').classList.remove('escondido');
  }
  if (d.meusBots > 0) carregarMeusBots();
}

// ================= ABAS =================
$('#abas').addEventListener('click', (e) => {
  const b = e.target.closest('.aba');
  if (!b) return;
  $$('.aba').forEach((x) => x.classList.toggle('ativa', x === b));
  $$('.painel').forEach((p) => p.classList.toggle('escondido', p.id !== `painel-${b.dataset.aba}`));
  if (b.dataset.aba === 'keys') carregarKeys();
  if (b.dataset.aba === 'servidores') carregarServidores();
  if (b.dataset.aba === 'config') carregarDiagnostico();
  if (b.dataset.aba === 'clientes') carregarAbaClientes();
});

// ================= BOTS =================
const TEXTO_STATUS = { online: 'Online', offline: 'Offline', reconectando: 'Reconectando', conectando: 'Conectando', desativado: 'Desativado', parado: 'Parado', erro: 'Erro', 'token inválido': 'Token inválido' };

async function carregarBots() {
  try {
    const d = await api('/api/bots');
    listaBots = d.bots;
    const on = listaBots.filter((b) => b.status === 'online').length;
    $('#hero-online').textContent = on;
    if (eu.admin) {
      $('#info-admin').textContent = `${on}/${listaBots.length} online · RAM ${d.ram} MB`;
      $('#info-admin').classList.remove('escondido');
    }
    for (const s of [...selecionados]) if (!listaBots.some((b) => b.slot === s)) selecionados.delete(s);
    desenharBots();
  } catch {}
}

function desenharBots() {
  const g = $('#grade');
  if (!listaBots.length) {
    g.innerHTML = '<div class="vazio">Nenhum bot configurado ainda.</div>';
    return atualizarBarra();
  }
  g.innerHTML = listaBots
    .map((b) => {
      const st = TEXTO_STATUS[b.status] || b.status;
      const banner = b.banner ? `style="background-image:url('${esc(b.banner)}')"` : b.accentColor ? `style="background:${esc(b.accentColor)}"` : '';
      const desativado = b.status === 'desativado';
      const botoes = eu.admin
        ? `<div class="card-botoes">
            <button class="btn btn-sec btn-mini" data-editar="${b.slot}" ${b.status !== 'online' ? 'disabled' : ''}>Editar</button>
            ${b.principal || b.comandos ? '' : desativado
              ? `<button class="btn btn-sec btn-mini" data-ligar="${b.slot}">Ligar</button>`
              : `<button class="btn btn-perigo btn-mini" data-desligar="${b.slot}">Desativar</button>`}
          </div>`
        : '';
      return `
      <article class="card ${selecionados.has(b.slot) ? 'selecionado' : ''} ${desativado ? 'desativado' : ''}">
        ${eu.admin ? `<label class="card-sel"><input type="checkbox" data-sel="${b.slot}" ${selecionados.has(b.slot) ? 'checked' : ''} /></label>` : ''}
        ${eu.admin && (b.principal || b.comandos || b.oficial) ? `<span class="tag-principal">${b.oficial ? 'OFICIAL' : [b.principal && 'PRINCIPAL', b.comandos && 'COMANDOS'].filter(Boolean).join(' · ')}</span>` : ''}
        <div class="card-banner" ${banner}></div>
        <div class="card-corpo">
          <div class="card-avatar-wrap">
            <img class="card-avatar" src="${esc(b.avatar || AVATAR_PADRAO)}" alt="" onerror="this.src='${AVATAR_PADRAO}'" />
            <span class="status-dot ${esc(b.status)}" title="${esc(st)}"></span>
          </div>
          <div class="card-nome">${esc(b.username)} <span class="tag-bot">BOT</span></div>
          <div class="card-arroba">@${esc(b.username)}${eu.admin ? ` · TOKEN_${b.slot || 'OFICIAL'}` : ''}</div>
          <p class="card-bio ${b.bio ? '' : 'vazia'}">${b.bio ? esc(b.bio) : 'Sem bio ainda.'}</p>
          <div class="card-rodape">
            <div class="card-stats">
              <span><b>${esc(st)}</b></span>
              ${b.ping != null && b.ping >= 0 ? `<span><b>${b.ping}</b> ms</span>` : ''}
              ${b.status === 'online' ? `<span><b>${b.servidores}</b> serv.</span>` : ''}
            </div>
            ${botoes}
          </div>
        </div>
      </article>`;
    })
    .join('');
  atualizarBarra();
}

function atualizarBarra() {
  const n = selecionados.size;
  $('#qtd-sel').textContent = `${n} selecionado${n === 1 ? '' : 's'}`;
  $('#sel-todos').checked = n > 0 && n === listaBots.length;
  $('#btn-editar-massa').disabled = !listaBots.some((b) => selecionados.has(b.slot) && b.status === 'online');
  $('#btn-ligar-massa').disabled = !listaBots.some((b) => selecionados.has(b.slot) && b.status === 'desativado');
  $('#btn-desligar-massa').disabled = !listaBots.some((b) => selecionados.has(b.slot) && b.status !== 'desativado' && !b.principal && !b.comandos);
}

$('#grade').addEventListener('change', (e) => {
  const s = e.target.dataset.sel;
  if (!s) return;
  e.target.checked ? selecionados.add(Number(s)) : selecionados.delete(Number(s));
  e.target.closest('.card').classList.toggle('selecionado', e.target.checked);
  atualizarBarra();
});

$('#sel-todos').addEventListener('change', (e) => {
  selecionados.clear();
  if (e.target.checked) listaBots.forEach((b) => selecionados.add(b.slot));
  desenharBots();
});

$('#grade').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-editar]');
  const on = e.target.closest('[data-ligar]');
  const off = e.target.closest('[data-desligar]');
  if (ed) {
    const bot = listaBots.find((b) => b.slot === Number(ed.dataset.editar));
    if (bot) abrirModal({ modo: 'um', bot });
  } else if (on) mudarAtivo([Number(on.dataset.ligar)], true, on);
  else if (off) {
    const bot = listaBots.find((b) => b.slot === Number(off.dataset.desligar));
    if (confirm(`Desativar ${bot?.username}? Ele fica offline até você ligar de novo.`)) mudarAtivo([bot.slot], false, off);
  }
});

async function mudarAtivo(slots, ativo, botao) {
  if (botao) botao.disabled = true;
  try {
    const r = await api(slots.length === 1 ? `/api/bots/${slots[0]}/ativo` : '/api/bots/massa/ativo', { method: 'POST', body: { ativo, slots } });
    toast(r.erros?.length ? r.erros.join(' ') : ativo ? 'Ligando… pode levar alguns segundos.' : 'Bot desativado.', r.erros?.length ? 'erro' : 'ok');
  } catch (err) {
    toast(err.message, 'erro');
  }
  await carregarBots();
  if (ativo) setTimeout(carregarBots, 6000);
}

$('#btn-ligar-massa').addEventListener('click', (e) => {
  const slots = listaBots.filter((b) => selecionados.has(b.slot) && b.status === 'desativado').map((b) => b.slot);
  mudarAtivo(slots, true, e.target);
});
$('#btn-desligar-massa').addEventListener('click', (e) => {
  const slots = listaBots.filter((b) => selecionados.has(b.slot) && b.status !== 'desativado' && !b.principal && !b.comandos).map((b) => b.slot);
  if (confirm(`Desativar ${slots.length} bot(s)?`)) mudarAtivo(slots, false, e.target);
});
$('#btn-editar-massa').addEventListener('click', () => {
  const slots = listaBots.filter((b) => selecionados.has(b.slot) && b.status === 'online').map((b) => b.slot);
  abrirModal({ modo: 'massa', slots });
});

// ================= MODAL DE EDIÇÃO =================
function abrirModal(o) {
  editando = { ...o, avatar: undefined, banner: undefined };
  const massa = o.modo === 'massa';
  const cli = o.modo === 'cliente';
  const pode = cli ? o.perms : { avatar: true, banner: true, bio: true };
  $('#linha-nome').classList.toggle('escondido', cli);
  $('#linha-bio').classList.toggle('escondido', !pode.bio);
  $('.prev-avatar-wrap').style.pointerEvents = pode.avatar ? '' : 'none';
  $('.prev-avatar-hover').classList.toggle('escondido', !pode.avatar);
  $('.troca-banner').classList.toggle('escondido', !pode.banner);
  editando.pode = pode;
  $('#inp-avatar').value = '';
  $('#inp-banner').value = '';
  $('#titulo-massa').classList.toggle('escondido', !massa);
  $('#linha-mudar-bio').classList.toggle('escondido', !massa);

  if (massa) {
    $('#titulo-massa').innerHTML = `Editando <b>${o.slots.length} bots</b> de uma vez. Só o que você mudar será alterado.`;
    $('#inp-nome').value = '';
    $('#inp-nome').placeholder = 'Deixe vazio pra não mudar';
    $('#dica-nome').innerHTML = 'Use <b>{n}</b> pro número do bot. Ex: <b>BOTS STORE {n}</b> vira BOTS STORE 1, BOTS STORE 2…';
    $('#inp-bio').value = '';
    $('#chk-bio').checked = false;
    $('#dica-bio').textContent = '· marque a caixa abaixo pra aplicar';
    $('#prev-avatar').src = AVATAR_PADRAO;
    pintarBanner(null);
  } else {
    const b = o.bot;
    $('#inp-nome').value = b.username;
    $('#inp-nome').placeholder = '';
    $('#dica-nome').textContent = 'No Discord, o nome do bot e o @ são a mesma coisa. Dá pra trocar no máximo 2 vezes por hora.';
    $('#inp-bio').value = b.bio;
    $('#dica-bio').textContent = '';
    $('#prev-avatar').src = b.avatar || AVATAR_PADRAO;
    pintarBanner(b.banner);
  }
  $('#cont-bio').textContent = $('#inp-bio').value.length;
  $('#modal').classList.remove('escondido');
}

function pintarBanner(url) {
  $('#prev-banner').style.backgroundImage = url ? `url('${url}')` : '';
  const pode = editando?.pode ? editando.pode.banner : true;
  $('#btn-tirar-banner').classList.toggle('escondido', !pode || (!url && !(editando?.modo === 'massa')));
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
    editando.banner = await lerImagem(f, 8);
    pintarBanner(editando.banner);
  } catch (err) { toast(err.message, 'erro'); }
});
$('#btn-tirar-banner').addEventListener('click', () => {
  if (!editando) return;
  editando.banner = null;
  pintarBanner(null);
  if (editando.modo === 'massa') toast('O banner de todos será removido ao salvar.');
});
$('#inp-bio').addEventListener('input', (e) => {
  $('#cont-bio').textContent = e.target.value.length;
  if (editando?.modo === 'massa') $('#chk-bio').checked = true;
});
$('#btn-cancelar').addEventListener('click', fecharModal);
$('#modal').addEventListener('click', (e) => e.target.id === 'modal' && fecharModal());
document.addEventListener('keydown', (e) => e.key === 'Escape' && editando && fecharModal());

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!editando) return;
  const corpo = {};
  const nome = $('#inp-nome').value.trim();
  const bio = $('#inp-bio').value;

  if (editando.modo === 'cliente') {
    if (editando.pode.bio && bio !== editando.bot.bio) corpo.bio = bio;
  } else if (editando.modo === 'um') {
    if (nome && nome !== editando.bot.username) corpo.username = nome;
    if (bio !== editando.bot.bio) corpo.bio = bio;
  } else {
    if (nome) corpo.username = nome;
    if ($('#chk-bio').checked) corpo.bio = bio;
    corpo.slots = editando.slots;
  }
  if (editando.avatar !== undefined) corpo.avatar = editando.avatar;
  if (editando.banner !== undefined) corpo.banner = editando.banner;
  const mudancas = Object.keys(corpo).filter((k) => k !== 'slots');
  if (!mudancas.length) return fecharModal();

  const btn = $('#btn-salvar');
  btn.disabled = true;
  btn.textContent = editando.modo === 'massa' ? `Salvando ${editando.slots.length} bots…` : 'Salvando…';
  try {
    if (editando.modo === 'cliente') {
      await api(`/api/meus-bots/${editando.bot.slot}`, { method: 'PATCH', body: corpo });
      toast('Bot atualizado!');
      fecharModal();
      carregarMeusBots();
      carregarBots();
      return;
    }
    if (editando.modo === 'um') {
      const d = await api(`/api/bots/${editando.bot.slot}`, { method: 'PATCH', body: corpo });
      const i = listaBots.findIndex((b) => b.slot === d.bot.slot);
      if (i >= 0) listaBots[i] = d.bot;
      toast('Bot atualizado!');
    } else {
      const d = await api('/api/bots/massa', { method: 'POST', body: corpo });
      const falhas = d.resultados.filter((r) => !r.ok);
      if (!falhas.length) toast(`${d.resultados.length} bots atualizados!`);
      else toast(`${d.resultados.length - falhas.length} ok, ${falhas.length} com erro: ${falhas.map((f) => `Bot ${f.slot}: ${f.erro}`).join(' | ')}`, 'erro');
    }
    fecharModal();
    await carregarBots();
  } catch (err) {
    toast(err.message, 'erro');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar alterações';
  }
});

// ================= KEYS =================
async function carregarKeys() {
  try {
    const { keys } = await api('/api/admin/keys');
    const tab = $('#tab-keys');
    if (!keys.length) return (tab.innerHTML = '<tr><td class="vazio-td">Nenhuma key criada ainda.</td></tr>');
    tab.innerHTML =
      '<tr><th>Key</th><th>Duração</th><th>Usos</th><th>Status</th><th>Criada</th><th></th></tr>' +
      keys
        .map((k) => {
          const esgotada = k.usos.length >= k.maxUsos;
          const st = k.revogada ? '<span class="badge vermelho">Revogada</span>' : esgotada ? '<span class="badge cinza">Usada</span>' : '<span class="badge verde">Disponível</span>';
          const onde = k.usos.length ? `<div class="sub">${k.usos.map((u) => esc(u.nome)).join(', ')}</div>` : '';
          return `<tr>
            <td><span class="codigo">${esc(k.codigo)}</span>${k.nota ? `<div class="sub">${esc(k.nota)}</div>` : ''}</td>
            <td>${k.dias ? `${k.dias} dia${k.dias > 1 ? 's' : ''}` : 'Permanente'}</td>
            <td>${k.usos.length}/${k.maxUsos}${onde}</td>
            <td>${st}</td>
            <td class="sub">${dataBR(k.criadaEm)}</td>
            <td><div class="acoes">
              <button class="btn btn-sec btn-mini" data-copiar="${esc(k.codigo)}">Copiar</button>
              <button class="btn btn-sec btn-mini" data-revogar="${esc(k.codigo)}">${k.revogada ? 'Reativar' : 'Revogar'}</button>
              <button class="btn btn-perigo btn-mini" data-excluir="${esc(k.codigo)}">Excluir</button>
            </div></td></tr>`;
        })
        .join('');
  } catch (err) { toast(err.message, 'erro'); }
}

$('#form-key').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { criadas } = await api('/api/admin/keys', {
      method: 'POST',
      body: { dias: $('#key-dias').value, usos: $('#key-usos').value, quantidade: $('#key-qtd').value, nota: $('#key-nota').value },
    });
    const txt = criadas.map((k) => k.codigo).join('\n');
    navigator.clipboard?.writeText(txt).catch(() => {});
    toast(`${criadas.length} key(s) criada(s) e copiada(s)!`);
    $('#key-nota').value = '';
    carregarKeys();
  } catch (err) { toast(err.message, 'erro'); }
});

$('#tab-keys').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copiar]');
  const r = e.target.closest('[data-revogar]');
  const x = e.target.closest('[data-excluir]');
  try {
    if (c) { await navigator.clipboard.writeText(c.dataset.copiar); toast('Key copiada!'); }
    if (r) { await api(`/api/admin/keys/${encodeURIComponent(r.dataset.revogar)}/revogar`, { method: 'POST' }); carregarKeys(); }
    if (x && confirm('Excluir essa key? Servidores que já ativaram continuam com a licença.')) {
      await api(`/api/admin/keys/${encodeURIComponent(x.dataset.excluir)}`, { method: 'DELETE' });
      carregarKeys();
    }
  } catch (err) { toast(err.message, 'erro'); }
});

// ================= SERVIDORES =================
async function carregarServidores() {
  try {
    const { servidores, tempoAtivar } = await api('/api/admin/servidores');
    $('#tempo-ativar').textContent = tempoAtivar;
    const tab = $('#tab-servidores');
    if (!servidores.length) return (tab.innerHTML = '<tr><td class="vazio-td">Os bots ainda não estão em nenhum servidor.</td></tr>');
    const badge = {
      oficial: '<span class="badge roxo">Oficial</span>',
      licenciado: '<span class="badge verde">Licenciado</span>',
      aguardando: '<span class="badge amarelo">Aguardando key</span>',
      sem_licenca: '<span class="badge vermelho">Sem licença</span>',
    };
    tab.innerHTML =
      '<tr><th>Servidor</th><th>Bots</th><th>Status</th><th>Expira</th><th></th></tr>' +
      servidores
        .map((s) => {
          const ico = s.icone ? `<img class="serv-ico" src="${esc(s.icone)}" alt="" />` : `<div class="serv-ico">${esc((s.nome || '?').slice(0, 2).toUpperCase())}</div>`;
          let expira = '—';
          if (s.status === 'licenciado') expira = s.expiraEm ? dataBR(s.expiraEm) : 'Nunca';
          if (s.status === 'aguardando') expira = `Saem às ${new Date(s.saiEm).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}`;
          const acoes =
            s.status === 'oficial'
              ? ''
              : `<div class="acoes">
                  ${s.status === 'licenciado' ? `<button class="btn btn-sec btn-mini" data-remover="${s.id}">Tirar licença</button>` : `<button class="btn btn-sec btn-mini" data-liberar="${s.id}">Liberar</button>`}
                  ${s.bots.length ? `<button class="btn btn-perigo btn-mini" data-sair="${s.id}">Tirar bots</button>` : ''}
                </div>`;
          return `<tr>
            <td><div class="serv">${ico}<div>${esc(s.nome)}<div class="sub">${s.id}${s.membros ? ` · ${s.membros} membros` : ''}${s.key ? ` · ${esc(s.key)}` : ''}</div></div></div></td>
            <td>${s.bots.length}</td>
            <td>${badge[s.status]}</td>
            <td class="sub">${expira}</td>
            <td>${acoes}</td></tr>`;
        })
        .join('');
  } catch (err) { toast(err.message, 'erro'); }
}

$('#tab-servidores').addEventListener('click', async (e) => {
  const lib = e.target.closest('[data-liberar]');
  const rem = e.target.closest('[data-remover]');
  const sair = e.target.closest('[data-sair]');
  try {
    if (lib) {
      const dias = prompt('Liberar por quantos dias? (0 = permanente)', '30');
      if (dias === null) return;
      await api(`/api/admin/servidores/${lib.dataset.liberar}/liberar`, { method: 'POST', body: { dias } });
      toast('Servidor liberado!');
    }
    if (rem && confirm('Tirar a licença? Os bots vão sair desse servidor.')) {
      await api(`/api/admin/servidores/${rem.dataset.remover}/licenca`, { method: 'DELETE', body: { sair: true } });
      toast('Licença removida.');
    }
    if (sair && confirm('Tirar todos os bots desse servidor agora?')) {
      await api(`/api/admin/servidores/${sair.dataset.sair}/sair`, { method: 'POST' });
      toast('Bots saindo do servidor.');
    }
    setTimeout(carregarServidores, 800);
  } catch (err) { toast(err.message, 'erro'); }
});

$('#form-liberar').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api(`/api/admin/servidores/${$('#lib-id').value.trim()}/liberar`, { method: 'POST', body: { dias: $('#lib-dias').value } });
    toast('Servidor liberado!');
    $('#lib-id').value = '';
    carregarServidores();
  } catch (err) { toast(err.message, 'erro'); }
});

// ================= CONFIGURAÇÃO =================
async function carregarDiagnostico() {
  try {
    const d = await api('/api/admin/diagnostico');
    $('#redirect-url').textContent = d.redirect;
    $('#lista-checks').innerHTML = d.checks
      .map((c) => `<li class="${c.ok ? 'ok' : 'ruim'}"><span class="ico">${c.ok ? '✓' : '!'}</span><div><b>${esc(c.titulo)}</b><span class="det">${esc(c.detalhe)}</span></div></li>`)
      .join('');
    convitesCache = d.convites;
    $('#lista-convites').innerHTML = d.convites
      .map((c) => {
        let acao;
        if (c.noServidor) acao = '<span class="badge verde">No servidor</span>';
        else if (c.link) acao = `<a class="btn btn-pri btn-mini" href="${esc(c.link)}" target="_blank" rel="noopener">Adicionar</a>`;
        else acao = '<span class="badge cinza">Sem ID</span>';
        return `<div class="convite"><img src="${esc(c.avatar || AVATAR_PADRAO)}" alt="" onerror="this.src='${AVATAR_PADRAO}'" />
          <div class="nome">${esc(c.username)}<small>TOKEN_${c.slot || 'OFICIAL'}${c.principal ? ' · principal' : ''}</small></div>${acao}</div>`;
      })
      .join('');
    const faltam = d.convites.filter((c) => !c.noServidor && c.link).length;
    $('#btn-abrir-todos').disabled = !faltam;
    $('#btn-abrir-todos').textContent = faltam ? `Abrir os ${faltam} que faltam` : 'Todos já estão no servidor';
  } catch (err) { toast(err.message, 'erro'); }
}

$('#btn-recheck').addEventListener('click', carregarDiagnostico);
$('#btn-abrir-todos').addEventListener('click', () => {
  convitesCache.filter((c) => !c.noServidor && c.link).forEach((c) => window.open(c.link, '_blank'));
});

// ================= util pessoas =================
function pessoaHTML(p, id) {
  p = p || {};
  const cargo = p.cargo ? `<span class="cargo-tag" style="color:${esc(p.cargo.cor || '#b5bac1')}"><i></i>${esc(p.cargo.nome)}</span>` : '';
  return `<div class="pessoa"><img src="${esc(p.avatar || AVATAR_PADRAO)}" alt="" onerror="this.src='${AVATAR_PADRAO}'" />
    <div style="min-width:0"><div class="n">${esc(p.nick || id)}</div><div class="u">${p.username ? '@' + esc(p.username) + ' · ' : ''}${esc(id)}</div></div>${cargo}</div>`;
}

function tempoRestante(ms) {
  if (ms <= 0) return 'Expirado';
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4), s = Math.floor((ms % 6e4) / 1e3);
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

let deltaRelogio = 0; // diferença entre o relógio do servidor e o do navegador
setInterval(() => {
  const agora = Date.now() + deltaRelogio;
  $$('[data-expira]').forEach((el) => {
    const fim = Number(el.dataset.expira), ini = Number(el.dataset.inicio);
    const resta = fim - agora;
    const t = el.querySelector('.grande');
    if (t) { t.textContent = tempoRestante(resta); t.classList.toggle('fim', resta <= 0); }
    const bar = el.querySelector('.barra');
    if (bar) {
      const pct = Math.max(0, Math.min(100, (resta / Math.max(1, fim - ini)) * 100));
      bar.firstElementChild.style.width = pct + '%';
      bar.classList.toggle('alerta', resta < 864e5 * 2);
    }
  });
}, 1000);

const STATUS_PEDIDO = { pendente: '<span class="badge amarelo">Pendente</span>', feito: '<span class="badge verde">Feito</span>', recusado: '<span class="badge vermelho">Recusado</span>' };

// ================= MEUS BOTS (cliente) =================
let meusBots = [];
async function carregarMeusBots() {
  try {
    const d = await api('/api/meus-bots');
    deltaRelogio = d.agora - Date.now();
    meusBots = d.bots;
    $('#meus-bots').classList.toggle('escondido', !meusBots.length);
    $('#lista-meus').innerHTML = meusBots.map((c) => {
      const b = c.bot || { username: 'Bot', avatar: null, banner: null };
      const pode = c.perms || {};
      const podeEditar = (pode.avatar || pode.banner || pode.bio) && c.expiraEm > Date.now() + deltaRelogio;
      const lista = (c.pedidos || []).map((p) => `
        <div class="pedido"><div class="ptopo"><span class="sub">${dataBR(p.em)}</span>${STATUS_PEDIDO[p.status] || ''}</div>
        <div class="txt">${esc(p.texto)}</div>${p.resposta ? `<div class="resp"><b>Resposta:</b> ${esc(p.resposta)}</div>` : ''}</div>`).join('');
      return `<article class="meu">
        <div class="meu-banner" ${b.banner ? `style="background-image:url('${esc(b.banner)}')"` : ''}></div>
        <div class="meu-corpo">
          <div class="meu-topo"><img src="${esc(b.avatar || AVATAR_PADRAO)}" alt="" onerror="this.src='${AVATAR_PADRAO}'" />
            <div class="nome">${esc(b.username)} <span class="tag-bot">BOT</span></div>
            <div class="acoes">${podeEditar ? `<button class="btn btn-sec btn-peq" data-meu-editar="${c.slot}">Editar ${[pode.avatar && 'foto', pode.banner && 'banner', pode.bio && 'bio'].filter(Boolean).join(', ')}</button>` : ''}</div>
          </div>
          <div data-expira="${c.expiraEm}" data-inicio="${c.inicio}">
            <div class="timer"><span class="grande">--</span><span class="sub">restantes · vence ${dataBR(c.expiraEm)}</span></div>
            <div class="barra"><div></div></div>
          </div>
          <form class="pedido-form" data-pedido="${c.slot}">
            <textarea maxlength="1000" placeholder="O que você quer no bot? Ex: sistema de tickets, verificação, boas-vindas…" required></textarea>
            <button class="btn btn-pri" type="submit">Enviar pedido</button>
          </form>
          <div class="pedidos">${lista || '<p class="dica" style="margin:0">Nenhum pedido ainda.</p>'}</div>
        </div></article>`;
    }).join('');
  } catch {}
}

$('#lista-meus').addEventListener('click', (e) => {
  const b = e.target.closest('[data-meu-editar]');
  if (!b) return;
  const c = meusBots.find((x) => x.slot === Number(b.dataset.meuEditar));
  if (c) abrirModal({ modo: 'cliente', bot: c.bot, perms: c.perms });
});
$('#lista-meus').addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-pedido]');
  if (!f) return;
  e.preventDefault();
  const ta = f.querySelector('textarea');
  const btn = f.querySelector('button');
  btn.disabled = true;
  try {
    await api(`/api/meus-bots/${f.dataset.pedido}/pedidos`, { method: 'POST', body: { texto: ta.value } });
    toast('Pedido enviado! O dono foi avisado.');
    carregarMeusBots();
  } catch (err) { toast(err.message, 'erro'); }
  btn.disabled = false;
});

// ================= ABA CLIENTES (dono) =================
async function carregarAbaClientes() {
  carregarComprovantes();
  carregarClientes();
  $('#cl-bot').innerHTML = listaBots.filter((b) => !b.oficial).map((b) => `<option value="${b.slot}">${esc(b.username)} (TOKEN_${b.slot})</option>`).join('');
}

const STATUS_COMP = {
  aguardando: '<span class="badge amarelo">Aguardando</span>',
  pendente: '<span class="badge cinza">⏳ Pendente</span>',
  aprovado: '<span class="badge verde">✅ Aprovado</span>',
  cancelado: '<span class="badge vermelho">❌ Cancelado</span>',
};

async function carregarComprovantes() {
  try {
    const { comprovantes } = await api('/api/admin/comprovantes');
    const el = $('#lista-comprovantes');
    if (!comprovantes.length) return (el.innerHTML = '<div class="vazio">Nenhum comprovante ainda.</div>');
    el.innerHTML = comprovantes.map((c) => {
      const aberto = ['aguardando', 'pendente'].includes(c.status);
      return `<div class="comp">
        <a class="comp-img" ${c.imagem ? `href="${esc(c.imagem)}" target="_blank" style="background-image:url('${esc(c.imagem)}')"` : ''}>${c.imagem ? '' : aberto ? 'Sem prévia' : ''}</a>
        <div class="comp-corpo">
          <div class="linha"><span class="codigo">#${esc(c.id)}</span>${STATUS_COMP[c.status] || ''}</div>
          ${pessoaHTML(c.perfil, c.userId)}
          <div class="obs">${dataBR(c.em)}${c.obs ? ` · ${esc(c.obs)}` : ''}${c.link ? ` · <a href="${esc(c.link)}" target="_blank" style="text-decoration:underline">ver no Discord</a>` : ''}</div>
          ${aberto ? `<div class="acoes">
            <button class="btn btn-pri btn-mini" data-comp="${c.id}" data-acao="ok">✅ Aprovar</button>
            ${c.status !== 'pendente' ? `<button class="btn btn-sec btn-mini" data-comp="${c.id}" data-acao="pend">⏳ Pendente</button>` : ''}
            <button class="btn btn-perigo btn-mini" data-comp="${c.id}" data-acao="nao">❌ Cancelar</button></div>` : ''}
        </div></div>`;
    }).join('');
  } catch (err) { toast(err.message, 'erro'); }
}
$('#btn-rec-comp').addEventListener('click', carregarComprovantes);
$('#lista-comprovantes').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-comp]');
  if (!b) return;
  const nomes = { ok: 'aprovar', pend: 'deixar pendente (o cliente recebe a mensagem de aguardar até 3h)', nao: 'cancelar' };
  if (!confirm(`Quer ${nomes[b.dataset.acao]} o comprovante #${b.dataset.comp}?`)) return;
  b.disabled = true;
  try {
    const r = await api(`/api/admin/comprovantes/${b.dataset.comp}`, { method: 'POST', body: { acao: b.dataset.acao } });
    toast(`Comprovante ${r.status}.`);
  } catch (err) { toast(err.message, 'erro'); }
  carregarComprovantes();
});

let clientesCache = [];
async function carregarClientes() {
  try {
    const d = await api('/api/admin/clientes');
    deltaRelogio = d.agora - Date.now();
    clientesCache = d.clientes;
    const el = $('#lista-clientes');
    if (!d.clientes.length) return (el.innerHTML = '<div class="vazio">Nenhum bot com cliente ainda.</div>');
    el.innerHTML = d.clientes.map((c) => {
      const b = c.bot || { username: `Bot ${c.slot}`, avatar: null };
      const perms = ['avatar', 'banner', 'bio'].filter((k) => c.perms?.[k]).map((k) => ({ avatar: 'Foto', banner: 'Banner', bio: 'Bio' }[k]));
      const pend = (c.pedidos || []).filter((p) => p.status === 'pendente').length;
      const pedidos = (c.pedidos || []).map((p) => `
        <div class="pedido"><div class="ptopo"><span class="sub">${dataBR(p.em)}</span>${STATUS_PEDIDO[p.status] || ''}</div>
          <div class="txt">${esc(p.texto)}</div>${p.resposta ? `<div class="resp"><b>Resposta:</b> ${esc(p.resposta)}</div>` : ''}
          ${p.status === 'pendente' ? `<div class="acoes"><input placeholder="Resposta (opcional)" data-resp="${c.slot}:${p.id}" />
            <button class="btn btn-pri btn-mini" data-ped="${c.slot}:${p.id}" data-st="feito">✅ Feito</button>
            <button class="btn btn-perigo btn-mini" data-ped="${c.slot}:${p.id}" data-st="recusado">Recusar</button></div>` : ''}
        </div>`).join('');
      return `<div class="cliente">
        <div class="cliente-topo">
          <div class="bot"><img src="${esc(b.avatar || AVATAR_PADRAO)}" alt="" onerror="this.src='${AVATAR_PADRAO}'" />${esc(b.username)}</div>
          <span class="seta">→</span>${pessoaHTML(c.perfil, c.userId)}
          <div class="acoes"><button class="btn btn-sec btn-mini" data-cl-editar="${c.slot}">Editar</button><button class="btn btn-perigo btn-mini" data-cl-tirar="${c.slot}">Tirar</button></div>
        </div>
        <div data-expira="${c.expiraEm}" data-inicio="${c.inicio}">
          <div class="timer"><span class="grande" style="font-size:22px">--</span><span class="sub">vence ${dataBR(c.expiraEm)}</span></div>
          <div class="barra"><div></div></div>
        </div>
        <div class="meta">Pode mudar: <b>${perms.join(', ') || 'nada'}</b>${pend ? ` · <span class="badge amarelo">${pend} pedido(s) esperando</span>` : ''}</div>
        <div class="pedidos">${pedidos}</div>
      </div>`;
    }).join('');
  } catch (err) { toast(err.message, 'erro'); }
}

$('#form-cliente').addEventListener('submit', async (e) => {
  e.preventDefault();
  const slot = $('#cl-bot').value;
  try {
    await api(`/api/admin/clientes/${slot}`, {
      method: 'PUT',
      body: {
        usuario: $('#cl-user').value,
        dias: $('#cl-dias').value,
        somar: $('#cl-somar').checked,
        perms: { avatar: $('#cl-avatar').checked, banner: $('#cl-banner').checked, bio: $('#cl-bio').checked },
      },
    });
    toast('Cliente salvo! Ele recebeu uma DM.');
    $('#cl-user').value = '';
    $('#cl-somar').checked = false;
    carregarClientes();
  } catch (err) { toast(err.message, 'erro'); }
});

$('#lista-clientes').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-cl-editar]');
  const tr = e.target.closest('[data-cl-tirar]');
  const pd = e.target.closest('[data-ped]');
  if (ed) {
    const c = clientesCache.find((x) => x.slot === Number(ed.dataset.clEditar));
    $('#cl-bot').value = c.slot;
    $('#cl-user').value = c.userId;
    $('#cl-dias').value = 0;
    $('#cl-somar').checked = true;
    $('#cl-avatar').checked = !!c.perms?.avatar;
    $('#cl-banner').checked = !!c.perms?.banner;
    $('#cl-bio').checked = !!c.perms?.bio;
    $('#form-cliente').scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Ajuste e clique em Salvar. Com "Somar dias", os dias são somados ao tempo atual.');
  }
  if (tr && confirm('Tirar o cliente desse bot? Ele perde o acesso ao painel.')) {
    try { await api(`/api/admin/clientes/${tr.dataset.clTirar}`, { method: 'DELETE' }); carregarClientes(); } catch (err) { toast(err.message, 'erro'); }
  }
  if (pd) {
    const [slot, id] = pd.dataset.ped.split(':');
    const resposta = $(`[data-resp="${slot}:${id}"]`)?.value || '';
    try {
      await api(`/api/admin/pedidos/${slot}/${id}`, { method: 'PATCH', body: { status: pd.dataset.st, resposta } });
      toast('Pedido respondido. O cliente recebeu uma DM.');
      carregarClientes();
    } catch (err) { toast(err.message, 'erro'); }
  }
});

// ================= VITRINE =================
async function carregarVitrine() {
  try {
    const { servidores } = await api('/api/servidores');
    const el = $('#grade-vitrine');
    const ok = servidores.filter((s) => !s.erro || eu.admin);
    if (!ok.length) return (el.innerHTML = '<div class="vazio">Nenhum servidor na vitrine ainda.</div>');
    el.innerHTML = ok.map((s) => {
      if (s.erro) return `<div class="srv"><div class="srv-corpo" style="padding-top:18px"><b>${esc(s.id)}</b><p class="dica">${esc(s.erro)}</p>
        <button class="btn btn-perigo btn-mini" data-vt-tirar="${s.id}">Tirar</button></div></div>`;
      const ico = s.icone ? `<img class="srv-icone" src="${esc(s.icone)}" alt="" />` : `<div class="srv-icone">${esc(s.nome.slice(0, 2).toUpperCase())}</div>`;
      return `<article class="srv">
        <div class="srv-banner" ${s.banner ? `style="background-image:url('${esc(s.banner)}')"` : ''}></div>
        <div class="srv-corpo">${ico}
          <div class="srv-nome">${esc(s.nome)}</div>
          <div class="srv-desc">${s.descricao ? esc(s.descricao) : '<span class="sub">Servidor com bots da BOTS STORE.</span>'}</div>
          <div class="srv-stats"><span><b>${s.membros ?? '—'}</b> membros</span>${s.online != null ? `<span class="on"><b>${s.online}</b> online</span>` : ''}<span><b>${s.bots}</b> bots</span></div>
          <div class="srv-acoes">
            ${s.convite ? `<a class="btn btn-pri btn-peq" href="${esc(s.convite)}" target="_blank" rel="noopener">Entrar no servidor</a>` : '<span class="badge cinza">Sem convite</span>'}
            ${eu.admin ? `<button class="btn btn-sec btn-peq" data-vt-tirar="${s.id}" style="flex:0">Tirar</button>` : ''}
          </div>
        </div></article>`;
    }).join('');
  } catch {}
}
$('#form-vitrine').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/vitrine', { method: 'POST', body: { id: $('#vt-id').value } });
    $('#vt-id').value = '';
    toast('Servidor adicionado!');
    carregarVitrine();
  } catch (err) { toast(err.message, 'erro'); }
});
$('#grade-vitrine').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vt-tirar]');
  if (!b || !confirm('Tirar esse servidor da vitrine?')) return;
  try { await api(`/api/admin/vitrine/${b.dataset.vtTirar}`, { method: 'DELETE' }); carregarVitrine(); } catch (err) { toast(err.message, 'erro'); }
});

// ================= INÍCIO =================
$('#ano').textContent = new Date().getFullYear();
(async () => {
  try { await carregarUsuario(); } catch {}
  await carregarBots();
  carregarVitrine();
  setInterval(carregarBots, 30000);
})();
