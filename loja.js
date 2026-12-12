// /notinha (PIX + copia e cola + QR), /comprovante, /configpix e /bot (mensagem do dono)

const QRCode = require('qrcode');
const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  PermissionFlagsBits: P,
  Routes,
} = require('discord.js');
const cfg = require('./config');
const store = require('./store');
const setup = require('./setup');
const com = require('./comunidade');

const EF = MessageFlags.Ephemeral;
const COR = 0x2f8bff;

const COMANDOS = [
  {
    name: 'configpix',
    description: 'Configura a chave PIX usada no /notinha (só o dono)',
    dm_permission: false,
    default_member_permissions: String(P.Administrator),
    options: [
      { type: 3, name: 'chave', description: 'Chave PIX (CPF, e-mail, +55DDDnúmero ou aleatória)', required: true, max_length: 77 },
      { type: 3, name: 'nome', description: 'Nome do recebedor (como no banco)', required: true, max_length: 25 },
      { type: 3, name: 'cidade', description: 'Cidade do recebedor', required: true, max_length: 15 },
    ],
  },
  {
    name: 'notinha',
    description: 'Gera a notinha de pagamento com PIX, copia e cola e QR Code',
    dm_permission: false,
    options: [
      { type: 3, name: 'valor', description: 'Valor (ex: 15,00). Vazio = valor livre', required: false, max_length: 12 },
      { type: 3, name: 'produto', description: 'O que está sendo comprado (ex: Bot 30 dias)', required: false, max_length: 80 },
      { type: 6, name: 'cliente', description: 'Pra quem é a notinha', required: false },
    ],
  },
  {
    name: 'comprovante',
    description: 'Envia o comprovante do PIX pra equipe confirmar',
    dm_permission: false,
    options: [
      { type: 11, name: 'imagem', description: 'Print ou PDF do comprovante', required: true },
      { type: 3, name: 'observacao', description: 'Observação (opcional)', required: false, max_length: 200 },
    ],
  },
  {
    name: 'bot',
    description: 'Manda uma mensagem pelo bot em qualquer canal (só o dono)',
    dm_permission: false,
    default_member_permissions: String(P.Administrator),
    options: [
      { type: 7, name: 'canal', description: 'Canal (padrão: este)', required: false, channel_types: [0, 5] },
      { type: 11, name: 'imagem', description: 'Imagem junto (opcional)', required: false },
      { type: 8, name: 'cargo', description: 'Cargo pra marcar (opcional)', required: false },
      { type: 5, name: 'embed', description: 'Mandar como caixinha (embed)? Padrão: não', required: false },
    ],
  },
];
COMANDOS.push({ name: 'cargos', description: 'Lista numerada de todos os cargos da BOTS STORE (clicáveis, sem marcar ninguém)', dm_permission: false });
const NOMES = new Set(COMANDOS.map((c) => c.name));

async function listaCargos(i) {
  const linhas = [];
  let n = 0;
  for (const def of setup.CARGOS) {
    const r = setup.acharCargo(i.guild, def);
    const sep = def.nome.startsWith('~~~');
    if (sep) { linhas.push(`\n**${def.nome}**`); continue; }
    n++;
    linhas.push(`\`${String(n).padStart(2, '0')}\` ${r ? `<@&${r.id}>` : `${def.nome} _(não criado — use /ligar)_`}`);
  }
  const texto = linhas.join('\n').trim();
  // embed aceita 4096 caracteres; divide se passar
  const partes = [];
  let atual = '';
  for (const l of texto.split('\n')) {
    if ((atual + '\n' + l).length > 3900) { partes.push(atual); atual = ''; }
    atual += (atual ? '\n' : '') + l;
  }
  if (atual) partes.push(atual);
  const embeds = partes.map((p, k) => new EmbedBuilder().setColor(COR).setTitle(k === 0 ? `📋 Cargos da BOTS STORE (${n})` : null).setDescription(p));
  return i.reply({ embeds: embeds.slice(0, 10), allowedMentions: { parse: [] } });
}

