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
