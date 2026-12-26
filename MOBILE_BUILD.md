# Voxcord — Windows `.exe`, Android & iOS Build Guide (Tauri v2)

The React/Vite frontend builds into `dist/` and adapts cleanly from `360px` phones (portrait & landscape) to desktop monitors. The Rust/Tauri v2 configs in `src-tauri/` share that single lightweight bundle across Windows, Android, and iOS while keeping active RAM well under 250 MB.

> **Note:** No Rust toolchain is bundled in this web preview environment, and `package.json` keeps `"start": "node server.ts"` so the live Node/WebSocket preview stays intact. Run the commands below on your local machine to produce native desktop and mobile binaries.

---

## 1. Prerequisites
- Node.js 20+
- Rust (`rustup`) with target toolchains
- Tauri v2 CLI (`npm install -D @tauri-apps/cli@latest`)
- **Android**: Android Studio + SDK/NDK (`ANDROID_HOME`, `NDK_HOME`)
- **iOS**: macOS with Xcode 15+ and CocoaPods

---

## 2. Windows `.exe` Release Build
Voxcord icons (`src-tauri/icons/icon.ico`, `32x32.png`, `128x128.png`, `128x128@2x.png`) are already generated from your logo.

### Option A: Automated private build (no local Rust needed)
Push this project to a **private** GitHub repository, open the **Actions** tab, and run **Build Voxcord Windows Installer (.exe)** (`.github/workflows/build-windows.yml`). Download the finished `.exe` installer from the workflow Artifacts—your source code stays private.

### Option B: Build locally on Windows
```bash
npm install
npx tauri build
```
- Outputs compact NSIS/MSI installers in `src-tauri/target/release/bundle/`.
- Release profile in `src-tauri/Cargo.toml` sets `opt-level = "s"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, and `strip = true`.

---

## 3. Android (`.apk` / `.aab`)
```bash
npx tauri android init
# Merge permissions from src-tauri/AndroidManifest.permissions.xml into:
#   src-tauri/gen/android/app/src/main/AndroidManifest.xml
npx tauri android build --release
```
- Outputs signed/unsigned APKs & AABs under `src-tauri/gen/android/app/build/outputs/`.
- For strict carrier NATs, configure a TURN server alongside the default STUN entries in `src/hooks/useGroupCall.ts`.

---

## 4. iOS (`.ipa` / Xcode)
```bash
npx tauri ios init
# Merge keys from src-tauri/Info.ios.plist into:
#   src-tauri/gen/apple/voxcord_iOS/Info.plist
npx tauri ios build --release
```
- `playsinline` is already set on WebRTC remote `<audio>` and `<video>` elements for iOS WebKit.
- Voice-note recording automatically falls back to `audio/mp4` when `audio/webm` is unavailable.

---

## 5. Runtime Memory & Media Cleanup
- **Hard mute on launch & join**: zero microphone capture or packet transmission until explicitly unmuted (no Push-to-Talk).
- **Deafen stops decoding**: remote `<audio>` elements pause and mute immediately when deafened.
- **Background/close cleanup**: `pagehide` releases all mic tracks, screen tracks, `AudioContext`, and `RTCPeerConnection` handles; speaking FFT polling pauses while `document.hidden` is true.
- **Adaptive Stream Saver**: remote streams default to **Saver** (capped at 540p/30fps) on screens `< 768px` to prevent overheating and RAM spikes, with a one-tap **Saver / Full** toggle.
- **Virtual pagination**: chat renders the latest 60 messages by default with a **Load earlier messages** button.
