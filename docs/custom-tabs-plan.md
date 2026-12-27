# Custom tabs for the workspace panel

Add an Add New entry to the right panel so people and agents can create persistent interactive tabs. Start with a freeform whiteboard and a task list, with a registry for future types.

## In scope

- Add a creation screen with a description and Whiteboard and To-Do List templates.
- Support custom names and icons, persistent state, and live updates in both directions.
- Provide create_tab, list_tabs, read_tab, update_tab, and delete_tab to agents and a matching application API.
- Whiteboard supports movable text, sticky notes, shapes and connections, with pan and zoom on a freeform canvas.
- To-Do List supports adding and editing tasks, priority, status and completion.
- Use a renderer registry and validated data schemas for future tab types.
- Custom tabs belong to the selected project and are available to that project's agents. Switching projects switches the visible custom tabs.
- Descriptions configure layouts and content using registered types. New renderer code is outside the creation flow.

## Proposed design

The current panel keeps tabs in renderer localStorage and has a fixed list of types in src/main.jsx. The server already has atomic workspace storage and WebSocket state broadcasts in server/index.mjs. Move custom tab content to server storage and broadcast changes to connected clients. Keep existing panel tabs working as they do today.

Use a registry mapping each type to its schema, default state, allowed operations and React renderer. Generate a name and initial state from the description using the configured model when available, with template creation available without a model. Validate generated state before saving. A proposed revision check and item operations will prevent silent overwrites when a user and agent edit together.

## Files to create or modify

| File | Planned responsibility |
| --- | --- |
| `src/main.jsx` | Add New entry, custom tab navigation and panel integration. |
| `src/custom-tabs/registry.jsx` | Register type renderers and icons. |
| `src/custom-tabs/CreateTab.jsx` | Description, templates and creation flow. |
| `src/custom-tabs/Whiteboard.jsx` | Canvas, nodes, connectors, pan and zoom. |
| `src/custom-tabs/TodoList.jsx` | Task editing, priority, status and completion. |
| `src/custom-tabs/custom-tabs.css` | Responsive panel styles and controls. |
| `server/custom-tabs.mjs` | Persistent records, validation, revision checks and operations. |
| `server/custom-tab-schema.mjs` | Shared types and validation rules. |
| `server/custom-tab-tools.mjs` | Agent tool definitions and scoped execution. |
| `server/index.mjs` | Authenticated API, broadcasts and agent integration. |
| `server/pi-engine.mjs` | Register tools for Pi turns. |
| `server/browser-provider-config.mjs` | Evaluate extending the existing MCP configuration for external agents. |
| `server/agent-browser.mjs` | Reference for scoped tool transport; reuse its pattern where suitable. |
| `tests/custom-tabs.test.mjs` | Persistence, permissions, operations and concurrent edits. |
| `tests/ui-custom-tabs.mjs` | Creation, editing, sync and reload checks. |
| `ARCHITECTURE.md` | Document the API and extension process. |

## Verification

Verify creation and editing in both directions, reload persistence, project isolation, concurrent updates, invalid input and deletion. Check each supported agent adapter separately and document any runtime limits.

## Implementation steps for review

1. **Define the data contract.** Specify project-scoped tab IDs, names, icons, types, revisions and validated state. Define whiteboard nodes and edges and task items. Add tests for invalid data and project isolation.
2. **Build persistence and synchronization.** Add server-side storage, CRUD routes and item operations. Broadcast changes through the existing workspace connection. Reject stale writes and refresh the affected tab so edits can be retried safely. Verify persistence after a server restart.
3. **Add the renderer registry and creation screen.** Register Whiteboard and To-Do List, add the panel's Add New entry, and support template selection and descriptions. Validate initial state before saving. Keep existing built-in tabs available and switch custom tabs with the selected project.
4. **Implement the editors.** Provide whiteboard pan, zoom, node creation, dragging, editing and connections. Provide task creation, editing, priority, status and completion. Send edits through the shared operations and apply incoming updates in the UI.
5. **Connect agent tools.** Expose create_tab, list_tabs, read_tab, update_tab and delete_tab with schemas and project-scoped access. Register them for supported agent runtimes and reuse the existing scoped transport where appropriate. Verify that one project's agent cannot access another project's tabs.
6. **Test end to end.** Exercise user and agent edits in both directions, concurrent edits, reloads, deletion and project switching. Run the existing test and build commands, and verify the panel in the UI where the available environment permits.
7. **Document extension points.** Update the architecture documentation with the tool contracts, supported runtimes, and steps for registering another tab type. Record any runtime or UI verification limits.
