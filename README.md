<div id="top" align="center">

<br />

<img src="assets/icons/icon.png" alt="OX Music logo" width="104" height="104" />

<h1>OX Music</h1>

<p><strong>A fast, distraction-free music player for Linux and Windows.</strong></p>

<p>
  Instant catalog discovery, canvas-rendered word-by-word karaoke lyrics, cover-reactive visuals,<br />
  local library support, and studio-grade audio controls in one sleek desktop app.
</p>

<p>
  <a href="https://github.com/byarjun/OX-Music/releases"><img src="https://img.shields.io/badge/Version-1.17.1--beta.9-e11d48?style=for-the-badge" alt="Version 1.17.1-beta.9" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0--only-22c55e?style=for-the-badge" alt="License GPL-3.0-only" /></a>
  <a href="#platforms"><img src="https://img.shields.io/badge/Linux%20%7C%20Windows-Desktop%20%2B%20Web-18181b?style=for-the-badge" alt="Platforms: Linux and Windows" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Electron-43-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron 43" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 7" />
  <img src="https://img.shields.io/badge/pnpm-11-F69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm 11" />
</p>

<p>
  <a href="https://github.com/byarjun/OX-Music/releases">Releases</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="https://github.com/byarjun/OX-Music/issues">Issues</a> ·
  <a href="https://github.com/byarjun/OX-Music/discussions">Discussions</a>
</p>

</div>

<br />

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Home</strong><br />
      <img src="assets/screenshots/home.jpg" alt="OX Music Home screen" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Fullscreen Canvas Lyrics</strong><br />
      <img src="assets/screenshots/fullscreen-lyrics.jpg" alt="OX Music Fullscreen Canvas Lyrics" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Artist Page</strong><br />
      <img src="assets/screenshots/artist.jpg" alt="OX Music Artist page" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Album View</strong><br />
      <img src="assets/screenshots/album.jpg" alt="OX Music Album view" width="100%" />
    </td>
  </tr>
</table>

---

## Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <strong>Word-by-Word Karaoke Lyrics</strong><br /><br />
      Hardware-accelerated Canvas renderer with syllable sweep timing, depth-of-field blur, and a multi-provider <code>lyrics-v2</code> engine backed by compressed SQLite.
    </td>
    <td width="33%" valign="top">
      <strong>Discovery &amp; Music Servers</strong><br /><br />
      Instant search and personalized listening shelves alongside full support for Subsonic, OpenSubsonic, Navidrome, and Jellyfin servers.
    </td>
    <td width="33%" valign="top">
      <strong>Studio-Grade Audio</strong><br /><br />
      Switch between desktop <strong>MPV</strong> and <strong>Web Audio</strong> engines with a 12-band equalizer, gapless playback, crossfade, and waveform scrubbing.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <strong>Cover-Reactive Interface</strong><br /><br />
      Dynamic album-palette backdrops, motion covers, Butterchurn and spectrum visualizers, custom CSS themes, and clean frameless window chrome.
    </td>
    <td width="33%" valign="top">
      <strong>Local Library &amp; Tags</strong><br /><br />
      Fast local folder scanning with embedded artwork, metadata tag reading and editing, playlists, favorites, and offline-aware UI states.
    </td>
    <td width="33%" valign="top">
      <strong>Desktop &amp; Remote Control</strong><br /><br />
      Companion remote-control web app, Linux MPRIS media keys, Discord Rich Presence, DLNA casting, native tray controls, and cache monitor.
    </td>
  </tr>
</table>

---

## Platforms

| Platform | Formats | Notes |
| --- | --- | --- |
| **Linux** | `AppImage` · `.deb` · `.tar.xz` | Native tray, MPRIS media controls, Wayland/X11 frameless chrome, fullscreen sync |
| **Windows** | `NSIS Installer` · `ZIP` · `MSIX` | Native tray, taskbar controls, desktop &amp; Store packaging |
| **Web / PWA** | Self-hosted bundle (`pnpm run build:web`) | Companion remote UI and browser playback experience |

---

## Features

| Area | Capabilities |
| --- | --- |
| **Playback Engines** | MPV (`node-mpv`) and Web Audio backends, gapless playback, crossfade, 12-band equalizer, waveform scrubbing |
| **Lyrics Engine** | Multi-provider `lyrics-v2` pipeline, alternate lyrics search, manual preference saving, gzip-compressed SQLite cache |
| **Library &amp; Servers** | Local folders with tag editing, Subsonic / OpenSubsonic / Navidrome / Jellyfin, smart &amp; custom playlists, favorites |
| **Visuals &amp; Themes** | Motion covers, Butterchurn &amp; audio-reactive spectrum visualizers, dynamic palette backdrops, custom CSS themes |
| **Integrations** | Remote-control web UI, Linux MPRIS, Discord Rich Presence, DLNA casting, built-in system &amp; cache monitor |
| **Desktop Polish** | Automatic beta updates, global hotkeys, sleep timer, frameless window controls, native tray support |