// ================= PIX (BR Code) =================
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;

function crc16(str) {
  let crc = 0xffff;
  for (const byte of Buffer.from(str, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function brCode({ chave, nome, cidade, valor, txid }) {
  let p =
    campo('00', '01') +
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave)) +
    campo('52', '0000') +
    campo('53', '986');
  if (valor) p += campo('54', valor.toFixed(2));
  p +=
    campo('58', 'BR') +
    campo('59', semAcento(nome).toUpperCase().slice(0, 25)) +
    campo('60', semAcento(cidade).toUpperCase().slice(0, 15)) +
    campo('62', campo('05', txid || '***')) +
    '6304';
  return p + crc16(p);
}

function lerValor(txt) {
  if (!txt) return null;
  let s = String(txt).replace(/[^\d,.]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 5.000 = cinco mil
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
}

function normalizarChave(c) {
  c = String(c || '').trim();
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(c)) return c.toLowerCase(); // e-mail
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return c.toLowerCase(); // aleatória
  if (c.startsWith('+')) return '+' + c.replace(/\D/g, ''); // telefone
  const d = c.replace(/\D/g, '');
  if (d.length === 11 || d.length === 14) return d; // CPF / CNPJ
  return c;
}

const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pix = () => store.data.pix || (process.env.PIX_CHAVE ? { chave: process.env.PIX_CHAVE, nome: process.env.PIX_NOME || 'BOTS STORE', cidade: process.env.PIX_CIDADE || 'SAO PAULO' } : null);

// ================= comandos =================
async function configpix(i, ctx) {
  if (!ctx.ehDonoDiscord(i.user)) return i.reply({ content: 'Só o dono da BOTS STORE pode configurar o PIX.', flags: EF });
  const chave = normalizarChave(i.options.getString('chave', true));
  const nome = i.options.getString('nome', true);
  const cidade = i.options.getString('cidade', true);
  store.data.pix = { chave, nome, cidade };
  store.salvar();
  const teste = brCode({ chave, nome, cidade, valor: 1, txid: 'TESTE' });
  return i.reply({
    content:
      `✅ PIX configurado!\n**Chave:** \`${chave}\`\n**Nome:** ${semAcento(nome).toUpperCase()}\n**Cidade:** ${semAcento(cidade).toUpperCase()}\n\n` +
      `Teste com R$ 1,00 (confira no app do banco se aparece seu nome):\n\`\`\`${teste}\`\`\`\n` +
      '_Chave de telefone tem que ser no formato +5511999999999._',
    flags: EF,
  });
}

async function notinha(i) {
  const conf = pix();
  if (!conf) return i.reply({ content: '⚠️ O PIX ainda não foi configurado. O dono precisa usar `/configpix`.', flags: EF });
  const valor = lerValor(i.options.getString('valor'));
  if (Number.isNaN(valor)) return i.reply({ content: 'Valor inválido. Use algo como `15,00`.', flags: EF });
  const produto = i.options.getString('produto') || 'Bot BOTS STORE';
  const cliente = i.options.getUser('cliente') || i.user;

  await i.deferReply();
  const txid = ('BS' + crypto.randomBytes(6).toString('hex')).toUpperCase().slice(0, 25);
  const codigo = brCode({ ...conf, valor, txid });
  const qr = await QRCode.toBuffer(codigo, { width: 600, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b1a3a', light: '#ffffff' } });

  const embed = new EmbedBuilder()
    .setColor(COR)
    .setTitle('🧾 Notinha de pagamento')
    .setDescription(`Pagamento de <@${cliente.id}>. Pague pelo PIX abaixo e depois envie o comprovante com **/comprovante**.`)
    .addFields(
      { name: '🛒 Produto', value: produto, inline: true },
      { name: '💰 Valor', value: valor ? reais(valor) : 'Combinado com a equipe', inline: true },
      { name: '🆔 Pedido', value: `\`${txid}\``, inline: true },
      { name: '🔑 PIX (chave)', value: `\`${conf.chave}\`` },
      { name: '📋 PIX Copia e Cola', value: `\`\`\`${codigo}\`\`\`` },
      { name: '📷 QR Code', value: 'Abra o app do banco → PIX → Ler QR Code.' }
    )
    .setImage('attachment://qrcode.png')
    .setFooter({ text: `Recebedor: ${semAcento(conf.nome).toUpperCase()} · confira o nome antes de pagar` })
    .setTimestamp();

  await i.editReply({
    content: `<@${cliente.id}>`,
    embeds: [embed],
    files: [{ attachment: qr, name: 'qrcode.png' }],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('nt:copiar').setLabel('Copiar código (celular)').setEmoji('📋').setStyle(ButtonStyle.Primary)
      ),
    ],
    allowedMentions: { users: [cliente.id] },
  });
  com.log(i.guild, `🧾 **Notinha** ${txid} · ${produto} · ${valor ? reais(valor) : 'valor livre'} · cliente <@${cliente.id}> · por <@${i.user.id}> em ${i.channel}`);
}

async function copiarCodigo(i) {
  const f = i.message?.embeds?.[0]?.fields?.find((x) => x.name.includes('Copia e Cola'));
  const codigo = f?.value?.replace(/```/g, '').trim();
  if (!codigo) return i.reply({ content: 'Não achei o código.', flags: EF });
  return i.reply({ content: codigo, flags: EF }); // mensagem pura: no celular é só segurar e copiar
}

async function baixar(anexo) {
  const r = await fetch(anexo.url);
  return Buffer.from(await r.arrayBuffer());
}

async function comprovante(i) {
  const a = i.options.getAttachment('imagem', true);
  const tipo = String(a.contentType || '');
  if (!tipo.startsWith('image/') && tipo !== 'application/pdf') return i.reply({ content: 'Envie uma imagem (print) ou PDF do comprovante.', flags: EF });
  const obs = i.options.getString('observacao') || '';
  await i.deferReply();

  const ext = tipo === 'application/pdf' ? 'pdf' : (a.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const nome = `comprovante.${ext}`;
  const buf = await baixar(a);
  const ehImg = tipo.startsWith('image/');
  const id = crypto.randomBytes(4).toString('hex').toUpperCase();

  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle('🧾 Comprovante enviado')
    .setDescription(`<@${i.user.id}> enviou o comprovante **#${id}**. Aguarde a confirmação.${obs ? `\n**Obs:** ${obs}` : ''}`)
    .setTimestamp();
  if (ehImg) embed.setImage(`attachment://${nome}`);
  await i.editReply({ embeds: [embed], files: [{ attachment: buf, name: nome }] });

  const reg = { id, userId: i.user.id, username: i.user.username, guildId: i.guildId, canalId: i.channelId, em: Date.now(), status: 'aguardando', obs, staff: null, historico: [] };
  store.data.comprovantes = store.data.comprovantes || {};
  store.data.comprovantes[id] = reg;

  const canal = com.acharTexto(i.guild, 'comprovantes') || com.acharTexto(i.guild, 'logs');
  if (canal) {
    const e2 = EmbedBuilder.from(embed)
      .setTitle(`🧾 Comprovante #${id} pra conferir`)
      .setDescription(`**Cliente:** <@${i.user.id}> (\`${i.user.id}\`)\n**Canal:** ${i.channel}${obs ? `\n**Obs:** ${obs}` : ''}\n\nSó o dono pode decidir.`);
    const msg = await canal.send({ embeds: [e2], files: [{ attachment: buf, name: nome }], components: [botoesComprovante(id)] });
    reg.staff = { canalId: canal.id, msgId: msg.id };
  }
  store.salvar();
}

function botoesComprovante(id) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`cp:ok:${id}`).setLabel('Aprovar').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`cp:pend:${id}`).setLabel('Deixar pendente').setEmoji('⏳').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`cp:nao:${id}`).setLabel('Cancelar').setEmoji('❌').setStyle(ButtonStyle.Danger)
  );
}

