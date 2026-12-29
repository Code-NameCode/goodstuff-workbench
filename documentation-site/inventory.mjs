import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const ignored = new Set(['node_modules','dist','build','.gradle','.git','.build-cache','release','.speech-cache','.codex-attachments','.electron-launch-check']);
const roots = ['server','src','desktop','standalone','android','public','tests','docs','documentation-site','scripts'];
const rootFiles = ['package.json','package-lock.json','README.md','ARCHITECTURE.md','BUILDING.md','CONNECTORS.md','PLAN.md','index.html','vite.config.js','vite.standalone.config.js','electron-builder.piper.cjs','.gitignore'];
function walk(dir) {
  return fs.readdirSync(path.join(root, dir), {withFileTypes:true}).flatMap(entry => {
    const name = dir+'/'+entry.name;
    if (ignored.has(entry.name) || entry.name.startsWith('.')) return [];
    if (entry.isDirectory()) return walk(name);
    return entry.isFile() ? [name] : [];
  });
}
const files = [...rootFiles.filter(f=>fs.existsSync(path.join(root,f))), ...roots.filter(d=>fs.existsSync(path.join(root,d))).flatMap(walk)].sort();
// Responsibility, inputs/outputs, dependencies and failure modes are maintained
// here alongside the automatically extracted file and endpoint indexes.
const modules = {
  'server/index.mjs':['HTTP and WebSocket dispatcher; coordinates workspace services','HTTP requests and agent events → responses and broadcasts','Node, ws, node-pty, service factories','Invalid input, port conflict, corrupt workspace, unavailable subprocess'],
  'server/agent-browser.mjs':['Scopes browser tools to agent turns','Browser actions → inspection results','Electron browser bridge','Unavailable desktop bridge or expired grant'],
  'server/agent-stream.mjs':['Normalizes external agent output','CLI streams → activity and messages','Child processes and CLI formats','Malformed stream or process exit'],
  'server/artifact-preview.mjs':['Grants bounded artifact and file previews','File requests → scoped preview resources','Filesystem, HTTP','Missing file or expired token'],
  'server/browser-command.cjs':['CLI bridge for browser tools','Tool arguments → browser response','Scoped browser HTTP endpoint','Missing grant or denied operation'],
  'server/browser-provider-config.mjs':['Configures browser tools for supported CLIs','Existing CLI settings → scoped environment','CLI configuration files','Unsupported or invalid CLI configuration'],
  'server/chat-files.mjs':['Manages conversation attachments','Uploads → stored files and metadata','Filesystem','Oversized or missing attachment'],
  'server/chat-time.mjs':['Formats conversation time context','Timestamp → time context','Date runtime','Invalid timestamp'],
  'server/cli-spawn.mjs':['Resolves direct Node CLI shims','Executable path → spawn arguments','Node and filesystem','Unsupported shim'],
  'server/codex-rpc.mjs':['Communicates with Codex app server','RPC requests → streamed results','Codex CLI','Protocol mismatch or process exit'],
  'server/composer.mjs':['Resolves composer models, skills and context','Prompt selections → bounded context','Filesystem and provider catalogs','Missing model or inaccessible file'],
  'server/connections.mjs':['Manages external connector authorization and reads','OAuth or token configuration → connected reads','Provider APIs and encrypted storage','Expired grant or unavailable credentials'],
  'server/connector-reads.mjs':['Normalizes connected service reads','Search and item requests → content','Connector service','Provider permission or network failure'],
  'server/council.mjs':['Coordinates multi-model discussions','Discussion request → model contributions','Pi providers and workspace context','Partial provider failure or cancellation'],
  'server/custom-agents.mjs':['Manages custom agent definitions','Agent instructions → validated records','Workspace persistence','Invalid or protected agent'],
  'server/custom-tab-generate.mjs':['Generates custom tab content','Description → tab state','Configured model and schema','Model output fails validation'],
  'server/custom-tab-schema.mjs':['Defines custom tab types and validation','Tab state → validated collections','Schema helpers','Unsupported type or invalid item'],
  'server/custom-tab-tools.mjs':['Exposes scoped tab tools','Tool calls → tab operations','Custom tabs service','Expired grant or denied write'],
  'server/custom-tabs.mjs':['Persists project-scoped tabs','Revisioned operations → updated tab','Workspace store and schema','Stale revision or archived project'],
  'server/deep-research.mjs':['Coordinates resumable research','Research request → staged cited report','Search, Pi providers, persistence','Search budget or model failure'],
  'server/file-management.mjs':['Mutates project files safely','File operation → filesystem change','Project containment and filesystem','Invalid path or collision'],
  'server/github-agent-tools.mjs':['Provides GitHub agent operations','Repository queries → read results','GitHub connector','Missing authorization'],
  'server/github-connector.mjs':['Validates GitHub connector access','Token → account and repository reads','GitHub API','Invalid token or insufficient scope'],
  'server/github-publish.mjs':['Publishes project Git repositories','Publish request → Git operation','Git and GitHub authentication','Remote conflict or missing credentials'],
  'server/github.mjs':['Reads GitHub repository information','Repository query → GitHub items','GitHub CLI or connector helpers','Missing CLI or authorization'],
  'server/inbox-types.mjs':['Defines inbox categories','Review metadata → categorized items','Workspace','Unknown category'],
  'server/library.mjs':['Stores reusable library materials','Content and attachments → local records','Filesystem and SVG validation','Invalid content or oversized file'],
  'server/link-utils.mjs':['Normalizes links','URL text → validated links','URL parser','Invalid URL'],
  'server/managed-skills.mjs':['Manages editable skill definitions','Skill operations → catalog','Workspace persistence','Invalid or conflicting definition'],
  'server/mcp.mjs':['Bridges MCP tools to the host','MCP calls → API requests','Node and local runtime','Host unavailable or denied'],
  'server/mobile-pairing.mjs':['Issues and revokes device credentials','Pair code → device cookie','Filesystem and cryptography','Expired code or revoked device'],
  'server/office-preview.mjs':['Extracts document preview content','Office file → preview content','Document parsing helpers','Unsupported or malformed document'],
  'server/open-local-file.mjs':['Opens files in OS applications','Local path → OS launch','Platform shell utilities','Missing application'],
  'server/opencode-server.mjs':['Manages OpenCode server sessions','Turn requests → streamed events','OpenCode executable','Startup or protocol failure'],
  'server/page-capture.mjs':['Captures supported web targets','URL or target → image','Desktop browser bridge','Timeout or unavailable bridge'],
  'server/pair.mjs':['Tracks collaborative editor drafts','Edits and hashes → versioned drafts','Workspace and filesystem','Stale base hash'],
  'server/pdf.mjs':['Reads and renders PDF pages','PDF path and page → text or image','Poppler utilities','Missing utility or non-searchable PDF'],
  'server/pi-engine.mjs':['Runs Pi agent turns','Prompt and tools → streamed output','Pi SDK and providers','Provider error or cancellation'],
  'server/pi-providers.mjs':['Stores provider configuration','Provider settings → encrypted vault','OS storage or vault key','Locked vault or invalid endpoint'],
  'server/pollinations-images.mjs':['Generates and saves images','Image request → image file','Remote image service and filesystem','Service rejection or network failure'],
  'server/profile-backup.mjs':['Exports and stages profile restore','Backup archive → validated pending restore','Filesystem and encryption context','Invalid archive or restart required'],
  'server/project-context.mjs':['Manages project context sources','Source selection → scoped context','Filesystem and workspace','Missing or inaccessible source'],
  'server/project-memory.mjs':['Maintains project memory','Project notes → scoped memory','Workspace persistence','Invalid project or oversized content'],
  'server/project-overview.mjs':['Summarizes project metadata','Project path → overview','Filesystem and Git','Missing project folder'],
  'server/project-preview.mjs':['Runs local project previews','Preview request → process and URL','Child processes','Port conflict or failed process'],
  'server/project-sources.mjs':['Browses and imports project folders','Folder or repository → project path','Filesystem and Git','Clone failure or invalid path'],
  'server/prompt-links.mjs':['Resolves links in prompts','Prompt URLs → bounded context','GitHub CLI and network helpers','Unavailable source'],
  'server/provider-models.mjs':['Discovers provider models','Provider settings → model catalog','Remote provider APIs','Unsupported response or network error'],
  'server/research-export.mjs':['Exports research bundles','Research result → downloadable bundle','Research records','Missing run or invalid format'],
  'server/research-search.mjs':['Searches research sources','Queries → search results','Search services','Rate limit or unavailable provider'],
  'server/research-templates.mjs':['Defines research templates and roles','Template input → validated configuration','Research configuration','Invalid template'],
  'server/self-edit.mjs':['Builds and activates frontend candidates','Source copy → validated release pointer','Vite, filesystem and workspace','Build failure or stale candidate'],
  'server/seo-instructions.mjs':['Defines built-in SEO agent instructions','Agent selection → instruction text','Custom agents','Instruction configuration unavailable'],
  'server/skill-definition.mjs':['Parses skill definitions','SKILL.md → skill metadata','Filesystem','Malformed definition'],
  'server/solo-dev.mjs':['Stores client and invoice records','Revisioned mutations → local records','Filesystem and validation','Stale revision or invalid invoice'],
  'server/solo-dev-invoice-pdf.mjs':['Renders invoice PDFs','Issued invoice → PDF bytes','Invoice data','Invalid invoice'],
  'server/styled-export.mjs':['Exports styled content','Document content → downloadable output','Document helpers','Unsupported content'],
  'server/subagents.mjs':['Coordinates delegated agent work','Scoped tasks → bounded results','Agent runtimes','Permission denial or child failure'],
  'server/tabs-command.cjs':['Bridges CLI tab commands','Tool name and JSON → result','Scoped tab endpoint','Invalid JSON or expired grant'],
  'server/triggers.mjs':['Schedules and processes background jobs','Cron, filesystem, webhook or Gmail event → jobs','Timers, filesystem, connectors, agents','Invalid schedule or job failure'],
  'server/svg.mjs':['Validates SVG content','SVG bytes → sanitized or validated bytes','XML parser','Unsafe or malformed SVG'],
  'server/web-reference.mjs':['Extracts web reference content','Web source → bounded text','Network helpers','Unreachable or unsupported source'],
  'server/workspace.mjs':['Manages references, review and workspace records','Workspace actions → scoped records','Filesystem and Git helpers','Conflict or missing project']
};
const surfaces = {
  'desktop/main.cjs':['Owns Electron lifecycle, native views and IPC','Renderer commands → native operations','Electron, local server, Tailscale','Native bridge unavailable or host startup failure'],
  'desktop/preload.cjs':['Exposes the renderer bridge','Renderer calls → validated IPC messages','Electron context bridge','Rejected or unavailable IPC'],
  'desktop/diagnostics.cjs':['Records bounded process diagnostics','Heartbeats and metrics → rotating JSONL','Node worker threads and filesystem','Logging failure or event loop stall'],
  'desktop/piper-service.cjs':['Coordinates local Piper speech','Text → audio synthesis','Piper worker process','Missing model or worker exit'],
  'desktop/piper-worker.py':['Runs Piper synthesis','Text → audio samples','Python and Piper runtime','Missing voice model or synthesis failure'],
  'desktop/speech-service.cjs':['Coordinates speech synthesis','Text → worker result','Speech worker','Worker startup failure'],
  'desktop/speech-worker.cjs':['Runs speech synthesis off the main thread','Speech request → audio','Node worker and speech runtime','Model load failure'],
  'desktop/neural-speech.cjs':['Integrates neural speech generation','Text and voice → audio','Speech model runtime','Model unavailable'],
  'src/main.jsx':['Coordinates workspace navigation and shared state','HTTP and socket events → rendered workspace','React, local API and component modules','Disconnected socket or stale state'],
  'src/ComposerInput.jsx':['Collects prompts and context selections','Keyboard and attachment input → submitted prompt','Composer helpers and React','Invalid or oversized context'],
  'src/ComposerAddMenu.jsx':['Offers composer attachment actions','User selection → attachment action','Composer UI','Unavailable action'],
  'src/ModelSelector.jsx':['Selects agent and model','Catalog and user selection → model choice','Provider catalogs','Missing or unsupported model'],
  'src/ProviderSettings.jsx':['Configures model providers','Provider form → host configuration','Provider API','Invalid endpoint or locked vault'],
  'src/CustomAgentsWorkspace.jsx':['Edits custom agent definitions','Instruction edits → agent records','Custom agent API','Protected or invalid definition'],
  'src/DeepResearchWorkspace.jsx':['Hosts research management UI','Research state → run controls','Deep Research API','Run interrupted or unavailable'],
  'src/DeepResearchPanel.jsx':['Displays and controls research runs','Run events → report and controls','Research API','Incomplete run or export failure'],
  'src/CouncilPanel.jsx':['Displays model discussions','Discussion requests → result view','Council API','Partial model response'],
  'src/LibraryWorkspace.jsx':['Browses and edits saved materials','Library records → searchable workspace','Library API','Missing file or invalid content'],
  'src/LibraryModal.jsx':['Saves material to the library','Selected content → library item','Library API','Invalid item or oversized attachment'],
  'src/SoloDevWorkspace.jsx':['Manages clients, repositories and invoices','Form edits → revisioned Solo Dev records','Solo Dev API','Stale revision or invalid invoice'],
  'src/SoloDevSettings.jsx':['Configures Solo Dev company profile','Company form → profile settings','Solo Dev API','Invalid company fields'],
  'src/ProfileBackupSettings.jsx':['Coordinates backup and restore UI','Backup selections → staged restore','Profile backup API','Invalid archive or pending restart'],
  'src/ConnectionsPanel.jsx':['Manages service connections','Provider actions → connection status and content','Connections API','Expired authorization'],
  'src/ProjectOverview.jsx':['Presents project metadata and actions','Project state → overview','Project API','Missing folder'],
  'src/ProjectMemory.jsx':['Edits project memory','Memory edits → scoped records','Project memory API','Project unavailable'],
  'src/Editor.jsx':['Edits project files and reviews changes','Text changes → draft and save requests','Monaco and file API','Revision conflict'],
  'src/Terminal.jsx':['Displays interactive host terminals','PTY events → terminal output','xterm and WebSocket','PTY exit or connection loss'],
  'src/MobilePairing.jsx':['Pairs and revokes phones','Pairing actions → QR and device list','Mobile API and desktop bridge','Expired pairing code'],
  'src/SelfEditPanel.jsx':['Reviews and activates frontend candidates','Build and review actions → release state','Self-edit API','Build failure or stale candidate'],
  'src/TriggerPanel.jsx':['Configures background triggers','Trigger form → scheduled jobs','Trigger API','Invalid schedule'],
  'src/Inbox.jsx':['Displays review and update items','Review actions → decisions','Inbox API','Missing or already changed item'],
  'src/ArtifactRuntime.jsx':['Runs isolated artifact previews','Artifact content → preview frame','Browser runtime','Unsupported content or frame error'],
  'standalone/main.jsx':['Coordinates standalone chat and settings','Local state and provider streams → device UI','React and standalone modules','Storage or provider failure'],
  'standalone/pi-agent.js':['Runs standalone Pi turns','Prompt and provider → streamed messages','Pi SDK and provider APIs','Provider rejection'],
  'standalone/vault.js':['Encrypts local connection credentials','Passphrase and connections → encrypted storage','Web Crypto and localStorage','Wrong passphrase or unavailable crypto'],
  'standalone/stream.js':['Processes standalone model streams','Network response → chat updates','Fetch and stream helpers','Interrupted response'],
  'standalone/link-context.js':['Handles paired host context','Pairing information → host requests','Host HTTP and WebSocket','Expired or revoked device'],
  'android/app/src/main/java/za/co/goodstuff/work/MainActivity.java':['Hosts the Android WebView and native bridge','Android intents and web requests → device actions','Android WebView and OS APIs','Missing WebView or denied permission'],
  'android/app/src/main/java/za/co/goodstuff/work/CaptureProvider.java':['Provides temporary capture file access','Capture URI → scoped file access','Android content provider','Invalid or inaccessible URI']
};
Object.assign(modules,surfaces);
const escape = x=>String(x).replaceAll('|','\\|').replaceAll('\n',' ');
const code = x=>'\x60'+escape(x)+'\x60';
const human = file=>path.basename(file).replace(/\.[^.]+$/,'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replaceAll('-',' ').toLowerCase();
function purpose(file) {
  if(modules[file])return modules[file][0];
  if(file.startsWith('documentation-site/vendor/'))return 'Provides the bundled Mermaid runtime or its license';
  if(file.startsWith('tests/'))return 'Verifies '+human(file).replace(/^ui /,'UI behavior for ').replace(/ test$/,'')+' behavior';
  if(file.endsWith('.css'))return 'Styles '+human(file)+' surfaces';
  if(file.startsWith('src/file-icons/'))return 'Provides '+human(file)+' file-type icon';
  if(file.startsWith('src/'))return 'Implements '+human(file)+' workspace UI behavior';
  if(file.startsWith('standalone/'))return 'Implements '+human(file)+' for the independent client';
  if(file.startsWith('desktop/'))return 'Provides desktop '+human(file)+' integration';
  if(file.startsWith('android/'))return 'Defines Android '+human(file)+' behavior or build configuration';
  if(file.startsWith('public/'))return 'Provides bundled '+human(file)+' asset';
  if(file.startsWith('docs/'))return 'Documents '+human(file);
  if(file.startsWith('documentation-site/'))return 'Provides documentation '+human(file)+' tooling or presentation';
  return 'Defines '+human(file)+' project configuration or guidance';
}
function symbols(file) {
  if(file.startsWith('documentation-site/vendor/'))return [];
  if(!/\.(mjs|cjs|jsx|js|java|py)$/.test(file))return [];
  const s=read(file);
  let matches=[...s.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let)\s+(\w+)/g)];
  if(!matches.length)matches=[...s.matchAll(/^(?:async\s+)?(?:function|class|def)\s+(\w+)/gm)];
  if(file.endsWith('.java'))matches=[...s.matchAll(/\bclass\s+(\w+)/g)];
  return matches.map(m=>m[1]+' L'+(s.slice(0,m.index).split('\n').length));
}
function dependencies(file){
  if(!/\.(mjs|cjs|jsx|js)$/.test(file))return [];
  return [...new Set([...read(file).matchAll(/(?:\bfrom\s*|\brequire\(\s*|\bimport\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]))];
}
function inferredSurface(file){
  const deps=dependencies(file);
  const layer=file.startsWith('src/')||file.startsWith('standalone/')?'UI props, user input or local state → rendered view or action':
    file.startsWith('tests/')?'Fixtures and test inputs → assertions':
    file.startsWith('documentation-site/')?'Markdown or browser input → documentation output':
    'Source or configuration → build or runtime behavior';
  const failure=file.startsWith('tests/')?'Failed assertion or missing test prerequisite':
    file.startsWith('src/')||file.startsWith('standalone/')?'Invalid state, unavailable service or rendering error':
    'Invalid input or unavailable dependency';
  return [purpose(file),layer,deps.length?deps.join(', '):'Platform or local module',failure];
}
const runtimeFiles=files.filter(f=>/\.(mjs|cjs|jsx|js|java|py)$/.test(f)&&!modules[f]&&!f.startsWith('tests/')&&!f.startsWith('documentation-site/vendor/'));
const inv = ['| Component | Responsibility | Inputs/Outputs | Dependencies | Failure modes |','| --- | --- | --- | --- | --- |',
 ...Object.entries(modules).filter(([file])=>files.includes(file)).map(([file,values])=>'| '+code(file)+' | '+values.map(escape).join(' | ')+' |'),
 ...runtimeFiles.map(file=>'| '+code(file)+' | '+inferredSurface(file).map(escape).join(' | ')+' |')];
const index = ['| File | Responsibility | Entry points and lines |','| --- | --- | --- |',
 ...files.filter(f=>f!=='documentation-site/dist').map(file=>'| '+code(file)+' | '+escape(purpose(file))+' | '+(symbols(file).map(code).join(', ')||'—')+' |')];
const dispatcher=read('server/index.mjs').split(/\r?\n/);
const routes=new Map();
dispatcher.forEach((line,i)=>{
  for(const match of line.matchAll(/['"](\/api\/[^'"]+)['"]/g)){
    const route=match[1];
    if(!routes.has(route))routes.set(route,[]);
    const methods=[...line.matchAll(/req\.method\s*(?:===|!==)\s*['"]([A-Z]+)['"]/g)].map(m=>m[1]);
    for(const list of line.matchAll(/\[([^\]]+)\]\.includes\(req\.method\)/g))
      methods.push(...[...list[1].matchAll(/['"]([A-Z]+)['"]/g)].map(m=>m[1]));
    let end=i+1;
    while(end<dispatcher.length&&!/^ {2,3}(?:if\s*\(|try\s*\{|return\s|\})/.test(dispatcher[end]))end++;
    const handler=dispatcher.slice(i,end).join('\n');
    const fields=[...handler.matchAll(/\bb\.(\w+)/g)].map(m=>'body.'+m[1]);
    fields.push(...[...handler.matchAll(/searchParams\.get\(['"]([^'"]+)['"]\)/g)].map(m=>'query.'+m[1]));
    const statuses=[...handler.matchAll(/json\(res,\s*(\d{3})/g)].map(m=>m[1]);
    routes.get(route).push({line:i+1,methods:[...new Set(methods)],fields,statuses});
  }
});
const api=['| Path literal | Methods | Directly read fields | JSON status codes | Dispatcher lines |','| --- | --- | --- | --- | --- |',
 ...[...routes].sort(([a],[b])=>a.localeCompare(b)).map(([route,uses])=>'| '+code(route)+' | '+([...new Set(uses.flatMap(x=>x.methods))].join(', ')||'See handler')+' | '+([...new Set(uses.flatMap(x=>x.fields))].map(code).join(', ')||'See handler')+' | '+([...new Set(uses.flatMap(x=>x.statuses))].sort().join(', ')||'See handler')+' | '+[...new Set(uses.map(x=>x.line))].join(', ')+' |')];
let doc=read('readdoc.md');
for(const [name,lines] of Object.entries({inventory:inv,files:index,routes:api})){
  const start='<!-- GENERATED:'+name+':start -->',end='<!-- GENERATED:'+name+':end -->';
  const a=doc.indexOf(start),b=doc.indexOf(end);
  if(a<0||b<a)throw Error('Missing markers: '+name);
  doc=doc.slice(0,a)+start+'\n\n'+lines.join('\n')+'\n\n'+doc.slice(b);
}
if(process.argv.includes('--check')){
  if(doc!==read('readdoc.md')){console.error('Source inventories are stale. Run node documentation-site/inventory.mjs');process.exit(1);}
}else fs.writeFileSync(path.join(root,'readdoc.md'),doc);
console.log('Indexed '+files.length+' files and '+routes.size+' API path literals.');
