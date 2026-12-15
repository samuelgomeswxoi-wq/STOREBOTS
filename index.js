// BOTS STORE — site + bots do Discord no mesmo serviço do Render.
// Variáveis de ambiente: veja o README.md

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieSession = require('cookie-session');
const cfg = require('./config');
const store = require('./store');
const B = require('./bots');
const S = require('./site');
const IA = require('./ia');

if (!cfg.SESSION_SECRET_DEFINIDO) console.warn('SESSION_SECRET não definido: todo mundo será deslogado a cada reinício.');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '30mb' }));
app.use(
  cookieSession({
    name: 'bs_sessao',
    secret: cfg.SESSION_SECRET,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: cfg.PUBLIC_URL.startsWith('https'),
    httpOnly: true,
  })
);
app.use(express.static(path.join(__dirname, 'public')));

const ehAdmin = (u) => !!u && (cfg.ADMIN_IDS.includes(u.id) || cfg.ADMIN_USERNAMES.includes(String(u.username).toLowerCase()));
const admin = (req, res, next) => (ehAdmin(req.session.user) ? next() : res.status(403).json({ erro: 'Só o dono pode fazer isso.' }));
const ehImagem = (s) => typeof s === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(s);
const rota = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ erro: e.message }));

app.get('/health', (_req, res) => res.send('ok'));

