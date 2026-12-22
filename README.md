<div align="center">

<p align="center">
  <img src="docs/assets/banner-v3.png" alt="OctoHeft v3 — Native High-Speed Download Accelerator for Windows" width="100%" />
</p>

# OctoHeft v3

### *Native Windows Download Accelerator in Rust & Tauri v2 — OLED Crimson Blue, 32-Thread NTFS Direct I/O, Zero 99% Freeze.*

<p align="center">
  <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest">
    <img src="https://img.shields.io/badge/Release-v3-F43F5E?style=for-the-badge&labelColor=0C0D12" alt="Release v3" />
  </a>
  <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest">
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20(x64)-2563EB?style=for-the-badge&logo=windows&logoColor=white&labelColor=0C0D12" alt="Windows 10 / 11" />
  </a>
  <a href="https://v2.tauri.app/">
    <img src="https://img.shields.io/badge/Rust%20%2B%20Tauri%20v2-React-7C3AED?style=for-the-badge&logo=rust&logoColor=F43F5E&labelColor=0C0D12" alt="Rust + Tauri v2 + React" />
  </a>
  <a href="https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop">
    <img src="https://img.shields.io/badge/Chrome%20Web%20Store-Extension%20v3-F43F5E?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=0C0D12" alt="Chrome Web Store Extension" />
  </a>
  <a href="#code-signing-policy">
    <img src="https://img.shields.io/badge/Authenticode-SignPath-7C3AED?style=for-the-badge&logo=letsencrypt&logoColor=white&labelColor=0C0D12" alt="Signed via SignPath" />
  </a>
</p>

<p align="center">
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-2563EB?style=for-the-badge&labelColor=0C0D12" alt="MIT License" />
  </a>
  <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/releases">
    <img src="https://img.shields.io/github/downloads/Th3Gold3nRainbow/OctoHeft/total?style=for-the-badge&label=Downloads&color=7C3AED&labelColor=0C0D12" alt="GitHub Downloads" />
  </a>
  <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/stargazers">
    <img src="https://img.shields.io/github/stars/Th3Gold3nRainbow/OctoHeft?style=for-the-badge&label=Stars&color=F43F5E&labelColor=0C0D12" alt="GitHub Stars" />
  </a>
</p>

<p align="center">
  <strong>
    <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest">Download v3</a>
    &nbsp;&middot;&nbsp;
    <a href="https://th3gold3nrainbow.github.io/OctoHeft/">Official Website</a>
    &nbsp;&middot;&nbsp;
    <a href="https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop">Chrome Web Store</a>
    &nbsp;&middot;&nbsp;
    <a href="PRIVACY.md">Privacy Policy</a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/Th3Gold3nRainbow/OctoHeft/issues">Issues</a>
  </strong>
</p>

<p align="center">
  <a href="https://alternativeto.net/software/octoheft/about/?utm_source=badge&utm_medium=referral" target="_blank">
    <img src="https://alternativeto.net/static/badges/badge-compact-color.svg" alt="OctoHeft on AlternativeTo" height="48" />
  </a>
  &nbsp;&nbsp;
  <a href="https://get.microsoft.com/installer/download/9nxq1pczg93p?referrer=appbadge" target="_self">
    <img src="https://get.microsoft.com/images/en-us%20light.svg" height="54" alt="Get OctoHeft from Microsoft Store" />
  </a>
  &nbsp;&nbsp;
  <a href="https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop" target="_blank">
    <img src="docs/assets/chrome-web-store-badge.svg" height="54" alt="Available in the Chrome Web Store" />
  </a>
</p>

</div>

---

**OctoHeft** is an open-source, high-speed parallel download accelerator for Windows engineered with **Rust**, **Tokio**, **Tauri v2**, and **React**. By pre-allocating files via Win32 NTFS sparse I/O (`FSCTL_SET_SPARSE`) and writing every HTTP 206 byte range directly to its final file offset, transfers complete in **0 ms** the instant the last packet arrives—with zero temporary chunk concatenation, half the SSD wear, under 5 MB footprint, and zero kernel drivers.

---

## Interface Showcase — v3 OLED Crimson Blue

