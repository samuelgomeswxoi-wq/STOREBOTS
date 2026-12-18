# BOTS STORE

Site + até ~15 bots do Discord rodando juntos num Web Service do Render.

## Arquivos
- `index.js` — site, login com Discord e API
- `bots.js` — bots, keys, licenças, /ativar, liga/desliga, edição
- `store.js` — guarda keys e licenças (backup num canal do Discord)
- `config.js` — lê as variáveis de ambiente
- `public/` — o site. Coloque sua logo em `public/logo.png`.

## Variáveis de ambiente (Render → Environment)

| Variável | O que é |
|---|---|
| `TOKEN_OFICIAL` | Token do bot oficial da BOTS STORE (base: login, backup e comandos). Não aparece pra venda |
| `TOKEN_1` … `TOKEN_15` | Token de cada bot à venda |
| `CLIENT_ID` | ID do aplicativo do bot oficial |
| `CLIENT_SECRET` | Client Secret do bot oficial |
| `GUILD_ID` | ID do seu servidor oficial |
| `SESSION_SECRET` | Texto longo aleatório inventado por você |
| `DATA_CHANNEL_ID` | **Novo.** ID de um canal privado onde o BOT1 salva as keys |
| `ADMIN_IDS` | Opcional. Seu ID do Discord |
| `ADMIN_USERNAMES` | Opcional. Padrão: `xxsamucaxx0470` |
| `INVITE_URL` | Opcional. Convite do servidor |
| `STATUS_TEXTO` | Opcional. "Jogando ..." |
| `TEMPO_ATIVAR` | Opcional. Minutos pra usar /ativar antes dos bots saírem. Padrão: 10 |
| `BOT_COMANDOS` | Opcional. Número do bot que fica com os comandos gerais (ex: `2` = TOKEN_2). Padrão: o principal |
| `SERVIDORES_LIBERADOS` | Opcional. Outros servidores sempre liberados (IDs com vírgula) |

## Canal de backup (DATA_CHANNEL_ID)
O Render grátis apaga os arquivos quando reinicia. Por isso as keys ficam salvas no Discord:
1. Crie um canal de texto privado, tipo `#backup-bots`, que só você e o BOT1 veem.
2. O BOT1 precisa de: Ver canal, Enviar mensagens, Anexar arquivos, Ler histórico.
3. Copie o ID do canal (botão direito → Copiar ID) e coloque em `DATA_CHANNEL_ID`.
4. Não apague a mensagem "💾 Backup automático" que o bot manda lá.

## Keys
- No site, aba **Keys**: escolha duração (0 = permanente), quantos servidores podem usar e gere.
- No servidor do cliente, alguém com "Gerenciar Servidor" usa `/ativar chave:BS-XXXX-XXXX-XXXX`.
- Cada servidor só pode usar a mesma key 1 vez. Ativar outra key soma os dias.
- Servidor sem licença: o bot avisa e sai depois de `TEMPO_ATIVAR` minutos.
- Quando a licença acaba, todos os bots saem do servidor.
- `/licenca` mostra até quando o servidor está liberado.

## Erro "não conseguimos te colocar no servidor"
Abra a aba **Configuração** logado como dono: ela mostra exatamente o que está faltando.
O mais comum: o BOT1 não está no servidor ou o cargo dele não tem **Criar convite**.

## Render
- Build command: `npm install`
- Start command: `npm start`
- Health Check Path: `/health`
- UptimeRobot em `https://SEU-SITE.onrender.com/health` a cada 5 min.

## /ligar (monta o servidor)
Só no BOT1. Antes: dê **Administrador** pro cargo do BOT1 e arraste ele pro **topo** da lista de cargos.
- Cria os cargos que faltam e ajusta as permissões (CEO, SUB-CEO, DESENVOLVIMENTO, GERENCIA, MODERADORES, SUPERVISORES, ADMINISTRADORES, CLIENTE BOT GRÁTIS/PAGO, MEMBRO, PERM KEY/BAN/CARGO/MOD e os separadores).
- Não mexe nos cargos dos bots (BOT1, BOT2…), mas coloca ~~~BOTS DISPONÍVEIS~~~ em todos.
- Cria as categorias INFORMAÇÕES, COMUNIDADE, LOJA, SUPORTE, CLIENTES, VOZ, STAFF e DESENVOLVIMENTO.
- Quem entra pelo site ganha o cargo MEMBRO e vê a comunidade. Quem não tem MEMBRO só vê INFORMAÇÕES.
- Pode rodar de novo: só cria o que falta.

