# BOTS STORE

Site + até ~15 bots do Discord rodando juntos num Web Service do Render.

## Arquivos
- `index.js` — servidor (site, login com Discord, API e os bots)
- `public/` — o site (`index.html`, `style.css`, `app.js`)
- `public/logo.png` — **coloque sua logo aqui** (quadrada, PNG). Sem ela aparece "BS".
- Cores do site: no começo do `public/style.css` (`--cor` e `--cor2`).

## Variáveis de ambiente (Render → Environment)

| Variável | O que é |
|---|---|
| `TOKEN_1` … `TOKEN_15` | Token de cada bot |
| `CLIENT_ID` | ID da aplicação do **bot principal** (o mesmo do `TOKEN_1`, por exemplo) |
| `CLIENT_SECRET` | Client Secret dessa mesma aplicação (aba OAuth2) |
| `GUILD_ID` | ID do servidor pra onde as pessoas são puxadas |
| `SESSION_SECRET` | Qualquer texto longo e aleatório (mantém o login depois de reiniciar) |
| `ADMIN_USERNAMES` | Opcional. Padrão: `xxsamucaxx0470`. Separe vários com vírgula |
| `ADMIN_IDS` | Opcional e mais seguro: seu ID do Discord |
| `INVITE_URL` | Opcional. Link de convite do servidor (botão "Abrir servidor") |
| `STATUS_TEXTO` | Opcional. Texto do "Jogando ..." |
| `PUBLIC_URL` | Só se usar domínio próprio. No Render ele já pega sozinho |

## Configurar no Discord (Developer Portal)
1. Na aplicação do **bot principal** → **OAuth2** → **Redirects**, adicione:
   `https://SEU-SITE.onrender.com/auth/callback`
2. Copie o **Client ID** e o **Client Secret** dessa aplicação pro Render.
3. Esse bot principal precisa estar **dentro do servidor** do `GUILD_ID`, com a permissão
   **Criar convite**, e o cargo dele acima dos cargos que ele vai dar.
4. Os outros bots só precisam do token.

## Render
- Build command: `npm install`
- Start command: `npm start`
- Cadastre `https://SEU-SITE.onrender.com/health` no UptimeRobot (a cada 5 min) pro site não dormir.

## Limites do Discord
- Nome do bot (@): no máximo 2 trocas por hora.
- Bio: até 400 caracteres.
- Foto e banner: PNG, JPG, GIF ou WEBP.
