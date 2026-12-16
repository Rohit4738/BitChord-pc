<div align="center">

<br/>
<br/>

<img src="Logo.png" alt="BitChord app icon" width="200" />

# BitChord PC

### Aesthetic YouTube Music & Local Audio Desktop Client

<br/>

[![Upstream](https://img.shields.io/badge/Upstream-kushagrasinghx%2FBitChord-1f6feb?style=for-the-badge&labelColor=0d1117)](https://github.com/kushagrasinghx/BitChord)
[![PC Fork](https://img.shields.io/badge/PC%20Edition-Rohit4738%2FBitChord--pc-238636?style=for-the-badge&labelColor=0d1117)](https://github.com/Rohit4738/BitChord-pc)
[![License](https://img.shields.io/github/license/Rohit4738/BitChord-pc?style=for-the-badge&labelColor=0d1117)](LICENSE)

<br/>

[**PC Improvements**](#pc-port) · [**Run & Build**](#download) · [**Features**](#features) · [**Disclaimer**](#disclaimer)

</div>

> [!IMPORTANT]
> BitChord PC (`Rohit4738/BitChord-pc`) is a full desktop port of [`kushagrasinghx/BitChord`](https://github.com/kushagrasinghx/BitChord), bringing the Android app's complete feature set, frosted-glass artstyle, and dynamic artwork-tinted mesh directly to Windows, macOS, and Linux screens of any size. BitChord is not affiliated with YouTube or Google.

---

<div align="center">

<img src="Banner.png" alt="BitChord banner" width="100%" />

<h1><a id="features"></a>Features</h1>

<table>
  <tr>
    <td width="50%" valign="top">

#### Playback
- **Search, browse and play** anything available on YouTube Music.
- **Hi-Res lossless audio** — FLAC/ALAC from a configured module source, with YouTube Music as fallback.
- **Gapless playback with true crossfade**, adjustable 0–12s.
- **Automix [Beta]** — DJ-style transitions with beat-matching and tempo-stretching.
- **Offline downloads** — save tracks with embedded metadata.
- **Local music library** integration.
- **Background playback** via a proper foreground media session.
- **Apple-like lyrics animation** — credit to [binimum](https://github.com/binimum/am-lyrics).

#### Connectivity & Accounts
- **Sign in with your Google account** for personalized content.
- **Spotify integration** — connect your account to play your playlists and Liked Songs.
- **Discord Rich Presence** — in-app login, live track/artist/album and progress.
- **Scrobbling** to Last.fm and ListenBrainz.
- **Pluggable sources** — add, edit, test and health-check module sources.
- **Proxy support** — HTTP and SOCKS5 proxies with optional authentication, plus per-source overrides. [Details](docs/PROXY.md).

    </td>
    <td width="50%" valign="top">

#### Experience & PC Layout
- **Adaptive PC & Laptop Sizing** — automatically fits every display from `640×480` snapped halves and `1280×720`/`1366×768` laptops to ultrawide monitors with a collapsible rail, responsive side panel, container-query pill player bar, and `Mini Player` picture-in-picture bar.
- **Speed Dial, Mood Filter & Customize Home** — Android-style Quick Picks 3-row mosaic, Home mood chips, Mix cards, and toggleable/reorderable home shelves.
- **Replay & Statistics** — listening analytics, streak/peak hours, top tracks/artists, 9:16 Replay Story PNG poster export, and Android-compatible JSON Backup/Restore (`BackupFile` v1).
- **Word-synced lyrics & 9:16 Share Cards** — word/syllable-level highlighting, per-track timing offset (`-0.25s / +0.25s`), multi-language Google translation target, and shareable frosted-glass PNG cards.
- **Animated album canvas & Dynamic artwork mesh** — motion artwork and smooth artwork-tinted frosted glass UI (`liquid-glass`).

#### Controls, DSP & Desktop Power Tools
- **Desktop DSP Engine & 7-Band Equalizer** — Android `EqualizerCurve` + 3-point tone pad + 16 presets (`Rock`, `Pop`, `Bass Boost`, `Treble`, `Custom`, …), stereo L/R balance, loudness normalization, skip silence RMS detector, and pitch-preserving `0.5×–2.0×` playback speed.
- **Audio Output Device Picker** — switch headphones/DAC/speakers live (`setSinkId`) with system default follow.
- **Offline Downloads & Local Music Library** — Indexed offline files (`Music/BitChord/downloads`), local folder scanning with ID3/FLAC/Vorbis/MP4 tag + cover art extraction, and `bitchord-local://` Range streaming.
- **Scrobbling, Proxy & Shortcuts** — Last.fm, Libre.fm, and ListenBrainz scrobbling; Electron proxy (`System`, `Direct`, `Manual HTTP/SOCKS5`, `PAC`); storage breakdown & cache clearer; global OS media keys (`MediaPlayPause`/`Next`/`Prev`/`Stop`), tray & Windows Thumbar controls, right-click context menus, and `?` shortcut overlay.

    </td>
  </tr>
</table>

<h2 id="pc-port">PC Port Highlights (from Android to Windows / macOS / Linux)</h2>

| Area | What’s adapted for PC |
|---|---|
| **Responsive Windowing** | Taskbar-aware display clamping, `640×480` minimum size for 50/50 split snap on `720p`/`768p` laptops, collapsible sidebar rail (`Ctrl+\`), floating Mini Player (`Ctrl+Shift+M`), and compact fullscreen controls. |
| **Desktop Audio Chain** | Shared Web Audio bus (`AudioBus`) routing Shaka streams, `bitchord-local://` files, Karaoke vocal reduction, and AutoMix through 7-band EQ, preamp, balance, compressor, and silence skipper. |
| **Android Parity** | Android `EqualizerCurve`, `BackupFile` v1 JSON export/import, Speed Dial shelf, Replay stats & share poster, multi-language lyrics translation & per-track offset, Scrobbling, Proxy, Storage Stats, and Local Music scanner. |

</div>

---

<div align="center">

<h1><a id="download"></a>Run & Package (Windows, macOS, Linux)</h1>

Requires **Node.js 22+** and **pnpm** (via Corepack):

```bash
cd web
pnpm install --frozen-lockfile

# Launch desktop app in production-like Electron mode
pnpm --filter @bitchord/desktop build:app
pnpm --filter @bitchord/desktop start

# Or build native installer (NSIS .exe / .dmg / .AppImage / .deb) into web/desktop/release/
pnpm --filter @bitchord/desktop dist
```

Grab upstream Android builds or check the original mobile project at [`kushagrasinghx/BitChord`](https://github.com/kushagrasinghx/BitChord).

</div>

---

<div align="center">

<h1><a id="contributing"></a>Contributing</h1>

We welcome contributions to BitChord! Please review our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a Pull Request.

[**Contributing Guide**](CONTRIBUTING.md) · [**Code of Conduct**](CODE_OF_CONDUCT.md) · [**Maintainers**](MAINTAINERS.md) · [**Additional Docs**](ADDITIONAL.md)

### Thanks to all contributors ❤

<a href="https://github.com/kushagrasinghx/BitChord/graphs/contributors">
  <img src="https://raw.githubusercontent.com/kushagrasinghx/BitChord/contributors/contributors.svg" />
</a>

</div>

---

<div align="center">

<h1><a id="support"></a>Support</h1>

BitChord is free and always will be — if it's earned a spot in your rotation, you can chip in here:

<a href="https://ko-fi.com/kushagrasinghx" target="_blank" rel="noopener noreferrer"><img src="https://cdn.jsdelivr.net/gh/JMcrafter26/badges@main/src/assets/donate/kofi-singular-alt/cozy.svg" alt="Support me on Ko-fi" height="55"/></a>
<a href="https://paypal.me/kuxhagrasingh" target="_blank" rel="noopener noreferrer"><img src="https://cdn.jsdelivr.net/gh/JMcrafter26/badges@main/src/assets/donate/paypal-plural/cozy.svg" alt="Support us on PayPal" height="55"/></a>

<br/>
<img src="upi_support.jpg" alt="UPI Support" width="250" />

</div>

---

<div align="center">

<h1><a id="disclaimer"></a>Disclaimer & Legal Notice</h1>

BitChord is an independent, community-driven third-party audio player and client. It is **not** associated with Google LLC, YouTube Music, Deezer, Telegram, or any of their parent companies.

* **No Media Hosting:** BitChord does not host, upload, or store copyrighted music files. It operates strictly as an interface to scan local device storage or stream media directly from public, public-facing, or user-authenticated APIs.
* **Fair Use & API Usage:** This software is created solely for personal research, educational, and fair-use purposes. The user is entirely responsible for ensuring their usage aligns with their local copyright laws and YouTube Terms of Service.
* **No Ad-Blocking Guarantee:** While BitChord focuses on providing a clean listening environment, it does not guarantee permanent bypasses or modifications to commercial third-party platform conditions.
* **Copyleft:** BitChord is free software under the GPLv3. The license does not let anyone forbid others from selling or redistributing copies, but any distribution must come with the Corresponding Source under the same license.

</div>

---

<div align="center">

<h1><a id="license"></a>License</h1>

This project is licensed under the **GNU General Public License v3.0 (GPLv3)**. See the [LICENSE](LICENSE) file for details.

</div>
