# Workbench

A local-first desktop workspace for controlling coding agents. Built with Electron, React, Vite, Monaco, xterm.js and node-pty. The dark interface adapts to phone screens.

## Run on Windows

Install Node.js 24 or newer and Git. Install and sign into any agent CLI you want to use separately. Make sure its command is on your PATH.

```powershell
npm install
npm run build
npm run desktop
```

The install step rebuilds native dependencies for Electron. If the rebuild fails, install the platform's C++ build tools and retry. To develop the interface in a browser, use `npm run dev` and open http://127.0.0.1:5173. The desktop shell serves the production build on port 4317. Close the dev server before starting desktop mode.

## What works

- Create a local project or register an existing folder, create sessions, and continue supported agent conversations.
- Detect Codex, Claude Code, Gemini CLI, OpenCode and Hermes on PATH. Codex, Claude, Gemini and OpenCode have initial CLI adapters. Hermes is currently terminal-only. Provider versions and their CLI flags may vary.
- Use the collapsible workspace dock, resize or expand it, and open multiple file, browser, terminal and review tabs.
- Browse and edit project files with Monaco. Review Git changes against HEAD in a diff editor. Non-Git folders have no Git review.
- Run actual interactive shells in the terminal. Type `codex`, `claude` or any installed command. Closing a terminal stops its process. Switching tabs keeps it running.
- Schedule one-off, hourly, daily or weekly tasks. The runtime must be running and the host awake. Schedules are stored locally in `~/.workbench` by default. The desktop app currently stops the runtime when closed.
- Desktop browser tabs use isolated Electron web contents. Browser state survives tab switching. The web version uses a sandboxed iframe where the destination allows embedding.
- Gmail, OneDrive and Canva read-only account listings via OAuth after configuring a provider application. An MCP bridge exposes connected listings and desktop browser inspection/navigation to compatible agents.

The application is an early implementation. Agent adapter behavior needs validation against your installed CLI versions. Browser cookies are shared between desktop browser tabs. Terminal processes and unsaved edits do not survive application restarts. External agents retain their own operating-system permissions.

## Composer controls

- Select an agent and a model in the composer. Codex and OpenCode catalogs are queried from installed CLIs when available. Claude aliases and a custom model ID entry are also available. Model IDs must be supported by the selected provider.
- Toggle **Plan** or select `/plan` to request planning mode. `/build` returns to normal execution. Codex uses a read-only sandbox for planning, Claude uses its plan permission mode, Gemini uses plan approval mode and OpenCode uses its plan agent. Enforcement depends on the installed CLI and its configuration.
- Type `/` to discover skills in project or user skill folders. Selecting a skill inserts its command and includes its SKILL.md instructions with the request.
- Type `@` to select a project file. Selected files are included as context, with a 100 KB per-file and 250 KB combined context limit. Hidden files and common secret files are omitted from suggestions.
- Use arrow keys and Enter or Tab to select a suggestion, and Escape to dismiss it.

## Mobile access

The responsive web app is installable as a PWA over HTTPS. Keep Workbench running on your PC and expose its loopback port through an authenticated private HTTPS reverse proxy, such as a private network HTTPS proxy. Preserve the original Host header and set `X-Forwarded-Proto: https`. Never expose the runtime directly to the public internet.

Set a long random token before starting the runtime:

```powershell
$env:WORKBENCH_TOKEN = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run build
npm run desktop
```

Visit the private HTTPS address on your phone and enter the token. The browser receives an HTTP-only session cookie. This grants control of the host workspace, including terminals, so restrict access to your own devices. A reverse proxy and mobile access have not been provisioned for you. Tokens are held in memory and logins expire when the runtime restarts.

## Workbench Standalone

Open `/standalone/` from **Settings → Providers and models**. Standalone sends chat requests directly from the device to the selected AI provider. It runs independently of the desktop app, the Workbench server, and agent CLIs after installation. Provider requests require network access and a provider endpoint that accepts browser requests.

