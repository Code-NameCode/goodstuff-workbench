# Deep Research

Open **Deep Research** in the left sidebar above Inbox. Select General research or a project. Research runs on the Workbench host while it is running. Navigating to another workspace leaves the run active. The sidebar shows the number of active runs. Interrupted runs can be resumed from history.

The research planner, source researcher, evidence verifier and report writer have dedicated roles. Expand **Research agents** before starting to choose a model for each role. Each run retains its model assignments.

## Setup

1. Configure a model in the existing provider settings.
2. DuckDuckGo is the default search provider and needs no API key. It reads the public HTML results page, which can change or rate-limit requests. Searches stop if DuckDuckGo requests a verification challenge. You can optionally configure Brave Search in **Settings & templates**. Desktop uses the system secret store when available. Alternatively set `BRAVE_SEARCH_API_KEY` in the host environment. Headless encrypted key storage requires `WORKBENCH_VAULT_KEY`.
3. Choose a mode, model and question, then start research. Search queries go to the selected search provider and evidence excerpts go to the selected model provider. Model usage may incur charges. Brave may also charge for searches.

The three modes start with 1, 3 and 5 investigation rounds. Each has its own editable report template and bounded search and document limits. A run can take up to 20 minutes per attempt. Model calls, search calls and estimated tokens are capped across resumes. The token count is an estimate, and actual provider billing may differ.

## Your templates

The default layouts use Goodstuff Work banners. Quick Research includes the answer, question, key facts, confidence and sources. Deep Research includes findings, a verification log, disagreements and next steps. Enhanced Research uses its branded header above the executive summary, objective, findings, options, recommendations, methodology, limitations, references and resource usage. Export with assets for an offline Markdown report with its banner.

In **Settings & templates**, select a mode to edit its name, sections, instructions and Markdown layout. You can import a Markdown file. Use `{{title}}` once and each section placeholder once, including `{{sources}}`. Branded layouts also support `{{prepared_for}}`, `{{author}}`, `{{date}}` and `{{confidentiality}}`. Set the title, recipient, author and confidentiality under **Report details** before starting a run. Unspecified values remain labeled as such. Generic custom layouts support the metadata sections `scope`, `limitations` and `questions`. Rearrange placeholders to change the output order.

Saving creates a version. Existing runs retain the version they started with. Load a previous version or the starter and save it to restore it. Existing template versions are retained when the branded defaults are introduced. The template library is shared across projects on the host. Export Markdown alone or use **Export with assets** to download a ZIP containing the report and its banner and logo. Extract the files together to preserve the banner link.

Budget entries reflect tracked searches, documents and elapsed time. Money and AI credits remain untracked. Confidence and source-domain counts are heuristic indicators and do not establish independent corroboration.

## Evidence and limits

The engine searches public pages, reads bounded text and searchable PDFs, checks quoted passages against retrieved text, reviews claims and cross-checks selected report claims against other retrieved sources. Inspect the evidence in the report panel. Single-source claims are labeled. A model review can still make mistakes, and multiple sources may repeat the same underlying information. Check important conclusions against primary sources.

Search failures and interrupted runs remain visible in history. Resume restarts from the last completed investigation round and retains cumulative usage. Sources behind logins, scanned PDFs and inaccessible pages may be unavailable. Standalone Android execution and a hosted always-on worker are outside this implementation.
