# Privacy Policy for OctoHeft

**Last Updated:** December 2026

OctoHeft is an open-source parallel download accelerator built with Rust and Tauri. It is designed to be **100% local-first** with **zero telemetry, zero tracking, zero user accounts, and zero intermediary cloud servers**.

### 1. Data Collection
OctoHeft does **not** collect, store, transmit, sell, or share any personally identifiable information (PII), usage telemetry, crash analytics, advertising identifiers, or browsing history.

### 2. Network Activity & Full Disclosure of Outbound Connections
All user-initiated downloads occur directly between your local device and the remote web servers you explicitly choose to download from. Download URLs, headers, file paths, and transfer history remain strictly on your device.

In addition to user-initiated downloads, OctoHeft and its Windows installer may perform the following specific, transparent outbound connections:

1. **In-App Update Checks & Downloads (GitHub Releases):**
   * On startup, OctoHeft sends a read-only `GET` request to `https://api.github.com/repos/Th3Gold3nRainbow/OctoHeft/releases/latest` (with a standard app user-agent and no unique device identifier) to check whether a newer version is available.
   * Only when you explicitly choose to install an update does OctoHeft download the release installer directly from official GitHub Releases (`github.com` / `objects.githubusercontent.com` / `release-assets.githubusercontent.com`). Every update installer is strictly verified by **SHA-256 checksum** and **Windows Authenticode signature (`WinVerifyTrust`)** before execution.
2. **First-Launch v3 Welcome Preview Video (GitHub Pages):**
   * On the very first launch of OctoHeft v3 only, the welcome dialog streams a short product preview video from `https://th3gold3nrainbow.github.io/OctoHeft/assets/octov3.mp4`. If you are offline or the video cannot be loaded, a static local summary is displayed instead. This connection is not repeated on subsequent launches.
3. **Optional Multimedia Tools in OctoMedia (User-Initiated Only):**
   * Only when you explicitly click **Auto-Setup Tools** in OctoMedia, OctoHeft downloads the following third-party open-source tools and strictly verifies their **SHA-256 checksums** (*fail-closed*) before installation:
     * **yt-dlp:** `https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe` and `SHA2-256SUMS`
     * **FFmpeg:** `https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip` and `.sha256`
     * **Deno (optional JS runtime):** `https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip` and `.sha256sum`
4. **Windows NSIS Installer — Conditional WebView2 Runtime:**
   * During installation on Windows, if the Microsoft Edge WebView2 Runtime is not already installed on your system, the NSIS installer downloads Microsoft's official WebView2 bootstrapper from `https://go.microsoft.com/fwlink/p/?LinkId=2124703`.
5. **External Links Opened Only on Explicit Click:**
   * Clicking links inside Settings, the Welcome modal, or the Update modal opens your default web browser to the official Chrome Web Store listing (`https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop`) or GitHub Releases (`https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest`). OctoHeft does not contact these pages in the background.

### 3. Official Browser Extension (`OctoHeft Integration`)
The companion Chrome/Edge/Brave Manifest V3 extension requests browser permissions (`downloads`, `webRequest`, `cookies`, `tabs`, `activeTab`, `storage`, `nativeMessaging`, and `<all_urls>`) **solely** to:
* Detect downloads matching your configured file extensions and hand them off locally to `OctoHeft.exe`.
* Pass session cookies, `Referer`, and `User-Agent` headers locally to your own desktop OctoHeft instance so authenticated downloads succeed.

All communication between the browser extension and OctoHeft Desktop occurs **100% locally** on your machine via Chromium Native Messaging (`com.octoheft.downloader`) and a local Windows Named Pipe (`\\.\pipe\OctoHeftNativeIpc`). The extension makes **no outbound network requests** and never sends URLs, cookies, or browsing data to any third-party server.

### 4. Local Storage
OctoHeft stores configuration settings, download queue state, and diagnostic logs exclusively on your local device (`%APPDATA%\octoheft`, `%LOCALAPPDATA%\OctoHeft`, and WebView `localStorage`). This data is never synchronized with remote servers.

### 5. Third-Party Services & Tracking
OctoHeft does **not** bundle third-party analytics, tracking libraries, advertising SDKs, or external telemetry frameworks.

### 6. Contact
If you have any questions or feedback regarding this privacy policy, please open an issue on the official project repository:
https://github.com/Th3Gold3nRainbow/OctoHeft/issues