## /gerarkey
Quem tem **PERM KEY 🔑** (ou CEO, SUB-CEO, DESENVOLVIMENTO, GERENCIA) gera keys direto no Discord.

## Comandos da comunidade (no bot do BOT_COMANDOS)
| Comando | O que faz | Quem usa |
|---|---|---|
| `/ligar` | Monta cargos, categorias e canais | Dono |
| `/gerarkey` | Gera key | PERM KEY 🔑 e cargos altos |
| `/plano` | Posta plano com imagem, preço, descrição, benefícios e @cargo | Gerenciar canais |
| `/painelticket` | Posta o painel de ticket no canal atual | Gerenciar canais |
| `/bloquear` `/desbloquear` | Canal só leitura pra todos (menos staff) | Gerenciar canais |
| `/leitura adicionar/remover/lista` | Pessoa específica só vê, não escreve | Castigar membros |

### Tickets
Painel em #abrir-ticket (Comprar, Suporte, Dúvida). O ticket abre em 🎫 TICKETS só pra pessoa e a staff.
Staff clica **Assumir**. Ao **Fechar**, o cliente avalia de 1 a 5 ⭐ com comentário, e a avaliação vai pra #avaliações com o @ do cliente e do atendente.
O botão **Comprar** dos planos também abre ticket já com o nome do plano.

## Entrada, saída e convites
**Obrigatório:** no Developer Portal do bot base (oficial) → aba **Bot** → ligue **Server Members Intent** e salve. Depois reinicie o site.
- `/ligar` cria a categoria 👋 BEM-VINDOS com #entrada, #saída e #convites.
- #entrada: logo do servidor, banner do bot base, foto, nome, ID, data de entrada, conta criada e quem convidou.
- #saída: mesma coisa quando alguém sai.
- `/convites`, `/rankingconvites`, `/meta definir|ver|cancelar`. Quem bater a meta primeiro: você recebe DM e ping no #logs.
- Quem sai desconta; contas com menos de 3 dias não contam pra meta.

## /bk
Bloqueia o canal atual na hora. Use /bk de novo no mesmo canal pra desbloquear.

## Cargos de área (criados pelo /ligar)
10 áreas × 4 níveis (CHEFE, SÊNIOR, JÚNIOR, TESTER), abaixo de ~~~ÁREAS~~~:
🎧 ATENDENTE · 💰 VENDEDOR · 🛠️ SUPORTE TÉCNICO · 💻 PROGRAMADOR · 🎨 DESIGNER · 📣 DIVULGADOR · 🎉 EVENTOS · 🧲 RECRUTADOR · 🤝 PARCERIAS · 📱 SOCIAL MEDIA
- Todos veem a categoria STAFF. ATENDENTE, VENDEDOR e SUPORTE TÉCNICO (todos os níveis) atendem tickets e aprovam comprovantes.
- SÊNIOR: apagar mensagens. CHEFE: apagar mensagens, castigo, mover/mutar na call, auditoria.

## Pagamento
- `/configpix chave nome cidade` (só o dono, uma vez). Telefone no formato +5511999999999.
- `/notinha valor produto cliente` gera PIX chave + copia e cola (com o valor) + QR Code + botão de copiar pro celular.
- `/comprovante imagem` o cliente manda o print; vai pro #comprovantes com ✅ Aprovar, ⏳ Deixar pendente e ❌ Cancelar. **Só o dono decide** (no Discord ou na aba Clientes do site). Pendente manda DM: "Aguarde o usuário do PIX ficar on em até 3 horas". Aprovar dá o cargo CLIENTE BOT PAGO.

