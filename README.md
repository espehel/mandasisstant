# Mandasisstant

macOS desktop app that translates between English and Mandarin Chinese from speech or text,
showing Chinese characters and pinyin. Speech recognition runs on-device with
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), and translation uses Apple's on-device
Translation framework: offline, no API costs.

## Requirements

- macOS 26 (Tahoe) or later, Apple Silicon
- Swift 6.2+ toolchain (Xcode or the Command Line Tools)
- Rust (stable) and Node.js + npm

## Layout

| Path | What |
| --- | --- |
| `ui/` | React + TypeScript frontend (Vite) |
| `ui/bindings/` | TypeScript types generated from Rust IPC payloads by ts-rs; regenerate with `cargo test export_bindings` in `core/`, don't edit |
| `core/` | Tauri v2 Rust backend; `build.rs` compiles and links the Swift package via swift-rs |
| `core/src/lib.rs` | App setup, managed session state and command registration |
| `core/src/apple_bridge.rs` | Safe Rust wrappers around the Swift bridge (language detection, translation and the microphone permission request) |
| `core/src/commands.rs` | Tauri handlers that create a reusable session, serialize start/stop operations and translate text |
| `core/src/speech.rs` | Recognizer loading and individual speech-segment decoding (sherpa-onnx) |
| `core/src/speech/session.rs` | Reusable session lifecycle: create once, start and stop listening |
| `core/src/speech/microphone.rs` | Microphone capture (cpal) and downmixing to mono |
| `core/src/speech/transcription.rs` | Listening worker: resampling, voice activity detection and ordered transcripts |
| `scripts/fetch-models.sh` | Downloads the speech and VAD models into `core/models/` (gitignored) |
| `AppleBridge/` | Swift package |
| `AppleBridge/Sources/AppleBridgeCore` | Language detection, translation and microphone-permission logic as a plain Swift API |
| `AppleBridge/Sources/AppleBridgeFFI` | Thin `@_cdecl` wrappers around Core, called from Rust |
| `AppleBridge/Sources/bridge-test` | CLI that calls Core directly, for testing without Tauri |

### Deployment target

The minimum macOS version (26.0) is set in four places, and `core/build.rs` fails the
build if they disagree:

- `AppleBridge/Package.swift`: `platforms: [.macOS(.v26)]`
- `core/build.rs`: `MACOS_MIN_VERSION` (passed to swift-rs `SwiftLinker`)
- `core/tauri.conf.json`: `bundle.macOS.minimumSystemVersion`
- `core/.cargo/config.toml`: `MACOSX_DEPLOYMENT_TARGET` (`tauri dev` ignores the bundle setting)

## Build and run

```sh
npm install
./scripts/fetch-models.sh   # once: speech and VAD models (~137 MB download), checksum-verified
npm run tauri dev           # dev mode with hot reload
npm run tauri build         # release .app in core/target/release/bundle/macos/
```

`tauri build` signs the app ad hoc (`bundle.macOS.signingIdentity: "-"`), so the hardened runtime
and the microphone entitlement apply to local builds too.

The app bundles `core/models/` as a resource, so the build fails until the fetch script
has run. The first Rust build also needs network access: the `sherpa-onnx` crate downloads its
prebuilt static library (which includes onnxruntime) into `target/`. After that, everything
runs offline.

The Swift package is built automatically by `core/build.rs` (into Cargo's `OUT_DIR`) and
rebuilt whenever anything under `AppleBridge/` changes. That includes `AppleBridge/.build`, so
running `swift build` there also triggers a short Rust rebuild on the next `cargo`/`tauri` run.

## bridge-test

Exercise the Swift core directly, without Tauri. It detects the language of a few sample
sentences and translates others in both directions, which needs the translation languages below:

```sh
cd AppleBridge
swift build
swift run bridge-test
```

`cargo test` doesn't cover translation: Apple's Translation framework answers through the main
dispatch queue, which the test harness never runs, so use bridge-test or the app.

When run from Terminal, macOS attributes microphone permission prompts to Terminal (or your
terminal app), not to Mandasisstant.

## Translation language packs

Translation runs fully on-device and needs the English and Chinese (Simplified) language
packs installed:

**System Settings → General → Language & Region → Translation Languages**, then download
**English** and **Chinese (Simplified)**.

If they're missing, translating shows an error naming the languages to download.

## Microphone permission

The app asks for microphone access before it first opens the microphone, so macOS shows its
prompt the first time you start a session. Under `npm run tauri dev`, the prompt and the grant
belong to your terminal app; in the bundled app, they belong to Mandasisstant. If access is denied,
starting a session shows an error instead of listening. Change it in **System Settings → Privacy &
Security → Microphone**, or reset the bundled app's permission with:

```sh
tccutil reset Microphone no.noteless.mandasisstant
```

## Credits

- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0): on-device speech recognition
- [X-ASR](https://github.com/Gilgamesh-J/X-ASR) (Apache-2.0): bilingual Chinese–English speech model
- [Silero VAD](https://github.com/snakers4/silero-vad) (MIT): voice activity detection
