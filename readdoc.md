# Goodstuff Work technical reference

This reference describes the current Workbench checkout, including local changes. Source-derived inventories are maintained by `documentation-site/inventory.mjs`. The documentation website is generated directly from this file. Regenerate the inventories after changing application source, then rebuild the site.

## 1. System overview and design goals

Goodstuff Work is a local-first coding workspace. The desktop shell hosts a local Node service and a React interface for projects, conversations, agent runs, editing, terminals, previews and connected services. Android provides a standalone model client and can pair with a running desktop host. The standalone web build is also usable independently.

The design favors local ownership, project-scoped context, explicit user review, resumable work where supported, and reusable provider adapters. Desktop and standalone have different capabilities. A paired phone controls the desktop workspace through its authenticated host; standalone data stays on the device.

### Account access and Library previews

Goodstuff Work requires an online Supabase account check. New users receive access after email confirmation. The private access tables use RLS, and administrator actions are checked and audited in database functions. The first administrator registers and confirms the email configured in the private bootstrap record. Workspace files and conversations remain local and are shared within the host installation. Local operating-system access can bypass application restrictions.

Desktop and standalone clients support registration, password recovery and session restoration. The host checks account status on protected operations and rechecks active sessions. Redirect and SMTP setup is described in `docs/work-auth.md`.

Library lists scroll independently. DESIGN.md samples resolve supported semantic tokens, use contrast-safe text and preserve the original document. Unsupported tokens use defaults.

### Delegation and provider behavior

Supported desktop adapters expose bounded read-only research delegation. The parent requests subagents and applies changes. Activity displays individual subagent status and failures. The host permits up to three concurrent tasks and eight tasks per grant. A model may choose to call the tool sequentially or not at all. Provider CLI behavior and credentials can affect live delegation. Standalone Pi has separate capability limits.

Mistral discovery uses provider model metadata to identify chat-capable models. Live model access depends on the configured API key, endpoint and model availability.

### Intentional boundaries

- The application does not host AI models or supply provider credentials. Remote providers and installed CLIs have independent availability and permissions.
- Standalone mode does not provide host filesystem access, desktop terminals or the full CLI workspace.
- Connections expose read-oriented service operations. Git publishing is a separate workflow.
- The local runtime is not a public multi-tenant service. Do not expose its API directly to the internet.
- Invoice payment tracking is manual. The application does not collect payments or send invoices automatically.
- Self-edit validates frontend builds and supports rollback. A successful build does not establish runtime correctness or sandbox the edited code.
- Linux packaging includes AppImage and Debian targets. Ubuntu runtime and package installation require verification on Linux.

### Assumptions and gaps

This audit uses the checked-out source and configuration. Release logs and existing prose may describe older builds. The current working tree contains uncommitted changes, so this document does not identify a published release. Live provider credentials, physical Android devices and Linux installations were not validated by this audit.

Some route handling uses prefix checks or arrays of paths. The source inventory records literal paths and line locations; inspect the handler for validation, query parameters and conditional behavior. Provider-specific schemas and CLI flags can vary by installed version. OAuth account connections and application login are separate concepts. The checkout does not establish a hosted Google/GitHub application-account service.

## 2. Architecture and data flow

### Runtime topology

```mermaid
flowchart LR
  Desktop[Electron shell] --> UI[React workspace]
  UI --> API[Node HTTP API]
  API --> Store[Local workspace and vault]
  API --> Agents[Pi and CLI agents]
  API --> Tools[Files Git and terminal]
  API --> Services[External connectors]
  API --> UI
  Phone[Paired Android] --> API
  Standalone[Standalone client] --> Providers[Model providers]
  Agents --> Providers
```

The renderer uses HTTP for commands and queries and WebSocket messages for state and activity. Electron exposes a restricted preload bridge for native operations. The Node server owns project paths and persisted workspace state. Standalone uses its own browser or Android storage and calls compatible model endpoints directly.

### Request and event lifecycle

1. The client loads `GET /api/state` and establishes a WebSocket connection.
2. A user action submits an authenticated HTTP request. The handler checks project scope, validates input and invokes a service.
3. Mutations persist locally. The service broadcasts state or a typed event to connected clients.
4. Agent turns stream output and activity. Jobs and triggers have their own lifecycle and cancellation paths.
5. Clients reconcile updates. On reconnect, reload state to recover missed events.

### Storage and ownership

| Store | Owner and contents | Failure or recovery |
| --- | --- | --- |
| `workspace.json` | Host projects, sessions, layouts, references and job metadata | Back up before changes. Invalid JSON can prevent startup. Writes use a temporary file and rename. |
| `pi-providers.enc` | Encrypted provider configuration | Retain the corresponding OS encryption context or vault key. |
| `paired-devices.json` | Paired device identities and secret hashes | Revoke and pair again if a device loses access. |
| `solo-dev.json` | Company, clients, repository links and invoices | Revision checks reject stale writes. Preserve with backups. |
| `library/` | Library records and optional binary attachments | Copy the complete directory to preserve attachments. |
| Device-local standalone storage | Local chat and settings, optional encrypted connection vault | Browser or app data removal can erase local records. |

Other stores are owned by their respective modules. The inventory below identifies their source locations. Secrets and private project contents should never be pasted into issue reports.

### Component inventory

The generated tables cover source files individually. Responsibilities and failure modes combine module behavior with source-level entry points. See the referenced file for exact contracts.

<!-- GENERATED:inventory:start -->

