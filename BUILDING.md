# Goodstuff-Work application builds

## Saving build logs

Normal build commands print to the console. To save output under the ignored `.build-cache/logs/` directory, use `npm run build:logged -- build`. Supported tasks also include `build:standalone`, `build:windows`, `build:android`, `package` and `test`. The command preserves the task's exit status.

For a desktop and mobile release, collect the Windows installer, signed Android APK, `stable.json` and `android.json` in the same versioned release directory. Generate the manifests after signing the binaries so their hashes match the files users will download.

## Windows

Install Node.js and run `npm ci`, then `npm run build:windows` on 64-bit Windows. The NSIS installer is written to `release/Goodstuff-Work Setup <version>.exe`.

Both Windows installer commands require the offline Piper bundle in `.build-cache/piper-runtime`. To prepare it, install `piper-tts==1.8.0` and `pyinstaller==6.22.3` in a Windows x64 Python environment. Run `python -m PyInstaller --onedir --name piper-worker --collect-all piper --collect-all onnxruntime --distpath .build-cache/piper-dist --workpath .build-cache/piper-work --specpath .build-cache desktop/piper-worker.py` from the repository root. Stage the contents of `.build-cache/piper-dist/piper-worker` in `.build-cache/piper-runtime` next to `en_US-amy-low.onnx`, `en_US-amy-low.onnx.json`, and `MODEL_CARD` from the [Amy Low voice directory](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_US/amy/low). Keep the package license files and review Piper's corresponding source obligations and the voice model's dataset provenance before distributing the installer. Both build commands synthesize a test WAV from the packaged resources before generating the installer.

The desktop application includes the local workspace server and Pi agent runtime. Configure a provider and at least one model in Settings → Providers, then choose the model in the composer. Provider changes apply on the next turn. Credentials and custom headers are stored using the desktop operating system's encrypted storage. Git and any optional external agent CLIs must be installed separately. The installer is unsigned unless a Windows signing certificate is configured in electron-builder.

## Local Windows signing and automatic updates

The optional local signing build uses a code-signing certificate in the current user's certificate store. A self-signed certificate can still trigger Windows security warnings on other computers. The build does not add the certificate to any trusted root store.

Create or reuse the local certificate with `powershell -NoProfile -File scripts/create-local-signing-cert.ps1`. Set `GOODSTUFF_SIGN_THUMBPRINT` to its thumbprint, then run `npm run build:windows:local-sign`. The optional `GOODSTUFF_BUILD_OUTPUT` environment variable selects a separate output directory. The private key stays non-exportable in the certificate store.

The updater uses a separate Ed25519 key to authenticate release metadata. This protects update downloads even when the Windows certificate is self-signed. Keep the private key outside the repository and back it up securely. The public key in `desktop/update-feed.json` is safe to distribute. If a new key is needed, run `node scripts/update-key.mjs <absolute-private-key-path-outside-repo>` and put the printed public key in that file. Existing installed versions trust their embedded key, so key rotation requires a separately trusted app update.

Set `url` in `desktop/update-feed.json` to the real HTTPS manifest URL before building. The feed must serve the manifest and installer from the same origin without redirects. Leave the URL empty to disable updates. An installed build with the updater must be installed manually once before it can receive future updates.

For each release, increase the app version, build the installer, and set `GOODSTUFF_UPDATE_SIGNING_KEY_FILE` to the private key's path. Run `node scripts/sign-update.mjs <installer-path> <version> <https-installer-url> <new-manifest-path>`. Upload the installer first and then the signed manifest to the configured feed URL. Publishing is a separate action.

The Windows app checks shortly after startup and every six hours while running. It downloads a newer verified installer in the background and offers **Restart and install** under Settings → Desktop. Users can disable automatic checks or check manually. The app verifies the manifest and installer again before opening the installer. Finish active work before restarting.

The packaged desktop app keeps its server running when the window is closed. Use the system tray icon to reopen it or quit it. When Tailscale is connected, the app attempts to publish its local server privately with Tailscale Serve on HTTPS port 8443. Choose Pair a phone from the desktop sidebar or tray to show a one-time QR code. Connected phones appear in the same panel and can be disconnected individually. Tailscale Serve may require an administrator account and HTTPS enabled on the tailnet.

For headless server use, set `WORKBENCH_VAULT_KEY` to a securely generated, base64-encoded 32-byte key to enable encrypted provider storage. Keep that key outside the workspace and retain it for subsequent launches.

## Android

Install Node.js, JDK 17, and the Android SDK with platform 35 and build tools 35.0.0. Set `JAVA_HOME` and `ANDROID_HOME`, then run `npm ci` and `npm run build:android` on Windows. On macOS or Linux, run `npm run build:standalone` followed by `./gradlew assembleDebug` from `android/`.

The debug-signed APK is written to android/app/build/outputs/apk/debug/app-debug.apk. Android opens a pairing screen. Connect both devices to the same tailnet, choose Pair a phone on the desktop, then scan the QR code on Android. Pairing persists on the phone. The desktop and phone share projects, sessions and live updates through the desktop host. Android Back can return to the pairing screen. A release signing key and a release build are required for store distribution.

### Android release and website updates

On Windows, `scripts/build-android-release.ps1 -JavaHome <jdk-path> -AndroidSdk <sdk-path>` builds a signed release after `npm run build:standalone`. The APK is written to `android/app/build/outputs/apk/release/app-release.apk`. The script reads the signing keystore and DPAPI-protected password from `%LOCALAPPDATA%\Goodstuff-Work-release-signing`. Back up `android-release.p12` and its password securely in a portable password manager. The DPAPI file is bound to the current Windows user and cannot serve as a portable password backup. Keep the same keystore for every update. Never commit it or its password.

To view the password for your private backup, run `powershell -NoProfile -File scripts/export-android-signing-password.ps1` in a private terminal. The script asks for confirmation before displaying it. Back up `update-manifest-private.pem` from the same directory separately and securely as well.

Increase `versionCode` for every release and set `versionName` in `android/app/build.gradle`. With `GOODSTUFF_UPDATE_SIGNING_KEY_FILE` pointing to the existing Ed25519 manifest private key, run `node scripts/sign-android-update.mjs <apk-path> <version> <version-code> <https-apk-url> <new-manifest-path>`. Upload the APK first and then the signed manifest to `https://work.goodstuffdesigns.co.za/install/android.json`. The APK URL must use the same HTTPS host under `/install/` without redirects. Serve both files over HTTPS. The app verifies the manifest, APK hash, package identity and signing certificate before asking Android to install it. Users must allow installation from Goodstuff-Work when Android asks.

An existing debug-signed APK cannot be upgraded in place to the release-signed APK. Back up any local data and uninstall the debug build before installing the first release-signed APK. Future updates must use the same release key.
