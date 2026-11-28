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

## Configurar Spotify (opcional, solo para el organizador)

En el [panel de Spotify for Developers](https://developer.spotify.com/dashboard) → tu app → *Edit settings* →
**Redirect URIs**, añade exactamente:

- `http://127.0.0.1:5173/` (para probar en local)
- `https://TU_USUARIO.github.io/MusicBingoWeb/` (la web publicada)

Marca la API **Web API**. En modo desarrollo, Spotify solo deja iniciar sesión a los usuarios que añadas en
*User Management*; aquí solo inicia sesión el organizador, así que añade tu cuenta.

Las listas **oficiales de Spotify** (las que crea Spotify, como "Éxitos España") no se pueden leer desde apps:
cópialas a una lista tuya o expórtalas a CSV (por ejemplo con exportify.net).

## Formatos de playlist

- **TXT**: una canción por línea, `Título - Artista` o `Título, Artista` (se puede elegir que el artista vaya primero).
- **CSV**: con cabecera; reconoce columnas como `Track Name`/`Título` y `Artist Name(s)`/`Artista`
  (vale el CSV de Exportify, Excel o Google Sheets). Sin cabecera: 1ª columna título, 2ª artista.

## Publicar en GitHub Pages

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
