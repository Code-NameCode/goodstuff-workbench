# Workbench unified workspace

## Shared state and events

The existing atomic workspace.json store and authenticated HTTP/WebSocket runtime remain authoritative. Backward-compatible fields are initialized when an older workspace is loaded:

- references: immutable `{id, projectId, kind, title, locator, text, created, hash}` records, scoped to a project. Kinds: file, diff, pdf, browser, email, artifact, event. Locators hold file path and line range, diff hunk, PDF page, browser tab/URL/selector, or Gmail thread ID. Snapshots are bounded; references deliberately preserve what was selected.
- inbox: `{id, projectId, kind, title, summary, referenceIds, runId, sessionId, path, status, created, updated, decision, key}`. Status: pending/approved/rejected. Review decisions do not silently undo disk changes or send external mail.
- edits: `{id, projectId, path, editorId, version, baseHash, contentHash, removed, added, startLine, endLine, saved, updated}`. Per-session `pairSeen` maps edit ID to delivered version. Unsaved changes are transmitted as explicit deltas; save uses optimistic concurrency.
- triggers: `{id, name, projectId, agent, skill, prompt, mode, type, config, enabled, created, lastRun, lastError, cursor}`. Cron UTC, local watcher, authenticated webhook, Gmail polling. Webhook secrets are stored only as hashes and returned once.
- jobs: separate headless records with run ID, trigger ID, event source, status, timestamps and bounded output. No visible chat session is created.

State broadcasts reuse the existing state event; typed events (file.changed, review.updated, trigger.fired) supplement it. Desktop browser selection originates in trusted main-process context-menu handling. Renderer publishes/selects references through a shared context, drag MIME and HTTP API. The same ID is passed to the agent, palette, and inbox.

## Implementation order
1. server/workspace.mjs, src/ReferenceContext.jsx, src/CommandPalette.jsx, existing editor / browser / composer / connections integration.
2. server/workspace.mjs (review queue and run aggregation), src/Inbox.jsx.
3. server/pair.mjs, src/ArtifactPanel.jsx, PDF preview, file/editor live reloading and dock pane pinning.
4. server/triggers.mjs, src/TriggerPanel.jsx, Gmail threads and incoming rule polling; reuse existing CLI runner, headless jobs separate from conversations.
5. src/workspace.css plus existing token overrides, responsive IDE-oriented layout; existing terminal, project, model, connection, and composer controls remain.

Security: authenticated local API and same-origin checks; project path containment; email read-only OAuth; external event content is data, not skill commands. Headless Plan is default; Build can be explicitly chosen for trusted inputs. Agent CLI permission semantics vary. Host must be running. PDF text selection uses Poppler (pdftotext/pdfinfo) on the host, with an inline native PDF viewer for visual preview; text extraction requires searchable PDFs. Native browser DOM selection is desktop-only because cross-origin web iframes prohibit access.

## Implemented API surface

All routes below are protected by the existing runtime authorization except the dedicated webhook ingress, which authenticates with the trigger-specific secret. JSON responses/errors follow the existing API conventions.

| Module | Endpoints |
| --- | --- |
| References/search | GET/POST /api/references, GET /api/search, GET /api/composer/context (now includes reference metadata), POST /api/sessions and /api/session/action accept referenceIds |
| Review | POST /api/inbox/action (approve/reject/reopen), POST /api/inbox/scan |
| Pair | POST /api/pair/edit, GET /api/pair/draft, POST /api/pair/discard, GET/PUT /api/files (revision hash on text files, optional baseHash precondition); editor records also include removedCount, addedCount, conflict and discarded |
| Artifacts | GET /api/artifacts, GET /api/pdf/text, GET /api/pdf/page, GET /api/pdf/raw, GET /api/image, GET /api/diff/hunks |
| Email | GET /api/email/recent, GET /api/email/thread |
| Triggers | POST /api/triggers, POST /api/triggers/action (run/toggle/delete/rotate), POST /api/jobs/action (stop), POST /api/hooks/:id (token-authenticated, optional Idempotency-Key) |

WebSocket events: state (existing full persisted workspace), reference.created {id, projectId}, review.updated {id, projectId}, pair.edit {id, projectId, path, version}, file.changed {projectId, path, hash?}, trigger.fired {triggerId, jobId, source}. Existing terminal, activity and connection event types remain unchanged. Electron's trusted preload bridge adds browser:reference, browser:reference-error, browser:capture and palette:open. Clean text editors poll revisions to detect file-system changes made outside Workbench; diff/PDF panes refresh independently.

