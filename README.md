<div align="center">

# MX Player PC

### Modern Desktop Video Player for Windows — Reimagined with Electron, React, TypeScript & FFmpeg

[![Live Website](https://img.shields.io/badge/Live_Website-mx--player--pc.vercel.app-1E88E5?style=for-the-badge&logo=vercel&logoColor=white)](https://mx-player-pc.vercel.app)
[![Latest Release](https://img.shields.io/github/v/release/rayhanul-islam-git/mx-player-pc?style=for-the-badge&color=29B6F6&logo=github)](https://github.com/rayhanul-islam-git/mx-player-pc/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome_Worldwide-F59E0B?style=for-the-badge)](CONTRIBUTING.md)

**Smooth MX Gesture Controls · 200% Software Volume Boost · 10-Band Equalizer · Smart Subtitles · Universal FFmpeg Playback**

[Download Windows Installer](https://github.com/rayhanul-islam-git/mx-player-pc/releases/latest) ·
[Try Live Web Demo](https://mx-player-pc.vercel.app/#demo) ·
[Quick Start](#-quick-start) ·
[How It Connects](#-architecture--how-it-connects) ·
[Contribute Worldwide](#-contributing-from-anywhere-in-the-world)

</div>

---

## Overview

**MX Player PC** brings the iconic MX Player experience to Windows desktops — built cleanly with **Electron**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **FFmpeg**, with zero ads, zero telemetry, and 100% offline local playback.

It also includes a responsive **product website & interactive browser Web Player demo** (with Day/Night mode) deployed on Vercel at **[mx-player-pc.vercel.app](https://mx-player-pc.vercel.app)**.

---

## Key Features

| Category | Capabilities |
| :--- | :--- |
| **Signature MX Gestures** | Left vertical drag for **Brightness (25%–150%)**, right vertical drag for **Volume (0%–200% SW Boost)**, horizontal drag for **Timeline Seek**, double-click left/right for **±10s ripple seek**, `Ctrl + Wheel` for **50%–300% Zoom** |
| **Audio Engine** | Web Audio API **200% Software Volume Boost** (`GainNode`) + **10-Band Parametric Equalizer** (Normal, Cinema, Bass Boost, Vocal, Rock, Pop, Night Mode) + multi-audio track switching |
| **Universal Playback** | Direct HTTP Range (`206 Partial Content`) streaming for `MP4`/`WebM`/`M4V` + live **FFmpeg** remux/transcode for `MKV`, `AVI`, `FLV`, `WMV`, `MOV`, `TS` with **HW / HW+ / SW** decoder switcher |
| **Smart Subtitle Engine** | Auto-discovers `.srt`, `.vtt`, and `.ass` files in the video folder, extracts embedded MKV subtitles on demand, plus live **sync offset (±ms)**, font size, color, opacity, and vertical position |
| **Local Folder Library** | Recursively scans chosen PC folders (defaults to `Videos` & `Downloads`), generates cached **FFmpeg thumbnails**, tracks resume progress with MX blue bars, Favorites, Recent history, and Drag & Drop |
| **Power Tools** | Screen Lock (`K`), Playback Speed (`0.25x`–`4.0x`), A-B Repeat, Loop, Rotate (`0°/90°/180°/270°`), Mirror, Sleep Timer, Picture-in-Picture, Always-on-Top pin, Network Streams, and PNG Screenshots |
| **Responsive Website** | Companion landing page + browser-based interactive MX Web Player demo with Day/Night mode and mobile touch gestures in `website/` |

---

## Architecture & How It Connects

```mermaid
flowchart LR
    UI["React + TypeScript Renderer (src/)"] <-->|"ContextBridge IPC: window.mxApi"| Main["Electron Main Process (electron/main.ts)"]
    UI -->|"HTTP 206 Range / Fragmented MP4"| Server["Local HTTP Media Server (127.0.0.1:port)"]
    UI -->|"MediaElementAudioSource"| Audio["Web Audio Engine (10-Band EQ + 200% Gain)"]
    Main --> Scanner["Media Scanner & FFprobe (electron/mediaScanner.ts)"]
    Main --> Store["JSON State Store (userData/mx-player-state.json)"]
    Server --> FFmpeg["FFmpeg Remux / Transcode & Thumbnail Cache"]
```

### How Each Layer Works Together
1. **Electron Main Process (`electron/main.ts`)** boots a local-only HTTP server on `127.0.0.1:<ephemeral-port>` and registers secure IPC handlers via `electron/preload.ts` (`contextIsolation: true`, `nodeIntegration: false`).
2. **Local Media Server (`electron/mediaServer.ts`)** streams Chromium-native containers (`mp4`, `webm`, `m4v`, `ogv`) directly with byte-range seeking (`206 Partial Content`), and spawns `ffmpeg` to live-remux/transcode non-native formats (`mkv`, `avi`, `flv`, `wmv`, `mov`, `ts`) or alternate audio tracks into fragmented MP4.
3. **Media Scanner & Prober (`electron/mediaScanner.ts`)** scans watch folders, uses `ffprobe` for codecs/resolution/tracks, extracts embedded subtitles to WebVTT, and caches 480px JPEG thumbnails in `userData/thumbs/`.
4. **Web Audio Pipeline (`src/utils/audioEngine.ts`)** routes `<video>` audio through 10 `BiquadFilterNode` bands and a `GainNode` (up to `2.0x` = **200% software boost**).
5. **State Persistence (`electron/store.ts`)** saves watch folders, resume timestamps, favorites, recent files, EQ gains, decoder mode, and subtitle styles locally in `%APPDATA%/mx-player-pc/mx-player-state.json`.

---

## Prerequisites

- **Node.js** `v20+` (tested on `v24`) and **npm** `v10+`
- **FFmpeg & FFprobe** available in your system `PATH` (required for thumbnails, MKV/AVI transcoding, and embedded subtitle extraction)

<details>
<summary><strong>Install FFmpeg on Windows / macOS / Linux</strong></summary>

- **Windows (winget):**
  ```powershell
  winget install Gyan.FFmpeg
  ```
- **macOS (Homebrew):**
  ```bash
  brew install ffmpeg
  ```
- **Ubuntu / Debian:**
  ```bash
  sudo apt update && sudo apt install -y ffmpeg
  ```

Verify installation:
```bash
ffmpeg -version && ffprobe -version
```
</details>

---

## Quick Start

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/rayhanul-islam-git/mx-player-pc.git
cd mx-player-pc
npm install
```

> **Note (npm v11+):** If npm prompts about install scripts for `electron` or `esbuild`, run:
> ```bash
> npm install-scripts approve electron esbuild
> ```

### 2. Run the Desktop App

```bash
# Typecheck, build Electron + React, and launch MX Player PC
npm start
```

Or launch directly after an initial build:
```bash
npx electron .
```

### 3. Build Windows `.exe` Installer

```bash
npm run dist:win
```
The NSIS installer (`MX Player PC Setup 1.0.0.exe`) will be generated inside `release/`.

### 4. Run or Deploy the Companion Website (`website/`)

Preview locally with any static server:
```bash
npx serve website
```

Deploy to Vercel production:
```bash
npx vercel deploy website --prod --yes
```

---

## Gestures & Keyboard Shortcuts

### Mouse & Touch Gestures
| Gesture | Action |
| :--- | :--- |
| **Drag Left Side Vertically** | Adjust Brightness (`25%` – `150%`) |
| **Drag Right Side Vertically** | Adjust Volume (`0%` – `200%` SW Boost) |
| **Drag Horizontally** | Scrub Timeline Seek with live delta OSD |
| **Double-Click Left / Right** | Jump `-10s` / `+10s` with ripple feedback |
| **Double-Click Center** | Toggle Fullscreen |
| **Scroll Wheel** | Volume (`±5%`) · `Shift + Wheel` Seek · `Ctrl + Wheel` Zoom (`50%`–`300%`) |

### Keyboard Shortcuts
| Key | Action | Key | Action |
| :---: | :--- | :---: | :--- |
| `Space` | Play / Pause | `←` / `→` | Seek ±5s |
| `J` / `L` | Seek ±10s | `↑` / `↓` | Volume (0–200%) |
| `b` / `Shift+B` | Brightness ±5% | `F` | Toggle Fullscreen |
| `M` | Mute / Unmute | `K` | Lock / Unlock Screen |
| `Z` | Cycle Aspect Ratio | `[` / `]` | Speed ±0.25x |
| `C` | Toggle Subtitles | `S` | Save PNG Screenshot |
| `Esc` | Close Panel / Exit Fullscreen / Back | | |

---

## Project Structure

```text
mx-player-pc/
├── electron/
│   ├── main.ts             # Electron window lifecycle & IPC handlers
│   ├── preload.ts          # Secure contextBridge (window.mxApi)
│   ├── mediaServer.ts      # Local HTTP 206 streaming + FFmpeg transcode & thumbs
│   ├── mediaScanner.ts     # Folder scanner, FFprobe metadata, subtitle extractor
│   ├── store.ts            # Persistent local JSON state store
│   └── types.ts            # Shared main-process TypeScript types
├── src/
│   ├── components/
│   │   ├── TitleBar.tsx        # Custom frameless Windows titlebar + Always-on-Top
│   │   ├── LibraryView.tsx     # Folders, All Videos, Recent, Favorites, Network Stream
│   │   ├── PlayerView.tsx      # MX Gestures, HUD, HW/SW decoder, shortcuts
│   │   ├── PlayerPanels.tsx    # 10-band EQ, Subtitles, A-B Repeat, Tools & Media Info
│   │   └── SubtitleOverlay.tsx # Custom styled subtitle cue renderer
│   ├── utils/
│   │   ├── audioEngine.ts      # Web Audio 10-band EQ + 200% GainNode boost
│   │   └── format.ts           # Time/size formatters & WebVTT parser
│   ├── App.tsx
│   ├── index.css
│   └── types.ts
├── website/                # Responsive Vercel landing page + live Web Player demo
│   ├── index.html
│   ├── styles.css
│   ├── player.js
│   └── vercel.json
├── .github/                # Issue templates & Pull Request template
├── CONTRIBUTING.md         # Global open-source contribution guide
├── CODE_OF_CONDUCT.md
└── LICENSE
```

---

## Contributing from Anywhere in the World

Developers, designers, testers, and translators from **every country** are welcome to contribute to **MX Player PC**!

Ways you can help:
- **Internationalization (i18n):** Translate the UI or documentation into your language (Bengali, Hindi, Spanish, Arabic, French, Indonesian, Japanese, German, etc.).
- **Platform Support:** Help package builds for **macOS (`.dmg`)** and **Linux (`.AppImage` / `.deb`)**.
- **Features & Codecs:** Hardware encoder flags (`h264_nvenc`, `h264_qsv`, `h264_amf`), HLS `.m3u8` adaptive streaming, playlist `.m3u` import, or custom themes.
- **Bug Fixes & Testing:** Test edge-case MKV/ASS files and open detailed bug reports.

Please read **[CONTRIBUTING.md](CONTRIBUTING.md)** and our **[Code of Conduct](CODE_OF_CONDUCT.md)** to get started.

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for more information.
