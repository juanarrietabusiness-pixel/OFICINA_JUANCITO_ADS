# Publicar la oficina en Cloudflare

Todo se hace desde el navegador. Nada de esto se ha corrido todavía.

## Lo que ya está

- La base de datos `oficina-db` ya existe en la cuenta de Cloudflare de Juancito Ads (vacía). Su id está en
  `wrangler.jsonc`.
- El flujo `.github/workflows/desplegar.yml` verifica (pruebas + build), aplica las migraciones y publica el Worker
  `oficina-juancito-ads`. Corre al unir a `main` o a mano.

## Lo que falta, una sola vez

### 1. Dos secretos en GitHub (para que el flujo pueda publicar)

GitHub → este repositorio → Settings → Secrets and variables → Actions → New repository secret:

| Nombre | Qué es |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | El id de la cuenta de Cloudflare de Juancito Ads |
| `CLOUDFLARE_API_TOKEN` | Un token de Cloudflare con permiso «Edit Cloudflare Workers» y D1 (dash.cloudflare.com → My Profile → API Tokens → Create Token) |

### 2. Publicar por primera vez

Unir la rama a `main` (o Actions → Desplegar → Run workflow). Al terminar, la oficina queda en
`https://oficina-juancito-ads.<tu-subdominio>.workers.dev`. Todavía no deja entrar: faltan sus secretos.

### 3. Los secretos del Worker

Cloudflare → Workers & Pages → `oficina-juancito-ads` → Settings → Variables and Secrets → Add (tipo «Secret»):

| Nombre | Qué poner | Obligatorio |
|---|---|---|
| `SECRETO_SESION` | Un texto al azar de 40 letras o más. Firma tu sesión y cifra las llaves de despertar. **No lo cambies después**: dejaría de poder leer las llaves guardadas | Sí |
| `CLAVE_ADMIN` | La clave con la que entras al panel (10 letras o más) | Sí |
| `META_API_KEY` | Las llaves del chat (también `OPENAI_API_KEY` y `XAI_API_KEY`) | No: es más fácil pegarlas en Ajustes → API y tokens |
| `ANTHROPIC_API_KEY` | Igual que la de arriba | No |
| `SENAL_TOKEN` | Un texto al azar de 24 letras o más, para que otro sistema avise a la oficina | Más adelante |

### 4. Un dominio propio (opcional)

Workers & Pages → `oficina-juancito-ads` → Settings → Domains & Routes → Add → Custom domain, por ejemplo
`oficina.juancitoads.com`.

## Comprobar que quedó bien

1. Abrir la dirección: sale la pantalla de «Clave».
2. Entrar: se ve la oficina con 3 islas y 12 agentes.
3. Ajustes → Bitácora: aparece lo que vayas haciendo.

## Volver atrás

Cloudflare → el Worker → Deployments → elegir la versión anterior → Rollback. La base de datos no se toca.
