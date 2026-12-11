const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const ICO_DISCORD = '<svg class="ico-discord" viewBox="0 0 24 24"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.4 8 10.4s2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.5 2.2-2.5 2.2 1.1 2.2 2.5-1 2.4-2.2 2.4Z"/></svg>';
const AVATAR_PADRAO = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="%231b1e26"/></svg>';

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
    $('#area-usuario').innerHTML = `
      <div class="usuario-chip">
        <img src="${esc(d.user.avatar)}" alt="" />
        <span class="nome-chip">${esc(d.user.nome)}</span>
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
  }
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
  $('#btn-tirar-banner').classList.toggle('escondido', !url && !(editando?.modo === 'massa'));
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

  if (editando.modo === 'um') {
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

// ================= INÍCIO =================
$('#ano').textContent = new Date().getFullYear();
(async () => {
  try { await carregarUsuario(); } catch {}
  await carregarBots();
  setInterval(carregarBots, 30000);
})();