`npm run build` produces the static app in `dist/standalone/`. Serve that directory at an HTTPS URL for the first visit on a phone or laptop. Use the browser’s install or Add to Home Screen action. The installed app caches its interface. On `localhost`, use `npm start` and open `http://127.0.0.1:4317/standalone/` to test the production build.

Connect with a provider API key, use OpenRouter sign-in, or enter a custom OpenAI-compatible endpoint. Keys stay in memory until encrypted storage is enabled with a passphrase. Chat history is stored separately in browser storage on the current device. The standalone app provides model chat. Project tools, terminals, and CLI agent sessions are available in the host-backed workspace.

## OAuth connections

Register an application with each provider. Set the relevant variables in the environment that launches Workbench. Never put secrets in project files or commit them.

| Provider | Environment variables |
| --- | --- |
| Gmail | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` if required by the registered client |
| OneDrive | `MICROSOFT_CLIENT_ID`, optional `MICROSOFT_CLIENT_SECRET` |
| Canva | `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` |

Register the callback URL for each provider as `http://127.0.0.1:4317/api/oauth/callback/gmail`, `.../onedrive` or `.../canva`. Provider requirements may demand an HTTPS callback. In that case configure an approved HTTPS endpoint forwarding to the runtime and set `WORKBENCH_OAUTH_BASE` to its origin. Use the exact registered callback URL. Google uses Gmail read-only, Microsoft uses Files.Read and offline_access, and Canva uses design:meta:read. Provider consent and app review may be required.

Desktop mode uses Electron OS-backed secure storage when available. On Linux, basic_text storage is rejected. For standalone Node mode, supply a base64-encoded 32-byte `WORKBENCH_VAULT_KEY` from a secure secret store. Without secure storage, connection setup is disabled. Disconnect removes the local token; revoke access in the provider account settings if needed.

## Agent tools via MCP

Configure your agent's MCP client to run Node with the absolute path to `server/mcp.mjs`. The runtime must be running. Example MCP server configuration for a source checkout:

```json
{
  "mcpServers": {
    "workbench": {
      "command": "node",
      "args": ["C:/path/to/workbench/server/mcp.mjs"]
    }
  }
}
```

The bridge provides browser_tabs, browser_navigate, browser_inspect, read_gmail, read_onedrive and read_canva. Browser tools require the desktop shell. Only enable access for agents you trust. For a packaged installation, keep a separate copy of the bridge script or configure the agent with the unpacked resource path and a Node executable.

## Development

```bash
npm test
npm run build
npm run package
```

Packaging outputs are in `release/`. Build on the target OS for the most reliable installer. Signing and automatic updates are not configured. The runtime uses an atomic JSON workspace store for this initial version. Set `WORKBENCH_DATA` to choose another data directory. Back up that directory to preserve your projects and session history.

## Security

The runtime binds to loopback by default. Remote binding requires `WORKBENCH_TOKEN` with at least 32 characters. Use HTTPS and a private network for remote access. Electron renderer processes are sandboxed with context isolation. Agent CLIs and terminals execute with your user account's privileges. There is no independent OS sandbox or approval enforcement for arbitrary CLI commands. Review agent permissions before running work on sensitive projects.

## Unified workspace (v0.2)

The IDE-style layout keeps the composer, collapsible navigation and resizable pane dock together. Pin Artifacts, PDF or Changes with the dock's pin button; an active pane and pinned panes are shown at once. Unpin to return to tabs. Mobile uses a full-screen tools drawer instead of squeezing the panes.

### References and command palette
- Right-click a file or editor selection and choose **Send to Agent**. Monaco selections capture the exact text and line range. Diff hunk buttons, notebook cells, PDF passages, Gmail threads and browser selections share the same project-scoped reference schema.
- Drag a file row or reference button/chip into the composer, or use `@` and type to find a captured reference. Captured IDs carry immutable snapshots; an ordinary typed `@{path}` still reads the current file at submission.
- In the desktop browser, select visible text and use the @ toolbar button, or right-click a visible DOM element and choose Send to Agent. Form-field content is excluded. In mobile/web mode cross-origin iframes do not expose DOM selections.
- Ctrl+K / Cmd+K searches projects, sessions, files, artifacts, tabs, skills, saved references, recent connected Gmail messages and jobs. Arrow keys navigate, Enter executes, Esc closes; recent actions are retained locally.

