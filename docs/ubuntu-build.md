# Ubuntu desktop builds

Goodstuff Work has an Electron Debian package target alongside AppImage. Build on an Ubuntu machine or Linux CI runner with Node.js, npm, Python and the native build toolchain installed.

```sh
npm ci
npm run build:ubuntu
```

The package is written under `release/`. Build on the intended CPU architecture because native dependencies such as `node-pty` must match Electron and Linux. Install the resulting package with `sudo apt install ./<package>.deb`.

The Windows login-startup and native completion-notification integrations currently require Windows. Linux system speech and desktop integration need separate verification. Account access requires an online connection and an approved Supabase account on all platforms.