<div align="center">
  <img src="docs/screenshots/v3-dashboard-oled.png" alt="OctoHeft v3 — Main Dashboard (OLED Black Crimson Blue)" width="96%" />
  <br />
  <sub><em>Main Dashboard — Noir OLED surface with Crimson Blue accent, Table/Cards views, and live chunk telemetry</em></sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/v3-dashboard-light.png" alt="OctoHeft v3 — Windows 11 Fluent Light Mode" width="100%" />
      <br />
      <sub><strong>Windows 11 Fluent Light</strong> — Crisp light surface with adaptive accents & smart disk gauge</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/v3-octomedia.png" alt="OctoHeft v3 — OctoMedia 4K / Lossless Downloader" width="100%" />
      <br />
      <sub><strong>OctoMedia v3</strong> — 4K/60fps video & lossless audio extraction with automatic FFmpeg muxing</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/v3-extension-popup.png" alt="OctoHeft v3 — Chrome Web Store Extension Popup (OLED Crimson Blue)" width="378" />
      <br />
      <sub><strong>Official Browser Extension Popup (v3)</strong> — OLED Crimson Blue companion with Native Host status & 1-click handoff</sub>
    </td>
  </tr>
</table>

---

## What's New in OctoHeft v3

- **OLED Crimson Blue Visual System:** 4 carefully tuned surfaces (**Windows 11 Light**, **Midnight**, **Graphite**, and pure **Noir OLED** `#000000` / `#0C0D12` with ambient halos) paired with **6 live accent presets** led by the signature **Crimson Blue** gradient (`#F43F5E` → `#7C3AED` → `#2563EB`).
- **Studio Typography:** 100% locally bundled **Plus Jakarta Sans** across the entire UI with `tabular-nums` alignment on every live size, percentage, speed, and ETA readout (zero horizontal jitter), reserving **JetBrains Mono** strictly for cryptographic hashes, file paths, and diagnostics.
- **32-Thread NTFS Core Engine:** Adaptive Tokio parallel streaming (`1` to `32` connections), strict `HTTP 206` / `Content-Range` integrity verification, adaptive `429`/`503` rate-limit backoff, 200 ms EWMA-smoothed speed telemetry, and clean handling of unknown-size single streams (`1 stream`).
- **Table & Cards Views + Density Toggle:** Instant switch between the dense table (**Comfortable** / **Compact** rows) and a responsive **Cards** grid with cursor-following OLED Spotlight hover, floating multi-select glassmorphic dock, and keyboard-accelerated right-click context menu.
- **OctoMedia v3:** Integrated 4K/1440p/1080p video and lossless audio extraction (`yt-dlp` + automatic `FFmpeg` muxing) with 1-click clipboard paste, OLED skeleton loaders, and real-time transfer monitoring.
- **Built-in Integrity & Security:** On-demand **SHA-256 & MD5** checksum computation with instant live hash comparison and one-click **Windows Defender** file scanning inside the frosted slide-over inspector and detail modal.
- **Native Windows 10 & 11 Craftsmanship:** Custom single-row titlebar with live mini-sparkline and dynamic active aura, collapsible icon sidebar with smart `Drive C:` storage health gauge, external URL drag-and-drop overlay, outbound Win32 OLE file drag-to-Explorer, frosted auto-countdown Toasts, and **7 languages** (EN, FR, ES, DE, RU, ZH, AR with full RTL).

---

## Comparison: OctoHeft v3 vs. Browsers & Legacy Managers

| Capability | OctoHeft v3 | Standard Browser | Legacy Download Managers |
| :--- | :--- | :--- | :--- |
| **Parallel Engine** | **Up to 32-thread Tokio multi-stream** with strict HTTP 206 `Content-Range` checks & `429`/`503` governor | Single TCP stream | Multi-threaded OS thread pools |
| **99% File Assembly** | **0 ms** — direct NTFS sparse offset writes (`1×` SSD write pass, `1×` disk space) | Single sequential write | **30 s to 5+ min freeze** concatenating temp chunks (`2×` SSD wear & space) |
| **Footprint** | **Native Rust + Tauri v2** (`< 5 MB` binary, zero kernel drivers) | Full browser memory overhead | Multiple legacy runtimes & kernel drivers |
| **Code Signing & Trust** | **Authenticode-signed Windows builds** via **SignPath** + SHA-256 verification | Vendor-signed | Proprietary closed-source installers |
| **Browser Companion** | **Official Manifest V3 Chrome Web Store extension** (100% local Native Messaging) | Built-in | Legacy helper daemons |
| **Interface & Themes** | **OLED Crimson Blue UI**, 4 surfaces, 6 accents, Table/Cards views, collapsible sidebar | Minimal download shelf | Dated Win32 / MFC dialogs |

