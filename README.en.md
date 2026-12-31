<p align="center">
  <a href="README.md">简体中文</a> · <b>English</b>
</p>

<p align="center">
  <img src="docs/screenshots/hero-en.png" alt="BiliMux: favorites and cache, ready to play as MP4" width="900" />
</p>

<p align="center">
  <a href="https://github.com/W-David/bilimux/releases/latest">
    <img src="https://img.shields.io/github/v/release/W-David/bilimux?style=flat-square" alt="Latest release" />
  </a>
  <a href="https://github.com/W-David/bilimux/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/W-David/bilimux?style=flat-square" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2f2f33?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/stack-Electron%2045%20%C2%B7%20Vue%203%20%C2%B7%20TypeScript-2f2f33?style=flat-square" alt="Electron 45 · Vue 3 · TypeScript" />
</p>

<!-- latest-downloads:start -->
<p align="center">
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0-setup.exe">
    <img src="https://img.shields.io/badge/Windows-x64-2f2f33?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows x64" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0.dmg">
    <img src="https://img.shields.io/badge/macOS-Apple%20Silicon-2f2f33?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS Apple Silicon" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0.AppImage">
    <img src="https://img.shields.io/badge/Linux-AppImage-2f2f33?style=for-the-badge&logo=linux&logoColor=white" alt="Download Linux AppImage" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/bilimux_2.3.0_amd64.deb">
    <img src="https://img.shields.io/badge/Linux-deb-2f2f33?style=for-the-badge&logo=debian&logoColor=white" alt="Download Linux .deb" />
  </a>
</p>
<!-- latest-downloads:end -->

<p align="center">
  <a href="#why-i-built-bilimux">Motivation</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#workflow">Workflow</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#development">Development</a> ·
  <a href="#tech-stack">Tech Stack</a> ·
  <a href="#data-and-privacy">Data and Privacy</a>
</p>

---

## What is BiliMux?

BiliMux is a cross-platform desktop app built with Electron for Windows, macOS, and Linux. It brings Bilibili favorites, anime, cinema, and local client cache into one workspace: sign in to batch-download and mux MP4s, or scan local cache for one-click conversion.

## Why I built BiliMux

- **Video conversion**: Videos downloaded with the official Bilibili client can only be played in that client, so my goal was to turn downloaded videos into standard MP4 files — making it easier to take screenshots and edit clips.
- **Sign-in to download**: Video downloads are designed to require sign-in. Without signing in, available video streams are limited in quality and download speeds are affected.

## Screenshots

<p align="center">
  <img src="docs/screenshots/library-favorites.png" alt="Library · Favorites: stacked folder covers, video preview and episode list" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-bangumi.png" alt="Library · Anime: poster wall, preview summary and episode list" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-cinema.png" alt="Library · Cinema: movie poster wall, release dates and watch progress" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-cache.png" alt="Local cache: All / Completed / Pending filters, play and convert actions" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/tasks.png" alt="Tasks: unified download and conversion list with filters, pause, resume and history clearing" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/settings.png" alt="Settings: Other options and About section" width="900" />
</p>

## Workflow

**Download**: Sign in with QR code → pick a video in Library → choose episodes and quality → Download selected; track progress on Tasks.

**Convert**: Confirm the cache directory in Settings → Video conversion → Library → Local cache → Cache scan → Convert.

## Installation

Use the buttons at the top to download the latest version directly, or pick another version from [Releases](https://github.com/W-David/bilimux/releases):

| Platform | Architecture  | Package                 |
| -------- | ------------- | ----------------------- |
| Windows  | x64           | NSIS installer (`.exe`) |
| macOS    | Apple Silicon | DMG (`.dmg`)            |
| Linux    | x64           | AppImage and deb        |

Windows and Linux can check for updates in-app; the macOS build is unsigned and must be installed manually. If macOS reports the app is damaged on first launch, run:

```bash
sudo xattr -rd com.apple.quarantine /Applications/BiliMux.app
```

## Development

Requires Node.js >= 22 and pnpm >= 12.

```bash
pnpm install
pnpm dev          # hot reload, renderer on :8880
pnpm lint
pnpm typecheck
pnpm test
pnpm build        # typecheck and build to out/
pnpm build:mac    # or build:win / build:linux → dist/
```

Dev mode uses a separate `bilimux-dev` directory. Pushing a `v*` tag triggers GitHub Actions to build packages for all three platforms and create a draft release.

## Tech Stack

| Area                   | Tech                                                                |
| ---------------------- | ------------------------------------------------------------------- |
| Desktop                | Electron 45, electron-vite 6, electron-builder 26, electron-updater |
| Renderer               | Vue 3, Vue Router, Pinia, Tailwind CSS v4, Reka UI, Lucide Icons    |
| Language & build       | TypeScript, Vite 8                                                  |
| Main process & storage | got, tough-cookie, electron-store, SQLite                           |
| Media                  | GPAC MP4Box (bundled), Bilibili DASH split-stream download          |
| Testing & tooling      | ESLint 10, Prettier 3, Vitest 5                                     |

## Project Structure

| Path                          | Description                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------- |
| `src/main/`                   | Main process: app lifecycle, windows, downloads and conversions, storage, updates |
| `src/main/ipc/`               | Main-process IPC handlers                                                         |
| `src/preload/`                | contextBridge preload script                                                      |
| `src/renderer/`               | Vue 3 renderer (pages, components, stores, styles)                                |
| `src/shared/`                 | Cross-process types, IPC contracts, shared pure functions                         |
| `extra/{darwin,linux,win32}/` | Bundled MP4Box binaries per platform                                              |
| `tests/`                      | Vitest unit tests                                                                 |
| `build/`, `resources/`        | App icons and packaging resources                                                 |
| `out/`, `dist/`               | Build output and installers (git-ignored)                                         |

## Data and Privacy

- Settings, session, task history, and caches are stored under `app.getPath('userData')`.
- Media defaults to `<system videos directory>/bilibili`, with outputs in `output/convert` and `output/download`; both are configurable in Settings.
- Release builds use `bilimux`; dev mode uses `bilimux-dev`. Resetting settings keeps you signed in and does not delete downloaded files.

## Feedback

Found a bug or have a feature idea? Open an issue on [GitHub Issues](https://github.com/W-David/bilimux/issues).

## About

**rushwang** · [@W-David](https://github.com/W-David) · <cooody@163.com>

## License

Released under the [MIT License](LICENSE). The bundled MP4Box comes from [GPAC](https://gpac.io/) and is licensed under LGPL v2.1 or later; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.

## Notice

BiliMux is not affiliated with Bilibili. It is intended for personal learning and use only. Please respect Bilibili’s terms of service and do not use it for redistribution or commercial purposes.
