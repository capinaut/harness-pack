# Data Provider connections

The pack connects to Data Providers that implement the [Capinaut Data Provider Protocol](https://github.com/capinaut/protocol) 0.x: MCP over Streamable HTTP, eight core tools (`describe_provider`, `resolve`, `get_issuer`, `list_filings`, `search_documents`, `read_document`, `list_concepts`, `get_facts`) plus optional capabilities (`get_prices`/`get_fx`, `get_estimates`, `list_events`), and a `source` block on every result.

## CEEWire (shipped)

Central and Eastern Europe and Turkey. Remote, with your API key.

| Harness | Where | Config |
|---|---|---|
| Claude Code plugin | `plugins/capinaut/.mcp.json` | `{"type": "http", "url": "https://mcp.ceewire.com/mcp", "headers": {"Authorization": "Bearer ${CEEWIRE_API_KEY}"}}` |
| Claude Code (installer) | `~/.claude.json` or `<project>/.mcp.json` | same entry under `mcpServers.ceewire` |
| Codex (installer) | `$CODEX_HOME/config.toml` or `<project>/.codex/config.toml` | `[mcp_servers.ceewire]` with `url` and `bearer_token_env_var = "CEEWIRE_API_KEY"` |

The key is only ever referenced through `CEEWIRE_API_KEY`. Claude Code expands `${CEEWIRE_API_KEY}` when it connects, and Codex reads the variable named in `bearer_token_env_var`. If you paste the key into `capinaut install`, it goes to `~/.config/capinaut/env` (mode 600), which your shell profile sources. It never goes into a harness config or a project folder.

## Capinaut EDGAR (planned)

TODO: the reference provider `capinaut/provider-edgar` (US SEC data, local, no key) doesn't exist yet. When it ships, it will be added as a local server:

```json
{
  "mcpServers": {
    "edgar": { "type": "stdio", "command": "npx", "args": ["-y", "@capinaut/provider-edgar"] }
  }
}
```

The package name and command above are placeholders, and nothing in the pack enables this entry yet.

## Other providers

Any Capinaut-compatible provider works with the skills unchanged, because the skills call tools by their protocol names. Add it to your harness like any MCP server. The tools appear as `mcp__<name>__<tool>` in Claude Code and as `<name>` tools in Codex.
