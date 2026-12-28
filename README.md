<div align="center">

<img src="assets/icons/icon.png" alt="OX Music logo" width="96" height="96" />

# OX Music

**A fast, distraction-free desktop music player built for immersion.**

Instant catalog discovery, canvas-rendered word-by-word karaoke lyrics, dynamic album-driven visuals, local library support, and studio-grade playback controls - all in one sleek cross-platform app.

[![Version](https://img.shields.io/badge/version-1.17.1--beta.9-e11d48?style=flat-square)](https://github.com/byarjun/OX-Music/releases)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-22c55e?style=flat-square)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-43-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS-18181b?style=flat-square)](#getting-started)

[Screenshots](#screenshots) · [Features](#features) · [Getting Started](#getting-started) · [Configuration](#configuration) · [Project Structure](#project-structure) · [Contributing](#contributing)

</div>

<br />

<div align="center">
  <img src="assets/screenshots/home.jpg" alt="OX Music Home screen with personalized discovery, Jump back in, Albums for you, audio-reactive visuals, and live synced lyrics sidebar" width="100%" />
</div>

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/fullscreen-lyrics.jpg" alt="Fullscreen canvas lyrics view with dynamic ambient backdrop and word-by-word karaoke highlight" width="100%" />
      <br />
      <strong>Fullscreen Canvas Lyrics</strong><br />
      <sub>Word-by-word karaoke sweep, depth-of-field blur, and ambient cover-matched lighting</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/artist.jpg" alt="Artist detail page with circular portrait hero backdrop, Top Songs, Albums grid, and right-sidebar synced lyrics" width="100%" />
      <br />
      <strong>Artist Pages</strong><br />
      <sub>Adaptive hero gradients, top songs, discography shelves, and quick listening actions</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="assets/screenshots/album.jpg" alt="Album detail page with rich metadata, explicit track badges, highlighted active track, and live synced lyrics panel" width="85%" />
      <br />
      <strong>Album View</strong><br />
      <sub>Cover-matched atmospheric backdrop, full track metadata, and persistent right-sidebar lyrics</sub>
    </td>
  </tr>
</table>

---

## Features

| Area | What you get |
| --- | --- |
| **Discovery & Servers** | Instant search, personalized home feed (`Jump back in`, `Albums for you`, `Frequent listening`), plus Subsonic, OpenSubsonic, Navidrome, and Jellyfin support. |
| **Synced & Karaoke Lyrics** | Custom hardware-accelerated **Canvas lyrics renderer** with word-by-word timing, depth-of-field blur, ambient backdrop, and a multi-provider `lyrics-v2` engine backed by compressed SQLite caching. |
| **Playback & Audio** | Desktop **MPV** and **Web Audio** engines, built-in **12-band equalizer**, gapless queue management, floating pill player bar, and reactive visualizers (Butterchurn & spectrum). |
| **Rich Visual Experience** | Dynamic cover-palette backdrops, motion covers, smooth transitions, customizable themes (`docs/CUSTOM_THEMES.md`), and crisp frameless window chrome. |
| **Local Library** | Fast local folder scanning, embedded artwork & tag reading/editing, custom playlists, favorites, and offline-aware UI states. |
| **Integrations** | Companion remote-control web UI, Linux/macOS **MPRIS** media keys, **Discord Rich Presence**, **DLNA** casting, and built-in system/cache monitor. |
| **Desktop Polish** | Automatic beta updates, native tray controls, fullscreen lyrics sync, and Linux/Windows/Microsoft Store (MSIX) packaging. |

---

## Tech Stack

- **Desktop shell:** Electron 43, electron-vite, electron-builder
- **Frontend:** React 19, TypeScript 5.9, Mantine 9, Zustand, TanStack Query, React Router 7
- **Audio & visuals:** Web Audio API, MPV (`node-mpv`), WaveSurfer.js, Butterchurn, HTML5 Canvas & WebGL shaders
- **Backend & storage:** Embedded local Express API (`127.0.0.1`), SQLite lyrics cache with gzip compression, `electron-store`
- **Tooling & QA:** pnpm 11, Vite 7, Vitest, ESLint 9, Stylelint, Prettier, Commitlint

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) `23+`
- [pnpm](https://pnpm.io/) `11+`
- *(Optional)* `mpv` installed locally if using the desktop MPV playback engine

### Run from Source

```bash
git clone https://github.com/byarjun/OX-Music.git
cd OX-Music
pnpm install
pnpm run dev
```

### Common Scripts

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

### Downloads

Pre-built desktop releases are published on the [Releases page](https://github.com/byarjun/OX-Music/releases).

---

## Configuration

Copy `.env.example` to `.env` if you want to connect your own optional services (all values are optional and empty by default):

- `OX_BACKEND_TOKEN` - bearer token for the embedded local API (auto-generated at launch if omitted)
- `OX_ENABLE_DEVTOOLS` - set to `1` to enable DevTools in packaged builds
- `OX_ANALYTICS_URL` - optional analytics worker endpoint
- `OX_SENTRY_DSN` - optional Sentry DSN for error reporting
- `FEEDBACK_APPS_SCRIPT_URL`, `LYRICS_REPORT_APPS_SCRIPT_URL`, `LYRICS_REPORT_WEBHOOK_SECRET` - optional webhook endpoints for feedback and lyrics reports

For theming and first-run web overrides, see:

- [Custom Themes Guide](docs/CUSTOM_THEMES.md)
- [Environment Settings Reference](docs/ENV_SETTINGS.md)

---

## Project Structure

```text
src/
  main/         Electron main process, IPC, embedded backend, lyrics-v2 engine
  preload/      Typed contextBridge IPC layer
  renderer/     React UI (feature-sliced across 33 modules in features/)
  remote/       Companion remote-control web app
  shared/       Cross-process types, themes, hooks, and UI primitives
  i18n/         Localization resources
  types/        Ambient TypeScript declarations
assets/         App icons, bundled fonts, installer script, MSIX assets, and README screenshots
build/          electron-builder configs, Linux metainfo, macOS entitlements, MSIX manifest
config/         Vite/Vitest configs and custom Vite plugins
docs/           User documentation (CUSTOM_THEMES.md, ENV_SETTINGS.md)
scripts/        Build, AppStream, MSIX, and web launch helpers
__tests__/      Vitest unit and integration tests
```

---

## Contributing

Contributions, bug reports, and ideas are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

1. Fork the repository and create a feature branch.
2. Follow Conventional Commits (enforced via Commitlint).
3. Run linting and relevant tests before submitting.

---

## License & Attribution

Licensed under the [GNU General Public License v3.0](LICENSE).

OX Music is a modified fork originally derived from [Feishin](https://github.com/jeffvli/feishin) by jeffvli (originally based on [Sonixd](https://github.com/jeffvli/sonixd)), modified and expanded in 2026 by OX Music contributors. It also incorporates ideas inspired by Echo Music and lyrics integration from upstream open-source projects including [LRCGET](https://github.com/tranxuanthang/lrcget). All third-party dependencies, APIs, and protocols remain the property of their respective authors.
