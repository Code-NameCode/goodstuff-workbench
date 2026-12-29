# Goodstuff-Work application builds

## Saving build logs

Normal build commands print to the console. To save output under the ignored `.build-cache/logs/` directory, use `npm run build:logged -- build`. Supported tasks also include `build:standalone`, `build:windows`, `build:android`, `package` and `test`. The command preserves the task's exit status.

## Windows

Install Node.js and run `npm ci`, then `npm run build:windows` on 64-bit Windows. The NSIS installer is written to `release/Goodstuff-Work Setup 0.4.9.exe`.

The desktop application includes the local workspace server and Pi agent runtime. Configure a provider and at least one model in Settings → Providers, then choose the model in the composer. Provider changes apply on the next turn. Credentials and custom headers are stored using the desktop operating system's encrypted storage. Git and any optional external agent CLIs must be installed separately. The installer is unsigned unless a Windows signing certificate is configured in electron-builder.

The packaged desktop app keeps its server running when the window is closed. Use the system tray icon to reopen it or quit it. When Tailscale is connected, the app attempts to publish its local server privately with Tailscale Serve on HTTPS port 8443. Choose Pair a phone from the desktop sidebar or tray to show a one-time QR code. Connected phones appear in the same panel and can be disconnected individually. Tailscale Serve may require an administrator account and HTTPS enabled on the tailnet.

For headless server use, set `WORKBENCH_VAULT_KEY` to a securely generated, base64-encoded 32-byte key to enable encrypted provider storage. Keep that key outside the workspace and retain it for subsequent launches.

## Android

Install Node.js, JDK 17, and the Android SDK with platform 35 and build tools 35.0.0. Set `JAVA_HOME` and `ANDROID_HOME`, then run `npm ci` and `npm run build:android` on Windows. On macOS or Linux, run `npm run build:standalone` followed by `./gradlew assembleDebug` from `android/`.

The debug-signed APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Android 8.0 or newer and an up-to-date Android System WebView are required. The Android app uses the Pi agent core for local standalone chat and connects directly to compatible provider APIs that permit browser requests. Enable encrypted connection storage with a passphrase to retain local provider credentials. For the shared desktop workspace, connect both devices to the same tailnet, choose Pair a phone on the laptop, then use Menu → Connect desktop → Scan pairing QR code on Android. Pairing persists on the phone. The desktop and phone share projects, sessions and live updates through the desktop host. Android Back returns to local chats. A release signing key and a release build are required for store distribution.