## /bot (só o dono)
Abre uma caixa pra escrever (pode pular linha). Opções: canal, imagem, cargo pra marcar, embed.

## Site: clientes, pedidos e vitrine
- Aba **Clientes** (dono): comprovantes com foto e os 3 botões; definir o cliente de cada bot (ID ou @, dias, somar dias, e se pode mudar foto/banner/bio); responder pedidos.
- **Meus bots** (cliente): timer ao vivo, barra do tempo, editar o que foi liberado e mandar pedidos. O dono recebe DM a cada pedido; o cliente recebe DM quando responde, 1 dia antes de vencer e quando vence.
- **Servidores com nossos bots**: o dono adiciona pelo ID; o site mostra foto, banner, descrição, membros, online e um convite permanente que o bot cria e confere sozinho.
- O topo do site mostra o **apelido do servidor** e o **cargo mais alto** de quem está logado.

## Sistemas do BOT1 (pro cliente usar no servidor dele)
Só o BOT1 tem (mude com a variável opcional `BOTS_SISTEMAS`, ex: `1,3`).
**Obrigatório:** ligar "Intenção dos membros do servidor" no Developer Portal do BOT1.
- Ticket: `/ticket geral` (equipe, logs, categoria padrão) · `/ticket adicionar|editar|remover|tipos` (até 25 tipos, cada um com categoria e equipe próprias) · `/ticket aparencia` (título, texto, banner, cor, menu ou botões) · `/ticket painel` · `/ticket fechamento` (quem pode fechar: quem abriu + equipe, só a equipe, ou só cargos escolhidos; admins sempre podem). Os painéis postados se atualizam sozinhos. Padrão: Atendimento Geral, Recursos, Comando, Alistamento com o texto "FAVOR DONO DO SERVIDOR CONFIGURAR AQUI".
- `/boasvindas configurar entrada saida cargo mensagem imagem`, `/boasvindas testar`, `/boasvindas desativar`. Texto aceita {membro} {servidor} {total}.
- `/embed criar canal cor imagem miniatura cargo` e `/embed editar link`.

## store.ai (IA no bot oficial e no site)
**Variáveis:** `GEMINI_API_KEY` (crie em aistudio.google.com → Get API key). Opcionais: `GEMINI_MODELO`, `GEMINI_MODELO_IMAGEM`, `IA_IMAGENS=nao` pra desligar criação de imagens.
**Developer Portal do bot oficial:** ligue "Intenção de conteúdo de mensagem" (sem ela, só responde quando marcada).
- Site: `/ia` (chat com histórico e feedback 👍👎), `/ia#planos` (pedir acesso), `/ia#admin` (dono aprova, muda plano, vê feedback).
- Discord: `/ia canal` libera canais; `/ia autorizar @pessoa plano`; `/ia remover`; `/ia lista`. Fora dos canais liberados, responde só quando marcada.
- Planos por dia: FREE 20 msgs/3 códigos · MÉDIO 60/12 · MEGA 1300/50. Dono é ilimitado. Zera à meia-noite (Brasília).
- Conversa e código: plano grátis do Gemini. Imagens da internet: Openverse (grátis). Criar/editar imagem: precisa de cobrança ativa no Google AI Studio.

## Ticket completo do BOT12 (variável opcional `BOTS_TICKETPRO`, padrão `12`)
**Developer Portal do BOT12:** ligue "Intenção de conteúdo de mensagem" (pro transcript ter o texto das mensagens).
- `/ticket painel criar · editar · opcao · editar-opcao · remover-opcao · postar · apagar` — vários painéis, menu ou botões, banner, cor.
- `/ticket permissao cargo ver atender` — quem vê e quem atende (sem cargo = lista).
- `/ticket config logs categoria espera fechar_em` — transcripts, categoria, tempo de espera (padrão 15 min), segundos até apagar (padrão 30).
- `/ticket resumo`.
- No ticket: Assumir atendimento · Renomear · Marcar resolvido (confirma, gera transcript HTML no log e manda pro cliente) · Mais ações (adicionar/remover membro, chamar o usuário, devolver pra fila).
- `/cargos` lista todos os cargos do servidor (só o dono do servidor e o dono da BOTS STORE).

