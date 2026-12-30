# Appearance and composer update

Appearance controls are available on desktop, paired phones, and standalone Android. Composer and chat widths are independent and persist across reloads. Small, Medium, and Wide cap at 680, 940, and 1440 pixels, with available screen space taking precedence. Font choices include bundled Lato, Source Serif, and JetBrains Mono, with licenses in `public/fonts/`. Reset restores the default theme, typography, text size, and widths while preserving custom themes.

The background logo keeps its existing SVG glow and follows the current accent, including while editing a theme. Library DESIGN.md entries show an immediate isolated sample using recognized metadata tokens. Freeform rules remain readable in the source and may not be reflected in the sample.

The desktop plus menu includes file uploads, available skills, connected integrations, and all six Library sections. Unconnected integrations are omitted. Saved prompts insert editable text. Other saved entries become removable selections; the host resolves and copies their content into the session when sending. These snapshots remain available even if the Library entry changes. Saved file selections have a separate 24 MB total limit and do not pass through the browser's 2.5 MB upload limit.

Files referenced from a project with `@` or **Send to Agent** have a 5 MB default size limit. Change it under **Settings → Runtime → Project references**. Workbench sends a bounded excerpt and the project file location for large references.

Provider setup now uses a provider chooser, connection details, and model selection on desktop and standalone Android. Model discovery runs only after Load models is pressed. Custom protocols, endpoints, and headers remain available under Advanced. Editing preserves stored credentials when left blank.

New sessions are inserted into local state immediately and retained until a server snapshot acknowledges them. State refreshes begun before a newer update are ignored. A completed creation request also respects navigation that happened while it was pending.

## Verification

- Focused tests: `node --test tests/appearance-session.test.mjs tests/themes.test.mjs tests/library.test.mjs tests/library-chat-files.test.mjs tests/provider-save.test.mjs tests/provider-discovery.test.mjs`.
- Desktop browser fixture: `node tests/ui-appearance-composer.mjs`. Covers appearance persistence/reset, font loading, width combinations, provider setup, DESIGN.md preview, Library insertion, delayed session state, and narrow-screen fit.
- Android browser fixture: `node tests/ui-android-provider-send.mjs`. Covers explicit model loading, provider saving, model selection, and a simulated native provider response.
- Production bundles: `npm run build`. Build both surfaces before Android packaging; a desktop-only Vite build clears `dist/standalone`.
- Screenshots: `screenshots/appearance-update/`.

Browser fixtures use isolated data and simulated provider responses. They do not establish physical Android keyboard behavior or live provider interoperability. Windows packages are unsigned; Android packages use the existing debug signing configuration.
