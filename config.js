const crypto = require('crypto');

const lista = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const PORT = process.env.PORT || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

module.exports = {
  PORT,
  PUBLIC_URL,
  REDIRECT_URI: `${PUBLIC_URL}/auth/callback`,
  API: 'https://discord.com/api/v10',

  CLIENT_ID: (process.env.CLIENT_ID || '').trim(),
  CLIENT_SECRET: process.env.CLIENT_SECRET || '',
  GUILD_ID: (process.env.GUILD_ID || '').trim(),
  INVITE_URL: process.env.INVITE_URL || '',
  SESSION_SECRET: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  SESSION_SECRET_DEFINIDO: !!process.env.SESSION_SECRET,

  ADMIN_USERNAMES: lista(process.env.ADMIN_USERNAMES || 'xxsamucaxx0470').map((s) => s.toLowerCase()),
  ADMIN_IDS: lista(process.env.ADMIN_IDS),
  // bot de segurança: BOT12 (padrão). Se BOTS_SEGURANCA ficar vazio, acha pela tag #6641.
  // sistemas extras (convites, portaria, verificação Roblox, jogo, sorteio, votação...)
  BOTS_EXTRAS: lista(process.env.BOTS_EXTRAS || '12').map(Number).filter((n) => n > 0),
  SEGURANCA_TAG: process.env.SEGURANCA_TAG || '6641',
  BOTS_SEGURANCA: lista(process.env.BOTS_SEGURANCA || '12').map(Number).filter((n) => n > 0),

  STATUS_TEXTO: process.env.STATUS_TEXTO || '',
  INTERVALO_LOGIN: (Number(process.env.INTERVALO_LOGIN) || 5) * 1000,

  // canal privado do seu servidor onde o BOT1 guarda o backup das keys/licenças
  DATA_CHANNEL_ID: (process.env.DATA_CHANNEL_ID || '').replace(/\D/g, ''),
  // minutos que um servidor sem licença tem pra usar /ativar antes dos bots saírem
  TEMPO_ATIVAR: Number(process.env.TEMPO_ATIVAR) || 10,
  // servidores sempre liberados além do GUILD_ID (IDs separados por vírgula)
  SERVIDORES_LIBERADOS: lista(process.env.SERVIDORES_LIBERADOS),
  // número do TOKEN do bot que fica com os comandos gerais (/ligar, tickets, /plano…). Padrão: o principal
  // bots da loja que têm /ticket, /boasvindas e /embed (números dos TOKEN). Padrão: só o BOT1
  BOTS_SISTEMAS: lista(process.env.BOTS_SISTEMAS || '1').map(Number).filter((n) => n > 0),
  // bots com o ticket completo (painéis, atendimento numerado, transcript) e /cargos. Padrão: só o BOT12
  BOTS_TICKETPRO: lista(process.env.BOTS_TICKETPRO || '12').map(Number).filter((n) => n > 0),
  // bots com o /montarpf (servidor da Polícia Federal). Padrão: o BOT13
  BOTS_POLICIA: lista(process.env.BOTS_POLICIA || '13').map(Number).filter((n) => n > 0),
  BOT_COMANDOS: Number(String(process.env.BOT_COMANDOS || '').replace(/\D/g, '')) || 0,
};