---

## Architecture

```mermaid
flowchart LR
    UI["Renderer (React 19 + Canvas Lyrics)"] <--> IPC["Preload IPC Bridge"]
    IPC <--> MAIN["Main Process (Electron 43)"]
    MAIN --> AUDIO["MPV / Web Audio Engine"]
    MAIN --> DB["SQLite Lyrics Cache (gzip)"]
    MAIN --> API["Local Express API (127.0.0.1)"]
    MAIN --> INT["MPRIS / Remote UI / DLNA"]
```

---

## Quick Start

### Prerequisites

- **[Node.js](https://nodejs.org/)** `23+`
- **[pnpm](https://pnpm.io/)** `11+`
- *(Optional)* **mpv** installed locally for the desktop MPV audio backend

### Clone &amp; Run

```bash
git clone https://github.com/byarjun/OX-Music.git
cd OX-Music
pnpm install
pnpm run dev
```

<details>
<summary><strong>Scripts</strong></summary>

<br />

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start Electron app in development mode with HMR |
| `pnpm run web` | Run embedded backend + web dev server (`http://localhost:5174`) |
| `pnpm run build` | Build Electron bundles (`main`, `preload`, `renderer`) and remote web UI |
| `pnpm run build:electron` | Build Electron bundles only |
| `pnpm run build:web` | Build standalone web / PWA bundle |
| `pnpm run package:dev` | Create an unpacked local production build |
| `pnpm run typecheck` | Run Node and Web TypeScript checks |
| `pnpm run lint-code` | Run ESLint with `--max-warnings=0` |
| `pnpm run lint-styles` | Run Stylelint on all CSS/SCSS modules |
| `pnpm exec vitest run __tests__/ --exclude '**/.wine/**'` | Run the Vitest test suite |

</details>

<details>
<summary><strong>Configuration (.env.example)</strong></summary>

<br />

Copy `.env.example` to `.env` only if you want to connect your own optional services. Everything works locally with all values left empty.

- `OX_BACKEND_TOKEN` - bearer token for the embedded local API (auto-generated at launch when omitted)
- `OX_ENABLE_DEVTOOLS` - set to `1` to enable DevTools in packaged builds
- `OX_ANALYTICS_URL` - optional analytics worker endpoint
- `OX_SENTRY_DSN` - optional Sentry DSN for error reporting
- `FEEDBACK_APPS_SCRIPT_URL`, `LYRICS_REPORT_APPS_SCRIPT_URL`, `LYRICS_REPORT_WEBHOOK_SECRET` - optional webhook endpoints for feedback and lyrics reports

Additional guides:

- [Custom Themes Guide](docs/CUSTOM_THEMES.md)
- [Environment Settings Reference](docs/ENV_SETTINGS.md)

</details>

<details>
<summary><strong>Project Structure</strong></summary>

<br />

```text
src/
  main/         Electron main process, IPC, embedded backend, lyrics-v2 engine
  preload/      Typed contextBridge IPC layer
  renderer/     React UI (feature-sliced across 33 modules in features/)
  remote/       Companion remote-control web app
  shared/       Cross-process types, themes, hooks, and UI primitives
  i18n/         Localization resources
  types/        Ambient TypeScript declarations
assets/         App icons, bundled fonts, installer script, MSIX assets, README screenshots
build/          electron-builder configs, Linux metainfo, MSIX manifest
config/         Vite/Vitest configs and custom Vite plugins
docs/           User documentation (CUSTOM_THEMES.md, ENV_SETTINGS.md)
scripts/        Build, AppStream, MSIX, and web launch helpers
__tests__/      Vitest unit and integration tests
```

</details>

---

## Contributing

Contributions, bug reports, and feature ideas are welcome.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a large pull request (Conventional Commits enforced via Commitlint).
- Report security issues privately per [SECURITY.md](SECURITY.md).
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).

---

## License &amp; Attribution

Licensed under the **[GNU General Public License v3.0](LICENSE)** (`GPL-3.0-only`).

OX Music is a modified fork originally derived from [Feishin](https://github.com/jeffvli/feishin) by jeffvli (originally based on [Sonixd](https://github.com/jeffvli/sonixd)), modified and expanded in 2026 by OX Music contributors. It also incorporates ideas inspired by Echo Music and lyrics integration from upstream open-source projects including [LRCGET](https://github.com/tranxuanthang/lrcget). All third-party dependencies, APIs, and protocols remain the property of their respective authors.

---

<div align="center">

<a href="#top">Back to top</a> ·
<a href="https://github.com/byarjun/OX-Music/releases">Releases</a> ·
<a href="https://github.com/byarjun/OX-Music/issues">Issues</a> ·
<a href="https://github.com/byarjun/OX-Music/discussions">Discussions</a>

</div>
