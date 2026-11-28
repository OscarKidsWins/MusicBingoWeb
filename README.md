# Bingo Party 🎵🎱

Web para jugar al **bingo musical** y al **bingo clásico (90 bolas)** con el móvil.

- El **organizador** crea la partida y recibe un código (y un QR).
- Los **jugadores** entran en la web, ponen el código y su nombre, y les toca un cartón al azar.
- **Bingo musical**: la playlist se carga desde CSV, TXT, Spotify o escribiéndola. El organizador la pone en
  Spotify en un altavoz y marca (o la web apunta sola, si conecta Spotify) las canciones que suenan.
- **Bingo clásico**: el organizador saca las bolas (a mano o automático cada X segundos) y en cada móvil sale
  la bola con animación, sonido y voz ("El 23, dos, tres").
- Al cantar **línea** o **bingo**, el organizador ve si es correcto (la web lo comprueba) y da el premio:
  todos los móviles lo anuncian con confeti.

Hecho con React + Vite + TypeScript. Los datos van en Firebase (Firestore + inicio de sesión anónimo), en el
plan gratuito. Se publica gratis en GitHub Pages.

## Probar en tu ordenador

```powershell
npm install
npm run dev
```

Abre http://127.0.0.1:5173. Sin configurar Firebase funciona en **modo local**: la partida se comparte solo
entre pestañas del mismo navegador (cada pestaña es un jugador distinto). Sirve para probar.

## Configurar Firebase (una vez)

Se usa tu proyecto `bingo-musical-709e7`.

1. [Consola de Firebase](https://console.firebase.google.com/) → tu proyecto → ⚙️ Configuración del proyecto →
   *Tus apps* → **Añadir app → Web**. Copia `apiKey` y `appId`.
2. Copia `.env.example` a `.env.local` y rellena `VITE_FIREBASE_API_KEY` y `VITE_FIREBASE_APP_ID`.
3. **Authentication** → Método de acceso → activa **Anónimo**.
4. **Firestore Database** → crea la base de datos (si no existe) → pestaña **Reglas** → pega el contenido de
   [`firestore.rules`](firestore.rules) y publica.
5. **Authentication → Configuración → Dominios autorizados**: añade `127.0.0.1` y `TU_USUARIO.github.io`.

## Importar desde Spotify pegando el enlace

En Spotify: **⋯ → Compartir → Copiar enlace** de una playlist o álbum público, y pegarlo en la pestaña
**Spotify** al crear la partida. No hace falta cuenta ni Premium.

Funciona con un Cloudflare Worker gratuito ([`worker/`](worker/)) que lee la página pública de "insertar" de
Spotify. Límites: **100 canciones como máximo por lista** (se pueden pegar varias), y no es una vía oficial
de Spotify, así que podría dejar de funcionar si Spotify cambia esa página. Alternativa: exportar a CSV con
exportify.net.

Para volver a publicar el Worker tras cambiarlo:

```powershell
cd worker
npx wrangler deploy
```

La URL del Worker va en `VITE_PLAYLIST_PROXY_URL` (en `.env.local` y en las variables del repositorio).
Si cambias el dominio de la web, añádelo a `ALLOWED_ORIGINS` en `worker/src/index.js`.

### Spotify con cuenta (opcional, requiere Premium)

Para ver tus playlists y que la web apunte sola la canción que suena hace falta la Web API de Spotify, que
desde 2026 solo se puede activar con una cuenta **Premium**. Con una app de Spotify Developer con Web API,
añade como Redirect URIs `http://127.0.0.1:5173/` y `https://TU_USUARIO.github.io/MusicBingoWeb/`, y pon su
Client ID en `VITE_SPOTIFY_CLIENT_ID`.

## Pantalla completa

Cada pantalla de juego tiene un botón **⛶** para ponerla a pantalla completa (Android y ordenador). En iPhone
Safari no lo permite: hay que usar **Compartir → Añadir a pantalla de inicio** y abrirla desde ese icono.
Mientras se juega, la pantalla no se apaga sola (si el navegador lo permite).

## Formatos de playlist

- **TXT**: una canción por línea, `Título - Artista` o `Título, Artista` (se puede elegir que el artista vaya primero).
- **CSV**: con cabecera; reconoce columnas como `Track Name`/`Título` y `Artist Name(s)`/`Artista`
  (vale el CSV de Exportify, Excel o Google Sheets). Sin cabecera: 1ª columna título, 2ª artista.

## Dirección principal: https://bingoparty.pages.dev

La web está publicada en **Cloudflare Pages** (gratis), en el proyecto `bingoparty`.
Para publicar los cambios allí (usa los valores de `.env.local`):

```powershell
npm run deploy
```

(La primera vez en un ordenador nuevo hay que iniciar sesión con `npx wrangler login`.)

## Copia en GitHub Pages

1. Crea un repositorio en GitHub llamado `MusicBingoWeb` y sube el proyecto a la rama `main`.
2. En el repositorio: **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables**: crea `VITE_FIREBASE_API_KEY`,
   `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` y `VITE_SPOTIFY_CLIENT_ID`
   con los mismos valores que en `.env.local`.
4. Cada vez que subas cambios a `main`, se publica sola en `https://TU_USUARIO.github.io/MusicBingoWeb/`.

(La `apiKey` de una app web de Firebase no es secreta: va dentro de la web. Lo que protege los datos son las
reglas de `firestore.rules`.)

## Estructura

```
src/
  lib/backend.ts     datos: Firebase o modo local
  lib/bingo.ts       códigos, cartones (musical y 90 bolas) y comprobación de línea/bingo
  lib/importers.ts   lectura de CSV / TXT
  lib/spotify.ts     Spotify: inicio de sesión, playlists, canción que suena
  lib/sound.ts       sonidos y voz
  pages/             Inicio, Crear, Organizador (Host), Jugador (Play)
  components/        bolas, cartones, importador de canciones
```