// ================= LOGIN COM DISCORD =================
app.get('/auth/login', (req, res) => {
  if (!cfg.CLIENT_ID || !cfg.CLIENT_SECRET) return res.status(500).send('CLIENT_ID / CLIENT_SECRET não configurados no Render.');
  const state = crypto.randomBytes(16).toString('hex');
  req.session.state = state;
  const params = new URLSearchParams({
    client_id: cfg.CLIENT_ID,
    response_type: 'code',
    redirect_uri: cfg.REDIRECT_URI,
    scope: 'identify guilds.join',
    state,
    prompt: 'none',
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

const MOTIVOS = {
  50013: 'O bot principal não tem a permissão "Criar convite" no servidor.',
  10004: 'O bot principal não está no servidor (ou o GUILD_ID está errado).',
  30001: 'Você já está no limite de servidores do Discord. Saia de algum e tente de novo.',
  40007: 'Você está banido do servidor.',
  50025: 'O login não deu permissão pra entrar em servidores. Saia e entre de novo.',
  50001: 'O bot principal não tem acesso ao servidor.',
};

app.get('/auth/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state || state !== req.session.state) return res.redirect('/?erro=login');
  req.session.state = null;

  try {
    const tokenRes = await fetch(`${cfg.API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.CLIENT_ID,
        client_secret: cfg.CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: cfg.REDIRECT_URI,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(`token: ${JSON.stringify(tokenData)}`);

    const userRes = await fetch(`${cfg.API}/users/@me`, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
    const user = await userRes.json();
    if (!userRes.ok) throw new Error(`user: ${JSON.stringify(user)}`);

    // puxa pro servidor
    let entrou = 'nao_configurado';
    let motivo = null;
    const p = B.principal();
    if (!cfg.GUILD_ID) motivo = 'GUILD_ID não configurado.';
    else if (!B.online(p)) motivo = 'O bot principal está offline.';
    else if (p.id !== cfg.CLIENT_ID) motivo = 'O CLIENT_ID não é da mesma aplicação de nenhum bot. Use o ID do aplicativo do BOT1.';
    else {
      const membroId = B.cargoMembro(p.client.guilds.cache.get(cfg.GUILD_ID));
      const r = await fetch(`${cfg.API}/guilds/${cfg.GUILD_ID}/members/${user.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bot ${p.client.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: tokenData.access_token, ...(membroId ? { roles: [membroId] } : {}) }),
      });
      if (r.status === 201) entrou = 'entrou';
      else if (r.status === 204) {
        entrou = 'ja_estava';
        // já estava no servidor: dá o cargo MEMBRO (verificação pelo site)
        if (membroId) {
          await fetch(`${cfg.API}/guilds/${cfg.GUILD_ID}/members/${user.id}/roles/${membroId}`, {
            method: 'PUT',
            headers: { Authorization: `Bot ${p.client.token}`, 'X-Audit-Log-Reason': 'Verificado pelo site' },
          }).catch(() => {});
        }
      }
      else {
        entrou = 'falhou';
        const corpo = await r.json().catch(() => ({}));
        motivo = MOTIVOS[corpo.code] || `Erro do Discord ${r.status}: ${corpo.message || 'desconhecido'}`;
        console.error(`[login] não coloquei ${user.username} no servidor: ${r.status} ${JSON.stringify(corpo)}`);
      }
    }
    if (entrou === 'nao_configurado') {
      entrou = 'falhou';
      console.error(`[login] ${motivo}`);
    }

    req.session.user = {
      id: user.id,
      username: user.username,
      nome: user.global_name || user.username,
      avatar: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
        : `https://cdn.discordapp.com/embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`,
    };
    req.session.entrou = entrou;
    req.session.motivo = motivo;
    res.redirect('/');
  } catch (e) {
    console.error('[login] erro:', e.message);
    res.redirect('/?erro=login');
  }
});

app.get('/auth/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

// ================= API PÚBLICA =================
app.get('/api/me', async (req, res) => {
  const user = req.session.user || null;
  const ehDono = ehAdmin(user);
  const out = {
    user,
    membro: user ? await S.perfil(user.id).catch(() => null) : null,
    meusBots: user ? S.botsDoUsuario(user.id).length : 0,
    admin: ehDono,
    entrou: req.session.entrou || null,
    motivo: ehDono ? req.session.motivo || null : null, // motivo técnico só pro dono
    convite: cfg.INVITE_URL || null,
  };
  req.session.entrou = null;
  req.session.motivo = null;
  res.json(out);
});

app.get('/api/bots', (req, res) => {
  const dono = ehAdmin(req.session.user);
  const lista = [...B.bots.values()]
    .sort((a, b) => a.slot - b.slot)
    .filter((b) => dono || (b.status !== 'desativado' && b.slot !== 0))
    .map(B.publico);
  res.json({ bots: lista, ram: dono ? Math.round(process.memoryUsage().rss / 1024 / 1024) : undefined });
});

// ================= API DO DONO =================
function validarCampos(body) {
  const c = {};
  if (typeof body.username === 'string' && body.username.trim()) c.username = body.username;
  if (typeof body.bio === 'string') c.bio = body.bio;
  if (body.avatar !== undefined) {
    if (!ehImagem(body.avatar)) throw new Error('Imagem de perfil inválida.');
    c.avatar = body.avatar;
  }
  if (body.banner !== undefined) {
    if (body.banner !== null && !ehImagem(body.banner)) throw new Error('Banner inválido.');
    c.banner = body.banner;
  }
  return c;
}

app.patch('/api/bots/:slot', admin, rota(async (req, res) => {
  const bot = B.bots.get(Number(req.params.slot));
  if (!B.online(bot)) throw new Error('Esse bot não está online.');
  await B.editarBot(bot, validarCampos(req.body || {}));
  res.json({ ok: true, bot: B.publico(bot) });
}));

app.post('/api/bots/massa', admin, rota(async (req, res) => {
  const slots = (req.body?.slots || []).map(Number).filter((s) => B.online(B.bots.get(s)));
  if (!slots.length) throw new Error('Nenhum bot online selecionado.');
  const campos = validarCampos(req.body);
  if (!Object.keys(campos).length) throw new Error('Nada pra alterar.');
  const resultados = await B.editarVarios(slots, campos);
  res.json({ resultados });
}));

app.post('/api/bots/:slot/ativo', admin, rota(async (req, res) => {
  const slots = req.params.slot === 'massa' ? (req.body?.slots || []).map(Number) : [Number(req.params.slot)];
  const ativo = !!req.body?.ativo;
  const erros = [];
  for (const s of slots) {
    try {
      await B.definirAtivo(s, ativo);
    } catch (e) {
      erros.push(`Bot ${s}: ${e.message}`);
    }
  }
  if (erros.length && erros.length === slots.length) throw new Error(erros.join(' '));
  res.json({ ok: true, erros });
}));

// keys
app.get('/api/admin/keys', admin, (_req, res) => {
  const keys = Object.values(store.data.keys).sort((a, b) => b.criadaEm - a.criadaEm);
  res.json({ keys });
});

app.post('/api/admin/keys', admin, rota((req, res) => {
  res.json({ criadas: B.criarKeys(req.body || {}) });
}));

app.post('/api/admin/keys/:codigo/revogar', admin, rota((req, res) => {
  const k = store.data.keys[req.params.codigo];
  if (!k) throw new Error('Key não encontrada.');
  k.revogada = !k.revogada;
  store.salvar();
  res.json({ ok: true, revogada: k.revogada });
}));

app.delete('/api/admin/keys/:codigo', admin, rota((req, res) => {
  delete store.data.keys[req.params.codigo];
  store.salvar();
  res.json({ ok: true });
}));

// servidores
app.get('/api/admin/servidores', admin, (_req, res) => res.json({ servidores: B.servidores(), tempoAtivar: cfg.TEMPO_ATIVAR }));

app.post('/api/admin/servidores/:id/liberar', admin, rota((req, res) => {
  if (!/^\d{15,25}$/.test(req.params.id)) throw new Error('ID de servidor inválido.');
  B.liberarManual(req.params.id, req.body?.dias);
  res.json({ ok: true });
}));

app.delete('/api/admin/servidores/:id/licenca', admin, rota(async (req, res) => {
  await B.removerLicenca(req.params.id, !!req.body?.sair);
  res.json({ ok: true });
}));

app.post('/api/admin/servidores/:id/sair', admin, rota(async (req, res) => {
  if (req.params.id === cfg.GUILD_ID) throw new Error('Não dá pra tirar os bots do servidor oficial por aqui.');
  delete store.data.licencas[req.params.id];
  store.salvar();
  await B.sairDeTodos(req.params.id);
  res.json({ ok: true });
}));

app.get('/api/admin/diagnostico', admin, rota(async (_req, res) => res.json(await B.diagnostico())));

// ================= PAINEL DO CLIENTE =================
const logado = (req, res, next) => (req.session.user ? next() : res.status(401).json({ erro: 'Entre com o Discord.' }));

app.get('/api/meus-bots', logado, (req, res) => {
  const lista = S.botsDoUsuario(req.session.user.id).map((c) => {
    const bot = B.bots.get(c.slot);
    return { ...c, bot: bot ? B.publico(bot) : null };
  });
  res.json({ bots: lista, agora: Date.now() });
});

app.patch('/api/meus-bots/:slot', logado, rota(async (req, res) => {
  const slot = Number(req.params.slot);
  const c = S.botsDoUsuario(req.session.user.id).find((x) => x.slot === slot);
  if (!c) throw new Error('Esse bot não é seu.');
  if (c.expiraEm <= Date.now()) throw new Error('O tempo desse bot acabou. Renove com a equipe.');
  const bot = B.bots.get(slot);
  if (!B.online(bot)) throw new Error('O bot está offline agora.');
  const campos = {};
  const b = req.body || {};
  if (b.avatar !== undefined) {
    if (!c.perms.avatar) throw new Error('Você não tem permissão pra trocar a foto.');
    if (!ehImagem(b.avatar)) throw new Error('Imagem inválida.');
    campos.avatar = b.avatar;
  }
  if (b.banner !== undefined) {
    if (!c.perms.banner) throw new Error('Você não tem permissão pra trocar o banner.');
    if (b.banner !== null && !ehImagem(b.banner)) throw new Error('Banner inválido.');
    campos.banner = b.banner;
  }
  if (typeof b.bio === 'string') {
    if (!c.perms.bio) throw new Error('Você não tem permissão pra trocar a bio.');
    campos.bio = b.bio;
  }
  if (!Object.keys(campos).length) throw new Error('Nada pra alterar.');
  await B.editarBot(bot, campos);
  res.json({ ok: true, bot: B.publico(bot) });
}));

app.post('/api/meus-bots/:slot/pedidos', logado, rota(async (req, res) => {
  res.json({ pedido: await S.novoPedido(req.session.user.id, Number(req.params.slot), req.body?.texto) });
}));

// ================= DONO: clientes, pedidos, comprovantes, vitrine =================
app.get('/api/admin/clientes', admin, rota(async (_req, res) => res.json({ clientes: await S.listaClientes(), agora: Date.now() })));

app.put('/api/admin/clientes/:slot', admin, rota(async (req, res) => {
  const c = await S.definirCliente(Number(req.params.slot), req.body || {});
  res.json({ ok: true, cliente: c });
}));

app.delete('/api/admin/clientes/:slot', admin, rota((req, res) => {
  S.removerCliente(Number(req.params.slot));
  res.json({ ok: true });
}));

app.patch('/api/admin/pedidos/:slot/:id', admin, rota(async (req, res) => {
  res.json({ pedido: await S.responderPedido(Number(req.params.slot), req.params.id, req.body?.status, req.body?.resposta) });
}));

app.get('/api/admin/comprovantes', admin, rota(async (_req, res) => res.json({ comprovantes: await S.listaComprovantes() })));

app.post('/api/admin/comprovantes/:id', admin, rota(async (req, res) => {
  const reg = await S.decidirPeloSite(req.params.id, req.body?.acao, req.session.user.id);
  res.json({ ok: true, status: reg.status });
}));

app.get('/api/servidores', rota(async (_req, res) => res.json({ servidores: await S.vitrine() })));

app.post('/api/admin/vitrine', admin, rota(async (req, res) => {
  S.addVitrine(req.body?.id);
  res.json({ ok: true, servidores: await S.vitrine(true) });
}));

app.delete('/api/admin/vitrine/:id', admin, rota(async (req, res) => {
  S.removerVitrine(req.params.id);
  res.json({ ok: true });
}));

// ================= store.ai =================
app.get('/ia', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'ia.html')));

