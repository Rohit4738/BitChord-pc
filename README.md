<div align="center">

<br/>

<img src="Logo.png" alt="BitChord PC icon" width="180" />

# BitChord PC

### Desktop YouTube Music & Local Audio Client for Windows, macOS & Linux

<br/>

[![PC Edition](https://img.shields.io/badge/PC%20Edition-Rohit4738%2FBitChord--pc-238636?style=for-the-badge&labelColor=0d1117)](https://github.com/Rohit4738/BitChord-pc)
[![Upstream](https://img.shields.io/badge/Upstream-kushagrasinghx%2FBitChord-1f6feb?style=for-the-badge&labelColor=0d1117)](https://github.com/kushagrasinghx/BitChord)
[![License](https://img.shields.io/github/license/Rohit4738/BitChord-pc?style=for-the-badge&labelColor=0d1117)](LICENSE)

<br/>

[**Download & Releases**](https://github.com/Rohit4738/BitChord-pc/releases) · [**Features**](#features) · [**Keyboard Shortcuts**](#shortcuts) · [**Run & Build**](#build) · [**Disclaimer**](#disclaimer)

</div>

> [!IMPORTANT]
> **BitChord PC** (`Rohit4738/BitChord-pc`) is a dedicated desktop port of [`kushagrasinghx/BitChord`](https://github.com/kushagrasinghx/BitChord) built specifically for PC screens — bringing frosted-glass Apple-inspired design, real-time synced lyrics, Listen Together parties, Hi-Res/YouTube Music streaming, local audio scanning, and native Discord Rich Presence to desktop.

---

<div align="center">

<img src="Banner.png" alt="BitChord PC banner" width="100%" />

<h2 id="features">Features</h2>

<table>
  <tr>
    <td width="50%" valign="top">

#### Playback & Immersion
- **YouTube Music + Hi-Res Modules** — Stream search results, albums, mixes, playlists, and lossless audio sources with seamless gapless playback and 0–12s crossfade.
- **Immersive Fullscreen Player** — Choose between **Clean Backdrop** (artwork-tinted colour mesh) and **Blurred Cover Glass**, with automatic cursor hiding when focusing on lyrics.
- **Customizable Lyrics Experience** — Word-synced lyrics with multiple appearance styles (*Apple Scroll*, *Pop-Up Card*, *Kinetic Impact*, *Typewriter Spark*, *Spotlight Focus*, *Neon Glitch*), flexible placements (*Right*, *Center*, *Bottom*, *Split*), translation support, per-track timing offsets, and 9:16 Share Cards.
- **Best Part Detection** — Highlights the most replayed / chorus section directly on the scrubber bar with one-click **Jump to Best Part**.
- **Listen Together (Jam)** — Shared real-time listening rooms powered by the companion Go backend in [`backend/`](backend).
- **Automix [Beta]** — Tempo-synced DJ transitions with beatgrid analysis.

    </td>
    <td width="50%" valign="top">

#### Desktop Integration & Audio Tools
- **Native Discord Rich Presence** — Zero-login local IPC connection (`\\.\pipe\discord-ipc-*`) that displays the **song name**, **cover art**, active **song part** (*Intro*, *Verse*, *Best Part*, *Bridge*, *Outro*), and a **live song session elapsed timer** directly on your Discord profile.
- **7-Band Equalizer & Desktop DSP** — Equalizer curves, 16 presets, stereo L/R balance, loudness normalization, silence skipping, playback speed control (`0.5×–2.0×`), and live audio output device switching.
- **Offline Downloads & Local Music** — Download tracks with embedded artwork/metadata to `Music/BitChord/downloads`, or scan local music folders with fast ID3/FLAC/MP4 metadata indexing.
- **Eco Memory Mode & Adaptive Layout** — Low-RAM memory footprint tuned for lightweight background playback, collapsible sidebar navigation (`Ctrl+\`), split-screen support (`640×480` min window), and Mini Player (`Ctrl+Shift+M`).
- **Spotify Playlists, Last.fm & ListenBrainz** — Scrobble listening history, export Android-compatible JSON backups, and import playlists.

    </td>
  </tr>
</table>

</div>

---

<h2 id="shortcuts">Keyboard & Window Shortcuts</h2>

| Shortcut | Action |
|---|---|
| `Space` / `K` | Play / Pause |
| `J` / `L` | Seek back / forward |
| `Ctrl + \` | Collapse / Expand sidebar |
| `Ctrl + Shift + M` | Toggle floating Mini Player |
| `F` | Toggle Fullscreen Now Playing |
| `?` | Show full in-app keyboard shortcuts overlay |

---

<h2 id="build">Run & Build from Source</h2>

Requires **Node.js 22+** and **pnpm**:

```bash
cd web
pnpm install --frozen-lockfile

# Run typechecks and tests across all packages
pnpm -r typecheck
pnpm -r test

# Build the app and launch Electron desktop locally
pnpm --filter @bitchord/desktop build:app
pnpm --filter @bitchord/desktop start

# Package a Windows NSIS / macOS / Linux installer into web/desktop/release/
pnpm --filter @bitchord/desktop dist
```

---

<h2 id="disclaimer">Disclaimer & License</h2>

BitChord PC is an independent third-party desktop audio client and is **not** affiliated with Google LLC, YouTube Music, Discord, Spotify, or any media provider. It does not host or distribute copyrighted audio files; users are responsible for complying with local copyright laws and service terms.

Licensed under the **GNU General Public License v3.0 (GPLv3)** — see [LICENSE](LICENSE). Upstream mobile project by [@kushagrasinghx](https://github.com/kushagrasinghx/BitChord).