| Component | Responsibility | Inputs/Outputs | Dependencies | Failure modes |
| --- | --- | --- | --- | --- |
| `server/index.mjs` | HTTP and WebSocket dispatcher; coordinates workspace services | HTTP requests and agent events → responses and broadcasts | Node, ws, node-pty, service factories | Invalid input, port conflict, corrupt workspace, unavailable subprocess |
| `server/agent-browser.mjs` | Scopes browser tools to agent turns | Browser actions → inspection results | Electron browser bridge | Unavailable desktop bridge or expired grant |
| `server/agent-stream.mjs` | Normalizes external agent output | CLI streams → activity and messages | Child processes and CLI formats | Malformed stream or process exit |
| `server/artifact-preview.mjs` | Grants bounded artifact and file previews | File requests → scoped preview resources | Filesystem, HTTP | Missing file or expired token |
| `server/browser-command.cjs` | CLI bridge for browser tools | Tool arguments → browser response | Scoped browser HTTP endpoint | Missing grant or denied operation |
| `server/browser-provider-config.mjs` | Configures browser tools for supported CLIs | Existing CLI settings → scoped environment | CLI configuration files | Unsupported or invalid CLI configuration |
| `server/chat-files.mjs` | Manages conversation attachments | Uploads → stored files and metadata | Filesystem | Oversized or missing attachment |
| `server/chat-time.mjs` | Formats conversation time context | Timestamp → time context | Date runtime | Invalid timestamp |
| `server/cli-spawn.mjs` | Resolves direct Node CLI shims | Executable path → spawn arguments | Node and filesystem | Unsupported shim |
| `server/codex-rpc.mjs` | Communicates with Codex app server | RPC requests → streamed results | Codex CLI | Protocol mismatch or process exit |
| `server/composer.mjs` | Resolves composer models, skills and context | Prompt selections → bounded context | Filesystem and provider catalogs | Missing model or inaccessible file |
| `server/connections.mjs` | Manages external connector authorization and reads | OAuth or token configuration → connected reads | Provider APIs and encrypted storage | Expired grant or unavailable credentials |
| `server/connector-reads.mjs` | Normalizes connected service reads | Search and item requests → content | Connector service | Provider permission or network failure |
| `server/council.mjs` | Coordinates multi-model discussions | Discussion request → model contributions | Pi providers and workspace context | Partial provider failure or cancellation |
| `server/custom-agents.mjs` | Manages custom agent definitions | Agent instructions → validated records | Workspace persistence | Invalid or protected agent |
| `server/custom-tab-generate.mjs` | Generates custom tab content | Description → tab state | Configured model and schema | Model output fails validation |
| `server/custom-tab-schema.mjs` | Defines custom tab types and validation | Tab state → validated collections | Schema helpers | Unsupported type or invalid item |
| `server/custom-tab-tools.mjs` | Exposes scoped tab tools | Tool calls → tab operations | Custom tabs service | Expired grant or denied write |
| `server/custom-tabs.mjs` | Persists project-scoped tabs | Revisioned operations → updated tab | Workspace store and schema | Stale revision or archived project |
| `server/deep-research.mjs` | Coordinates resumable research | Research request → staged cited report | Search, Pi providers, persistence | Search budget or model failure |
| `server/file-management.mjs` | Mutates project files safely | File operation → filesystem change | Project containment and filesystem | Invalid path or collision |
| `server/github-agent-tools.mjs` | Provides GitHub agent operations | Repository queries → read results | GitHub connector | Missing authorization |
| `server/github-connector.mjs` | Validates GitHub connector access | Token → account and repository reads | GitHub API | Invalid token or insufficient scope |
| `server/github-publish.mjs` | Publishes project Git repositories | Publish request → Git operation | Git and GitHub authentication | Remote conflict or missing credentials |
| `server/github.mjs` | Reads GitHub repository information | Repository query → GitHub items | GitHub CLI or connector helpers | Missing CLI or authorization |
| `server/inbox-types.mjs` | Defines inbox categories | Review metadata → categorized items | Workspace | Unknown category |
| `server/library.mjs` | Stores reusable library materials | Content and attachments → local records | Filesystem and SVG validation | Invalid content or oversized file |
| `server/link-utils.mjs` | Normalizes links | URL text → validated links | URL parser | Invalid URL |
| `server/managed-skills.mjs` | Manages editable skill definitions | Skill operations → catalog | Workspace persistence | Invalid or conflicting definition |
| `server/mcp.mjs` | Bridges MCP tools to the host | MCP calls → API requests | Node and local runtime | Host unavailable or denied |
| `server/mobile-pairing.mjs` | Issues and revokes device credentials | Pair code → device cookie | Filesystem and cryptography | Expired code or revoked device |
| `server/office-preview.mjs` | Extracts document preview content | Office file → preview content | Document parsing helpers | Unsupported or malformed document |
| `server/open-local-file.mjs` | Opens files in OS applications | Local path → OS launch | Platform shell utilities | Missing application |
| `server/opencode-server.mjs` | Manages OpenCode server sessions | Turn requests → streamed events | OpenCode executable | Startup or protocol failure |
| `server/page-capture.mjs` | Captures supported web targets | URL or target → image | Desktop browser bridge | Timeout or unavailable bridge |
| `server/pair.mjs` | Tracks collaborative editor drafts | Edits and hashes → versioned drafts | Workspace and filesystem | Stale base hash |
| `server/pdf.mjs` | Reads and renders PDF pages | PDF path and page → text or image | Poppler utilities | Missing utility or non-searchable PDF |
| `server/pi-engine.mjs` | Runs Pi agent turns | Prompt and tools → streamed output | Pi SDK and providers | Provider error or cancellation |
| `server/pi-providers.mjs` | Stores provider configuration | Provider settings → encrypted vault | OS storage or vault key | Locked vault or invalid endpoint |
| `server/pollinations-images.mjs` | Generates and saves images | Image request → image file | Remote image service and filesystem | Service rejection or network failure |
| `server/profile-backup.mjs` | Exports and stages profile restore | Backup archive → validated pending restore | Filesystem and encryption context | Invalid archive or restart required |
| `server/project-context.mjs` | Manages project context sources | Source selection → scoped context | Filesystem and workspace | Missing or inaccessible source |
| `server/project-memory.mjs` | Maintains project memory | Project notes → scoped memory | Workspace persistence | Invalid project or oversized content |
| `server/project-overview.mjs` | Summarizes project metadata | Project path → overview | Filesystem and Git | Missing project folder |
| `server/project-preview.mjs` | Runs local project previews | Preview request → process and URL | Child processes | Port conflict or failed process |
| `server/project-sources.mjs` | Browses and imports project folders | Folder or repository → project path | Filesystem and Git | Clone failure or invalid path |
| `server/prompt-links.mjs` | Resolves links in prompts | Prompt URLs → bounded context | GitHub CLI and network helpers | Unavailable source |
| `server/provider-models.mjs` | Discovers provider models | Provider settings → model catalog | Remote provider APIs | Unsupported response or network error |
| `server/research-export.mjs` | Exports research bundles | Research result → downloadable bundle | Research records | Missing run or invalid format |
| `server/research-search.mjs` | Searches research sources | Queries → search results | Search services | Rate limit or unavailable provider |
| `server/research-templates.mjs` | Defines research templates and roles | Template input → validated configuration | Research configuration | Invalid template |
| `server/self-edit.mjs` | Builds and activates frontend candidates | Source copy → validated release pointer | Vite, filesystem and workspace | Build failure or stale candidate |
| `server/seo-instructions.mjs` | Defines built-in SEO agent instructions | Agent selection → instruction text | Custom agents | Instruction configuration unavailable |
| `server/skill-definition.mjs` | Parses skill definitions | SKILL.md → skill metadata | Filesystem | Malformed definition |
| `server/solo-dev.mjs` | Stores client and invoice records | Revisioned mutations → local records | Filesystem and validation | Stale revision or invalid invoice |
| `server/solo-dev-invoice-pdf.mjs` | Renders invoice PDFs | Issued invoice → PDF bytes | Invoice data | Invalid invoice |
| `server/styled-export.mjs` | Exports styled content | Document content → downloadable output | Document helpers | Unsupported content |
| `server/subagents.mjs` | Coordinates delegated agent work | Scoped tasks → bounded results | Agent runtimes | Permission denial or child failure |
| `server/tabs-command.cjs` | Bridges CLI tab commands | Tool name and JSON → result | Scoped tab endpoint | Invalid JSON or expired grant |
| `server/triggers.mjs` | Schedules and processes background jobs | Cron, filesystem, webhook or Gmail event → jobs | Timers, filesystem, connectors, agents | Invalid schedule or job failure |
| `server/svg.mjs` | Validates SVG content | SVG bytes → sanitized or validated bytes | XML parser | Unsafe or malformed SVG |
| `server/web-reference.mjs` | Extracts web reference content | Web source → bounded text | Network helpers | Unreachable or unsupported source |
| `server/workspace.mjs` | Manages references, review and workspace records | Workspace actions → scoped records | Filesystem and Git helpers | Conflict or missing project |
| `desktop/main.cjs` | Owns Electron lifecycle, native views and IPC | Renderer commands → native operations | Electron, local server, Tailscale | Native bridge unavailable or host startup failure |
| `desktop/preload.cjs` | Exposes the renderer bridge | Renderer calls → validated IPC messages | Electron context bridge | Rejected or unavailable IPC |
| `desktop/diagnostics.cjs` | Records bounded process diagnostics | Heartbeats and metrics → rotating JSONL | Node worker threads and filesystem | Logging failure or event loop stall |
| `desktop/piper-service.cjs` | Coordinates local Piper speech | Text → audio synthesis | Piper worker process | Missing model or worker exit |
| `desktop/piper-worker.py` | Runs Piper synthesis | Text → audio samples | Python and Piper runtime | Missing voice model or synthesis failure |
| `desktop/speech-service.cjs` | Coordinates speech synthesis | Text → worker result | Speech worker | Worker startup failure |
| `desktop/speech-worker.cjs` | Runs speech synthesis off the main thread | Speech request → audio | Node worker and speech runtime | Model load failure |
| `desktop/neural-speech.cjs` | Integrates neural speech generation | Text and voice → audio | Speech model runtime | Model unavailable |
| `src/main.jsx` | Coordinates workspace navigation and shared state | HTTP and socket events → rendered workspace | React, local API and component modules | Disconnected socket or stale state |
| `src/ComposerInput.jsx` | Collects prompts and context selections | Keyboard and attachment input → submitted prompt | Composer helpers and React | Invalid or oversized context |
| `src/ComposerAddMenu.jsx` | Offers composer attachment actions | User selection → attachment action | Composer UI | Unavailable action |
| `src/ModelSelector.jsx` | Selects agent and model | Catalog and user selection → model choice | Provider catalogs | Missing or unsupported model |
| `src/ProviderSettings.jsx` | Configures model providers | Provider form → host configuration | Provider API | Invalid endpoint or locked vault |
| `src/CustomAgentsWorkspace.jsx` | Edits custom agent definitions | Instruction edits → agent records | Custom agent API | Protected or invalid definition |
| `src/DeepResearchWorkspace.jsx` | Hosts research management UI | Research state → run controls | Deep Research API | Run interrupted or unavailable |
| `src/DeepResearchPanel.jsx` | Displays and controls research runs | Run events → report and controls | Research API | Incomplete run or export failure |
| `src/CouncilPanel.jsx` | Displays model discussions | Discussion requests → result view | Council API | Partial model response |
| `src/LibraryWorkspace.jsx` | Browses and edits saved materials | Library records → searchable workspace | Library API | Missing file or invalid content |
| `src/LibraryModal.jsx` | Saves material to the library | Selected content → library item | Library API | Invalid item or oversized attachment |
| `src/SoloDevWorkspace.jsx` | Manages clients, repositories and invoices | Form edits → revisioned Solo Dev records | Solo Dev API | Stale revision or invalid invoice |
| `src/SoloDevSettings.jsx` | Configures Solo Dev company profile | Company form → profile settings | Solo Dev API | Invalid company fields |
| `src/ProfileBackupSettings.jsx` | Coordinates backup and restore UI | Backup selections → staged restore | Profile backup API | Invalid archive or pending restart |
| `src/ConnectionsPanel.jsx` | Manages service connections | Provider actions → connection status and content | Connections API | Expired authorization |
| `src/ProjectOverview.jsx` | Presents project metadata and actions | Project state → overview | Project API | Missing folder |
| `src/ProjectMemory.jsx` | Edits project memory | Memory edits → scoped records | Project memory API | Project unavailable |
| `src/Editor.jsx` | Edits project files and reviews changes | Text changes → draft and save requests | Monaco and file API | Revision conflict |
| `src/Terminal.jsx` | Displays interactive host terminals | PTY events → terminal output | xterm and WebSocket | PTY exit or connection loss |
| `src/MobilePairing.jsx` | Pairs and revokes phones | Pairing actions → QR and device list | Mobile API and desktop bridge | Expired pairing code |
| `src/SelfEditPanel.jsx` | Reviews and activates frontend candidates | Build and review actions → release state | Self-edit API | Build failure or stale candidate |
| `src/TriggerPanel.jsx` | Configures background triggers | Trigger form → scheduled jobs | Trigger API | Invalid schedule |
| `src/Inbox.jsx` | Displays review and update items | Review actions → decisions | Inbox API | Missing or already changed item |
| `src/ArtifactRuntime.jsx` | Runs isolated artifact previews | Artifact content → preview frame | Browser runtime | Unsupported content or frame error |
| `standalone/main.jsx` | Coordinates standalone chat and settings | Local state and provider streams → device UI | React and standalone modules | Storage or provider failure |
| `standalone/pi-agent.js` | Runs standalone Pi turns | Prompt and provider → streamed messages | Pi SDK and provider APIs | Provider rejection |
| `standalone/vault.js` | Encrypts local connection credentials | Passphrase and connections → encrypted storage | Web Crypto and localStorage | Wrong passphrase or unavailable crypto |
| `standalone/stream.js` | Processes standalone model streams | Network response → chat updates | Fetch and stream helpers | Interrupted response |
| `standalone/link-context.js` | Handles paired host context | Pairing information → host requests | Host HTTP and WebSocket | Expired or revoked device |
| `android/app/src/main/java/za/co/goodstuff/work/MainActivity.java` | Hosts the Android WebView and native bridge | Android intents and web requests → device actions | Android WebView and OS APIs | Missing WebView or denied permission |
| `android/app/src/main/java/za/co/goodstuff/work/CaptureProvider.java` | Provides temporary capture file access | Capture URI → scoped file access | Android content provider | Invalid or inaccessible URI |
| `android/app/src/main/java/za/co/goodstuff/work/WorkAuthStorage.java` | Defines Android work auth storage behavior or build configuration | Source or configuration → build or runtime behavior | Platform or local module | Invalid input or unavailable dependency |
| `desktop/preferences.cjs` | Provides desktop preferences integration | Source or configuration → build or runtime behavior | node:fs, node:path | Invalid input or unavailable dependency |
| `documentation-site/build.mjs` | Provides documentation build tooling or presentation | Markdown or browser input → documentation output | node:fs, node:path, node:url, marked | Invalid input or unavailable dependency |
| `documentation-site/check.mjs` | Provides documentation check tooling or presentation | Markdown or browser input → documentation output | node:fs, node:path, node:assert/strict, node:url, node:child_process, +page);     if(hash){       const contents=fs.readFileSync(path.join(dist,target),, +page);     }     links++;   } } const indexFile=fs.readFileSync(path.join(dist, | Invalid input or unavailable dependency |
| `documentation-site/inventory.mjs` | Provides documentation inventory tooling or presentation | Markdown or browser input → documentation output | node:fs, node:path, node:url | Invalid input or unavailable dependency |
| `documentation-site/site.js` | Provides documentation site tooling or presentation | Markdown or browser input → documentation output | Platform or local module | Invalid input or unavailable dependency |
| `electron-builder.piper.cjs` | Defines electron builder.piper project configuration or guidance | Source or configuration → build or runtime behavior | ./package.json | Invalid input or unavailable dependency |
| `public/sw.js` | Provides bundled sw asset | Source or configuration → build or runtime behavior | Platform or local module | Invalid input or unavailable dependency |
| `scripts/build-doc-html.mjs` | Defines build doc html project configuration or guidance | Source or configuration → build or runtime behavior | node:fs, node:path, node:url, marked | Invalid input or unavailable dependency |
| `scripts/run-logged.mjs` | Defines run logged project configuration or guidance | Source or configuration → build or runtime behavior | node:fs, node:path, node:child_process, node:crypto, node:stream/promises, node:url | Invalid input or unavailable dependency |
| `server/project-recall.mjs` | Defines project recall project configuration or guidance | Source or configuration → build or runtime behavior | Platform or local module | Invalid input or unavailable dependency |
| `server/reference-files.mjs` | Defines reference files project configuration or guidance | Source or configuration → build or runtime behavior | node:fs, node:path, node:string_decoder | Invalid input or unavailable dependency |
| `server/work-auth.mjs` | Defines work auth project configuration or guidance | Source or configuration → build or runtime behavior | node:crypto, ../shared/work-auth-config.mjs | Invalid input or unavailable dependency |
| `src/AgentActivity.jsx` | Implements agent activity workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./agent-activity.css, ../server/chat-time.mjs | Invalid state, unavailable service or rendering error |
| `src/ArchivedProjects.jsx` | Implements archived projects workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./ProjectIcon.jsx | Invalid state, unavailable service or rendering error |
| `src/ArtifactPanel.jsx` | Implements artifact panel workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./useLiveDocument.jsx, ./FileOpenActions.jsx, ./FullscreenPreview.jsx, ./DeviceViewport.jsx, ./DocumentPreview.jsx, ./SvgPreview.jsx, ./ReferenceContext.jsx | Invalid state, unavailable service or rendering error |
| `src/ChangePreview.jsx` | Implements change preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./change-preview.mjs, ./change-preview.css | Invalid state, unavailable service or rendering error |
| `src/ChatFilePreview.jsx` | Implements chat file preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./DocumentPreview.jsx, ./FileOpenActions.jsx, ./FullscreenPreview.jsx, ./DeviceViewport.jsx, ./SvgPreview.jsx, ./ChangePreview.jsx, ./change-preview.mjs | Invalid state, unavailable service or rendering error |
| `src/ChatHistory.jsx` | Implements chat history workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./chat-history.css | Invalid state, unavailable service or rendering error |
| `src/CommandPalette.jsx` | Implements command palette workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ComposerProjectSelector.jsx` | Implements composer project selector workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./ProjectIcon.jsx | Invalid state, unavailable service or rendering error |
| `src/DailyAutomationIdeas.jsx` | Implements daily automation ideas workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./automation-suggestions.mjs | Invalid state, unavailable service or rendering error |
| `src/DesignPreview.jsx` | Implements design preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, js-yaml, ./design-sample.js, ../public/fonts/Lato-Regular.ttf?url, ../public/fonts/SourceSerif.ttf?url, ../public/fonts/JetBrainsMono.ttf?url, ../public/fonts/Inter-Regular.ttf?url, ./MarkdownPreview.jsx | Invalid state, unavailable service or rendering error |
| `src/DesktopSettings.jsx` | Implements desktop settings workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/DeviceViewport.jsx` | Implements device viewport workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./device-viewport.css | Invalid state, unavailable service or rendering error |
| `src/DocumentPreview.jsx` | Implements document preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, dompurify, marked, ./MarkdownPreview.jsx, ./ArtifactRuntime.jsx, ./chat-markdown.css | Invalid state, unavailable service or rendering error |
| `src/EmailPanel.jsx` | Implements email panel workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./ReferenceContext.jsx | Invalid state, unavailable service or rendering error |
| `src/FileOpenActions.jsx` | Implements file open actions workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/FilePDF.jsx` | Implements file pdf workspace UI behavior | UI props, user input or local state → rendered view or action | react, pdfjs-dist, pdfjs-dist/build/pdf.worker.min.mjs?url, ./ReferenceContext.jsx | Invalid state, unavailable service or rendering error |
| `src/FileTypeIcon.jsx` | Implements file type icon workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/FullscreenPreview.jsx` | Implements fullscreen preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/GitHubCredentials.jsx` | Implements git hub credentials workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/GitHubPage.jsx` | Implements git hub page workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./GitHubCredentials.jsx | Invalid state, unavailable service or rendering error |
| `src/InfoHelp.jsx` | Implements info help workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/MarkdownPreview.jsx` | Implements markdown preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, dompurify, marked, github-markdown-css/github-markdown-dark.css, ./github-readme-light.css | Invalid state, unavailable service or rendering error |
| `src/MessageActions.jsx` | Implements message actions workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./read-aloud.mjs | Invalid state, unavailable service or rendering error |
| `src/MessageClamp.jsx` | Implements message clamp workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/MessageTime.jsx` | Implements message time workspace UI behavior | UI props, user input or local state → rendered view or action | react, ../server/chat-time.mjs | Invalid state, unavailable service or rendering error |
| `src/MobileComposerControls.jsx` | Implements mobile composer controls workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./mobile-composer.css, ./uploads.js, ./MobileDialog.jsx | Invalid state, unavailable service or rendering error |
| `src/MobileDialog.jsx` | Implements mobile dialog workspace UI behavior | UI props, user input or local state → rendered view or action | react, react-dom, lucide-react | Invalid state, unavailable service or rendering error |
| `src/PhoneFileBrowserAction.jsx` | Implements phone file browser action workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ProfilePhoto.jsx` | Implements profile photo workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/ProjectForm.jsx` | Implements project form workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ProjectIcon.jsx` | Implements project icon workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ProjectPreviewActions.jsx` | Implements project preview actions workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ReferenceContext.jsx` | Implements reference context workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/ReferenceFileSettings.jsx` | Implements reference file settings workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/SkillsSettings.jsx` | Implements skills settings workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/SoloDevHosting.jsx` | Implements solo dev hosting workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/StoredChangePreview.jsx` | Implements stored change preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./ChangePreview.jsx | Invalid state, unavailable service or rendering error |
| `src/StreamingText.jsx` | Implements streaming text workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/StyledExports.jsx` | Implements styled exports workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/SvgPreview.jsx` | Implements svg preview workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/TemplatePreview.jsx` | Implements template preview workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react, ./template-preview.js | Invalid state, unavailable service or rendering error |
| `src/ThemeSettings.jsx` | Implements theme settings workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./themes.js, ./theme-settings.css | Invalid state, unavailable service or rendering error |
| `src/WorkAuthGate.jsx` | Implements work auth gate workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./work-auth-client.js, ./work-auth.css | Invalid state, unavailable service or rendering error |
| `src/automation-suggestions.mjs` | Implements automation suggestions workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/change-preview.mjs` | Implements change preview workspace UI behavior | UI props, user input or local state → rendered view or action | diff | Invalid state, unavailable service or rendering error |
| `src/custom-tabs/CreateTab.jsx` | Implements create tab workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./registry.jsx | Invalid state, unavailable service or rendering error |
| `src/custom-tabs/CustomTabPanel.jsx` | Implements custom tab panel workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./registry.jsx | Invalid state, unavailable service or rendering error |
| `src/custom-tabs/TodoList.jsx` | Implements todo list workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/custom-tabs/Whiteboard.jsx` | Implements whiteboard workspace UI behavior | UI props, user input or local state → rendered view or action | react, lucide-react | Invalid state, unavailable service or rendering error |
| `src/custom-tabs/registry.jsx` | Implements registry workspace UI behavior | UI props, user input or local state → rendered view or action | lucide-react, ./Whiteboard.jsx, ./TodoList.jsx | Invalid state, unavailable service or rendering error |
| `src/design-sample.js` | Implements design sample workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/mobileViewport.js` | Implements mobile viewport workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/profile-backup-client.js` | Implements profile backup client workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/read-aloud.mjs` | Implements read aloud workspace UI behavior | UI props, user input or local state → rendered view or action | marked | Invalid state, unavailable service or rendering error |
| `src/session-state.js` | Implements session state workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/session-time.mjs` | Implements session time workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/sidebar-state.mjs` | Implements sidebar state workspace UI behavior | UI props, user input or local state → rendered view or action | ./session-time.mjs | Invalid state, unavailable service or rendering error |
| `src/startup.js` | Implements startup workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/template-preview.js` | Implements template preview workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/themes.js` | Implements themes workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/uploads.js` | Implements uploads workspace UI behavior | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `src/useLiveDocument.jsx` | Implements use live document workspace UI behavior | UI props, user input or local state → rendered view or action | react, ./ReferenceContext.jsx | Invalid state, unavailable service or rendering error |
| `src/useSoloDev.js` | Implements use solo dev workspace UI behavior | UI props, user input or local state → rendered view or action | react | Invalid state, unavailable service or rendering error |
| `src/useThemes.js` | Implements use themes workspace UI behavior | UI props, user input or local state → rendered view or action | ../public/session-glow.svg?raw, ./appearance.css, react, ./themes.js | Invalid state, unavailable service or rendering error |
| `src/work-auth-client.js` | Implements work auth client workspace UI behavior | UI props, user input or local state → rendered view or action | ../shared/work-auth-config.mjs | Invalid state, unavailable service or rendering error |
| `standalone/GitHubConnection.jsx` | Implements git hub connection for the independent client | UI props, user input or local state → rendered view or action | react, ../server/github-connector.mjs | Invalid state, unavailable service or rendering error |
| `standalone/LocalFilesPanel.jsx` | Implements local files panel for the independent client | UI props, user input or local state → rendered view or action | react, lucide-react, ../src/FileTypeIcon.jsx | Invalid state, unavailable service or rendering error |
| `standalone/LocalLibrary.jsx` | Implements local library for the independent client | UI props, user input or local state → rendered view or action | react, lucide-react, ../src/LibraryModal.jsx, ../src/mobileViewport.js, ../src/library.css | Invalid state, unavailable service or rendering error |
| `standalone/ModelPicker.jsx` | Implements model picker for the independent client | UI props, user input or local state → rendered view or action | react, lucide-react, ../src/MobileDialog.jsx, ../src/mobileViewport.js | Invalid state, unavailable service or rendering error |
| `standalone/PairScanner.jsx` | Implements pair scanner for the independent client | UI props, user input or local state → rendered view or action | react, jsqr | Invalid state, unavailable service or rendering error |
| `standalone/ProviderConnections.jsx` | Implements provider connections for the independent client | UI props, user input or local state → rendered view or action | ../src/provider-setup.css, react, lucide-react, ./providers.js, ../server/provider-models.mjs | Invalid state, unavailable service or rendering error |
| `standalone/UserMessage.jsx` | Implements user message for the independent client | UI props, user input or local state → rendered view or action | react, lucide-react, ../src/MessageClamp.jsx, ../src/MessageTime.jsx, ../src/DocumentPreview.jsx | Invalid state, unavailable service or rendering error |
| `standalone/android-fetch.js` | Implements android fetch for the independent client | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `standalone/custom-agents.js` | Implements custom agents for the independent client | UI props, user input or local state → rendered view or action | ../server/seo-instructions.mjs, ./pi-agent.js | Invalid state, unavailable service or rendering error |
| `standalone/providers.js` | Implements providers for the independent client | UI props, user input or local state → rendered view or action | ./stream.js, ../server/provider-models.mjs, ./android-fetch.js | Invalid state, unavailable service or rendering error |
| `standalone/readDocument.js` | Implements read document for the independent client | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `standalone/skills.js` | Implements skills for the independent client | UI props, user input or local state → rendered view or action | ../server/skill-definition.mjs | Invalid state, unavailable service or rendering error |
| `standalone/sw-template.js` | Implements sw template for the independent client | UI props, user input or local state → rendered view or action | Platform or local module | Invalid state, unavailable service or rendering error |
| `vite.config.js` | Defines vite.config project configuration or guidance | Source or configuration → build or runtime behavior | vite, @vitejs/plugin-react | Invalid input or unavailable dependency |
| `vite.standalone.config.js` | Defines vite.standalone.config project configuration or guidance | Source or configuration → build or runtime behavior | node:crypto, node:fs, node:url, @vitejs/plugin-react, vite | Invalid input or unavailable dependency |

<!-- GENERATED:inventory:end -->

## 3. Directory structure and file-by-file breakdown

| Directory | Purpose |
| --- | --- |
| `server/` | HTTP and WebSocket runtime, persistence, integrations, agents and background work |
| `src/` | Desktop and host-backed React workspace, components and styles |
| `desktop/` | Electron lifecycle, native bridge, diagnostics and speech services |
| `standalone/` | Independent model client, local storage and device UI |
| `android/` | Android WebView shell, permissions and Gradle packaging |
| `public/` | Bundled static assets, icons and fonts |
| `tests/` | Node tests and browser-driven UI checks |
| `docs/` | Feature design and setup notes |
| `documentation-site/` | Inventory and static documentation build tools |
| `scripts/` | Development utilities, including optional build logging |

The following source index lists each maintained file. Generated outputs, dependencies, binary assets and historical logs are excluded from code analysis. Static asset paths are listed separately.

<!-- GENERATED:files:start -->

| File | Responsibility | Entry points and lines |
| --- | --- | --- |
| `.gitignore` | Defines  project configuration or guidance | — |
| `ARCHITECTURE.md` | Defines architecture project configuration or guidance | — |
| `BUILDING.md` | Defines building project configuration or guidance | — |
| `CONNECTORS.md` | Defines connectors project configuration or guidance | — |
| `PLAN.md` | Defines plan project configuration or guidance | — |
| `README.md` | Defines readme project configuration or guidance | — |
| `android/app/build.gradle` | Defines Android build behavior or build configuration | — |
| `android/app/src/main/AndroidManifest.xml` | Defines Android android manifest behavior or build configuration | — |
| `android/app/src/main/java/za/co/goodstuff/work/CaptureProvider.java` | Provides temporary capture file access | `CaptureProvider L13` |
| `android/app/src/main/java/za/co/goodstuff/work/MainActivity.java` | Hosts the Android WebView and native bridge | `MainActivity L37`, `DesktopConnection L260`, `ProviderNetwork L351` |
| `android/app/src/main/java/za/co/goodstuff/work/WorkAuthStorage.java` | Defines Android work auth storage behavior or build configuration | `WorkAuthStorage L16` |
| `android/app/src/main/res/drawable-nodpi/app_icon.png` | Defines Android app_icon behavior or build configuration | — |
| `android/app/src/main/res/xml/network_security_config.xml` | Defines Android network_security_config behavior or build configuration | — |
| `android/build.gradle` | Defines Android build behavior or build configuration | — |
| `android/gradle.properties` | Defines Android gradle behavior or build configuration | — |
| `android/gradle/wrapper/gradle-wrapper.jar` | Defines Android gradle wrapper behavior or build configuration | — |
| `android/gradle/wrapper/gradle-wrapper.properties` | Defines Android gradle wrapper behavior or build configuration | — |
| `android/gradlew` | Defines Android gradlew behavior or build configuration | — |
| `android/gradlew.bat` | Defines Android gradlew behavior or build configuration | — |
| `android/settings.gradle` | Defines Android settings behavior or build configuration | — |
| `desktop/diagnostics.cjs` | Records bounded process diagnostics | `record L5` |
| `desktop/main.cjs` | Owns Electron lifecycle, native views and IPC | `tailscale L13`, `updateTray L14`, `startMobileServe L26`, `applyViewport L42`, `validUrl L59`, `capture L60`, `getView L71`, `hide L83`, `trusted L84`, `stopSpeech L86`, `speakText L91`, `create L114` |
| `desktop/neural-speech.cjs` | Integrates neural speech generation | `createNeuralSpeech L6` |
| `desktop/piper-service.cjs` | Coordinates local Piper speech | `createPiperService L5` |
| `desktop/piper-worker.py` | Runs Piper synthesis | — |
| `desktop/preferences.cjs` | Provides desktop preferences integration | `createDesktopPreferences L7` |
| `desktop/preload.cjs` | Exposes the renderer bridge | — |
| `desktop/speech-service.cjs` | Coordinates speech synthesis | `createSpeechService L2` |
| `desktop/speech-worker.cjs` | Runs speech synthesis off the main thread | — |
| `docs/appearance-composer-update.md` | Documents appearance composer update | — |
| `docs/custom-tabs-plan.md` | Documents custom tabs plan | — |
| `docs/deep-research.md` | Documents deep research | — |
| `docs/library.md` | Documents library | — |
| `docs/pollinations-image-generation.md` | Documents pollinations image generation | — |
| `docs/ubuntu-build.md` | Documents ubuntu build | — |
| `docs/work-auth.md` | Documents work auth | — |
| `documentation-site/build.mjs` | Provides documentation build tooling or presentation | `navigation L31` |
| `documentation-site/check.mjs` | Provides documentation check tooling or presentation | — |
| `documentation-site/inventory.mjs` | Provides documentation inventory tooling or presentation | `walk L10`, `purpose L131`, `symbols L146`, `dependencies L155`, `inferredSurface L159` |
| `documentation-site/site.css` | Styles site surfaces | — |
| `documentation-site/site.js` | Provides documentation site tooling or presentation | — |
| `documentation-site/vendor/mermaid-11.17.2.min.js` | Provides the bundled Mermaid runtime or its license | — |
| `documentation-site/vendor/mermaid-LICENSE.txt` | Provides the bundled Mermaid runtime or its license | — |
| `electron-builder.piper.cjs` | Defines electron builder.piper project configuration or guidance | — |
| `index.html` | Defines index project configuration or guidance | — |
| `package-lock.json` | Defines package lock project configuration or guidance | — |
| `package.json` | Defines package project configuration or guidance | — |
| `public/brand-mark.svg` | Provides bundled brand mark asset | — |
| `public/fonts/Inter-Bold.ttf` | Provides bundled inter bold asset | — |
| `public/fonts/Inter-Regular.ttf` | Provides bundled inter regular asset | — |
| `public/fonts/JetBrainsMono.ttf` | Provides bundled jet brains mono asset | — |
| `public/fonts/JetBrainsMono.ttf.license.txt` | Provides bundled jet brains mono.ttf.license asset | — |
| `public/fonts/Lato-Regular.ttf` | Provides bundled lato regular asset | — |
| `public/fonts/Lato-Regular.ttf.license.txt` | Provides bundled lato regular.ttf.license asset | — |
| `public/fonts/OFL-Inter.txt` | Provides bundled ofl inter asset | — |
| `public/fonts/SourceSerif.ttf` | Provides bundled source serif asset | — |
| `public/fonts/SourceSerif.ttf.license.txt` | Provides bundled source serif.ttf.license asset | — |
| `public/icon-192.png` | Provides bundled icon 192 asset | — |
| `public/icon-32.png` | Provides bundled icon 32 asset | — |
| `public/icon-512.png` | Provides bundled icon 512 asset | — |
| `public/icon.svg` | Provides bundled icon asset | — |
| `public/licenses/material-icon-theme.txt` | Provides bundled material icon theme asset | — |
| `public/manifest.webmanifest` | Provides bundled manifest asset | — |
| `public/research-templates/deep-banner.svg` | Provides bundled deep banner asset | — |
| `public/research-templates/deep-logo.svg` | Provides bundled deep logo asset | — |
| `public/research-templates/enhanced-banner.svg` | Provides bundled enhanced banner asset | — |
| `public/research-templates/extended-banner.svg` | Provides bundled extended banner asset | — |
| `public/research-templates/extended-logo.svg` | Provides bundled extended logo asset | — |
| `public/research-templates/quick-banner.svg` | Provides bundled quick banner asset | — |
| `public/research-templates/quick-logo.svg` | Provides bundled quick logo asset | — |
| `public/session-glow.svg` | Provides bundled session glow asset | — |
| `public/startup.svg` | Provides bundled startup asset | — |
| `public/sw.js` | Provides bundled sw asset | — |
| `scripts/build-doc-html.mjs` | Defines build doc html project configuration or guidance | `findNext L52` |
| `scripts/run-logged.mjs` | Defines run logged project configuration or guidance | — |
| `server/agent-browser.mjs` | Scopes browser tools to agent turns | `createAgentBrowser L11` |
| `server/agent-stream.mjs` | Normalizes external agent output | `createAgentStream L5` |
| `server/artifact-preview.mjs` | Grants bounded artifact and file previews | `createArtifactPreviews L15` |
| `server/browser-command.cjs` | CLI bridge for browser tools | `main L4` |
| `server/browser-provider-config.mjs` | Configures browser tools for supported CLIs | `browserProviderConfig L7` |
| `server/chat-files.mjs` | Manages conversation attachments | `createChatFiles L20` |
| `server/chat-time.mjs` | Formats conversation time context | `messageTime L1`, `thoughtDuration L7`, `durationLabel L16` |
| `server/cli-spawn.mjs` | Resolves direct Node CLI shims | `directNodeShim L6` |
| `server/codex-rpc.mjs` | Communicates with Codex app server | `createCodexRpc L2` |
| `server/composer.mjs` | Resolves composer models, skills and context | `validModel L6`, `projectFiles L9`, `skillsFor L22`, `expandContext L38`, `modelsFor L60` |
| `server/connections.mjs` | Manages external connector authorization and reads | `connectionService L16` |
| `server/connector-reads.mjs` | Normalizes connected service reads | `createConnectorReads L9` |
| `server/council.mjs` | Coordinates multi-model discussions | `collectCouncilContext L6`, `councilRequestHeaders L33`, `councilErrorMessage L45`, `councilCompletionOptions L53`, `councilModelCall L62`, `createCouncil L89` |
| `server/custom-agents.mjs` | Manages custom agent definitions | `createCustomAgents L7` |
| `server/custom-tab-generate.mjs` | Generates custom tab content | `generateCustomTab L5` |
| `server/custom-tab-schema.mjs` | Defines custom tab types and validation | `tabTypes L1`, `tabIcons L5`, `validateTabState L26`, `tabName L36` |
| `server/custom-tab-tools.mjs` | Exposes scoped tab tools | `customTabTools L5`, `callCustomTabTool L12`, `createTabToolTransport L21`, `piCustomTabTools L38` |
| `server/custom-tabs.mjs` | Persists project-scoped tabs | `createCustomTabs L4` |
| `server/deep-research.mjs` | Coordinates resumable research | `researchAgents L12`, `parseResearchJson L21`, `groundedClaims L39`, `createDeepResearch L51` |
| `server/file-management.mjs` | Mutates project files safely | `createFileManagement L11` |
| `server/github-agent-tools.mjs` | Provides GitHub agent operations | `githubAgentTools L1` |
| `server/github-connector.mjs` | Validates GitHub connector access | `githubConnector L6` |
| `server/github-publish.mjs` | Publishes project Git repositories | `publishRepository L6`, `githubGitEnvironment L13`, `gitCommand L18` |
| `server/github.mjs` | Reads GitHub repository information | `githubRepository L6`, `githubItems L14` |
| `server/inbox-types.mjs` | Defines inbox categories | `isInboxUpdate L2`, `needsInboxReview L3`, `unreadInboxUpdate L4`, `canClearInboxItem L5`, `inboxCounts L6` |
| `server/index.mjs` | HTTP and WebSocket dispatcher; coordinates workspace services | `recoverInterface L199`, `startServer L562` |
| `server/library.mjs` | Stores reusable library materials | `libraryKinds L6`, `createLibrary L19` |
| `server/link-utils.mjs` | Normalizes links | `promptLinks L1` |
| `server/managed-skills.mjs` | Manages editable skill definitions | `createManagedSkills L13` |
| `server/mcp.mjs` | Bridges MCP tools to the host | `call L17`, `respond L33` |
| `server/mobile-pairing.mjs` | Issues and revokes device credentials | `createMobilePairing L6` |
| `server/office-preview.mjs` | Extracts document preview content | `officePreview L4` |
| `server/open-local-file.mjs` | Opens files in OS applications | `openLocalFile L21` |
| `server/opencode-server.mjs` | Manages OpenCode server sessions | `createOpenCodeServer L2` |
| `server/page-capture.mjs` | Captures supported web targets | `captureTarget L4` |
| `server/pair.mjs` | Tracks collaborative editor drafts | `lineDelta L5`, `createPair L12` |
| `server/pdf.mjs` | Reads and renders PDF pages | `pdfPath L9`, `pdfPageText L15`, `pdfPageImage L20` |
| `server/pi-engine.mjs` | Runs Pi agent turns | `startPiTurn L8` |
| `server/pi-providers.mjs` | Stores provider configuration | `providerPresets L6`, `createPiProviders L25` |
| `server/pollinations-images.mjs` | Generates and saves images | `ImageRequestError L12`, `createPollinationsImages L15`, `saveProjectImage L54` |
| `server/profile-backup.mjs` | Exports and stages profile restore | `applyPendingProfileRestore L49`, `createProfileBackup L70` |
| `server/project-context.mjs` | Manages project context sources | `createProjectContext L12` |
| `server/project-memory.mjs` | Maintains project memory | `extractProjectLessons L10`, `createProjectMemory L18` |
| `server/project-overview.mjs` | Summarizes project metadata | `projectOverview L94` |
| `server/project-preview.mjs` | Runs local project previews | `createProjectPreviews L88` |
| `server/project-recall.mjs` | Defines project recall project configuration or guidance | `projectSessionRecall L16` |
| `server/project-sources.mjs` | Browses and imports project folders | `browseFolders L9`, `existingFolder L22`, `cloneProject L29`, `updateGitOrigin L39` |
| `server/prompt-links.mjs` | Resolves links in prompts | `socialReply L9`, `linkedContext L15` |
| `server/provider-models.mjs` | Discovers provider models | `openCodeGoBase L1`, `openCodeGoModels L2`, `maxProviderModels L3`, `validModelId L4`, `discoverProviderModels L12` |
| `server/reference-files.mjs` | Defines reference files project configuration or guidance | `defaultReferenceFileMB L5`, `maxReferenceFileMB L6`, `referenceExcerptBytes L7`, `validReferenceFileMB L8`, `referenceFileLimit L9`, `privateReferencePath L10`, `projectReferenceFile L12`, `readReferencePrefix L27` |
| `server/research-export.mjs` | Exports research bundles | `researchAsset L7`, `referencedResearchAssets L13`, `zipFiles L24`, `researchBundle L39` |
| `server/research-search.mjs` | Searches research sources | `duckDuckGoResults L7`, `createResearchSearch L36` |
| `server/research-templates.mjs` | Defines research templates and roles | `researchModes L3`, `enhancedHeader L8`, `legacyExtendedMarkdown L9`, `researchDataSections L27`, `starterTemplate L31`, `validateTemplate L36`, `templateVersion L58`, `renderResearchReport L66` |
| `server/self-edit.mjs` | Builds and activates frontend candidates | `createSelfEdit L30` |
| `server/seo-instructions.mjs` | Defines built-in SEO agent instructions | `seoInstructions L1` |
| `server/skill-definition.mjs` | Parses skill definitions | `skillCreationGuide L2`, `reservedSkillNames L3`, `normalizeSkill L4`, `parseSkillCreation L15` |
| `server/skills/skills/SKILL.md` | Defines skill project configuration or guidance | — |
| `server/solo-dev-invoice-pdf.mjs` | Renders invoice PDFs | `invoicePdf L38` |
| `server/solo-dev.mjs` | Stores client and invoice records | `createSoloDev L13` |
| `server/styled-export.mjs` | Exports styled content | `exportCss L5`, `styledHtml L35`, `styledMarkdown L43`, `styledExport L46` |
| `server/subagents.mjs` | Coordinates delegated agent work | `createSubagents L20` |
| `server/svg.mjs` | Validates SVG content | `validateSvg L21` |
| `server/tabs-command.cjs` | Bridges CLI tab commands | `main L1` |
| `server/triggers.mjs` | Schedules and processes background jobs | `parseCron L18`, `nextCron L27`, `createTriggers L39` |
| `server/web-reference.mjs` | Extracts web reference content | `publicAddress L10`, `entities L14`, `extractReference L22`, `inspectPublicPage L55`, `readPublicLink L87` |
| `server/work-auth.mjs` | Defines work auth project configuration or guidance | `createWorkAuth L4` |
| `server/workspace.mjs` | Manages references, review and workspace records | `digest L10`, `createWorkspace L16` |
| `src/AgentActivity.jsx` | Implements agent activity workspace UI behavior | `AgentSpinner L6`, `groupActivityParts L9`, `AgentActivity L66`, `AgentActivityPanel L85` |
| `src/ArchivedProjects.jsx` | Implements archived projects workspace UI behavior | `ArchivedProjects L5` |
| `src/ArtifactPanel.jsx` | Implements artifact panel workspace UI behavior | `PDFPreview L12`, `ArtifactPanel L35` |
| `src/ArtifactRuntime.jsx` | Runs isolated artifact previews | `ArtifactRuntime L14` |
| `src/ChangePreview.jsx` | Implements change preview workspace UI behavior | `ChangePreview L5` |
| `src/ChatFilePreview.jsx` | Implements chat file preview workspace UI behavior | `GeneratedChatImages L13`, `ChatFileCards L22`, `ChatFilePreview L29` |
| `src/ChatHistory.jsx` | Implements chat history workspace UI behavior | — |
| `src/CommandPalette.jsx` | Implements command palette workspace UI behavior | `CommandPalette L5` |
| `src/ComposerAddMenu.jsx` | Offers composer attachment actions | `ComposerAddMenu L6` |
| `src/ComposerInput.jsx` | Collects prompts and context selections | `ComposerInput L4` |
| `src/ComposerProjectSelector.jsx` | Implements composer project selector workspace UI behavior | `ComposerProjectSelector L5` |
| `src/ConnectionsPanel.jsx` | Manages service connections | `ConnectionsPanel L37` |
| `src/CouncilPanel.jsx` | Displays model discussions | `CouncilPanel L6` |
| `src/CustomAgentsWorkspace.jsx` | Edits custom agent definitions | `CustomAgentsWorkspace L6` |
| `src/DailyAutomationIdeas.jsx` | Implements daily automation ideas workspace UI behavior | `DailyAutomationIdeas L5` |
| `src/DeepResearchPanel.jsx` | Displays and controls research runs | `ReportPreview L17`, `DeepResearchPanel L76` |
| `src/DeepResearchWorkspace.jsx` | Hosts research management UI | `useResearchRuns L4`, `DeepResearchWorkspace L17` |
| `src/DesignPreview.jsx` | Implements design preview workspace UI behavior | `designParts L11`, `DesignPreview L28` |
| `src/DesktopSettings.jsx` | Implements desktop settings workspace UI behavior | `DesktopSettings L3` |
| `src/DeviceViewport.jsx` | Implements device viewport workspace UI behavior | `viewportSizes L5`, `ViewportSelector L11`, `DeviceViewport L22` |
| `src/DocumentPreview.jsx` | Implements document preview workspace UI behavior | `isRenderableText L9`, `RenderedFile L10`, `TextPreview L18`, `OfficePreview L22`, `MessageMarkdown L57` |
| `src/Editor.jsx` | Edits project files and reviews changes | `Editor L10`, `DiffEditor L26` |
| `src/EmailPanel.jsx` | Implements email panel workspace UI behavior | `EmailPanel L4` |
| `src/FileOpenActions.jsx` | Implements file open actions workspace UI behavior | `FileOpenActions L4` |
| `src/FilePDF.jsx` | Implements file pdf workspace UI behavior | `FilePDF L8` |
| `src/FileTypeIcon.jsx` | Implements file type icon workspace UI behavior | `fileIconName L31`, `FileTypeIcon L42` |
| `src/FullscreenPreview.jsx` | Implements fullscreen preview workspace UI behavior | `FullscreenPreview L4` |
| `src/GitHubCredentials.jsx` | Implements git hub credentials workspace UI behavior | `GitHubCredentials L3` |
| `src/GitHubPage.jsx` | Implements git hub page workspace UI behavior | `GitHubPage L4` |
| `src/Inbox.jsx` | Displays review and update items | `Inbox L12` |
| `src/InfoHelp.jsx` | Implements info help workspace UI behavior | `InfoPanel L3`, `HelpPanel L7` |
| `src/LibraryModal.jsx` | Saves material to the library | `LibraryModal L6` |
| `src/LibraryWorkspace.jsx` | Browses and edits saved materials | `LibraryWorkspace L27` |
| `src/MarkdownPreview.jsx` | Implements markdown preview workspace UI behavior | `MarkdownPreview L79` |
| `src/MessageActions.jsx` | Implements message actions workspace UI behavior | `MessageActions L6` |
| `src/MessageClamp.jsx` | Implements message clamp workspace UI behavior | `MessageClamp L3` |
| `src/MessageTime.jsx` | Implements message time workspace UI behavior | `MessageTime L3` |
| `src/MobileComposerControls.jsx` | Implements mobile composer controls workspace UI behavior | `MobileAttachMenu L30`, `MobileShortcuts L79` |
| `src/MobileDialog.jsx` | Implements mobile dialog workspace UI behavior | `MobileDialog L5` |
| `src/MobilePairing.jsx` | Pairs and revokes phones | `MobilePairing L8` |
| `src/ModelSelector.jsx` | Selects agent and model | `ModelSelector L6` |
| `src/PhoneFileBrowserAction.jsx` | Implements phone file browser action workspace UI behavior | `PhoneFileBrowserAction L4` |
| `src/ProfileBackupSettings.jsx` | Coordinates backup and restore UI | `ProfileBackupSettings L4` |
| `src/ProfilePhoto.jsx` | Implements profile photo workspace UI behavior | `ProfilePhoto L3` |
| `src/ProjectForm.jsx` | Implements project form workspace UI behavior | `ProjectForm L24` |
| `src/ProjectIcon.jsx` | Implements project icon workspace UI behavior | `ProjectIcon L4` |
| `src/ProjectMemory.jsx` | Edits project memory | `ProjectMemory L4` |
| `src/ProjectOverview.jsx` | Presents project metadata and actions | `ProjectOverview L24` |
| `src/ProjectPreviewActions.jsx` | Implements project preview actions workspace UI behavior | `ProjectPreviewActions L4` |
| `src/ProviderSettings.jsx` | Configures model providers | `ProviderSettings L4` |
| `src/ReferenceContext.jsx` | Implements reference context workspace UI behavior | `REF_MIME L3`, `ReferenceContext L4`, `useReferences L5`, `RefIcon L7`, `dragReference L8`, `ReferenceChip L9`, `ReferenceButton L16`, `ReferenceMenu L20`, `selectionDraft L26` |
| `src/ReferenceFileSettings.jsx` | Implements reference file settings workspace UI behavior | `ReferenceFileSettings L3` |
| `src/SelfEditPanel.jsx` | Reviews and activates frontend candidates | `SelfEditPanel L4` |
| `src/SkillsSettings.jsx` | Implements skills settings workspace UI behavior | `SkillsSettings L6`, `SkillProposal L51` |
| `src/SoloDevHosting.jsx` | Implements solo dev hosting workspace UI behavior | `SoloDevHosting L8` |
| `src/SoloDevSettings.jsx` | Configures Solo Dev company profile | `SoloDevSettings L3` |
| `src/SoloDevWorkspace.jsx` | Manages clients, repositories and invoices | `SoloDevWorkspace L27` |
| `src/StoredChangePreview.jsx` | Implements stored change preview workspace UI behavior | `StoredChangePreview L4` |
| `src/StreamingText.jsx` | Implements streaming text workspace UI behavior | `StreamingText L4` |
| `src/StyledExports.jsx` | Implements styled exports workspace UI behavior | `StyledExports L3` |
| `src/SvgPreview.jsx` | Implements svg preview workspace UI behavior | `SvgPreview L3` |
| `src/TemplatePreview.jsx` | Implements template preview workspace UI behavior | `TemplatePreview L5` |
| `src/Terminal.jsx` | Displays interactive host terminals | `Terminal L5` |
| `src/ThemeSettings.jsx` | Implements theme settings workspace UI behavior | `ThemeSettings L5` |
| `src/TriggerPanel.jsx` | Configures background triggers | `TriggerForm L4`, `TriggerPanel L24`, `WebhookSecret L36` |
| `src/WorkAuthGate.jsx` | Implements work auth gate workspace UI behavior | `WorkAuthGate L38` |
| `src/agent-activity.css` | Styles agent activity surfaces | — |
| `src/appearance.css` | Styles appearance surfaces | — |
| `src/automation-suggestions.mjs` | Implements automation suggestions workspace UI behavior | `localDayNumber L37`, `dailyAutomationSuggestions L48` |
| `src/change-preview.css` | Styles change preview surfaces | — |
| `src/change-preview.mjs` | Implements change preview workspace UI behavior | `makeChangePatch L3`, `changePreview L9` |
| `src/chat-history.css` | Styles chat history surfaces | — |
| `src/chat-markdown.css` | Styles chat markdown surfaces | — |
| `src/composer-add.css` | Styles composer add surfaces | — |
| `src/composer.css` | Styles composer surfaces | — |
| `src/connections-panel.css` | Styles connections panel surfaces | — |
| `src/council.css` | Styles council surfaces | — |
| `src/custom-agents.css` | Styles custom agents surfaces | — |
| `src/custom-tabs/CreateTab.jsx` | Implements create tab workspace UI behavior | `CreateTab L3` |
| `src/custom-tabs/CustomTabPanel.jsx` | Implements custom tab panel workspace UI behavior | `CustomTabPanel L3` |
| `src/custom-tabs/TodoList.jsx` | Implements todo list workspace UI behavior | `TodoList L18` |
| `src/custom-tabs/Whiteboard.jsx` | Implements whiteboard workspace UI behavior | `Whiteboard L4` |
| `src/custom-tabs/custom-tabs.css` | Styles custom tabs surfaces | — |
| `src/custom-tabs/registry.jsx` | Implements registry workspace UI behavior | `tabIcons L4`, `tabRegistry L5` |
| `src/deep-research.css` | Styles deep research surfaces | — |
| `src/design-sample.js` | Implements design sample workspace UI behavior | `sampleTokens L10`, `designSample L37` |
| `src/device-viewport.css` | Styles device viewport surfaces | — |
| `src/file-icons/README.md` | Provides readme file-type icon | — |
| `src/file-icons/astro.svg` | Provides astro file-type icon | — |
| `src/file-icons/audio.svg` | Provides audio file-type icon | — |
| `src/file-icons/c.svg` | Provides c file-type icon | — |
| `src/file-icons/changelog.svg` | Provides changelog file-type icon | — |
| `src/file-icons/cpp.svg` | Provides cpp file-type icon | — |
| `src/file-icons/csharp.svg` | Provides csharp file-type icon | — |
| `src/file-icons/css.svg` | Provides css file-type icon | — |
| `src/file-icons/dart.svg` | Provides dart file-type icon | — |
| `src/file-icons/docker.svg` | Provides docker file-type icon | — |
| `src/file-icons/editorconfig.svg` | Provides editorconfig file-type icon | — |
| `src/file-icons/elixir.svg` | Provides elixir file-type icon | — |
| `src/file-icons/folder-api.svg` | Provides folder api file-type icon | — |
| `src/file-icons/folder-audio.svg` | Provides folder audio file-type icon | — |
| `src/file-icons/folder-components.svg` | Provides folder components file-type icon | — |
| `src/file-icons/folder-config.svg` | Provides folder config file-type icon | — |
| `src/file-icons/folder-database.svg` | Provides folder database file-type icon | — |
| `src/file-icons/folder-dist.svg` | Provides folder dist file-type icon | — |
| `src/file-icons/folder-docs.svg` | Provides folder docs file-type icon | — |
| `src/file-icons/folder-git.svg` | Provides folder git file-type icon | — |
| `src/file-icons/folder-github.svg` | Provides folder github file-type icon | — |
| `src/file-icons/folder-images.svg` | Provides folder images file-type icon | — |
| `src/file-icons/folder-lib.svg` | Provides folder lib file-type icon | — |
| `src/file-icons/folder-node.svg` | Provides folder node file-type icon | — |
| `src/file-icons/folder-public.svg` | Provides folder public file-type icon | — |
| `src/file-icons/folder-scripts.svg` | Provides folder scripts file-type icon | — |
| `src/file-icons/folder-server.svg` | Provides folder server file-type icon | — |
| `src/file-icons/folder-src.svg` | Provides folder src file-type icon | — |
| `src/file-icons/folder-test.svg` | Provides folder test file-type icon | — |
| `src/file-icons/folder-video.svg` | Provides folder video file-type icon | — |
| `src/file-icons/git.svg` | Provides git file-type icon | — |
| `src/file-icons/go.svg` | Provides go file-type icon | — |
| `src/file-icons/graphql.svg` | Provides graphql file-type icon | — |
| `src/file-icons/html.svg` | Provides html file-type icon | — |
| `src/file-icons/image.svg` | Provides image file-type icon | — |
| `src/file-icons/java.svg` | Provides java file-type icon | — |
| `src/file-icons/javascript.svg` | Provides javascript file-type icon | — |
| `src/file-icons/json.svg` | Provides json file-type icon | — |
| `src/file-icons/jsx.svg` | Provides jsx file-type icon | — |
| `src/file-icons/kotlin.svg` | Provides kotlin file-type icon | — |
| `src/file-icons/less.svg` | Provides less file-type icon | — |
| `src/file-icons/license.svg` | Provides license file-type icon | — |
| `src/file-icons/lock.svg` | Provides lock file-type icon | — |
| `src/file-icons/lua.svg` | Provides lua file-type icon | — |
| `src/file-icons/makefile.svg` | Provides makefile file-type icon | — |
| `src/file-icons/markdown.svg` | Provides markdown file-type icon | — |
| `src/file-icons/npm.svg` | Provides npm file-type icon | — |
| `src/file-icons/pdf.svg` | Provides pdf file-type icon | — |
| `src/file-icons/php.svg` | Provides php file-type icon | — |
| `src/file-icons/powerpoint.svg` | Provides powerpoint file-type icon | — |
| `src/file-icons/powershell.svg` | Provides powershell file-type icon | — |
| `src/file-icons/prisma.svg` | Provides prisma file-type icon | — |
| `src/file-icons/proto.svg` | Provides proto file-type icon | — |
| `src/file-icons/python.svg` | Provides python file-type icon | — |
| `src/file-icons/r.svg` | Provides r file-type icon | — |
| `src/file-icons/readme.svg` | Provides readme file-type icon | — |
| `src/file-icons/ruby.svg` | Provides ruby file-type icon | — |
| `src/file-icons/rust.svg` | Provides rust file-type icon | — |
| `src/file-icons/scss.svg` | Provides scss file-type icon | — |
| `src/file-icons/settings.svg` | Provides settings file-type icon | — |
| `src/file-icons/shell.svg` | Provides shell file-type icon | — |
| `src/file-icons/sql.svg` | Provides sql file-type icon | — |
| `src/file-icons/svelte.svg` | Provides svelte file-type icon | — |
| `src/file-icons/swift.svg` | Provides swift file-type icon | — |
| `src/file-icons/table.svg` | Provides table file-type icon | — |
| `src/file-icons/tailwind.svg` | Provides tailwind file-type icon | — |
| `src/file-icons/text.svg` | Provides text file-type icon | — |
| `src/file-icons/toml.svg` | Provides toml file-type icon | — |
| `src/file-icons/tsconfig.svg` | Provides tsconfig file-type icon | — |
| `src/file-icons/tsx.svg` | Provides tsx file-type icon | — |
| `src/file-icons/typescript-def.svg` | Provides typescript def file-type icon | — |
| `src/file-icons/typescript.svg` | Provides typescript file-type icon | — |
| `src/file-icons/video.svg` | Provides video file-type icon | — |
| `src/file-icons/vite.svg` | Provides vite file-type icon | — |
| `src/file-icons/vue.svg` | Provides vue file-type icon | — |
| `src/file-icons/word.svg` | Provides word file-type icon | — |
| `src/file-icons/xml.svg` | Provides xml file-type icon | — |
| `src/file-icons/yaml.svg` | Provides yaml file-type icon | — |
| `src/github-readme-light.css` | Styles github readme light surfaces | — |
| `src/inbox.css` | Styles inbox surfaces | — |
| `src/interface.css` | Styles interface surfaces | — |
| `src/library-modal.css` | Styles library modal surfaces | — |
| `src/library.css` | Styles library surfaces | — |
| `src/main.jsx` | Coordinates workspace navigation and shared state | `api L82`, `IconButton L85`, `Modal L86`, `WorkbenchMark L87`, `AgentGlyph L95`, `Picker L100`, `Avatar L106`, `browserHomeUrl L109`, `App L118`, `SessionList L626`, `ScheduleForm L627`, `FilePanel L637`, `BrowserSettings L719`, `BrowserPanel L734`, `ReviewPanel L758` |
| `src/mobile-composer.css` | Styles mobile composer surfaces | — |
| `src/mobileViewport.js` | Implements mobile viewport workspace UI behavior | `useIsMobile L5`, `useMobileSurface L11` |
| `src/profile-backup-client.js` | Implements profile backup client workspace UI behavior | `readPreferences L7`, `applyPreferences L12`, `exportLocal L30`, `previewLocal L37`, `saveLocalBackup L48` |
| `src/project-overview.css` | Styles project overview surfaces | — |
| `src/provider-setup.css` | Styles provider setup surfaces | — |
| `src/read-aloud.mjs` | Implements read aloud workspace UI behavior | `speechSegments L3`, `chooseSpeechVoice L37` |
| `src/session-state.js` | Implements session state workspace UI behavior | `reconcileSessions L2` |
| `src/session-time.mjs` | Implements session time workspace UI behavior | `sessionAge L1`, `byActivity L12` |
| `src/sidebar-state.mjs` | Implements sidebar state workspace UI behavior | `visibleWorkspace L4`, `projectSidebarSessions L12` |
| `src/solo-dev.css` | Styles solo dev surfaces | — |
| `src/startup.css` | Styles startup surfaces | — |
| `src/startup.js` | Implements startup workspace UI behavior | `finishStartup L1` |
| `src/style.css` | Styles style surfaces | — |
| `src/template-preview.js` | Implements template preview workspace UI behavior | `templateDocument L3` |
| `src/theme-settings.css` | Styles theme settings surfaces | — |
| `src/themes.js` | Implements themes workspace UI behavior | `themePresets L1`, `themeFonts L5`, `validTheme L17`, `loadThemes L24`, `normalizeAppearance L32`, `applyAppearance L36`, `storeThemes L40`, `applyTheme L49` |
| `src/uploads.js` | Implements uploads workspace UI behavior | `attachmentTypes L1`, `supportedUpload L2`, `isFileDrag L3`, `readUploads L5` |
| `src/useLiveDocument.jsx` | Implements use live document workspace UI behavior | `useLiveDocument L3` |
| `src/useSoloDev.js` | Implements use solo dev workspace UI behavior | `useSoloDev L3` |
| `src/useThemes.js` | Implements use themes workspace UI behavior | `useThemes L6` |
| `src/work-auth-client.js` | Implements work auth client workspace UI behavior | `loadSession L22`, `acceptSession L26`, `currentToken L27`, `callbackUrl L38`, `login L41`, `register L44`, `resetEmail L49`, `changePassword L52`, `accessStatus L56`, `rpc L57`, `logout L60`, `consumeCallback L65`, `hostSession L79`, `closeHostSession L84` |
| `src/work-auth.css` | Styles work auth surfaces | — |
| `src/workspace.css` | Styles workspace surfaces | — |
| `standalone/GitHubConnection.jsx` | Implements git hub connection for the independent client | `GitHubConnection L4` |
| `standalone/LocalFilesPanel.jsx` | Implements local files panel for the independent client | `LocalFilesPanel L9` |
| `standalone/LocalLibrary.jsx` | Implements local library for the independent client | `readLocalLibrary L8`, `LocalLibrary L10` |
| `standalone/ModelPicker.jsx` | Implements model picker for the independent client | `ModelPicker L11` |
| `standalone/PairScanner.jsx` | Implements pair scanner for the independent client | `PairScanner L4` |
| `standalone/ProviderConnections.jsx` | Implements provider connections for the independent client | `ProviderConnections L9` |
| `standalone/UserMessage.jsx` | Implements user message for the independent client | `UserMessage L7` |
| `standalone/android-fetch.js` | Implements android fetch for the independent client | `androidProviderFetch L15` |
| `standalone/custom-agents.js` | Implements custom agents for the independent client | `localCustomAgents L6` |
| `standalone/index.html` | Implements index for the independent client | — |
| `standalone/link-context.js` | Handles paired host context | `browserLinkContext L9` |
| `standalone/main.jsx` | Coordinates standalone chat and settings | `readChats L52`, `readList L56`, `Reply L58`, `AssistantReply L63`, `ConnectionVault L70`, `App L89` |
| `standalone/pi-agent.js` | Runs standalone Pi turns | `runPiChat L8` |
| `standalone/providers.js` | Implements providers for the independent client | `presets L5`, `endpoint L20`, `connectionFrom L30`, `listModels L77`, `discoverDraftModels L91`, `completeChat L105`, `publicCatalog L123`, `startOpenRouterLogin L131`, `finishOpenRouterLogin L143` |
| `standalone/public/manifest.webmanifest` | Implements manifest for the independent client | — |
| `standalone/readDocument.js` | Implements read document for the independent client | `readDocument L1` |
| `standalone/skills.css` | Styles skills surfaces | — |
| `standalone/skills.js` | Implements skills for the independent client | `createLocalSkills L4`, `skillCreateRequest L27`, `skillChatPrompt L31`, `saveGeneratedSkill L32`, `skillReferences L38` |
| `standalone/stream.js` | Processes standalone model streams | `readChatStream L2` |
| `standalone/style.css` | Styles style surfaces | — |
| `standalone/sw-template.js` | Implements sw template for the independent client | — |
| `standalone/vault.js` | Encrypts local connection credentials | `vaultExists L16`, `createVault L18`, `saveVault L24`, `unlockVault L31`, `removeVault L44` |
| `tests/agent-browser.test.mjs` | Verifies agent browser.test behavior | — |
| `tests/agent-stream.test.mjs` | Verifies agent stream.test behavior | — |
| `tests/agent.test.mjs` | Verifies agent.test behavior | — |
| `tests/appearance-session.test.mjs` | Verifies appearance session.test behavior | — |
| `tests/automation-suggestions.test.mjs` | Verifies automation suggestions.test behavior | — |
| `tests/change-preview.test.mjs` | Verifies change preview.test behavior | — |
| `tests/chat-time.test.mjs` | Verifies chat time.test behavior | — |
| `tests/cli-subagents.test.mjs` | Verifies cli subagents.test behavior | — |
| `tests/codex-stream.test.mjs` | Verifies codex stream.test behavior | — |
| `tests/composer.test.mjs` | Verifies composer.test behavior | `value L14`, `value L20` |
| `tests/connectors.test.mjs` | Verifies connectors.test behavior | — |
| `tests/council.test.mjs` | Verifies council.test behavior | `fixture L27`, `done L33` |
| `tests/custom-agents.test.mjs` | Verifies custom agents.test behavior | — |
| `tests/custom-tabs.test.mjs` | Verifies custom tabs.test behavior | `fixture L13` |
| `tests/deep-research.test.mjs` | Verifies deep research.test behavior | `fixture L15`, `settled L29`, `temporary L33` |
| `tests/desktop-preferences.test.mjs` | Verifies desktop preferences.test behavior | — |
| `tests/file-management.test.mjs` | Verifies file management.test behavior | — |
| `tests/github-connector.test.mjs` | Verifies github connector.test behavior | — |
| `tests/github-publish.test.mjs` | Verifies github publish.test behavior | — |
| `tests/inbox-links.test.mjs` | Verifies inbox links.test behavior | — |
| `tests/library-chat-files.test.mjs` | Verifies library chat files.test behavior | — |
| `tests/library.test.mjs` | Verifies library.test behavior | `setup L8` |
| `tests/managed-skills.test.mjs` | Verifies managed skills.test behavior | — |
| `tests/media-exports.test.mjs` | Verifies media exports.test behavior | — |
| `tests/mobile-pairing.test.mjs` | Verifies mobile pairing.test behavior | — |
| `tests/neural-speech-electron.mjs` | Verifies neural speech electron behavior | — |
| `tests/opencode-stream.test.mjs` | Verifies opencode stream.test behavior | — |
| `tests/opencode-workspace.test.mjs` | Verifies opencode workspace.test behavior | — |
| `tests/page-capture.test.mjs` | Verifies page capture.test behavior | — |
| `tests/phone-file-browser.test.mjs` | Verifies phone file browser.test behavior | — |
| `tests/pi-engine.test.mjs` | Verifies pi engine.test behavior | — |
| `tests/pi-subagents.test.mjs` | Verifies pi subagents.test behavior | — |
| `tests/pollinations-images.test.mjs` | Verifies pollinations images.test behavior | — |
| `tests/profile-backup.test.mjs` | Verifies profile backup.test behavior | — |
| `tests/project-archive-appearance.test.mjs` | Verifies project archive appearance.test behavior | — |
| `tests/project-memory.test.mjs` | Verifies project memory.test behavior | `fixture L5` |
| `tests/project-sources.test.mjs` | Verifies project sources.test behavior | — |
| `tests/provider-discovery.test.mjs` | Verifies provider discovery.test behavior | — |
| `tests/provider-save.test.mjs` | Verifies provider save.test behavior | — |
| `tests/research-search.test.mjs` | Verifies research search.test behavior | `temp L9` |
| `tests/research-templates.test.mjs` | Verifies research templates.test behavior | — |
| `tests/self-edit-draft.test.mjs` | Verifies self edit draft.test behavior | — |
| `tests/self-edit-source.test.mjs` | Verifies self edit source.test behavior | — |
| `tests/self-edit-ui.mjs` | Verifies self edit ui behavior | — |
| `tests/session-time.test.mjs` | Verifies session time.test behavior | — |
| `tests/sidebar-state.test.mjs` | Verifies sidebar state.test behavior | — |
| `tests/skill-command.test.mjs` | Verifies skill command.test behavior | — |
| `tests/smoke.test.mjs` | Verifies smoke.test behavior | — |
| `tests/solo-dev.test.mjs` | Verifies solo dev.test behavior | `setup L11` |
| `tests/standalone-stream.test.mjs` | Verifies standalone stream.test behavior | `response L5` |
| `tests/themes.test.mjs` | Verifies themes.test behavior | — |
| `tests/ui-android-navigation.mjs` | Verifies UI behavior for android navigation behavior | — |
| `tests/ui-android-provider-send.mjs` | Verifies UI behavior for android provider send behavior | — |
| `tests/ui-appearance-composer.mjs` | Verifies UI behavior for appearance composer behavior | — |
| `tests/ui-artifact-runtime.mjs` | Verifies UI behavior for artifact runtime behavior | `value L24` |
| `tests/ui-chat-follow.mjs` | Verifies UI behavior for chat follow behavior | — |
| `tests/ui-chat-navigation.mjs` | Verifies UI behavior for chat navigation behavior | — |
| `tests/ui-chat-preview.mjs` | Verifies UI behavior for chat preview behavior | `fakeAgent L15` |
| `tests/ui-connectors.mjs` | Verifies UI behavior for connectors behavior | — |
| `tests/ui-council.mjs` | Verifies UI behavior for council behavior | — |
| `tests/ui-custom-tabs.mjs` | Verifies UI behavior for custom tabs behavior | `request L12` |
| `tests/ui-deep-research.mjs` | Verifies UI behavior for deep research behavior | — |
| `tests/ui-device-viewports.mjs` | Verifies UI behavior for device viewports behavior | — |
| `tests/ui-file-management.mjs` | Verifies UI behavior for file management behavior | `request L12` |
| `tests/ui-github-standalone.mjs` | Verifies UI behavior for github standalone behavior | — |
| `tests/ui-library-browsing.mjs` | Verifies UI behavior for library browsing behavior | — |
| `tests/ui-library.mjs` | Verifies UI behavior for library behavior | — |
| `tests/ui-mobile-navigation.mjs` | Verifies UI behavior for mobile navigation behavior | — |
| `tests/ui-mobile-pairing.mjs` | Verifies UI behavior for mobile pairing behavior | — |
| `tests/ui-opencode-go-standalone.mjs` | Verifies UI behavior for opencode go standalone behavior | — |
| `tests/ui-opencode-go.mjs` | Verifies UI behavior for opencode go behavior | — |
| `tests/ui-pi-desktop.mjs` | Verifies UI behavior for pi desktop behavior | — |
| `tests/ui-pi-standalone.mjs` | Verifies UI behavior for pi standalone behavior | — |
| `tests/ui-pollinations-images.mjs` | Verifies UI behavior for pollinations images behavior | — |
| `tests/ui-profile-backup.mjs` | Verifies UI behavior for profile backup behavior | — |
| `tests/ui-project-organization.mjs` | Verifies UI behavior for project organization behavior | — |
| `tests/ui-project-picker.mjs` | Verifies UI behavior for project picker behavior | — |
| `tests/ui-project-pins-automations.mjs` | Verifies UI behavior for project pins automations behavior | — |
| `tests/ui-provider-bulk.mjs` | Verifies UI behavior for provider bulk behavior | — |
| `tests/ui-sidebar.mjs` | Verifies UI behavior for sidebar behavior | — |
| `tests/ui-smoke.mjs` | Verifies UI behavior for smoke behavior | `tinyPdf L14` |
| `tests/ui-solo-dev.mjs` | Verifies UI behavior for solo dev behavior | — |
| `tests/ui-standalone-files.mjs` | Verifies UI behavior for standalone files behavior | — |
| `tests/ui-themes-launcher.mjs` | Verifies UI behavior for themes launcher behavior | — |
| `tests/ui-user-copy.mjs` | Verifies UI behavior for user copy behavior | — |
| `tests/ui-work-auth-library.mjs` | Verifies UI behavior for work auth library behavior | — |
| `tests/ui-zai-favorites.mjs` | Verifies UI behavior for zai favorites behavior | — |
| `tests/unified.test.mjs` | Verifies unified.test behavior | `tinyPdf L19` |
| `tests/work-auth-client.test.mjs` | Verifies work auth client.test behavior | — |
| `tests/work-auth.test.mjs` | Verifies work auth.test behavior | — |
| `tests/work-server-fixture.mjs` | Verifies work server fixture behavior | `startServer L5` |
| `vite.config.js` | Defines vite.config project configuration or guidance | — |
| `vite.standalone.config.js` | Defines vite.standalone.config project configuration or guidance | — |

<!-- GENERATED:files:end -->

## 4. Setup, environment and local development

### Prerequisites

Use Node.js 24 or newer and npm. Install Git for repository operations. Desktop native modules require the platform toolchain when prebuilt binaries are unavailable. Android builds require JDK 17, Android SDK platform 35 and build tools 35.0.0. The Android minimum SDK is 26. Install and authenticate optional agent CLIs separately.

### Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies and run the native dependency installation step |
| `npm run dev` | Start the local API and Vite development interface |
| `npm run build` | Build host and standalone web assets |
| `npm run build:logged -- build` | Run the build and save output under `.build-cache/logs/` |
| `npm start` | Serve the production workspace through Node |
| `npm run desktop` | Launch the Electron shell |
| `npm test` | Run Node tests matching `tests/*.test.mjs` |
| `npm run build:windows` | Build the Windows NSIS installer on Windows |
| `npm run build:standalone` | Build the standalone web client |
| `npm run build:android` | Build the standalone assets and Android debug APK using the Windows wrapper |
| `./gradlew assembleDebug` | Build Android from the `android/` directory on Linux or macOS after building standalone assets |
| `npm run package` | Build web assets and package for the current platform |
| `node documentation-site/inventory.mjs` | Refresh generated source inventories in this file |
| `node documentation-site/build.mjs` | Generate static documentation in `documentation-site/dist/` |
| `node documentation-site/check.mjs` | Check generated documentation consistency and links |

The development interface normally uses `http://127.0.0.1:5173`. The production server defaults to `http://127.0.0.1:4317`. Avoid running competing desktop and development servers on the same port. After rebuilding, launch the desktop shell and configure a provider in Settings.

### Environment matrix

Environment variables are read by the host process unless indicated. Secrets must be supplied through a secure secret store. An unset optional variable uses the behavior below.

| Variable | Default | Required | Impact if omitted |
| --- | --- | --- | --- |
| `WORKBENCH_DATA` | `~/.workbench` | No | Uses the home directory |
| `WORKBENCH_HOST` | `127.0.0.1` | No | Binds to loopback |
| `WORKBENCH_PORT` | `4317` | No | Uses the default HTTP port |
| `WORKBENCH_TOKEN` | Unset | Conditional | Remote access requires an authorized mechanism; keep the server private |
| `WORKBENCH_VAULT_KEY` | Unset | Conditional | Headless encrypted credential storage needs a base64-encoded 32-byte key |
| `WORKBENCH_OAUTH_BASE` | `http://127.0.0.1:4318` | No | Uses the local OAuth callback listener |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Unset | Conditional | Configure Google credentials in the UI or environment for Google connectors |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Unset | Conditional | Configure OneDrive credentials as required by the client type |
| `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` | Unset | Conditional | Canva connection requires configured integration credentials |
| `WORKBENCH_API_URL` | `http://127.0.0.1:4317` | No | MCP bridge uses the default host |
| `WORKBENCH_SELF_SOURCE` | Saved source path or checkout root | No | Self-edit chooses its configured source |
| `WORKBENCH_SAFE_MODE` | Unset | No | Set to `1` to use bundled UI and disable activation |
| `GOODSTUFF_BROWSER_URL`, `GOODSTUFF_BROWSER_TOKEN` | Unset | Internal | Browser command bridge requires a scoped grant |
| `GOODSTUFF_BROWSER_PLAN` | Unset | Internal | Set to `1` for restricted browser operations |
| `GOODSTUFF_TABS_URL`, `GOODSTUFF_TABS_TOKEN` | Unset | Internal | Tab command bridge requires a scoped grant |
| `GEMINI_CLI_SYSTEM_SETTINGS_PATH` | Platform default | No | Browser integration uses its platform settings location |
| `OPENCODE_CONFIG_CONTENT` | Unset | No | OpenCode uses its normal configuration unless overridden |
| `SHELL` | `/bin/bash` on non-Windows terminal fallback | No | Terminal falls back to Bash |
| `PATH`, `HOME`, `USERPROFILE`, `SystemRoot`, `TEMP`, `TMP` | Operating system | Platform dependent | Executable discovery, home paths and subprocess temporary files may fail |

The packaged desktop shell forces the host to loopback and sets `WORKBENCH_API_URL`. Other platform variables used for executable lookup include `ProgramData`, `LOCALAPPDATA` and `ProgramFiles`. Build tooling and external CLIs may consume additional variables outside this application's contract.

### OAuth and mobile

Configure connector credentials in Workspace tools → Connections. Google connectors share client configuration and request consent separately. Register the exact callback shown by the UI. The default callback is `http://127.0.0.1:4318/api/oauth/callback/<id>` for `gmail`, `gdrive`, `gcalendar`, `onedrive` and `canva`. GitHub connector access uses a fine-grained personal access token. See `CONNECTORS.md` for permissions.

For paired mobile access, use Pair a phone on the desktop and scan the short-lived QR code in Android. The desktop integration attempts private Tailscale Serve on HTTPS port 8443. Keep the host running and revoke lost devices. Standalone Android requires encrypted connection storage with a passphrase to retain credentials.

## 5. Features, API and schemas

### Feature reference

| Feature | Behavior and boundary |
| --- | --- |
| Projects and sessions | Register or create folders, organize sessions, archive and restore projects. Archived projects are excluded from active client state. |
| Agent execution | Pi uses configured model providers. External adapters discover Codex, Claude, Gemini, OpenCode and Hermes. Hermes is terminal-only. Plan permissions depend on the adapter. |
| Composer | Select agents and models, attach context, invoke skills and switch between Plan and Build. File context is bounded and secret files are filtered from suggestions. |
| Editor and review | Monaco edits project files. Revision hashes protect saves from stale edits. Git diffs, references and inbox review support inspection. |
| Terminal and browser | PTY shells run on the host. Electron uses isolated browser views; web mode relies on iframe embedding rules. Closing a terminal terminates its process. |
| Council | Multiple configured models contribute to a discussion. Provider failures can leave incomplete results. |
| Deep Research | Research templates, bounded search, background roles, citations and resumable runs. Live behavior depends on search and provider availability. |
| Library | Save reports, templates, prompts, council results, designs and extras. Files and content are validated and stored locally. |
| Custom agents and tabs | Editable agent instructions and project-scoped tabs. Whiteboards and task lists use revision-checked updates. |
| Triggers and schedules | Cron, filesystem, webhook and Gmail triggers enqueue headless jobs. The host must remain running and awake. |
| Solo Dev | Optional local company, client, repository and invoice management. Issued invoices are immutable and can be marked paid or void. PDF export is local. |
| Backups and self-edit | Profile backup and restore use a staged restart. Self-edit builds a source copy, reviews a candidate and supports rollback. |
| Standalone | Direct model chat with device-local history and optional encrypted credentials. Host-only tools require a paired desktop. |

### HTTP reference

The following generated reference extracts literal API paths from the server dispatcher. Each entry identifies its handler lines. Fields and status codes are extracted from directly visible handler code and may be shared across methods. Nested service validation, binary responses, prefix routes and dynamically read fields require inspection of the handler and service implementation. All routes are local to the host. Authentication and special ingress checks are enforced in `server/index.mjs`.

<!-- GENERATED:routes:start -->

| Path literal | Methods | Directly read fields | JSON status codes | Dispatcher lines |
| --- | --- | --- | --- | --- |
| `/api/agent-browser` | See handler | See handler | See handler | 437, 611 |
| `/api/agent-subagents` | See handler | See handler | See handler | 442, 597 |
| `/api/agent-tabs` | See handler | See handler | See handler | 441, 604 |
| `/api/agents/refresh` | POST | See handler | 200 | 1059 |
| `/api/artifact-assets/` | See handler | See handler | See handler | 596 |
| `/api/artifact-preview` | POST | See handler | 200 | 755 |
| `/api/artifact-preview/close` | POST | `body.token` | 200 | 756 |
| `/api/artifacts` | GET | `query.project` | 200 | 1005 |
| `/api/artifacts/open` | POST | `body.projectId`, `body.path`, `body.action`, `body.sessionId`, `body.fileId` | 200, 403 | 1006 |
| `/api/browser` | POST | `body.action`, `body.id`, `body.url`, `body.selector`, `body.value` | 200 | 952 |
| `/api/composer/context` | GET | `query.project`, `query.automation`, `query.q` | 200 | 1043 |
| `/api/composer/models` | GET | `query.agent` | 200 | 1048 |
| `/api/connections` | GET | See handler | 200 | 960 |
| `/api/connections/browse` | POST | `body.id`, `body.query`, `body.cursor` | 200 | 971 |
| `/api/connections/cancel` | POST | `body.id`, `body.attemptId` | 200 | 968 |
| `/api/connections/configure` | POST | `body.id` | 200 | 961 |
| `/api/connections/connect` | POST | `body.id` | 200 | 963 |
| `/api/connections/disconnect` | POST | `body.id` | 200 | 969 |
| `/api/connections/item` | POST | `body.id`, `body.itemId`, `body.cursor` | 200 | 972 |
| `/api/connections/read` | POST | `body.id` | 200 | 970 |
| `/api/connections/token` | POST | `body.id`, `body.token` | 200 | 962 |
| `/api/council` | GET, POST, DELETE | `query.project`, `body.id` | 200, 201 | 846, 848, 850 |
| `/api/council/discussion` | GET | `query.id` | 200 | 847 |
| `/api/council/models` | GET | See handler | 200 | 845 |
| `/api/council/stop` | POST | `body.id` | 200 | 849 |
| `/api/custom-agents` | GET, POST, PUT, DELETE | `body.id` | 200, 201 | 771, 772, 773, 774 |
| `/api/custom-agents/draft` | POST | `body.request`, `body.model` | 200 | 775 |
| `/api/custom-tabs` | POST, GET, PATCH, DELETE | `body.projectId`, `query.project`, `body.id`, `body.revision` | 200, 201 | 890, 895, 896, 897 |
| `/api/diff` | GET | `query.project` | 200 | 1209 |
| `/api/diff/file` | GET | `query.project`, `query.path` | 200 | 1217 |
| `/api/diff/hunks` | GET | `query.project`, `query.path` | 200 | 1029 |
| `/api/email/recent` | GET | `query.q` | 200 | 973 |
| `/api/email/thread` | GET | `query.id` | 200 | 974 |
| `/api/file-browser/open` | POST | See handler | 200 | 754 |
| `/api/files` | GET, PUT | `body.directory`, `body.name`, `query.project`, `query.path`, `body.project`, `body.path`, `body.baseHash`, `body.content`, `body.editorId` | 200 | 1179, 1194 |
| `/api/files/manage` | POST | See handler | 200 | 1178 |
| `/api/files/reveal` | POST | `body.projectId`, `body.path`, `body.action`, `body.sessionId`, `body.fileId` | 200, 403 | 1006, 1010 |
| `/api/git/branch` | GET | `query.project` | 200 | 1202 |
| `/api/github/items` | GET | `query.project`, `query.repo` | 200 | 1080 |
| `/api/github/push` | POST | `body.projectId`, `body.repository` | 200 | 1068 |
| `/api/github/repositories` | POST | `body.projectId`, `body.repository`, `body.action` | 200 | 1060 |
| `/api/hooks/` | POST | See handler | See handler | 645 |
| `/api/image` | GET | `query.path`, `query.project` | See handler | 994 |
| `/api/image-generation` | POST | See handler | 202 | 1148 |
| `/api/inbox/action` | POST | `body.action`, `body.projectId`, `body.ids`, `body.id`, `body.note` | 200 | 1003 |
| `/api/inbox/scan` | POST | `body.projectId` | 200 | 1004 |
| `/api/jobs/action` | POST | `body.id`, `body.action` | 200 | 977 |
| `/api/layout` | POST | `body.tabs`, `body.settings` | 200 | 1234 |
| `/api/library` | GET, POST, PUT, DELETE | `query.kind`, `body.id` | 200, 201 | 719, 793, 794, 798, 802 |
| `/api/library/export` | GET | `query.id` | See handler | 814 |
| `/api/library/file` | GET | `query.id` | See handler | 806 |
| `/api/library/import` | POST | `body.kind`, `body.id` | 201 | 805 |
| `/api/library/item` | GET | `query.id` | 200 | 803 |
| `/api/library/sources` | GET | `query.kind` | 200 | 804 |
| `/api/login` | POST | See handler | See handler | 621 |
| `/api/mobile/devices` | GET | See handler | 200, 403 | 851 |
| `/api/mobile/pair/claim` | POST | See handler | See handler | 636 |
| `/api/mobile/pair/start` | POST | See handler | See handler | 632 |
| `/api/mobile/revoke` | POST | `body.id` | 200, 403 | 855 |
| `/api/oauth/callback/` | GET | See handler | 403 | 650, 653 |
| `/api/pair/discard` | POST | See handler | 200 | 980 |
| `/api/pair/draft` | GET | `query.project`, `query.path`, `query.editor` | 200 | 978 |
| `/api/pair/edit` | POST | See handler | 200 | 979 |
| `/api/pdf/` | GET | `query.project`, `query.path`, `query.page`, `query.reference` | 200 | 981 |
| `/api/pdf/page` | See handler | See handler | See handler | 991 |
| `/api/pdf/raw` | See handler | See handler | See handler | 992 |
| `/api/pdf/text` | See handler | `query.reference` | 200 | 983, 986 |
| `/api/profile-backup/` | See handler | See handler | 200, 403, 404 | 676 |
| `/api/profile-backup/commit` | POST | See handler | 200, 404 | 704 |
| `/api/profile-backup/download/` | GET | See handler | 200, 404 | 681 |
| `/api/profile-backup/export` | POST | See handler | 200, 404 | 699 |
| `/api/profile-backup/preview` | POST | See handler | 200, 404 | 689 |
| `/api/profile-backup/recover` | POST | See handler | 200, 404 | 710 |
| `/api/profile-backup/status` | GET | See handler | 200, 404 | 680 |
| `/api/project-preview` | GET, POST | `body.action`, `body.projectId`, `body.path`, `query.project` | 200, 403 | 873 |
| `/api/projects` | PATCH, DELETE, POST | `body.id`, `body.name`, `body.appearance`, `body.githubRepository`, `body.description`, `body.source`, `body.path` | 200, 201 | 1101, 1111, 1133 |
| `/api/projects/archive` | POST | `body.id`, `body.action` | 200 | 1091 |
| `/api/projects/context` | POST | `body.action`, `body.projectId`, `body.rules`, `body.base`, `body.path`, `body.files`, `body.fileId` | 200, 201 | 914 |
| `/api/projects/context/file` | GET | `query.project`, `query.file` | See handler | 921 |
| `/api/projects/folders` | GET | `query.path` | 200, 403 | 861 |
| `/api/projects/logo` | GET | `query.id` | See handler | 903 |
| `/api/projects/memory` | POST | `body.projectId`, `body.action` | 200 | 911 |
| `/api/projects/overview` | GET | `query.project` | 200 | 898 |
| `/api/projects/pin` | POST | `body.id`, `body.pinned` | 200 | 1086 |
| `/api/projects/repository` | PATCH | `body.id`, `body.repository`, `body.updateOrigin` | 200 | 865 |
| `/api/providers` | See handler | `body.id` | 200, 201 | 1053 |
| `/api/providers/discover` | POST | See handler | 200 | 1052 |
| `/api/references` | POST, GET | `query.project`, `query.id` | 200, 201 | 1001, 1002 |
| `/api/research` | GET, POST | `query.project`, `query.scope` | 200, 201 | 827, 831 |
| `/api/research/config` | GET, POST | `body.provider`, `body.apiKey` | 200, 403 | 820, 821 |
| `/api/research/export` | GET | `query.id` | See handler | 832 |
| `/api/research/resume` | POST | `body.id`, `query.id` | 200 | 838, 843 |
| `/api/research/run` | GET, DELETE | `body.id`, `query.id` | 200 | 838, 840, 841 |
| `/api/research/stop` | POST | `body.id`, `query.id` | 200 | 838, 842 |
| `/api/research/templates` | GET, POST | See handler | 200, 201 | 825, 826 |
| `/api/schedules` | POST | `body.projectId`, `body.prompt`, `body.name`, `body.agent`, `body.frequency`, `body.nextRun` | 201 | 1223 |
| `/api/schedules/action` | POST | `body.id`, `body.action` | 200 | 1227 |
| `/api/search` | GET | `body.id`, `query.q`, `query.project` | 200 | 1030 |
| `/api/self/apply` | POST | `body.id` | 200 | 949 |
| `/api/self/build` | POST | See handler | 200 | 948 |
| `/api/self/diff` | GET | `query.id`, `query.path` | 200 | 945 |
| `/api/self/enable` | POST | See handler | 201 | 946 |
| `/api/self/reject` | POST | `body.id` | 200 | 950 |
| `/api/self/rollback` | POST | `body.bundled` | 200 | 951 |
| `/api/self/source` | POST | `body.path` | 200 | 947 |
| `/api/self/status` | GET | See handler | 200 | 944 |
| `/api/session/action` | POST | `body.id`, `body.action`, `body.permissionId`, `body.decision`, `body.prompt`, `body.mode`, `body.model`, `body.effort`, `body.libraryIds`, `body.attachments`, `body.referenceIds`, `body.uploads` | 200 | 1150 |
| `/api/session/file` | GET | `query.session`, `query.file` | 200 | 1167 |
| `/api/sessions` | POST | See handler | 201 | 1149 |
| `/api/settings/reference-files` | GET, POST | `body.limitMB` | 200 | 882, 883 |
| `/api/skills` | See handler | See handler | 200, 201 | 927 |
| `/api/skills/proposal` | POST | `body.sessionId`, `body.proposalId`, `body.action` | 200 | 933 |
| `/api/solo-dev` | GET, POST | `body.action`, `body.logoData`, `body.revision`, `body.logoId`, `body.projectId`, `query.id` | 200, 400, 403, 404, 409 | 720, 725, 741 |
| `/api/solo-dev/invoice.pdf` | GET | `body.action`, `body.logoData`, `body.revision`, `body.logoId`, `body.projectId`, `query.id` | 200, 400, 403, 404, 409 | 732 |
| `/api/solo-dev/logo` | GET | `body.action`, `body.logoData`, `body.revision`, `body.logoId`, `body.projectId`, `query.id` | 200, 400, 403, 404, 409 | 726 |
| `/api/solo-dev/status` | GET | `body.action`, `body.logoData`, `body.revision`, `body.logoId`, `body.projectId`, `query.id` | 200, 400, 403, 404, 409 | 724 |
| `/api/state` | GET | See handler | 200 | 881 |
| `/api/styled-export` | GET | `query.kind`, `query.id`, `query.format` | See handler | 757 |
| `/api/triggers` | POST | `body.projectId` | 201 | 975 |
| `/api/triggers/action` | POST | `body.id`, `body.action` | 200 | 976 |
| `/api/work-auth/logout` | POST | See handler | See handler | 592 |
| `/api/work-auth/session` | POST | See handler | See handler | 586 |

<!-- GENERATED:routes:end -->

### SDK and bridge contracts

Application modules are internal JavaScript APIs. Factory functions such as `createLibrary({data})`, `createSoloDev(data)` and `createMobilePairing(data)` return service methods used by the dispatcher. Their exported symbols and source paths appear in the file index. These interfaces do not have a separately versioned public SDK.

The MCP bridge in `server/mcp.mjs` connects to the runtime using `WORKBENCH_API_URL` and optionally `WORKBENCH_TOKEN`. It exposes connected-service reads and browser operations. Agent tab and browser commands use scoped grants. Tool availability depends on the runtime and active turn.

### Integration boundaries

| Integration | Transport and ownership | Failure handling |
| --- | --- | --- |
| Pi and model providers | Host or standalone client invokes configured model APIs | Surface provider errors and retain available output. Check endpoint, key and model ID. |
| Codex, Claude, Gemini, OpenCode | Host starts installed CLI adapters; some use RPC or a local server | Inspect run status and logs. CLI capabilities depend on the installed version. |
| Hermes | Interactive terminal workflow | Install and authenticate the CLI separately. |
| Git and GitHub | Local Git subprocesses, GitHub API or CLI, and a read-oriented token connector | Check repository access, remote configuration and Git credentials. |
| Gmail, Google Drive, Google Calendar | Google OAuth and service APIs | Reconnect after authorization expires. Configure client credentials and consent. |
| OneDrive | Microsoft identity and Graph | Check delegated permissions and the registered redirect URI. |
| Canva | Canva Connect authorization and API | A production integration needs appropriate confidential-client infrastructure. |
| Tailscale | Desktop invokes the installed CLI to configure private Serve | Check tailnet connectivity and HTTPS permissions. |
| Search and image generation | Research search adapters and Pollinations image service | Rate limits, network failures and unavailable results can interrupt work. |
| PDF and speech | Host utilities and desktop speech workers | Missing utilities or voice models can disable individual features. |

### HTTP and WebSocket conventions

The HTTP dispatcher accepts JSON bodies for most mutations and uses query parameters for many reads. Binary endpoints return their declared content type. The usual JSON error shape contains an `error` string. Request size limits vary by route. The default body reader limits input to 4,000,000 characters.

Local loopback access is trusted by the runtime. Remote binding requires a `WORKBENCH_TOKEN` of at least 32 characters. Browser login exchanges the token for an HTTP-only session cookie. Paired devices use a separate device cookie. Webhook ingress checks a trigger-specific secret. OAuth callbacks use the connector authorization flow. Deploy any remote access behind a private HTTPS boundary.

The WebSocket upgrade path is `/ws`. Messages have a `type` and usually a `payload`. The server broadcasts workspace state and incremental events. Clients can send terminal control messages on the same connection.

| Event | Direction | Meaning |
| --- | --- | --- |
| `state` | Host → client | Visible workspace snapshot |
| `agent.output` | Host → client | Session message update |
| `activity`, `runLog` | Host → client | Bounded activity or run log entry |
| `connections` | Host → client | Connector status changes |
| `browser.agent` | Host → client | Agent browser tab update |
| `reference.created`, `review.updated` | Host → client | Reference or review change |
| `pair.edit`, `file.changed` | Host → client | Editor or filesystem change |
| `trigger.fired`, `research.updated` | Host → client | Background work update |
| `solo-dev.changed`, `self.applied` | Host → client | Solo Dev update or frontend activation |
| `terminal.data`, `terminal.exit`, `terminal.replay` | Host → client | Terminal output and lifecycle |
| `terminal.open`, `terminal.input`, `terminal.resize`, `terminal.close` | Client → host | PTY control |
| `error` | Host → client | WebSocket message handling failure |

### Selected request and state contracts

| Operation | Input and output |
| --- | --- |
| `POST /api/projects` | Requires `name`. Optional `path`, `description`, `source`, `githubRepository`, `appearance`. Returns the created project with status 201. A GitHub source clones the repository. |
| `POST /api/sessions` | Requires `prompt`. Accepts `projectId`, `agent`, `model`, `effort`, `mode`, `title`, `referenceIds`, `attachments`, `uploads`, `libraryIds`, `customAgentId`. Returns the created session with status 201. |
| `POST /api/session/action` | Uses `id` and `action`. Send accepts `prompt`, optional mode and model choices, and attachment references. Stop and delete have separate lifecycle checks. Permission responses use `permissionId` and `decision`. |
| `GET /api/files` | Query `project` and optional relative `path`. Returns directory entries or file information. Access is constrained to the project. |
| `POST /api/connections/browse` | Body contains connector `id`, `query` and `cursor`. Returns provider-specific browse results. |
| `PATCH /api/custom-tabs` | Body contains `projectId`, `id`, `revision` and `payload`. Payload can contain `name`, `state` or `operations`. A stale revision is rejected. |
| `POST /api/triggers` | Requires a project, name, installed skill, headless agent and trigger type. Cron config uses `expression`, file config uses `path` and `pattern`, email config uses `from`, `subject` or `query`. Webhook creation returns the secret once. |

Project records include `id`, `name`, `path`, `description`, `created`, repository metadata and optional appearance. Session records include `id`, `projectId`, `agent`, `model`, `effort`, `mode`, `title`, `status`, timestamps and messages. User messages include `role`, `text`, `referenceIds` and `at`. A session can have no project.

Custom tabs have `id`, `projectId`, `name`, `type`, `icon`, `revision`, `state` and `updated`. A to-do state contains `items` with `id`, `text`, `priority` and `status`. A whiteboard state contains `nodes` and `edges`. Edges reference existing node IDs. See `server/custom-tab-schema.mjs` for bounds and allowed values.

### Representative persisted schemas

| Entity | Fields and invariants |
| --- | --- |
| Reference | `id`, `projectId`, `kind`, `title`, `locator`, `text`, `created`, `hash`. Client state omits text until requested. |
| Edit | `id`, `projectId`, `path`, `editorId`, `version`, `baseHash`, `contentHash`, `saved`, `updated`. |
| Trigger | `id`, `name`, `projectId`, `type`, `config`, `enabled`, `lastRun`, `lastError`, `cursor`. Webhook secrets are hashed. |
| Solo Dev | `version`, `revision`, `enabled`, `company`, `clients`, `repos`, `invoices`, `nextNumber`. Mutations require the current revision. |
| Library item | `id`, `kind`, `title`, `description`, `tags`, `created`, `updated`, `source`, `file`, `content`. |
| Paired device | Public fields `id`, `name`, `created`, `lastSeen`. The persisted secret hash is excluded from listing. |

### Example requests

These read-only examples assume the default loopback server is running on the same computer.

```bash
curl http://127.0.0.1:4317/api/state
```

```javascript
const response = await fetch('http://127.0.0.1:4317/api/state');
if (!response.ok) throw new Error('Request failed');
const state = await response.json();
```

Browser cross-origin restrictions may prevent the JavaScript example from a different origin. Run it in a trusted local Node environment or the same-origin application console.

## 6. Operational runbook

### Build and release

1. Install locked dependencies with `npm ci` on the target build environment.
2. Run `npm test` and `npm run build`. Investigate failures before packaging.
3. Use `npm run build:windows` for Windows or `npm run build:android` on Windows for the debug APK. Android store releases require separate signing configuration.
4. Linux AppImage packaging is configured in `package.json`. Build and test on Linux or an appropriate Linux CI environment using `npm run package`. Native dependencies need the target platform ABI.
5. Validate installation, startup, storage, provider access and pairing on the target devices before distribution. Signing and update distribution require separate release infrastructure.

### Monitoring and recovery

Desktop diagnostics write bounded JSONL logs under the Electron user-data directory in `diagnostics/`. Events include heartbeat delays, resource samples and slow workspace saves or broadcasts. Logs rotate at approximately 2 MB. They are local and are not a centralized monitoring service.

If startup fails, check available disk space, port conflicts and the workspace JSON. If a provider fails, verify credentials, endpoint, model ID and network access. If pairing fails, check the host, private HTTPS route, Tailscale status and QR expiration. A host restart interrupts active runs.

### Backup and rollback

Use the profile backup interface or stop Workbench and copy the entire data directory to a protected location. Preserve encryption keys separately. Verify a backup before restoring. Profile restore is staged and requires restart. Project source folders live outside the data directory and require separate backups.

For a self-edit candidate, reject it before activation or use the self-edit rollback action after activation. Safe mode can load the bundled interface. For a packaged release, retain the previous installer and a compatible data backup before upgrading. Avoid overwriting a newer data store with an older application without checking compatibility.

### Common HTTP errors

| Status | Meaning in this application | Response |
| --- | --- | --- |
| 400 | Invalid request or validation failure | Correct the input and inspect the error message |
| 403 | Access denied or feature disabled | Check authorization, pairing or the feature toggle |
| 404 | Resource or route unavailable | Check the identifier and project scope |
| 405 | Method not allowed on certain bridge routes | Use the method advertised by the handler |
| 409 | Revision conflict or pending restore | Refresh or restart as indicated |
| 500 | Unexpected server failure | Inspect local diagnostics and server output |

Status mapping is handler-dependent. Some validation failures are returned through the general error handler. Do not assume every route uses the same error envelope.

## 7. Security, performance and limitations

### Trust boundaries

The host can read and modify projects and launch commands with the user's OS permissions. Restrict access to trusted devices. Remote access can grant terminal control. The desktop bridge validates senders and isolates browser content. Project containment and revision checks protect file operations, while external CLIs retain their own permission model.

Credentials use OS-backed encryption when available or a headless vault key. Linux must have a secure keyring backend for desktop credential persistence. Android standalone offers passphrase-protected storage. Never place credentials in source, prompts, logs or normal settings sync. OAuth connectors require provider-specific registrations and may need verification for distribution.

Webhook credentials are scoped and hashed. Treat fetched pages, email and repository contents as untrusted data. Agent permissions and third-party CLI behavior must be reviewed independently. The application does not provide a general security sandbox for arbitrary code.

### Performance

Workspace persistence uses atomic JSON replacement and state broadcasts. Large histories increase serialization and disk costs. Reference bodies are loaded on demand. Streaming rendering and previews are bounded or memoized where supported. Separate stores reduce some pressure on the shared workspace.

Background tasks compete for network, CPU and provider quotas. Agent processes may outlive individual UI views until explicitly stopped. Browser and model behavior depends on external services. Long-running live workloads and physical-device performance remain environment-dependent.

## 8. Testing and contributor guidelines

Run `npm test` for Node test files. UI scripts under `tests/ui-*.mjs` use browser automation and may require a built app or a running server. Read each script's prerequisites before executing it. Test desktop and standalone separately, including narrow viewports and keyboard navigation.

Add focused regression tests when changing persistence, authentication, project containment, provider adapters or state reconciliation. Use temporary data directories for tests. Mock external providers for deterministic checks and perform explicitly authorized live checks separately. Validate Android packaging and Linux behavior on their respective target environments.

Keep generated inventories in sync by running `node documentation-site/inventory.mjs`. Build and check the documentation with `node documentation-site/build.mjs` and `node documentation-site/check.mjs`. The site reads this Markdown as its source of truth.

### Documentation routing decision

The documentation site uses static multi-page routing, one page per numbered section. This provides direct links, useful HTML without JavaScript and simple hosting. A single-page site offers seamless transitions but loads more content up front and depends more heavily on client-side routing. The static output can be served from a directory with relative links.

The site bundles Mermaid 11.17.2 locally and renders diagrams with strict security settings, zoom, pan and source inspection. The MIT-licensed runtime and license are in `documentation-site/vendor/`. A simple flowchart fallback remains available if the runtime cannot load.