app.get('/api/ia/estado', logado, (req, res) => res.json(IA.estado(req.session.user.id, req.session.user.username)));

app.post('/api/ia/pedir', logado, rota(async (req, res) => {
  await IA.pedirAcesso(req.session.user, req.body || {});
  res.json({ ok: true, estado: IA.estado(req.session.user.id, req.session.user.username) });
}));

app.get('/api/ia/conversas', logado, (req, res) => res.json({ conversas: IA.listaConversas(req.session.user.id) }));

app.get('/api/ia/conversas/:id', logado, (req, res) => {
  const c = IA.pegarConversa(req.session.user.id, req.params.id);
  if (!c) return res.status(404).json({ erro: 'Conversa não encontrada.' });
  res.json({ conversa: c });
});

app.delete('/api/ia/conversas/:id', logado, (req, res) => {
  IA.apagarConversa(req.session.user.id, req.params.id);
  res.json({ ok: true });
});

const iaOcupado = new Set();
app.post('/api/ia/chat', logado, async (req, res) => {
  const uid = req.session.user.id;
  if (iaOcupado.has(uid)) return res.status(429).json({ erro: 'Espere a resposta anterior terminar.' });
  iaOcupado.add(uid);
  try {
    res.json(await IA.chatSite(req.session.user, req.body || {}));
  } catch (e) {
    res.status(e.codigo === 'sem_acesso' ? 403 : e.codigo === 'limite' ? 429 : 400).json({ erro: e.message, codigo: e.codigo || null });
  } finally {
    iaOcupado.delete(uid);
  }
});

