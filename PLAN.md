# Active follow-up — Prevent task corrections becoming project conventions

## Summary

Save lasting preferences only when the user explicitly requests memory or adds them manually, as the user selected. Repair existing automatic memories and ensure resumed agent sessions receive the corrected memory policy. Approved and implemented.

## Context

- The installed app contains the previous recall fix. Its broad memory extractor is also present.
- `server/index.mjs` calls `projectMemory.learn` before ordinary Build turns and adds `projectMemory.prompt` to their context. `server/council.mjs` also consumes project memory.
- `server/project-memory.mjs` treats sentences beginning with “actually” and other task language as permanent preferences. The Great project contains one learned entry, “actually change it to opencode darkmode”. The latest quoted session's saved provider input contains this exact entry under Project memory.
- `server/pi-engine.mjs` resumes full provider transcripts. CLI adapters also resume remote conversations. Removing a stored preference alone leaves old injected context in resumed conversations.
- Earlier generated website files contain the same design language. Those files remain project artifacts that an agent can read when relevant to a request.

## System impact

The host owns durable memory and decides which entries can enter prompts. Manual entries and explicit requests to remember become the authoritative memory set. Legacy automatically learned entries lacking explicit memory intent become inactive, visible records that can be restored manually. A persisted memory revision and per-session applied revision ensure resumed sessions receive a current authoritative memory snapshot after changes. This avoids duplicated memory policy across providers and Council. Existing transcripts and project files retain their original contents.

## Approach

Changing only the extraction rule would leave both legacy entries and resumed context active. Implement the policy in the shared memory module, with one host-generated revision notice for resumed sessions. Explain that superseded memory snapshots have expired and that old task-specific choices apply only within their original task unless the current user requests them. Use the same notice for Pi and CLI adapters. Do not reset conversations or replay entire transcripts as a side effect of this repair.

## Changes

- `server/project-memory.mjs` — require explicit lasting-memory intent, handle quoted or negated memory requests conservatively, and use the same eligibility rule for legacy learned entries. Preserve manual entries. Persist inactive legacy records and a memory revision through the existing save path, with rollback on failure. Apply the active-entry filter to all prompt consumers.
- `server/index.mjs` — attach the latest memory snapshot and supersession notice when the session revision is stale. Mark the revision applied only after successful completion. Interrupted or failed runs retry the notice. Existing records without a revision receive it once. Ordinary memory edits, removal, clearing and disabling must invalidate stale context too.
- `server/pi-engine.mjs` and shared host context — ensure resumed Pi and CLI turns receive the shared policy, including empty or disabled memory snapshots. Scope previous preferences to their originating task. Preserve provider continuation and tool state.
- `src/ProjectMemory.jsx` — describe explicit memory saving and display inactive legacy entries with their status and an explicit restore action through the existing edit operation. Keep clear/delete controls consistent with stored records.
- `tests/project-memory.test.mjs` and provider context fixtures — test one-off corrections, explicit remembering, manual edits, legacy migration, disabled memory, save failure and resumed-session revision delivery. Add a focused Pi fixture if existing coverage cannot inspect resumed input.
- `package.json`, `package-lock.json` and a new Windows release directory — build version 0.5.9 after verification, using the existing signing workflow. Verify the packaged memory and context code before delivering the installer.

## Verification

- Reproduce with a copy of the affected profile. Confirm its automatic darkmode entry is inactive and absent from a fresh ordinary prompt. Verify unrelated manual or explicitly requested preferences remain active.
- Continue an existing contaminated Pi conversation, restart the host and switch a supported provider. Inspect outbound context for the updated snapshot and supersession notice. Verify failure and retry preserve consistent revision state.
- Test “actually change it to opencode darkmode” as a task instruction, then open an unrelated task. It must not become project memory. Test an explicit request to remember a preference and confirm later use.
- Check Council, Plan and Build consumers, memory off/on, clear and restore, and project isolation. UI and backend must agree on active memory.
- Run focused memory and provider-stream suites and production builds. Verify the new installer version and archive contents. Use a controlled end-to-end provider run to confirm fresh and resumed tasks follow the requested design without introducing the old convention.
- Existing site styling remains a separate source when editing those files. Test a fresh artifact and a resumed task separately so file-derived styling can be distinguished from injected memory.

## Implementation results

- Legacy learned entries are filtered when read and shown as inactive in Project memory. Editing restores an entry as a manual preference. The saved profile retains its original records.
- Each ordinary project turn receives the current memory policy, including an empty snapshot when memory is disabled. This avoids tracking delivery revisions across providers.
- Focused memory and Codex stream tests passed. Production builds and Windows packaging passed. Packaged server files match the workspace.
- Windows installer is in `release/0.5.9/`. It uses the existing local signing certificate. Live provider behavior in a resumed conversation remains unverified.

## Design review

The changing subsystem is durable memory admission and delivery. Source of truth remains the host store, now with explicit intent and active status. New state consists of legacy inactivity and memory delivery revisions. Dependents are the memory UI, Council and provider adapters. Centralizing eligibility and snapshot generation avoids parallel policies. The bounded adjacent improvement is reliable removal or disabling of preferences in resumed conversations. The smallest coherent repair covers admission, existing data and delivery together.

---

# Workbench chat, notifications, startup, and connections

## Summary

Update Workbench’s chat, research, Inbox, Automations, and Connections. Use saved project conversations for recall and have the desktop host deliver native completion notifications even when the window is in the tray.

## Context

- Enhanced Research already has the new report layout under the stable `extended` mode ID. It starts with the report title. The legacy SVG says “EXTENDED Research.” The host snapshots a template into each run at creation, and Library imports the report as a snapshot.
- Desktop and paired clients share the Workbench host. Standalone Android has its own chat renderer, saved sessions, and provider runtime. Electron already keeps the host running when the window is closed to the tray.
- Research publishes Inbox cards through completion hooks. Interactive Pi and CLI turns converge on `runSession` for context and completion. The project-memory store currently contains preferences and corrections. Previous conversation text lives in saved sessions.
- Connections already opens the system browser for configured OAuth providers. Client credentials are supplied through configuration, and the host vault stores grants. The current UI has limited visibility into what happens after the browser opens.

## System impact

- Chat Markdown stays a presentation change. Saved and copied message text remains the original Markdown. Past-session recall derives request context from the transcript store, with the existing project memory toggle controlling retrieval on the host.
- Persisted terminal run state triggers completion delivery. Windows stores the login registration. Electron owns machine-local notification settings and opens the appropriate session or report when an alert is clicked. Inbox remains the host’s durable activity and approval record.
- Inbox dismissal adds a timestamp to eligible cards through one host operation. Card IDs, review decisions, and deduplication keys still resolve. The OAuth service owns short-lived sign-in attempts and durable grants. Connector cards reflect that state after navigation or reconnect.

