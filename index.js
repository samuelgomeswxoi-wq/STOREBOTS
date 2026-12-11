// BOTS STORE — site + bots do Discord no mesmo serviço do Render.
// Veja o README.md para a lista de variáveis de ambiente.

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieSession = require('cookie-session');
const { Client, GatewayIntentBits, Options, ActivityType, Routes } = require('discord.js');

// ================== CONFIG ==================
const PORT = process.env.PORT || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const REDIRECT_URI = `${PUBLIC_URL}/auth/callback`;
const CLIENT_ID = process.env.CLIENT_ID || '';
const CLIENT_SECRET = process.env.CLIENT_SECRET || '';
const GUILD_ID = process.env.GUILD_ID || '';
const INVITE_URL = process.env.INVITE_URL || '';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_USERNAMES = (process.env.ADMIN_USERNAMES || 'xxsamucaxx0470').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const ADMIN_IDS = (process.env.ADMIN_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
const STATUS_TEXTO = process.env.STATUS_TEXTO || '';
const INTERVALO_LOGIN = (Number(process.env.INTERVALO_LOGIN) || 5) * 1000;
const API = 'https://discord.com/api/v10';

if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET não definido: todo mundo será deslogado a cada reinício.');

// ================== BOTS ==================
const tokens = Object.keys(process.env)
  .filter((k) => /^TOKEN_\d+$/.test(k) && process.env[k].trim())
  .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
  .map((k) => ({ slot: Number(k.slice(6)), token: process.env[k].trim() }));

/** slot -> { slot, client, status, bio, erro } */
const bots = new Map();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function criarCliente() {
  return new Client({
    intents: [GatewayIntentBits.Guilds],
    makeCache: Options.cacheWithLimits({
      ...Options.DefaultMakeCacheSettings,
      MessageManager: 0,
      PresenceManager: 0,
      ReactionManager: 0,
      ThreadManager: 0,
      GuildEmojiManager: 0,
      GuildStickerManager: 0,
      VoiceStateManager: 0,
      GuildMemberManager: { maxSize: 0, keepOverLimit: (m) => m.id === m.client.user.id },
    }),
    presence: {
      status: 'online',
      activities: STATUS_TEXTO ? [{ name: STATUS_TEXTO, type: ActivityType.Playing }] : [],
    },
  });
}

async function carregarPerfil(bot) {
  try {
    await bot.client.user.fetch(true); // traz o banner
    const app = await bot.client.rest.get(Routes.currentApplication());
    bot.bio = app.description || '';
  } catch (e) {
    console.error(`[bot ${bot.slot}] não consegui ler perfil: ${e.message}`);
  }
}

async function ligarBot({ slot, token }) {
  const client = criarCliente();
  const bot = { slot, client, status: 'conectando', bio: '', erro: null };
  bots.set(slot, bot);

  client.once('ready', async () => {
    bot.status = 'online';
    await carregarPerfil(bot);
    console.log(`[bot ${slot}] online como ${client.user.tag}`);
  });
  client.on('shardDisconnect', () => (bot.status = 'offline'));
  client.on('shardReconnecting', () => (bot.status = 'reconectando'));
  client.on('shardResume', () => (bot.status = 'online'));
  client.on('error', (e) => console.error(`[bot ${slot}] erro: ${e.message}`));

  try {
    await client.login(token);
  } catch (e) {
    client.destroy();
    if (e.code === 'TokenInvalid') {
      bot.status = 'token inválido';
      console.error(`[bot ${slot}] token inválido.`);
      return;
    }
    bot.status = 'erro';
    console.error(`[bot ${slot}] falha no login: ${e.message}. Tentando em 60s.`);
    setTimeout(() => ligarBot({ slot, token }), 60_000);
  }
}

function botPublico(bot) {
  const u = bot.client.user;
  return {
    slot: bot.slot,
    status: bot.status,
    id: u?.id || null,
    username: u?.username || `Bot ${bot.slot}`,
    avatar: u ? u.displayAvatarURL({ size: 256, extension: 'png' }) : null,
    banner: u?.bannerURL?.({ size: 1024 }) || null,
    accentColor: u?.hexAccentColor || null,
    bio: bot.bio || '',
    ping: bot.status === 'online' ? bot.client.ws.ping : null,
    servidores: bot.status === 'online' ? bot.client.guilds.cache.size : 0,
  };
}

// bot usado pra colocar as pessoas no servidor: precisa ser da MESMA aplicação do CLIENT_ID
function botDoLogin() {
  for (const b of bots.values()) if (b.client.user?.id === CLIENT_ID && b.status === 'online') return b;
  return null;
}

// ================== SITE ==================
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));
app.use(
  cookieSession({
    name: 'bs_sessao',
    secret: SESSION_SECRET,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: PUBLIC_URL.startsWith('https'),
    httpOnly: true,
  })
);
app.use(express.static(path.join(__dirname, 'public')));

const ehAdmin = (u) => !!u && (ADMIN_IDS.includes(u.id) || ADMIN_USERNAMES.includes(String(u.username).toLowerCase()));

function precisaAdmin(req, res, next) {
  if (!ehAdmin(req.session.user)) return res.status(403).json({ erro: 'Só o dono pode fazer isso.' });
  next();
}

app.get('/health', (_req, res) => res.send('ok'));