### Pair mode and PDFs
- Text files and artifacts use the live editor. Notebook previews edit Jupyter source cells without executing them. Edits are tracked as line deltas after a brief debounce and flushed before sending; subsequent successful agent turns receive only new versions. Unsaved edits are labeled as not written to disk. Save checks the original file hash, so conflicting external edits cannot be overwritten silently. Clean previews periodically refresh disk changes. Unsaved draft recovery works when the original base revision is still present.
- Install **Poppler** (`pdfinfo`, `pdftotext`, `pdftoppm`) on your host PATH for page rendering and searchable-text selection. PDF previews display the page and selectable extracted text. Without Poppler, the original PDF can still be opened via the native viewer. Scanned PDFs require OCR separately.
- Artifacts are discovered from existing project files, including PDFs, notebooks, Markdown, HTML and images. The scan is deliberately bounded (150 files per project, excluding common generated/private directories).

### Unified inbox
Completed/failed foreground and background runs, project file changes, generated artifacts and structured email drafts produce review cards. Approve/Reject records a review decision; it does not automatically stage, revert or delete files. Reply creates an agent follow-up with review context. Gmail remains read-only: approving a draft does not send it.
The scan button adds existing Git changes for the selected project. Generated or changed non-Git text files also produce captured change cards.

### Event triggers
Create a skill under `.agents/skills/<name>/SKILL.md` in the project or use an installed user skill. Open **Automations → New trigger**, choose a project, compatible installed agent, skill, event and permissions.
- **Cron:** five-field UTC expressions, numeric lists/ranges/steps, ordinary day-of-month/day-of-week behavior. On restart, a missed occurrence triggers at most one catch-up run.
- **File watcher:** project-relative file or directory and optional comma-separated filename patterns. Changes are debounced/deduplicated and private/build directories excluded. Build-mode events during a background run and its brief cooldown are ignored to reduce self-triggering loops.
- **Webhook:** send JSON to the unique POST endpoint with the generated `Authorization: Bearer <secret>` header. The displayed secret is shown once; rotate if lost. Set `Idempotency-Key` to a stable event ID. Payloads are limited to 64 KB; deduplication and per-rule throttling apply. Do not expose the full local API to the public internet.
- **Incoming email:** connect Gmail first. A new rule polls every 30 seconds, matching sender, subject or Gmail query; previously received messages are excluded, fresh matching threads captured with attachment names. It does not automatically download or OCR email attachments.
- Background jobs are separate from chat sessions, queued with a maximum of two concurrent projects. Each produces structured review cards, and generated files appear in Artifacts/Inbox. Simple schedules also use headless runs. The requested JSON format is `{"title":"...", "summary":"...", "draftEmail":{"to":"...", "subject":"...", "body":"..."}}`; plain agent output is preserved as a result card if it is not valid JSON.
- Plan mode requests read-only operation; Build is an explicit opt-in for trusted events. Actual permissions depend on the installed CLI. Treat external event text as untrusted. Do not enable unrestricted agent tools for incoming webhook/email rules. Workbench must remain running with the host awake for background jobs.

Saved references, review cards and edit deltas are kept locally in workspace.json, including captured email passages. Protect and back up the workspace data directory, and only share source archives (not live workspace data). The app does not send email or expose background output to a third-party service on its own. Invoking an installed agent may send context to that agent's provider.

### Verification
`npm test` covers legacy APIs, CLI adapter/resume, cron validation, cross-project reference isolation, pair delta delivery, optimistic saves, review decisions, PDF extraction/rendering when Poppler is installed, authenticated webhook deduplication, file watchers, and mocked Gmail rules. Production build and desktop/mobile UI were exercised using a local simulated Codex CLI. Live OAuth accounts and production agent subscriptions require testing/configuration on your own host.