const TEXTO_PENDENTE = '⏳ Seu pagamento está em análise. **Aguarde o usuário do PIX ficar on em até 3 horas.**';

// usada pelo botão do Discord e pelo site
async function decidir(guild, id, acao, porId) {
  const reg = store.data.comprovantes?.[id];
  if (!reg) throw new Error('Comprovante não encontrado.');
  if (!['ok', 'pend', 'nao'].includes(acao)) throw new Error('Ação inválida.');
  if (reg.status === 'aprovado' || reg.status === 'cancelado') throw new Error(`Esse comprovante já foi ${reg.status}.`);

  reg.status = acao === 'ok' ? 'aprovado' : acao === 'pend' ? 'pendente' : 'cancelado';
  reg.historico.push({ status: reg.status, por: porId, em: Date.now() });
  store.salvar();

  if (acao === 'ok') {
    const cargo = setup.acharCargo(guild, setup.CARGOS.find((c) => c.k === 'pago'));
    if (cargo) await guild.client.rest.put(Routes.guildMemberRole(guild.id, reg.userId, cargo.id), { reason: 'Pagamento aprovado' }).catch(() => {});
  }

  // atualiza a mensagem da staff
  if (reg.staff) {
    const canal = guild.channels.cache.get(reg.staff.canalId);
    const msg = canal && (await canal.messages.fetch(reg.staff.msgId).catch(() => null));
    if (msg) {
      const cor = { aprovado: 0x22c55e, pendente: 0x94a3b8, cancelado: 0xef4444 }[reg.status];
      const rot = { aprovado: '✅ Aprovado', pendente: '⏳ Pendente', cancelado: '❌ Cancelado' }[reg.status];
      const e = EmbedBuilder.from(msg.embeds[0]).setColor(cor);
      const campos = (e.data.fields || []).filter((f) => !/Aprovado|Pendente|Cancelado/.test(f.name));
      e.setFields(...campos, { name: rot, value: `por <@${porId}> <t:${Math.floor(Date.now() / 1000)}:R>` });
      await msg.edit({ embeds: [e], components: reg.status === 'pendente' ? [botoesComprovante(id)] : [] }).catch(() => {});
    }
  }

  const textos = {
    aprovado: `✅ <@${reg.userId}>, seu pagamento **#${id}** foi **confirmado**! Você recebeu o cargo **CLIENTE BOT PAGO**. Já já seu bot fica pronto.`,
    pendente: `<@${reg.userId}> ${TEXTO_PENDENTE}`,
    cancelado: `❌ <@${reg.userId}>, o pagamento **#${id}** foi **cancelado**. Se achar que é um erro, fale com a equipe aqui.`,
  };
  const origem = guild.channels.cache.get(reg.canalId);
  if (origem) await origem.send({ content: textos[reg.status], allowedMentions: { users: [reg.userId] } }).catch(() => {});

  // aviso no privado
  const dmTxt = {
    aprovado: `✅ **BOTS STORE** · Seu pagamento **#${id}** foi confirmado! Obrigado pela compra.`,
    pendente: `**BOTS STORE** · Comprovante **#${id}**\n${TEXTO_PENDENTE}`,
    cancelado: `❌ **BOTS STORE** · Seu pagamento **#${id}** foi cancelado. Fale com a equipe no ticket se precisar.`,
  }[reg.status];
  const u = await guild.client.users.fetch(reg.userId).catch(() => null);
  await u?.send(dmTxt).catch(() => {});

  com.log(guild, `🧾 **Comprovante #${id} ${reg.status}** · cliente <@${reg.userId}> · por <@${porId}>`);
  return reg;
}

