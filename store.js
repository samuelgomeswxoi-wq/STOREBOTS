// Guarda keys, licenças e bots desativados.
// O Render grátis apaga os arquivos a cada reinício, então o backup fica
// num canal privado do Discord (DATA_CHANNEL_ID), como um arquivo .json
// enviado pelo bot principal. Também salva uma cópia local.

const fs = require('fs');
const path = require('path');
const { Routes } = require('discord.js');

const ARQUIVO = path.join(__dirname, 'data.json');
const NOME = 'bots-store-data.json';

const data = { desativados: [], keys: {}, licencas: {}, perfis: {}, bloqueios: {}, leitura: {}, convites: {}, pix: null, comprovantes: {}, clientes: {}, vitrine: [], cfgCliente: {}, ticketPro: {}, hosts: {}, keysHost: {}, hostCfg: { ativo: true, canais: {} }, seg: {}, segSlot: null, extras: {}, pf: {} };

let rest = null;
let botId = null;
let canalId = null;
let ultimaMsg = null;
let podeEnviar = false;
let timer = null;
let ultimoJson = '';
let fila = Promise.resolve();

const estado = { carregado: false, origem: 'nenhuma', erro: null };

function aplicar(obj) {
  for (const k of Object.keys(data)) if (obj && obj[k] !== undefined) data[k] = obj[k];
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function carregar(client, channelId, tentativas = 3) {
  if (podeEnviar) return; // já carregou do Discord
  canalId = channelId || null;
  rest = client ? client.rest : null;
  botId = client?.user?.id || null;

  if (rest && canalId) {
    for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
      try {
        const msgs = await rest.get(Routes.channelMessages(canalId), { query: new URLSearchParams({ limit: '50' }) });
        const msg = msgs.find((m) => m.author?.bot && m.attachments?.some((a) => a.filename === NOME));
        if (msg) {
          const anexo = msg.attachments.find((a) => a.filename === NOME);
          const r = await fetch(anexo.url);
          aplicar(await r.json());
          ultimaMsg = msg.id;
          estado.origem = 'discord';
          console.log('[dados] backup carregado do Discord');
        } else {
          estado.origem = 'discord (vazio)';
          console.log('[dados] nenhum backup no canal ainda, começando do zero');
        }
        podeEnviar = true;
        estado.erro = null;
        break;
      } catch (e) {
        estado.erro = e.message;
        console.error(`[dados] erro lendo o canal (tentativa ${tentativa}): ${e.message}`);
        if (tentativa < tentativas) await esperar(3000);
      }
    }
    if (podeEnviar && estado.carregado) {
      // conseguiu agora depois de ter falhado: manda o que está na memória pro canal
      ultimoJson = '';
      salvar();
    }
    if (!podeEnviar) console.error('[dados] não consegui ler o canal; NÃO vou sobrescrever o backup do Discord.');
  }

  if (estado.origem === 'nenhuma' && !estado.carregado) {
    try {
      if (fs.existsSync(ARQUIVO)) {
        aplicar(JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')));
        estado.origem = 'arquivo local';
      }
    } catch (e) {
      console.error('[dados] erro lendo data.json:', e.message);
    }
  }

  if (!estado.carregado) ultimoJson = JSON.stringify(data);
  estado.carregado = true;
}

const pronto = () => podeEnviar;

function salvar() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    fila = fila.then(escrever).catch((e) => console.error('[dados] erro salvando:', e.message));
  }, 1500);
}

async function escrever() {
  const json = JSON.stringify(data);
  if (json === ultimoJson) return;
  ultimoJson = json;

  try {
    fs.writeFileSync(ARQUIVO, json);
  } catch {}

  if (!rest || !canalId || !podeEnviar) return;
  const msg = await rest.post(Routes.channelMessages(canalId), {
    body: { content: '💾 Backup automático da **BOTS STORE**. Não apague esta mensagem.' },
    files: [{ name: NOME, data: Buffer.from(JSON.stringify(data, null, 1)) }],
  });
  if (ultimaMsg) rest.delete(Routes.channelMessage(canalId, ultimaMsg)).catch(() => {});
  ultimaMsg = msg.id;
}

module.exports = { data, carregar, salvar, estado, pronto };