---

## Architecture & Security (100% Local-First)

```text
HTTP Range #0 ──┐
HTTP Range #1 ──┼──► Win32 FSCTL_SET_SPARSE ──► Concurrent seek_write (write_all_at) ──► Final File (0 ms assembly)
HTTP Range #N ──┘    Instant pre-allocation     Writes directly to final byte offsets     1× SSD write pass
```

- **Zero Telemetry & Zero Remote Servers:** OctoHeft operates strictly on your local machine—no analytics, no tracking, no ads, and no cloud relay servers. Read our full commitment in [**PRIVACY.md**](PRIVACY.md).
- **Strict Data Integrity:** Enforces `Accept-Encoding: identity`, validates `HTTP 206 Partial Content` and `Content-Range` bounds per segment, and executes a 5-point completion check before finalizing every transfer.
- **Power-User Tooling:** Remote ZIP Inspector (reads the trailing 64 KB EOCD over HTTP Range to preview and selectively extract entries), Batch URL Pattern expander (`[001-100]`, `[a-z]`), global token-bucket speed limiter, and scheduled queues with automatic power actions (Sleep, Shutdown, Exit).

---

## Installation & Official Browser Extension

### 1. Install OctoHeft Desktop (Windows 10 & 11 x64)
- **GitHub Releases (Recommended):** Download the latest signed **`OctoHeft_3.0.0_x64-setup.exe`** installer or portable archive from [**GitHub Releases**](https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest).
- **Microsoft Store:** Install directly via the [**Microsoft Store**](https://get.microsoft.com/installer/download/9nxq1pczg93p?referrer=appbadge).

### 2. Install the Official Browser Companion (1-Click)
Install **OctoHeft Integration** directly from the [**Chrome Web Store**](https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop) (compatible with **Google Chrome**, **Microsoft Edge**, and **Brave**):

- **1-Click Local Handoff:** Intercepts matching file extensions (`.zip`, `.rar`, `.7z`, `.exe`, `.msi`, `.iso`, `.pdf`, and custom extensions) and hands transfers locally to `OctoHeft.exe` over Chromium Native Messaging (`com.octoheft.downloader`) and local Windows Named Pipes (`\\.\pipe\OctoHeftNativeIpc`).
- **Store-Compliant & Private:** Strictly complies with Chrome Web Store policies; URLs, session headers, and download history never leave your PC.

---

## Build from Source

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Rust Toolchain** (`stable-x86_64-pc-windows-msvc`, Edition 2021)
- **Node.js 20 LTS+** (`npm`)
- **Visual Studio 2022 C++ Build Tools** (MSVC) & **WebView2 Runtime**

### Commands
```powershell
# 1. Clone the repository
git clone https://github.com/Th3Gold3nRainbow/OctoHeft.git
cd OctoHeft

# 2. Install frontend dependencies
npm install

# 3. Launch in development mode (Vite + Tauri v2)
npm run tauri dev

# 4. Build optimized production release binaries (NSIS Setup + Standalone EXE)
npm run build
npm run tauri build
```

---

## Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Committers and Reviewers:** Badre Samih ([Th3Gold3nRainbow](https://github.com/Th3Gold3nRainbow))
- **Approvers:** Badre Samih ([Th3Gold3nRainbow](https://github.com/Th3Gold3nRainbow))
- **Build & Signing Process:** All signed Windows binaries are built automatically from this repository via GitHub Actions and submitted directly to SignPath.
- **Privacy Policy:** See [PRIVACY.md](PRIVACY.md) for full details on local-first data handling and network connections.

---

## License

OctoHeft is open-source software licensed under the **MIT License**. See [LICENSE](LICENSE) for full details.
