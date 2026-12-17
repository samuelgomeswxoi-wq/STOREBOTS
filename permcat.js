// Ajuda com permissões das categorias onde os bots criam canais (tickets, atendimentos...).
// Problema que isto resolve: uma categoria com ❌ "Ver canal" no @everyone bloqueia o bot também,
// mesmo que o cargo dele tenha todas as permissões no servidor. Só Administrador ou uma permissão
// liberada na própria categoria passa por cima disso.
const { PermissionFlagsBits: P } = require('discord.js');

// o que o bot precisa ter na categoria pra criar e cuidar dos canais lá dentro
const PRECISA = [P.ViewChannel, P.ManageChannels, P.ManageRoles, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks, P.AttachFiles];
const NOMES = new Map([
  [P.ViewChannel, 'Ver canal'],
  [P.ManageChannels, 'Gerenciar canais'],
  [P.ManageRoles, 'Gerenciar permissões'],
  [P.SendMessages, 'Enviar mensagens'],
  [P.ReadMessageHistory, 'Ver histórico de mensagens'],
  [P.EmbedLinks, 'Inserir links'],
  [P.AttachFiles, 'Anexar arquivos']
]);

// permissão do próprio bot pra colocar na categoria quando ela é criada
const overwriteDoBot = (botId) => ({ id: botId, type: 1, allow: PRECISA });

function faltando(canal, membro) {
  const perms = canal.permissionsFor(membro);
  if (!perms) return PRECISA.map((p) => NOMES.get(p));
  return PRECISA.filter((p) => !perms.has(p)).map((p) => NOMES.get(p));
}

// Confere a categoria antes de criar um canal nela. Se faltar algo, tenta liberar o bot sozinho
// (funciona quando o cargo do bot tem essas permissões no servidor). Devolve { ok, falta }.
async function garantirCategoria(cat, membroBot) {
  if (!cat || !membroBot) return { ok: true, falta: [] };
  let falta = faltando(cat, membroBot);
  if (!falta.length) return { ok: true, falta };
  await cat.permissionOverwrites
    .edit(membroBot.id, Object.fromEntries(PRECISA.map((p) => [Object.keys(P).find((k) => P[k] === p), true])), { type: 1, reason: 'Bot liberando o próprio acesso pra criar canais' })
    .catch(() => {});
  falta = faltando(cat, membroBot);
  return { ok: !falta.length, falta };
}

const avisoCategoria = (cat, falta) =>
  `🔒 Não consigo criar o canal na categoria **${cat.name}**.\n` +
  `Falta pro bot nessa categoria: **${falta.join(', ')}**.\n\n` +
  `Como arrumar: clique na categoria **${cat.name}** → **Editar categoria** → **Permissões** → adicione o **cargo do bot** e marque ✅ nessas permissões ` +
  `(um ❌ do @everyone na categoria bloqueia o bot também). Ou dê **Administrador** ao cargo do bot.`;

module.exports = { PRECISA, overwriteDoBot, faltando, garantirCategoria, avisoCategoria };