## ☁️ Host de bots (bot dos comandos)
Os bots dos clientes rodam no **agente de host** (pasta `host-agente`, no seu PC ou numa VPS), não no Render.
- Variável nova no Render: `HOST_AGENT_KEY` (a mesma senha do `config.json` do agente).
- `/host painel` cria o canal ☁️┃host com os botões **Colocar bot online** e **Meus bots**.
- `/host arquivo bot arquivo` envia o .zip/.py/.js/.jar (só o dono do bot).
- Dono: `/host admin gerarkey · lista · desativar · reativar · excluir · sistema · status`.
- Máximo de 5 bots por pessoa. As variáveis (env) ficam só no agente.

## 🛡️ Segurança + Backup (BOT12, o mesmo do ticket completo)
**Developer Portal desse bot:** ligue "Server Members Intent" e "Message Content Intent". No servidor: cargo dele no TOPO e com Administrador.
- `/backup ativar` (no canal privado de backup) · `/backup agora` · `/backup desativar`
- `/construir` — recria cargos/canais/categorias que sumiram, devolve permissões e cargos dos membros
- `/seguranca status` · `/seguranca ligar protecao ligado`
- Só o dono do servidor e o dono da BOTS STORE usam.
- Anti-nuke: 3 exclusões em 15s, 5 criações em 15s, 3 bans/kicks em 20s → tira cargos perigosos + castigo 1h.
- Anti-spam: flood, repetição, muitas marcações, comandos de bot em massa.
- Anti-link: convite de outro servidor (3x = castigo) e link/servidor +18 (castigo 24h).
- Bots de log nunca são punidos por mandar muito num canal só.

## ✨ Sistemas do BOT12 (variável opcional `BOTS_EXTRAS`, padrão `12`)
- `/config convites|portaria|verificacao|jogo|atualizacoes|spoiler|avaliacao|banidos|desligar|ver`
- `/editar sistema` — título, descrição, imagem, cor e rodapé de cada sistema (painéis atualizam sozinhos)
- `/listarcg` — lista cada cargo com os membros (@cargo / > membros / ----)
- `/sorteio` · `/votacao` · `/atualizacao` · `/spoiler` · `/mensagem canal` · `/avaliacoes`
- Verificação Roblox: código de 4 palavras na bio, vale 10 min, só a pessoa vê.

## 👮 Polícia Federal do BOT13 (variável opcional `BOTS_POLICIA`, padrão `13`)
No servidor da polícia, um administrador usa **`/montarpf`** (o bot precisa de **Administrador** e ficar no **topo** dos cargos).
Ele cria/ajusta todos os cargos (Direção, patentes, Acadepol, C.O.T., C.A.O.P., G.T.M., P.F.I., cursos e táticos),
as categorias e canais com as permissões certas. Pode rodar de novo: só cria o que falta e corrige as permissões.
- Fluxo do registro: a pessoa se registra e vira **👤 Membro**; quando aprovam, sai de Membro e ganha **👮 Departamento da PF 👮** + a patente.
- Cada unidade vê só a própria categoria; o comando geral (Prefeitura → Delegado) vê e fala em tudo.
- `/montarpf` também envia os painéis (boas-vindas, registro e solicitar curso) se ainda não existirem.
- `/painelpf` reenvia um painel · `/pfconfig` define quem aprova registros/cursos, quem pode pedir curso e os canais.
- `/postar` envia mensagens bonitas (embed ou texto, cor, imagem) nos canais de código, manual etc. · `/editarpost` edita · `/formatos` mostra **negrito**, # título, > citação…
- Atendimento (ticket) no canal 「🎫」atendimento: Denúncia Civil, Denúncia contra a PF (só o comando vê), Denúncia Discord e Dúvidas Gerais. Ao fechar, a conversa vai em .txt pro 「📁」logs-tickets.
- O `/montarpf` tira Administrador/permissões de staff do @everyone e faz canais antigos nas categorias da PF seguirem as permissões da categoria.