app.post('/api/ia/feedback', logado, rota((req, res) => {
  IA.feedback(req.session.user, req.body || {});
  res.json({ ok: true });
}));

app.get('/api/admin/ia', admin, rota(async (_req, res) => res.json(await IA.painelAdmin())));

app.post('/api/admin/ia/usuarios/:id', admin, rota(async (req, res) => {
  const id = await S.resolverUsuario(req.params.id);
  if (!id) throw new Error('Não achei esse usuário. Use o ID ou o @ exato.');
  await IA.definirPlano(id, req.body?.plano || null, req.session.user.id);
  res.json({ ok: true });
}));

app.post('/api/admin/ia/pedidos/:id/recusar', admin, rota(async (req, res) => {
  await IA.recusarPedido(req.params.id);
  res.json({ ok: true });
}));

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const servidor = app.listen(cfg.PORT, () => console.log(`BOTS STORE rodando em ${cfg.PUBLIC_URL}`));
require('./hosting').ligarServidor(servidor);

// ================= MANTER ACORDADO =================
if (process.env.RENDER_EXTERNAL_URL) {
  setInterval(() => fetch(`${process.env.RENDER_EXTERNAL_URL}/health`).catch(() => {}), 10 * 60 * 1000);
}
setInterval(() => {
  const ram = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const on = [...B.bots.values()].filter(B.online).length;
  console.log(`[memória] ${ram} MB com ${on} bots online`);
}, 5 * 60 * 1000);

B.iniciar().catch((e) => console.error('Erro ao iniciar bots:', e));
S.iniciar();

process.on('SIGTERM', () => {
  B.desligarTodos();
  process.exit(0);
});
process.on('unhandledRejection', (e) => console.error('[erro]', e?.message || e));