async function decidirComprovante(i, ctx) {
  if (!ctx.ehDonoDiscord(i.user)) return i.reply({ content: 'Só o dono pode aprovar, deixar pendente ou cancelar pagamentos.', flags: EF });
  const partes = i.customId.split(':');
  if (partes.length !== 3) return i.reply({ content: 'Esse é um comprovante antigo. Peça pro cliente mandar o /comprovante de novo.', flags: EF });
  await i.deferReply({ flags: EF });
  try {
    const reg = await decidir(i.guild, partes[2], partes[1], i.user.id);
    await i.editReply(`Comprovante #${reg.id}: **${reg.status}**.`);
  } catch (e) {
    await i.editReply(`⚠️ ${e.message}`);
  }
}

// ---------- /bot ----------
const pendentesBot = new Map(); // userId -> { canalId, imagem, cargoId, embed, ate }

async function comandoBot(i, ctx) {
  if (!ctx.ehDonoDiscord(i.user)) return i.reply({ content: 'Só o dono da BOTS STORE pode usar /bot.', flags: EF });
  const img = i.options.getAttachment('imagem');
  pendentesBot.set(i.user.id, {
    canalId: i.options.getChannel('canal')?.id || i.channelId,
    imagem: img ? { url: img.url, nome: img.name, tipo: img.contentType } : null,
    cargoId: i.options.getRole('cargo')?.id || null,
    embed: !!i.options.getBoolean('embed'),
    ate: Date.now() + 15 * 60_000,
  });
  const linha = (id, label, estilo, obrig, max) =>
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(estilo).setRequired(obrig).setMaxLength(max));
  await i.showModal(
    new ModalBuilder()
      .setCustomId('bm:enviar')
      .setTitle('Mensagem do bot')
      .addComponents(
        linha('texto', 'Mensagem (pode pular linha)', TextInputStyle.Paragraph, true, 4000),
        linha('titulo', 'Título (só se for embed, opcional)', TextInputStyle.Short, false, 200)
      )
  );
}