## Approach and changes

1. **Render user messages as Markdown.** Update `src/main.jsx`, `src/DocumentPreview.jsx`, and chat styles to reuse the existing Marked and DOMPurify renderer with a user-bubble variant. Update `standalone/UserMessage.jsx` to reuse the standalone sanitized rendering path. Format headings, lists, tables, links, and fenced code in persisted and pending messages. Keep user-supplied HTML inert, block automatic remote image loads in user bubbles, and preserve raw copy, message timestamps, and attachments.
2. **Notify on completion.** In `server/index.mjs`, emit a small typed completion event after the final interactive model turn is persisted. In `server/deep-research.mjs`, publish report-ready completion after the terminal save, with distinct text for a report with insufficient evidence. Retain the existing Inbox cards for research and background workflows. In `desktop/main.cjs`, `desktop/preload.cjs`, and the Settings navigation in `src/main.jsx`, deliver one native toast per completed model turn or research attempt, including while the desktop is hidden. Add a master switch and separate switches for model replies and research, enabled by default. Use generic toast text with IDs for click routing. Failed, stopped, or interrupted work keeps its existing status and Inbox handling. Reconnect, startup, or renderer reload does not replay old toasts. Desktop is the native delivery surface for this release. Paired devices continue to receive host status and Inbox updates. [Electron notifications](https://www.electronjs.org/docs/latest/tutorial/notifications)
3. **Put the Enhanced Research header on the new layout.** In `server/research-templates.mjs` and `server/deep-research.mjs`, add the branded header to the current Enhanced Research starter, retain the `extended` ID, and promote the revision only when the active template matches a known built-in default. Preserve custom template precedence and existing run snapshots. Add an Enhanced Research banner derived from the existing branded design in `public/research-templates/`. Update `src/DeepResearchPanel.jsx`, `server/research-export.mjs`, and `server/styled-export.mjs` so the same header renders in report preview, Library, and portable exports, including offline bundles. Retain legacy asset paths and update `docs/deep-research.md`.
4. **Add Windows startup preferences.** Add **Launch at Windows sign-in** and **Start in tray** to desktop Settings. Use validated preload IPC and `app.getLoginItemSettings` and `app.setLoginItemSettings` in `desktop/main.cjs`. Register the packaged executable with a login-launch argument and start the window hidden for the tray option. Default to manual startup. Use the existing tray, host startup, and single-instance handling. A manual launch opens the window, including when a tray instance already runs. Reconcile changes made in Windows Settings and report failed writes in the app. [Electron app API](https://www.electronjs.org/docs/latest/api/app)
5. **Refresh Automations suggestions.** Update `src/automation-suggestions.mjs` and `src/DailyAutomationIdeas.jsx`. Add project progress digests, research follow-ups, documentation checks, and release preparation. Keep the daily rotation, reserve part of the list for the best relevant matches, and rotate the remaining slots across distinct categories. Use available projects and recent session titles. Prefill the existing schedule form and require the user to save it before anything is scheduled.
6. **Add Inbox Clear All.** Wire `src/Inbox.jsx` through the existing `/api/inbox/action` route in `server/index.mjs` to a batched mutation in `server/workspace.mjs`. Clear notifications and resolved history in the selected project or All projects scope, regardless of search text. Keep pending approvals visible. Use a soft dismissal marker, backed by the same authorization and project visibility rules as the Inbox. Update `server/inbox-types.mjs` and badge counts, clear stale selection, and broadcast once after a successful save. New activity appears normally.
7. **Make browser sign-in the primary OAuth action.** Update `src/ConnectionsPanel.jsx`, `desktop/preload.cjs`, `server/connections.mjs`, and the connection routes in `server/index.mjs`. Open the default browser with an acknowledged launch result. Track pending, connected, declined, expired, and failed attempts with retry and cancel. Reuse the encrypted vault, one-use state, PKCE, and the registered loopback or approved HTTPS callback. Bind each attempt to its provider and exact redirect. Prevent callback and refresh races from reviving disconnected accounts. Preserve existing setups and expose custom client configuration when credentials are required. One-click Gmail sign-in for distributed builds depends on provisioning an approved Google OAuth client and applicable verification. Paired clients direct the user to the desktop to complete local-loopback sign-in. [Google desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app), [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [Google Workspace data policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy)
8. **Add YouTube Music under Connections.** Extend `server/connections.mjs`, `server/connector-reads.mjs`, `src/ConnectionsPanel.jsx`, and `CONNECTORS.md`. Use the official YouTube Data API with separate Google OAuth configuration and `youtube.readonly`. Browse authenticated user-owned playlists and available item metadata, then open supported links in YouTube Music. Keep browse data transient. Handle empty results, unavailable items, access loss, and pagination. Disconnect clears visible data and revokes the dedicated grant. Provision a separate Google Cloud project so revocation leaves Gmail, Drive, and Calendar connected. [Shared playlists](https://support.google.com/youtubemusic/answer/7205933), [Playlists API](https://developers.google.com/youtube/v3/docs/playlists/list), [Playlist items API](https://developers.google.com/youtube/v3/docs/playlistItems/list), [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies)
9. **Recall earlier sessions in the same project.** Extend `server/project-memory.mjs` and the shared turn context in `server/index.mjs`. Derive bounded excerpts from saved interactive sessions on demand, using the most recent substantive prior session for “what did we do last time?” and relevant recent excerpts for topic-specific follow-ups. Include title and date, treat excerpts as historical context, exclude the active session, other projects, headless runs, raw tool output, attachments, and credential-like text, and cap both scan and prompt size. Existing saved sessions are eligible immediately. Update `src/ProjectMemory.jsx` to explain what the toggle and clearing saved preferences do. Reuse the same recall selector in `standalone/main.jsx` for local projects and pass excerpts only to the request. Verify that disabling memory or deleting the source session takes it out of future recall. Keep the behavior available in both Plan and Build turns, including when switching supported model providers.

## Verification

- Run `npm.cmd test` and `npm.cmd run build`. Extend existing focused suites for research templates and exports, Inbox links and scope, automation suggestion ranking, connection lifecycle, and project memory. Use controlled providers for failure, cancellation, retries, and concurrent updates.
- In desktop and standalone chat, test an existing message and a fresh send with a table, links, code, unsafe HTML, a wide block, and attachments. Check raw copy and narrow widths. Complete a research run with the new template. Check preview, Library, offline assets and styled export, then load a legacy report and a custom template.
- In an installed Windows build, verify the NSIS Start-menu registration for notifications, turn both categories off and back on, test a response and research run with the window hidden, click each toast, and reload or reconnect while a turn finishes. Verify Windows sign-in startup in normal and tray modes, manual opening, and a second launch. Verify a disabled startup entry stays disabled across restart.
- Run `node tests/ui-connectors.mjs`, `node tests/ui-deep-research.mjs`, and `node tests/ui-project-pins-automations.mjs` after building. Exercise sign-in success, rejection, expiry, cancellation, replay, refresh after disconnect, and stale results with fixtures. Use provisioned test accounts to verify the installed app can connect Gmail and YouTube Music, open a supported playlist, and disconnect YouTube Music independently. Check the paired-client sign-in path.
- Create an earlier project session with a distinctive decision, restart, open a new session, and ask what happened previously. Verify the answer identifies the decision and its source. Repeat across Pi and a CLI adapter, in a second project, in a no-project chat, with memory off, after deletion, and with missing history. Use `tests/ui-android-provider-send.mjs` for standalone provider-request coverage and verify recall locally on Android.

## Approval

Approved. Clear All keeps pending approvals visible. YouTube Music connects the account, browses supported playlists, and opens them in YouTube Music.

## Approved follow-up · Adjustable reference file size

- Add **Reference file size limit** under **Settings → Runtime**, with a default of 5 MB and choices from 1 MB to 20 MB. Store the setting on the Workbench host so desktop and paired clients use the same limit. Apply it to project files added through `@` and **Send to Agent**.
- In `server/composer.mjs` and `server/workspace.mjs`, validate the project file and its byte size before reading. Reuse the existing inline context budget for small files and excerpts. For larger files, provide the validated project-relative path and a bounded excerpt so the agent can read relevant sections on demand. Preserve existing saved excerpts, line selections, and non-file references. Keep composer uploads and project-context uploads on their existing separate limits.
- Verify that a pre-upgrade profile accepts a file up to 5 MB, rejects a file just over the selected limit, persists an edited limit across restart, applies it on a paired client, and sends bounded context for multiple large references. Check invalid settings, private files, path escapes, deleted files, explicit line selections, and previously saved references.

## Implementation and verification

- Implemented the approved Workbench changes and the adjustable project-reference limit. The Windows notification and startup settings are under **Settings → Desktop**. The reference size setting is under **Settings → Runtime → Project references**.
- Desktop and standalone production builds passed. Browser smoke checks passed for Markdown, the reference limit setting, Automations, OAuth cancellation, and Deep Research template persistence. Also verified the loopback callback on an isolated host port and ran the standalone Android bridge fixture.
- Focused suites passed for project recall through a Codex fixture, per-turn completion events, scoped Inbox clearing, reference-size boundaries, paired settings access, Windows preference logic, and mocked connections. The full suite reported 120 passes, 2 skips, and 3 failures. The research rename failure passed on focused retry. The two Git fixtures continued to fail on local clone and push.
- Electron UI checks could not launch in this environment. Installed Windows notifications and sign-in startup, physical Android, and live Google account authorization remain pending. Distributed one-click sign-in requires provisioned OAuth clients and provider verification where applicable.

---

# Provider model discovery and Solo Dev hosting

## Summary

Add automatic model discovery and explicit model selection to provider setup. Extend Solo Dev with branded invoices and a directory of client websites, apps, domains, and hosting details.

## Context

- `src/ProviderSettings.jsx` and `standalone/ProviderConnections.jsx` have separate setup flows that share `server/provider-models.mjs` for discovery. Workbench currently opens the model step without fetching the catalog.
- Mistral returns model cards typed `base` or `fine-tuned`. The shared parser drops these because it treats `type` as a modality. Mistral supplies chat eligibility in `capabilities.completion_chat` and context length in `max_context_length`. [Mistral Models API](https://docs.mistral.ai/api/endpoint/models)
- Solo Dev already has company settings, client records, repository links with optional deployment URLs, and an invoice lifecycle. Hosting extends those records with a place to save site details and open the services used to manage them.
- `server/solo-dev.mjs` owns `solo-dev.json` and snapshots seller details when an invoice is issued. `server/index.mjs` authorizes and serves the same PDF to desktop and paired phones. `server/solo-dev-invoice-pdf.mjs` currently renders a text-only document.

## Provider discovery

- Update `server/provider-models.mjs` and the `/api/providers/discover` contract in `server/index.mjs` and `server/pi-providers.mjs` to expose the authenticated catalog and indicate which models can be enabled for chat. Handle Mistral's card types, `completion_chat`, context length, and reasoning metadata. Preserve the other providers' authentication, pagination, normalization, and safety limits. Show models explicitly known to require another capability as unavailable for chat.
- In `src/ProviderSettings.jsx`, `standalone/ProviderConnections.jsx`, `standalone/providers.js`, and `src/provider-setup.css`, start discovery when **Continue to models** is pressed. Use saved credentials for the matching connection when editing, or the new key when supplied. Keep searches, selection, and manual model entry available. Show every returned model through search and progressive rendering, and make bulk selection additive across compatible models. Distinguish loading, empty, failed, unauthorized, and rate-limited states. Allow retry. Invalidate stale requests when the connection changes or setup closes.
- Keep the discovered list transient. Save only the selected or manually entered IDs via the existing host or standalone vault. Preserve existing selections, metadata overrides, and the standalone default model where still selected. Discovery alone leaves saved state untouched. Confirm provider-specific picker behavior with the existing Pi and standalone paths.

## Company logo and invoices

- In `src/SoloDevSettings.jsx`, `src/useSoloDev.js`, and `src/solo-dev.css`, add a company logo preview, upload, replacement, and removal with the existing save and conflict behavior. Accept PNG and JPEG. Use a bounded, protected upload path and validate decoded format, bytes, and dimensions on the host. Re-encode a standard raster, remove metadata, and preserve aspect ratio in previews and PDFs.
- In `server/solo-dev.mjs`, store the logo as an immutable asset under `WORKBENCH_DATA/solo-dev-assets/` and retain its reference with company details. Use a content hash for deduplication. Commit the reference against the existing revision after writing the asset. Clean up only unreferenced files. Keep logo bytes out of the state response and authenticated change events.
- In `server/index.mjs` and `server/solo-dev-invoice-pdf.mjs`, serve the logo preview behind Solo Dev authorization and add the image to the first page of PDF export. Drafts use the current logo. Issuing freezes the asset reference with the seller snapshot, so existing invoices keep their original branding after replacement or removal. Old invoices with no reference render as before. Include the asset and its references in an encrypted profile backup round trip.

## Solo Dev Hosting directory

Add a **Hosting** tab with client-linked records for websites and apps. Enter and update the details in Solo Dev. Open DirectAdmin, the registrar, DNS, deployments, or other services from the record and manage resources in the original platform.

- **Websites and apps.** Save the client, name, type, provider, server or account label, public URL, staging URL, and hosting dashboard URL. Reference an existing Live Repos entry where available. Use a DirectAdmin label and panel link for DirectAdmin-hosted sites, with the same fields available for any hosting provider.
- **Client-owned domains.** Record apex domains and subdomains under the client and optionally link each to a site. A domain can be recorded before the site exists. Store optional registrar and DNS provider names and dashboard links, nameservers, renewal date, and notes. Validate the hostname and prevent duplicate records for the same client.
- **Other hosting details.** Add optional labeled links for deployments, analytics, email, backups, or other dashboards. Keep site-specific notes and optional labeled text values for details like the hosting plan and billing dates. Enter credentials directly on the relevant platform. Provide search and a client filter, with actions to add, edit, archive, and restore records. Open dashboard links on request.

## Future hosting integrations

1. **Connect and sync.** Start with DirectAdmin. Connect an account with a scoped login key stored in the host vault. List the account's sites and domains, explicitly link them to existing Solo Dev records, and show remote health or usage where supported. Keep the same local client and site records when a connection is added, replaced, or unavailable.
2. **Manage from Workbench.** Add provider-supported domain and DNS changes, TLS settings, deployments, files, databases, backups, and restores in stages. Show the target account and resource before committing a change. Verify outcomes against provider state, and reconcile interrupted operations before retrying. Keep the original dashboard links accessible throughout.
3. **Support more platforms.** Add hosting and DNS providers behind a common connection and capability model when the DirectAdmin implementation establishes what can be shared. Scope the controls to each account's permissions and supported operations.

The first release uses stable local record IDs and keeps dashboard URLs separate from provider and account labels. Future connection IDs and remote resource IDs can link to those records when integrations are approved. This roadmap leaves the first release focused on the manual directory.

## System impact and file map

- Extend `server/solo-dev.mjs` with site and domain records in the existing `solo-dev.json` store. Default new fields for pre-upgrade data. Reuse stable client and repo IDs, existing authorization through `server/index.mjs`, revision checks, atomic writes, and encrypted profile backup. Require site and domain associations to belong to the same client. Preserve records when a client is archived, and keep a site readable when its repository link is removed.
- Add `src/SoloDevHosting.jsx` and wire it into `src/SoloDevWorkspace.jsx`. Use `src/solo-dev.css` for desktop and paired-phone layouts. Reuse existing URL validation and link-opening patterns, and preserve local form edits on a stale revision or failed save. The host stores manually entered details. Original platforms own hosting and domain operations. The directory reads from Solo Dev storage and opens stored links when requested.

## Verification

- Run `node --test tests/provider-discovery.test.mjs tests/provider-save.test.mjs tests/solo-dev.test.mjs tests/profile-backup.test.mjs`. Cover Mistral base, fine-tuned and non-chat cards, authentication, pagination, retry, saved keys, and old provider records. Update `tests/ui-provider-bulk.mjs` and `tests/ui-android-provider-send.mjs` for automatic loading, a catalog over 150 entries, subset selection and persistence after restart, and stale responses after changing setup. Verify standalone Mistral with a test key on physical Android. If direct requests require the native bridge, scope the bridge to the approved provider endpoint and keep authorization headers out of logs.
- Extend `tests/solo-dev.test.mjs`, `tests/ui-solo-dev.mjs`, and backup tests for image validation, concurrent edits, old invoices, logo replacement and removal, and logo/PDF restoration. Visually inspect wide and tall logos on multipage PDF exports. Check download on Windows and a paired phone.
- In the Solo Dev tests, add a client-owned domain, link it to a site with a DirectAdmin dashboard URL and an existing repo, open the stored links, and verify editing, search, archive, restore, restart, and backup round trips. Cover old records, malformed URLs, duplicate domains, cross-client links, stale revisions, and disabled or revoked access. Use fixture URLs and confirm that opening a link is the only external action in this flow. Run `npm test` and `npm run build` before release.

## Approval

Approved and implemented. Provider setup loads models on entering the selection step, with Mistral capability handling and searchable selection. Solo Dev supports invoice logos and a manual Hosting directory for client sites, apps, and domains. Direct platform connections remain on the future roadmap.

Both production builds, 13 focused tests, and the Solo Dev browser flow including logo upload and hosting records passed. The full suite reported 116 passes, 2 skips and 3 failures. The research rename failure passed on retry. Two Git fixture tests still failed. The Electron provider UI test could not launch its process. Physical Android and live Mistral verification remain pending.

---

# Profile Data Backup

## Summary

Add a Backup tab in Settings for exporting and importing Workbench profile data, including projects and settings. Inventory host, browser and standalone storage before choosing a portable archive format and safe restore process.

## Context

- `server/index.mjs` holds the live workspace state in memory and writes `workspace.json` under `WORKBENCH_DATA`. Project paths may point outside that directory. Project source files require separate collection and destination mapping.
- Library files, chat attachments, project context, research, Solo Dev records and provider configuration have separate stores under the host data directory. Existing encrypted vaults can be tied to the operating system or a local key.
- Profile and many UI settings live in renderer storage. Windows themes also use Electron user data through the desktop bridge. Standalone Android has independent local storage and an encrypted vault. Paired Android accesses the host workspace.
- Restoring files underneath a running host would leave stale in-memory services. Restore needs a coordinated restart and recovery path.

## Proposed design

1. Add **Settings → Backup** with Export Profile Data and Import Profile Data. Show included data, backup date, format version and restore preview.
2. Create a versioned password-encrypted archive with an authenticated manifest and explicit sections for workspace records, project files and metadata, attachments, library, research, Solo Dev, preferences and saved provider/connection credentials. Collect renderer and desktop theme settings alongside host data. Standalone Android exports its own local data through its own Backup screen.
3. Stage and validate imports before applying. Use a password-derived key with a random salt and authenticated encryption. Decrypt stored credentials through their owning vaults and re-encrypt with the destination vault on restore. Reject unsafe paths, symlinks, duplicate entries, unsupported versions and excessive sizes. Preview counts and destination paths. Restore project copies into a managed directory by default to protect existing external folders.
4. Require active runs and terminals to finish before replacement, create a recovery snapshot before replacement, and restart or reinitialize services after committing. Roll back on failure. Preserve old data until restore succeeds. Do not restore pairing identities or live OAuth sessions as active devices.
5. Use existing platform save dialogs and Android document pickers. Keep linked-host backups on the host and standalone backups on the device. Include compatibility checks and clear errors for unavailable storage.

## Files and verification

- New host backup service and routes in `server/index.mjs`, with explicit adapters for each store and secret handling.
- `src/main.jsx` and new Backup settings component for navigation, local preferences, preview and confirmation.
- `desktop/main.cjs`, `desktop/preload.cjs` and Android `MainActivity.java` for platform file handling and theme restoration.
- `standalone/main.jsx` and local storage/vault modules for standalone backup and restore.
- Test round trips with isolated data, old archives, corrupt archives, path traversal, interrupted restores, active runs, credential portability, missing project paths and paired-device authorization. Run the existing test suite and both builds.

## Decisions

The user selected project files and Workbench metadata, inclusion of saved credentials in password-encrypted backups, and preview followed by confirmed replacement with a recovery snapshot.

## Scope and verification details

- Include tracked and untracked project files and Git history where readable, including external project folders. Report unreadable files and links in the preview. Exclude transient caches and runtime locks. Keep archives encrypted because project files can contain secrets.
- Use a versioned archive reader with bounded extraction and integrity verification. Process large files in streams or bounded chunks. Never extract directly over original project directories. Remap project paths to restored copies and show the destination before confirmation.
- Include saved provider keys, connection tokens and connector configuration when their vault can be unlocked. Report unavailable vault entries. Re-encrypt on the destination and require reconnection for expired or revoked tokens. Exclude transient OAuth state, active pairing credentials and runtime process state.
- Back up host-owned data and the requesting device’s profile and UI preferences. Include Windows theme settings through the desktop bridge, including for a paired-device restore where the host bridge is available. Standalone Android backs up its own local data and vault. Show which workspace the backup belongs to and validate compatible sections on import.
- Protect import and export with existing host authorization. Require password entry for encryption and decryption. Do not log passwords or secret values. Retain a recovery snapshot and provide a recovery action if restart fails.

## Status

Implemented encrypted host and standalone backup workflows. Restore stages the host replacement for the next start and retains the previous host data as a recovery snapshot.

Focused archive tests, vault re-encryption, browser backup previews, sidebar and mobile navigation checks, and both production builds passed. The full suite reported 114 passes, 2 skips and 2 Git fixture failures involving Windows paths. Native restart/download flows and physical Android remain unverified.

Project symbolic links and active device pairings are excluded. Archives have an 8 GB content limit. Standalone connection vaults retain their original passphrase.

---

# Solo Dev Channel

## Summary

Add an opt-in **Solo Dev Channel** switch to Workbench Profile settings. When enabled, show **Solo Dev Management** in Settings and **Solo Dev** directly above **Workspace tools** in the sidebar. Solo Dev brings company details, clients, repositories, and invoices into one workspace.

## Context

- `src/main.jsx` owns page navigation, the sidebar footer and Settings sections. Profile name and photo use browser storage. Its existing `go()` function closes mobile navigation and preserves the active chat when opening a page.
- `desktop/main.cjs` serves the shared Workbench interface from a local host. A paired Android phone opens that same interface through the existing private connection in `android/app/src/main/java/za/co/goodstuff/work/MainActivity.java`. Unpaired Android runs a separate UI in `standalone/main.jsx` with its own menu and storage.
- `server/index.mjs` saves and broadcasts workspace state for projects and sessions. `server/library.mjs` provides a precedent for separate local storage and on-demand API reads. `server/custom-tabs.mjs` uses revisions to detect stale edits.
- `src/GitHubPage.jsx` and `src/ProjectOverview.jsx` already display each project's GitHub repository settings. Styled report exports provide HTML and Markdown. The current PDF implementation reads and previews files.

## First-release scope

- Windows and phones paired to the same Windows host share Solo Dev records. The feature runs on the existing local Workbench host. Standalone Android, cloud sync and Google or GitHub profile sign-in are outside this release.
- **Settings → Profile → Solo Dev Channel** defaults to off. When enabled, **Solo Dev Management** appears immediately after Profile. Its explicit Save action stores company name, email address, location and website. Saving company details is independent of the Workbench profile name and photo.
- **Solo Dev** appears immediately above **Workspace tools** and opens **Clients**, **Live Repos**, and **Invoices**. Keep each section usable with no records and at mobile widths.
- **Clients** supports adding, editing, archiving and restoring client records. Capture client or business name, contact name, billing email and billing address. Archived clients remain readable in historical records.
- **Live Repos** supports adding and removing links to existing Workbench project repositories or external repository URLs, with an optional deployment URL and client association. Use existing project/repository identifiers where possible. Archived or removed projects leave an unavailable link that the user can relink or remove. V1 opens saved URLs on demand. Live health checks, Git changes and deployment automation are outside this release.
- **Invoices** supports itemized drafts, issue and due dates, a selected currency per invoice, issuing, PDF export, manually marking paid, and voiding eligible issued invoices. Invoice totals use integer minor units and documented line rounding for fractional quantities. Issuing assigns a unique number and freezes billing details, line items and totals. Derive overdue from the due date and payment status. Payment collection, email delivery and automatic tax calculations are outside this release.

## System impact

- The local host owns a versioned `solo-dev.json` inside its existing `WORKBENCH_DATA` directory. It contains the enabled flag, company details, clients, repo associations and invoices. The application continues to own projects, Git connections and publishing through its existing stores. Use revisions for mutable records and atomic writes for number allocation and issue. Failed or conflicting saves retain the user's form input for retry. A damaged Solo Dev store surfaces an error in that feature while Workbench continues to load.
- Load a small capability and enabled-state response on startup and reconnect. Both navigation entries derive from that single value. A small change notification can refresh connected views without including client or invoice data. Business records are fetched by feature views on demand. They stay out of `/api/state`, broadcast payloads, project files, chat, agent context, search and diagnostics.
- Turning the channel off hides both entries and blocks read/write/export routes for business records. If another view disables the channel, return an open Management section to Profile or an open Solo Dev page to the current chat. Re-enabling restores saved records. An old client or host should continue to behave normally when it lacks the new capability.
- Allow the trusted local Workbench UI and valid paired-device sessions to access Solo Dev routes. Use the authenticated pairing identity and the host’s origin checks, and verify that revoked devices and unrelated remote sessions cannot access record or PDF routes. Keep exported PDFs behind the same access checks and avoid storing downloaded files in global app state.

## Implementation

1. Add the isolated host service and routes. Validate bounded text, email and credential-free HTTP(S) URLs. Commit stored mutations before updating the UI or notifying connected views. Use an explicit conflict response when an edit is stale. Make invoice issuance safe to retry if a response is interrupted. If the host is unavailable, report the error in Solo Dev and allow retry.
2. Add the Profile switch and sidebar entry to the shared shell. Reuse its existing footer, navigation and responsive styles. Keep company settings and the Solo Dev workspace in separate components. Preserve the active chat, unsent composer and existing right dock preferences when moving between pages.
3. Implement clients and repo links. Read existing project repo choices without changing the underlying project. Removing a Solo Dev association removes only that association. Validate external links before saving and open them only on request.
4. Implement invoices around the stored draft-to-issued lifecycle. Use per-invoice snapshots for PDF rendering so edits to company or client records do not rewrite past invoices. Generate PDFs on demand from the local host using a PDF library in Node. Verify authenticated delivery in Electron and the paired WebView. If the WebView cannot save the attachment directly, add a dedicated handler for this invoice download path using the existing pairing session and Android’s document picker. Keep the PDF preview and delivery separate from issuance so export failures are retryable.

## Files

- `src/main.jsx` and new `src/useSoloDev.js` — settings/sidebar integration, feature state, refresh and fallback navigation.
- New `src/SoloDevSettings.jsx`, `src/SoloDevWorkspace.jsx` and `src/solo-dev.css` — company form, business tabs, forms and responsive styles.
- `server/index.mjs`, new `server/solo-dev.mjs` and `server/solo-dev-invoice-pdf.mjs` — route guards, validation, isolated persistence, invoice lifecycle and PDF download. The PDF renderer embeds the existing bundled Lato font.
- `android/app/src/main/java/za/co/goodstuff/work/MainActivity.java` — scope any needed Android download support to the authenticated Solo Dev invoice route. `standalone/main.jsx` remains outside the implementation scope.
- New `tests/solo-dev.test.mjs` and `tests/ui-solo-dev.mjs` — tests for business rules, access, storage and navigation.

## Verification

- Start with fresh and pre-upgrade data directories. Confirm the default is off, existing preferences still load, and Profile, projects, sessions, Library, GitHub and Workspace tools continue to work. Toggle on, verify placement on desktop and mobile, save company details, restart, then toggle off and on to verify retention. Confirm navigation preserves the chat draft and the current session.
- Create a client, associate a project repository and deployment URL, create and issue an invoice, download its PDF, and mark it paid. Confirm correct totals, rounding, currency, historical billing details, and legible multipage output. Archive a client and remove a linked project to confirm saved invoices and saved links remain understandable.
- Test stale edits between connected views, a failed write, a retry after issue, concurrent issuance, invalid input, an unavailable host and a malformed Solo Dev file. Verify direct API/PDF access with valid pairing, expired or revoked pairing, disabled channel and an unrelated remote session. Check that workspace state and agent context contain no Solo Dev payload.
- Run `node --test tests/solo-dev.test.mjs tests/mobile-pairing.test.mjs tests/github-connector.test.mjs`, `npm test`, and `npm run build`. Run `node tests/ui-solo-dev.mjs` and the existing sidebar/mobile navigation checks against isolated fixtures. Verify PDF download and file opening on Windows and a paired physical Android device before claiming support on both platforms.

## Status

Implemented the approved first release for Windows and paired phones. Draft and issued invoices can be exported. PDF generation uses a local renderer and the bundled Lato font, which limits the scripts it can display.

Focused Solo Dev tests, pairing and GitHub connector tests, production builds, Solo Dev browser flow, sidebar and mobile navigation checks passed. The full suite had two Git fixture failures involving Windows paths and Git shell handling. Android Java compilation could not run because Java was unavailable. Physical paired-device downloads remain unverified.

---

# Media, exports, artifacts and subagents

## Summary

Add SVG attachments and previews, composer file drops, styled report and Council exports, proper DESIGN.md viewing, and isolated interactive artifact rendering. Give every supported agent provider access to app-managed, read-only research subagents, with the parent responsible for edits.

## Context

- `src/uploads.js` and `src/main.jsx` handle file selection and project-reference drops separately. `server/chat-files.mjs` validates uploaded formats. Existing workspace image handling already recognizes SVG.
- `src/LibraryWorkspace.jsx` renders saved designs through chat Markdown. `src/MarkdownPreview.jsx` already supports rich Markdown, alerts and outlines. Library storage lives in `server/library.mjs`.
- `src/DocumentPreview.jsx` sanitizes HTML for display, and `src/ArtifactPanel.jsx` opens file previews. Current sandbox and content policies prevent linked scripts and styles from working as a complete artifact.
- `server/research-export.mjs` handles research exports. Research, Council and Library have distinct views and save paths.
- `server/pi-engine.mjs` creates Pi sessions per turn. `server/index.mjs` also runs Codex, OpenCode and configurable CLI agents. `server/agent-stream.mjs` and `src/AgentActivity.jsx` carry and display activity. Standalone Android has its own runtime in `standalone/`.

## System Impact

- The server remains authoritative for attachment validation, saved content, preview access and delegated tasks. Browser state represents upload progress, preview permissions and activity derived from server events.
- Project artifact previews receive short-lived, read-only access to their permitted assets. Scripts execute only in an isolated sandbox. External resources require explicit approval for each origin. Closing a preview revokes access.
- Saved Library entries remain the source of truth. HTML and Markdown exports are snapshots of the chosen entry. Markdown carries theme metadata and can be accompanied by CSS.
- Subagent requests carry the parent session, project, permissions and cancellation scope. Child results and status attach to the parent activity. Children cannot modify project files or delegate further. Parent cancellation terminates children and releases resources. Provider adapters expose one shared delegation contract.

## Approach

1. Share attachment validation and queueing between file selection and drops. Keep project-reference drops working, enforce existing count and size limits, and preserve the session guard during asynchronous uploads. Accept SVG as an image, validate its structure and serve it without executable markup in the app DOM.
2. Render DESIGN.md using the shared Markdown preview, including headings, tables, code and alerts. Parse YAML frontmatter safely and display design tokens and color swatches. Keep source editing available and preserve the original file.
3. Serve artifact assets through a scoped preview endpoint. Resolve relative HTML, CSS, JavaScript, module, image and font references within the authorized project, including nested imports. Block traversal, symlink escapes and sensitive files. Use a sandbox without same-origin privileges and a restrictive content policy. Show missing or blocked resources and an explicit external-origin approval control. For uploaded standalone HTML, use only its embedded content or explicitly associated files.
4. Generate self-contained styled HTML and portable Markdown from a shared export service for reports, Council outcomes and saved Library entries. Include theme metadata in Markdown and offer a CSS companion. Sanitize rendered content and embed only validated owned assets. Retain existing exports.
5. Add a bounded delegation service with Pi and CLI adapters. Expose a delegation tool through Pi and a scoped MCP interface where supported by CLI agents. Launch children using the selected provider with read-only, mediated project context and no write or shell tools. Where a CLI cannot enforce those restrictions, provide a tool-disabled child with preselected read-only context. Verify capabilities per provider and surface unsupported configurations clearly. Limit concurrency, task count, duration and output; cancel and clean up on parent stop or failure. Display child status and results in the parent activity.
6. Apply shared attachment and SVG behavior to standalone Android where local storage permits. Keep host-dependent artifact access, exports and delegation available through the connected desktop; assess standalone equivalents against its separate runtime without implying host access.

## Changes

- `src/uploads.js`, `src/main.jsx`, `server/chat-files.mjs`, `server/index.mjs` — shared file queue, drop handling, SVG validation and safe delivery.
- `src/ChatFilePreview.jsx`, `src/ArtifactPanel.jsx`, `src/DocumentPreview.jsx`, new `server/artifact-preview.mjs` — image/source previews, isolated artifact rendering and scoped asset access.
- `src/MarkdownPreview.jsx`, `src/LibraryWorkspace.jsx`, `src/library.css` — DESIGN.md rendering, token display and export controls.
- New `server/styled-export.mjs`, `server/research-export.mjs`, `server/index.mjs`, `src/DeepResearchPanel.jsx`, `src/CouncilPanel.jsx` — shared export generation, authenticated routes and download actions.
- New `server/subagents.mjs` and provider adapters, `server/pi-engine.mjs`, `server/codex-rpc.mjs`, `server/opencode-server.mjs`, `server/index.mjs`, `server/agent-stream.mjs`, `src/AgentActivity.jsx` — delegation, permission enforcement, cancellation and activity.
- `standalone/main.jsx`, `standalone/pi-agent.js` — local attachment handling and capability-aware UI.
- `tests/` — focused validation, export, preview security, delegation lifecycle and UI coverage.

## Verification

- Test SVG selection and drop, malformed and active SVG, duplicate files, upload limits, switching sessions during upload and existing reference drops.
- Test DESIGN.md frontmatter, tables, code, colors, invalid YAML and source preservation.
- Exercise HTML with linked CSS, classic scripts, ES modules, nested imports, images and fonts. Check blocked external origins, approved origins, traversal, symlinks, expired tokens and sandbox isolation.
- Open exported HTML offline and verify report and Council content, styles and assets. Check Markdown round trips and optional CSS companion.
- Test delegation across supported providers, read-only enforcement, concurrent tasks, cancellation, timeouts, child failures and parent activity persistence. Use controlled provider fixtures where live credentials are unavailable.
- Run `npm test` and `npm run build`, then exercise the composer, Library, exports and artifact preview in the UI. Verify standalone build and report any provider or device checks requiring live access.

## Approval and implementation

Approved. Implemented SVG validation and previews, file drops, styled exports, DESIGN.md rendering, sandboxed artifact assets, and bounded read-only delegation for the desktop chat providers and standalone Pi.

## Verification results

- Desktop and standalone production builds passed.
- Browser checks passed for Library navigation, linked CSS and JavaScript modules, SVG drops and DESIGN.md tokens.
- New focused tests passed, including a real Pi turn against a mock provider, CLI adapter fixtures, delegation scope and preview access.
- The full suite encountered Windows Git path and filesystem permission failures and intermittent rename errors in existing research tests. The OpenCode integration test passed after launching simple Node shims directly.
- Live external CLI delegation and physical Android device behavior still require provider and device verification.

# Library list scrolling and DESIGN.md previews

## Summary

Make Library lists independently scrollable with readable, nonshrinking rows across all sections. Correct the sample preview’s interpretation of DESIGN.md tokens while preserving the original document.

## Context

- `src/LibraryWorkspace.jsx` renders every section through the shared list and detail panes. `src/library.css` bounds the pane, but its grid rows can shrink and clip labels. The mobile breakpoint currently removes the list bound and opens details in `LibraryModal`.
- `src/DesignPreview.jsx` parses YAML frontmatter into a bounded flat token list and generates a sandboxed sample iframe using `src/design-sample.js`. Broad token matches can mix light and dark palettes or treat letter spacing as padding. The screenshot is consistent with these issues. The exact affected source files have not been supplied.

## System impact

Library storage, search, selection, and exports remain unchanged. CSS owns scrolling and row sizing. The existing token-to-sample function owns preview interpretation, with deterministic defaults and bounded validation. The original Markdown stays visible and unchanged. The iframe keeps its sandbox and content security policy.

## Approach

1. Make shared list rows retain their natural readable height and scroll the list when it exceeds its available space. Keep search visible and detail scrolling independent on desktop. Use a viewport-bounded list on small screens while retaining the existing detail modal and normal page navigation.
2. Resolve preview tokens by explicit semantic role and palette, with deterministic precedence. Keep layout gutters and card spacing independent of typography spacing. Validate supported values and use readable foreground and accent fallbacks when supplied colors have insufficient contrast. Preserve the Markdown document below the sample and explain fallback behavior.
3. Keep source parsing bounded and handle absent or malformed frontmatter gracefully. Preserve the existing sandbox and reject unsafe CSS values.

## Changes

- `src/library.css` — prevent shrinking list rows, make overflow scrollable across all Library sections, and adjust responsive bounds without clipping labels.
- `src/LibraryWorkspace.jsx` — add accessible list labeling or scroll-region focus support where needed. Preserve selection, filtering and modal behavior.
- `src/design-sample.js` — replace broad token matching with semantic role and palette selection, validate color and spacing values, and separate structural spacing from typography tokens. Apply contrast-safe defaults.
- `src/DesignPreview.jsx` — retain original Markdown and token display, surface parse or fallback information, and preserve iframe isolation.
- `tests/appearance-session.test.mjs` and focused preview tests — cover nested light/dark colors, zero letter spacing, unsafe values and missing or malformed metadata. Add a browser regression for long Library lists and representative previews.

## Verification

- Run focused Node tests and `npm run build`.
- In the Library UI, populate long lists in multiple sections. Verify labels remain readable, the last item is reachable, search works, and detail scrolling stays independent.
- Check narrow screens, touch scrolling, modal opening and closing, keyboard access and short viewport heights.
- Check light and dark design samples, conflicting palettes, zero spacing and invalid metadata. Confirm readable cards and controls, stable layout spacing and unchanged source content.

## Approval

The user confirmed the preview should show a readable sample using design tokens and approved the combined plan. The affected example was named Resend.

# Goodstuff Work authentication and user access management

## Summary

Add mandatory Supabase email/password authentication and administrator approval to Windows, Android and web. Keep workspace data local and retain the Library fixes in the preceding plan.

## Context

- The Goodstuff organization owns the newly created Goodstuff Work project. The user identified `marketing@titangw.co.za` as the first administrator. The migration and bootstrap are applied as recorded below.
- `server/index.mjs` currently accepts loopback access, paired-device credentials and a legacy token. It also upgrades WebSockets and exposes separately authenticated internal routes. `src/main.jsx` loads state and opens the socket at startup.
- `desktop/main.cjs` hosts the local service. `standalone/main.jsx` is a separate browser/Android client with local storage and direct model access. Android's `MainActivity.java` hosts the standalone app in a WebView with restricted navigation.
- Supabase sessions and JWTs authenticate users. Approval and bans need live database checks because previously issued tokens can remain valid. See [sessions](https://supabase.com/docs/guides/auth/sessions), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [redirects](https://supabase.com/docs/guides/auth/redirect-urls).

## System impact

- Supabase owns identity and access status. Local workspace stores remain unchanged and are shared within an installation. This adds no cloud sync, billing or team features.
- All app entry points require online verification. Check status at startup, login, periodically and on protected host operations. A failed check locks the UI, closes active sockets and prevents further protected actions. Stop or suspend local interactive work on revocation, and define cleanup for running jobs and terminals.
- Local installations remain under the machine owner's control. Modified clients, direct filesystem access and already copied data cannot be prevented by an app gate. A local user with OS control can bypass local restrictions. Server-side Supabase policies protect hosted account data.

## Approach

1. Create a migration for private account-access records keyed to Auth user IDs. Default new registrations to pending. Use live approval, ban expiry and administrator checks in narrowly granted database functions. Protect records with RLS, explicit grants, fixed search paths and no user-editable role claims. Restrict admin mutations and audit changes. Prevent removing or banning the last administrator.
2. Bootstrap the first administrator through a trusted migration or operator action targeting the verified account UUID. Never promote the first signup automatically. Apply migrations to the confirmed project with the connected tools and verify grants and policies.
3. Add a shared Auth client and login, registration, reset and approval screens for desktop/web and standalone Android/web. Use only the project URL and publishable key in clients. Store refresh credentials using platform-appropriate secure storage, handle session restoration and recovery callbacks, and lock on verification failure. Configure exact allowed redirects for supported platforms where management access permits.
4. Require verified user identity and live access status at the local host's protected HTTP and WebSocket boundaries. Use a scoped session exchange or bearer transport appropriate to the existing same-origin client, with short-lived socket tickets if needed. Preserve independent authentication for narrowly scoped agent, webhook, pairing and OAuth callback routes. Paired devices must also have an approved account. Disable legacy bypasses for protected operations.
5. Provide an administrator-only interface backed by authorized RPCs for listing email, registration date, approval and ban status, approving, temporarily or indefinitely banning, and unbanning. Validate inputs and permissions on the database side on every operation. Never ship service-role keys. Recheck status after changes.

## Changes

- `supabase/migrations/` and configuration documentation — account records, secure registration trigger, access checks, admin RPCs, audit trail and trusted bootstrap procedure.
- New shared auth and access modules, login screens and admin interface — connect both `src/main.jsx` and `standalone/main.jsx` before workspace loading. Preserve local data during lock and logout.
- `server/index.mjs` and host auth helpers — enforce access before dispatch and socket upgrade, revalidate active sessions, preserve narrowly scoped internal routes and clean up on lock.
- `desktop/main.cjs`, `desktop/preload.cjs`, Android `MainActivity.java` and build configuration — safe session storage, validated recovery links, platform configuration and packaging without privileged secrets.
- Tests — database authorization and bootstrap checks, auth lifecycle fixtures, host route/socket tests, desktop and standalone UI coverage.

## Verification

- Test registration, email confirmation, approval, restoration, password reset, logout, temporary and indefinite bans, expiry and unban.
- Test self-promotion and status tampering through direct API calls, anonymous access, non-admin RPC calls, revoked access during active sessions and network failure. Verify protected routes and existing sockets fail closed.
- Run focused tests, `npm test`, `npm run build`, and supported Windows and Android builds. Exercise the web and desktop flows with a configured test project. Report live checks or platform builds that cannot run.
- Verify existing chats, projects, files, settings and agents survive lock and re-login. Check Library scrolling and design previews from the preceding plan.

## Approval and dependencies

Approved by the user. Create the new project in Goodstuff. Recommend London (`eu-west-2`) for South African users as a practical available region, with latency dependent on network routing. Supabase does not offer a South African primary region in its current list. Follow the Supabase cost confirmation flow if applicable and wait for `ACTIVE_HEALTHY` before migrations. The first administrator is `marketing@titangw.co.za`, who must register and verify ownership before trusted promotion. No GitHub push or release publication is planned.

## Implementation and verification

- Implemented shared Library list scrolling and semantic, contrast-aware DESIGN.md previews. The browser regression passed for long lists, search, preview contrast and the mobile detail modal.
- Created the Goodstuff Work Supabase project in London and applied `supabase/migrations/202612300001_work_access.sql`. Private access tables, RLS, audited administrator RPCs and the one-time verified-email bootstrap are in place.
- Added account gates, session storage, access enforcement, administrator management and recovery UI across desktop, web and Android. Local workspace data remains local.
- Live tests with temporary accounts passed login, pending denial, nonadministrator denial, approval, temporary ban, unban, refresh and logout revocation. Test accounts were removed. SQL permission checks also passed.
- Web and standalone production builds and Android debug assembly passed. An unsigned Windows unpacked build was produced with executable resource editing disabled. Physical device installation and email delivery were not verified.
- Supabase connector access did not expose redirect allowlisting or SMTP configuration. Configure these as described in `docs/work-auth.md`. The first administrator must register and verify the specified email. No GitHub push or release publication was performed.
- The complete test suite passed with 129 tests and 2 skipped. Added a Debian package target and `build:ubuntu` script. Ubuntu packaging and runtime verification require a Linux build environment, which is unavailable on this Windows host. See `docs/ubuntu-build.md`.
- Updated 0.5.5 Windows NSIS and Android debug APK artifacts are in `release/0.5.5-auth/` with SHA-256 checksums. The Windows installer is unsigned and executable resource editing was disabled. Neither installer was tested on a physical device.