// ---------- login com Discord ----------
app.get('/auth/login', (req, res) => {
  if (!CLIENT_ID || !CLIENT_SECRET) return res.status(500).send('CLIENT_ID / CLIENT_SECRET não configurados no Render.');
  const state = crypto.randomBytes(16).toString('hex');
  req.session.state = state;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: 'identify guilds.join',
    state,
    prompt: 'none',
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/auth/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state || state !== req.session.state) return res.redirect('/?erro=login');
  req.session.state = null;

  try {
    // troca o code pelo token
    const tokenRes = await fetch(`${API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: REDIRECT_URI,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(`token: ${JSON.stringify(tokenData)}`);

    // quem é o usuário
    const userRes = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
    const user = await userRes.json();
    if (!userRes.ok) throw new Error(`user: ${JSON.stringify(user)}`);

    // coloca no servidor
    let entrou = 'nao_configurado';
    const botLogin = botDoLogin();
    if (GUILD_ID && botLogin) {
      const r = await fetch(`${API}/guilds/${GUILD_ID}/members/${user.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bot ${botLogin.client.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: tokenData.access_token }),
      });
      if (r.status === 201) entrou = 'entrou';
      else if (r.status === 204) entrou = 'ja_estava';
      else {
        entrou = 'falhou';
        console.error(`Não consegui colocar ${user.username} no servidor: ${r.status} ${await r.text()}`);
      }
    } else if (GUILD_ID) {
      console.error('Nenhum bot online com o mesmo ID do CLIENT_ID; não dá pra puxar pro servidor.');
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
    res.redirect('/');
  } catch (e) {
    console.error('Erro no login:', e.message);
    res.redirect('/?erro=login');
  }
});

app.get('/auth/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

// ---------- API ----------
app.get('/api/me', (req, res) => {
  const user = req.session.user || null;
  const entrou = req.session.entrou || null;
  req.session.entrou = null; // mostra o aviso só uma vez
  res.json({ user, admin: ehAdmin(user), entrou, convite: INVITE_URL || null });
});

app.get('/api/bots', (_req, res) => {
  const lista = [...bots.values()].sort((a, b) => a.slot - b.slot).map(botPublico);
  res.json({ bots: lista, ram: Math.round(process.memoryUsage().rss / 1024 / 1024) });
});

const ehImagem = (s) => typeof s === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(s);

app.patch('/api/bots/:slot', precisaAdmin, async (req, res) => {
  const bot = bots.get(Number(req.params.slot));
  if (!bot || bot.status !== 'online') return res.status(400).json({ erro: 'Esse bot não está online.' });

  const { username, bio, avatar, banner } = req.body || {};
  const corpoUser = {};
  const avisos = [];

  if (typeof username === 'string' && username.trim() && username.trim() !== bot.client.user.username) {
    const nome = username.trim();
    if (nome.length < 2 || nome.length > 32) return res.status(400).json({ erro: 'O nome precisa ter de 2 a 32 caracteres.' });
    corpoUser.username = nome;
  }
  if (avatar !== undefined) {
    if (!ehImagem(avatar)) return res.status(400).json({ erro: 'Imagem de perfil inválida.' });
    corpoUser.avatar = avatar;
  }
  if (banner !== undefined) {
    if (banner !== null && !ehImagem(banner)) return res.status(400).json({ erro: 'Banner inválido.' });
    corpoUser.banner = banner;
  }

  try {
    if (Object.keys(corpoUser).length) {
      await bot.client.rest.patch(Routes.user(), { body: corpoUser });
    }
    if (typeof bio === 'string' && bio !== bot.bio) {
      if (bio.length > 400) return res.status(400).json({ erro: 'A bio pode ter no máximo 400 caracteres.' });
      await bot.client.rest.patch(Routes.currentApplication(), { body: { description: bio } });
    }
  } catch (e) {
    let msg = e.message || 'Erro desconhecido';
    if (/username/i.test(msg) && /fast|rate|too many/i.test(msg)) msg = 'O Discord só deixa trocar o nome do bot 2 vezes por hora. Tente mais tarde.';
    else if (/USERNAME_ALREADY_TAKEN|already taken/i.test(msg)) msg = 'Esse nome já está em uso.';
    else if (/avatar/i.test(msg) && /fast|rate/i.test(msg)) msg = 'Você está trocando a foto rápido demais. Espere alguns minutos.';
    return res.status(400).json({ erro: msg });
  }

  await carregarPerfil(bot);
  res.json({ ok: true, bot: botPublico(bot), avisos });
});

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`BOTS STORE rodando em ${PUBLIC_URL}`));

// ================== MANTER ACORDADO ==================
if (process.env.RENDER_EXTERNAL_URL) {
  setInterval(() => fetch(`${process.env.RENDER_EXTERNAL_URL}/health`).catch(() => {}), 10 * 60 * 1000);
}
setInterval(() => {
  const ram = Math.round(process.memoryUsage().rss / 1024 / 1024);
  console.log(`[memória] ${ram} MB com ${bots.size} bots`);
}, 5 * 60 * 1000);

// ================== LIGA OS BOTS ==================
(async () => {
  if (!tokens.length) console.warn('Nenhum TOKEN_N configurado.');
  for (const t of tokens) {
    ligarBot(t);
    await esperar(INTERVALO_LOGIN);
  }
})();

process.on('SIGTERM', () => {
  for (const b of bots.values()) b.client.destroy();
  process.exit(0);
});