## Files in this release
- New backend: server/workspace.mjs, server/pair.mjs, server/pdf.mjs, server/triggers.mjs.
- New UI: src/ReferenceContext.jsx, src/CommandPalette.jsx, src/Inbox.jsx, src/EmailPanel.jsx, src/ArtifactPanel.jsx, src/TriggerPanel.jsx, src/useLiveDocument.jsx, src/workspace.css.
- Modified existing: server/index.mjs, server/connections.mjs, server/mcp.mjs, desktop/main.cjs, desktop/preload.cjs, src/main.jsx, src/ComposerInput.jsx, src/Editor.jsx, public/sw.js, package.json, package-lock.json, README.md.
- Tests: tests/unified.test.mjs, tests/ui-smoke.mjs plus the unchanged existing test suite.

## Self-edit releases (0.3.0)

`server/self-edit.mjs` manages a frontend-only source copy and release snapshots. Workspace state gains `selfEdit: {projectId,status,active,previous,candidate,error,log,history}`. The candidate contains a UUID, base release ID, file hashes, changed paths/statuses, build date, session ID and linked Inbox review ID. The active release pointer is persisted using the existing atomic state write. Only one interactive self-edit run/build can occur at once. Automatic background triggers are prevented for the managed project.

- `POST /api/self/enable` creates an editable project from the bundled checkout; Git initialization is optional.
- `GET /api/self/status`, `GET /api/self/diff?id=&path=` expose availability and exact candidate source comparisons.
- `POST /api/self/build` copies the permitted source into an isolated release folder, builds using the installed trusted Vite configuration/dependencies with a bounded timeout and log, and records a ready candidate only on successful asset validation.
- `POST /api/self/apply`, `/reject`, `/rollback` enforce explicit candidate ID, idle state and source freshness. Activation broadcasts `self.applied`; production clients reload while retaining local preferences. The native Electron application menu can restore an interface independently of renderer code.
- `src/SelfEditPanel.jsx` provides candidate review, source comparison, logs and recovery. The command palette and Inbox route to it; the composer indicates when the managed project is selected.
- Active dist resolution uses the persisted release pointer (or bundled build in safe mode). Validation never writes to the active dist. External CLI permissions and frontend code remain trusted; compilation is not a security sandbox or full runtime test.

## Zinc design system (0.4.0)

`src/style.css` defines shared zinc tokens, flat navigation, centered session layout and responsive dock. `src/composer.css` defines the compact bottom command toolbar and container-query sizing. `src/workspace.css` consumes the tokens for cross-pane references, palette, Inbox, triggers, self-edit and preview surfaces; no gradient/glow theme remains. `src/main.jsx` preserves existing session, references and dock state while grouping agent/model selection and displaying the real branch returned by the authenticated, read-only `GET /api/git/branch?project=...` endpoint. Font files and the Workbench glyph are bundled locally.

# Custom workspace tabs

The right panel's Add New action creates a project-scoped custom tab. The renderer registry in `src/custom-tabs/registry.jsx` maps types to icons and editors. The server owns records in `workspace.json` under `customTabs` and broadcasts changes through the existing workspace WebSocket. Archived projects are excluded from client state.

Whiteboards store nodes and edges. Drag nodes to move them, drag the background to pan, and use the wheel or zoom controls to zoom. Select Connect and choose two nodes to link them. To-Do Lists store tasks with priority and status. Descriptions can be generated using the first enabled Pi provider model. Without a working provider, each line becomes a note or task.

The authenticated `/api/custom-tabs` route supports GET with a project query, POST to create, PATCH to update and DELETE to remove. Updates and deletions require the current revision. PATCH accepts a payload with a name, state or operations. Each operation has a collection and an action of `upsert` or `remove`. Upserts carry an item and removals carry an ID. Stale writes are rejected so callers can read the latest revision and retry.

Pi receives the five tab tools directly. External agents receive a turn-scoped MCP grant where supported and a scoped command for other runtimes. Plan turns can list and read only. The command accepts a tool name and a JSON argument object. Grants expire when the turn ends.

To add a type, register its default state and icon in `server/custom-tab-schema.mjs`, add validation there, and register its React editor in `src/custom-tabs/registry.jsx`. Editors receive the tab and an `operate` callback for item operations. Extend the tool schemas and generation instructions when adding a type.
