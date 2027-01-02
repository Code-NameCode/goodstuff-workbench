# External MCP servers

Goodstuff Work can connect the built-in Pi agent to external Model Context Protocol servers. Existing CLI agents retain their own MCP configuration. The existing outbound MCP server is unchanged.

## Configure

Open Settings → MCP Servers on the desktop host. Create the configuration if needed, edit the displayed file, and select Reload configuration. The default is `~/.workbench/mcp.json` (or the directory set by `WORKBENCH_DATA`). An absolute `WORKBENCH_MCP_CONFIG` overrides the file location. Repository files are never automatically executed.

Example stdio and remote configurations

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "C:/Projects/example"]
    },
    "remote": {
      "type": "streamable-http",
      "url": "https://mcp.example.com/mcp",
      "headers": {"Authorization": "Bearer ${MCP_TOKEN}"}
    }
  }
}
```

Set referenced environment variables in the environment of the Workbench host before starting it. The `${NAME}` syntax also works in command arguments and the `env` object. For a local executable such as uvx, use `{"command":"uvx","args":["your-server"]}`. On Windows, npx is resolved through its Node installation. Other .cmd and .bat shims must be replaced with their executable and arguments. An optional `cwd` is resolved relative to the configuration file.

Streamable HTTP is the default for URL entries. Set `"type": "sse"` for a legacy SSE-only server. Remote endpoints require HTTPS. For a trusted loopback server, set `"allowLocal": true` explicitly and use a loopback address such as `http://127.0.0.1:8000/mcp`. Redirects and access to private network addresses are blocked. OAuth authorization flows are not supported in this version; use server-supported headers where applicable.

## Connect and use

Select Connect, review the advertised tools, and enable only the tools you want Pi to use. Mark a tool as allowed in plan mode only after independently confirming it is read-only. Up to 24 tools can be enabled at once. A changed configuration or input schema invalidates the corresponding grants. Disconnect stops the connection and disables automatic reconnect.

Resources and prompts can be previewed in Settings. Insert a preview into the message composer for review before sending. Tool output is treated as untrusted text, known configured secrets are redacted, and binary output is omitted. Redaction is best effort, so avoid granting servers access to sensitive data unnecessarily.

Local servers run with the host user's permissions. Review commands, package provenance, directories and remote endpoints before connecting. Configuration management is restricted to the local desktop host. Server credentials are not shown in the settings UI.