async function enviarBot(i) {
  const pend = pendentesBot.get(i.user.id);
  pendentesBot.delete(i.user.id);
  if (!pend || pend.ate < Date.now()) return i.reply({ content: 'Demorou demais. Use /bot de novo.', flags: EF });
  await i.deferReply({ flags: EF });
  const canal = i.guild.channels.cache.get(pend.canalId) || i.channel;
  const texto = i.fields.getTextInputValue('texto');
  const titulo = (i.fields.getTextInputValue('titulo') || '').trim();
  const usarEmbed = pend.embed || texto.length > 2000 || !!titulo;

  const files = [];
  let nomeImg = null;
  if (pend.imagem) {
    const ext = (pend.imagem.nome.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    nomeImg = `imagem.${ext}`;
    files.push({ attachment: await baixar(pend.imagem), name: nomeImg });
  }

  const msg = { files, allowedMentions: { roles: pend.cargoId ? [pend.cargoId] : [], users: [], parse: [] } };
  const marcar = pend.cargoId ? `<@&${pend.cargoId}>` : '';
  if (usarEmbed) {
    const e = new EmbedBuilder().setColor(COR).setDescription(texto);
    if (titulo) e.setTitle(titulo);
    if (nomeImg && String(pend.imagem.tipo || '').startsWith('image/')) e.setImage(`attachment://${nomeImg}`);
    msg.embeds = [e];
    if (marcar) msg.content = marcar;
  } else {
    msg.content = marcar ? `${marcar}\n${texto}` : texto;
  }
  const enviada = await canal.send(msg);
  await i.editReply(`✅ Mensagem enviada em ${canal}: ${enviada.url}`);
}

// ================= roteador =================
async function comando(i, ctx) {
  switch (i.commandName) {
    case 'configpix':
      return configpix(i, ctx);
    case 'notinha':
      return notinha(i, ctx);
    case 'comprovante':
      return comprovante(i, ctx);
    case 'bot':
      return comandoBot(i, ctx);
    case 'cargos':
      return listaCargos(i);
  }
}

async function componente(i, ctx) {
  const id = i.customId || '';
  if (i.isButton() && id === 'nt:copiar') return copiarCodigo(i);
  if (i.isButton() && id.startsWith('cp:')) return decidirComprovante(i, ctx);
  if (i.isModalSubmit() && id === 'bm:enviar') return enviarBot(i);
}

module.exports = { COMANDOS, NOMES, comando, componente, brCode, crc16, lerValor, normalizarChave, decidir };