For the optional Linux headless Electron regression suite, run `npm run test:ui`. It creates a disposable project and uses a fake local Codex CLI, exercises reference/drag/palette interactions, the editor-to-agent and disk-to-editor sync, review decisions, a webhook-triggered skill, notebook/PDF/diff pins, native desktop browser selection and mobile width; screenshots are placed in `screenshots/v5`.

## Self edit — change Workbench using an agent (0.3.0)

1. Start the production desktop app (the Windows commands at the top of this README), or run `npm run build` then `npm start` and open http://127.0.0.1:4317.
2. Select **Self edit → Enable & edit** in the navigation. Workbench creates the managed **Workbench interface** project. Select an installed, authenticated agent with a chat adapter and choose Build mode.
3. For example: "Make the sidebar wider and change the new-session heading to Build something."
4. The agent changes the separate frontend source copy. When the Build turn completes, Workbench compiles a staged production release automatically. Manual edits can be compiled via **Validate draft**.
5. Open the Inbox's **Interface update ready** card or return to **Self edit** to inspect changed files, compare their source, and choose **Apply & reload**. Workbench activates the validated release atomically and reloads connected production clients. A failed build, rejected candidate, or stale candidate won't replace the live interface.
6. Use **Previous interface** or **Restore original** to recover without losing projects/sessions or the editable draft. The desktop **Workbench** application menu (also accessible with Ctrl+Alt+R for original restore) provides recovery independently of the custom renderer. If needed, launch with `WORKBENCH_SAFE_MODE=1` to serve the bundled interface.

The scope of this feature is frontend customization: `src/`, `public/`, and `index.html`. Server, Electron main/preload, dependencies, and packaging updates still require normal development and restart. The editable copy, release snapshots and generated interfaces are stored under the workspace data directory's `self-edit/` folder. Draft source is retained on rollback/rejection. Existing source modifications are not silently overwritten.

Self-edit builds require a matching source checkout with npm dependencies installed; the source distribution works directly. A packaged installation without source requires setting `WORKBENCH_SELF_SOURCE` to the matching extracted source checkout before launching. A Vite dev server is not the live release viewer; use the production app. Compilation checks imports/syntax and output assets, not every runtime behavior. Only trust agents and code you intend to run: a self-edit project is a separate working copy, not an operating-system security boundary, and a custom renderer has the application's normal API access. Self-edit cannot be scheduled/headlessly triggered through the trigger engine.

Development regression: `npm test`, `npm run test:ui`, and `npm run test:self-edit` (headless Electron tests target Linux). The self-edit fixture uses a deterministic local CLI stand-in to perform actual source edits and verifies real Vite builds, approvals, reloads, stale-candidate protection, failure isolation, rollback and session retention without external AI credentials.

## Zinc workspace (0.4.0)

Workbench starts on New session with the right workspace dock collapsed on a fresh install; open it with **Browse files** or the header's panel button. Existing window/panel preferences are retained. The flat dark interface uses zinc-950, graphite surfaces, 1px zinc borders, local Inter fonts (SIL Open Font License), and monochrome controls. The footer profile name is editable in Settings and stored locally on the device.

The composer combines agent and model selection in one menu. Its project control displays the actual Git branch for the selected project (or **No Git** when not a repository); clicking it selects a project, not a branch. "Codex" means the selected CLI's default model until a real model ID is chosen. **Auto-edit** is the existing Build mode, subject to the agent's normal permissions; **Plan** is read-only planning. Slash commands, references and Ctrl/Cmd+Enter remain available. Sidebar and header search both open the existing command palette.

If an earlier self-edit release is active after upgrading, use Self edit → Restore original to display the new bundled interface; the active custom release and draft are not overwritten by the UI redesign. The app's Pro label is visual branding and does not change agent subscriptions.
