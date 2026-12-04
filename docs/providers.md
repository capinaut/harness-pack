# Data Provider connections

The pack connects to Data Providers that implement the [Capinaut Data Provider Protocol](https://github.com/capinaut/protocol) 0.x: MCP (Streamable HTTP for remote providers, stdio for local ones), eight core tools (`describe_provider`, `resolve`, `get_issuer`, `list_filings`, `search_documents`, `read_document`, `list_concepts`, `get_facts`) plus optional capabilities (`get_prices`/`get_fx`, `get_estimates`, `list_events`), and a `source` block on every result.

Two connections ship. `capinaut install` writes both by default; `--providers ceewire` or `--providers sec` picks one, and `capinaut uninstall` removes both along with the skills (with `--providers`, only the named connections, and the skills stay). If your config already has a `ceewire` or `sec` server that isn't the pack's, install stops without writing anything; leave that provider out with `--providers`, or replace it with `--force` (Claude Code only; for Codex, remove it from config.toml yourself). The skills pick the provider whose `describe_provider` Regions cover the company.

## CEEWire (shipped)

Central and Eastern Europe and Turkey. Remote, with your API key. Connection name `ceewire`.

| Harness | Where | Config |
|---|---|---|
| Claude Code plugin | `plugins/capinaut/.mcp.json` | `{"type": "http", "url": "https://mcp.ceewire.com/mcp", "headers": {"Authorization": "Bearer ${CEEWIRE_API_KEY}"}}` |
| Claude Code (installer) | `~/.claude.json` or `<project>/.mcp.json` | same entry under `mcpServers.ceewire` |
| Codex (installer) | `$CODEX_HOME/config.toml` or `<project>/.codex/config.toml` | `[mcp_servers.ceewire]` with `url` and `bearer_token_env_var = "CEEWIRE_API_KEY"` |

The key is only ever referenced through `CEEWIRE_API_KEY`. Claude Code expands `${CEEWIRE_API_KEY}` when it connects, and Codex reads the variable named in `bearer_token_env_var`. If you paste the key into `capinaut install`, it goes to `~/.config/capinaut/env` (mode 600), which your shell profile sources. It never goes into a harness config or a project folder.

## Capinaut SEC (shipped)

US companies, from SEC EDGAR filings and XBRL facts. The reference provider [`capinaut/provider-sec`](https://github.com/capinaut/provider-sec) runs **locally** on your machine (`capinaut-sec serve --stdio`, started by the harness), needs no API key and talks only to sec.gov. Its tools carry `provider=capinaut-sec` in their source blocks.

The connection is named `sec`, so its tools appear as `mcp__sec__<tool>` (installer) or `mcp__plugin_capinaut_sec__<tool>` (plugin) in Claude Code, and as `sec` tools in Codex.

| Harness | Where | Config |
|---|---|---|
| Claude Code plugin | `plugins/capinaut/.mcp.json` | `{"type": "stdio", "command": "uvx", "args": ["--from", "git+https://github.com/capinaut/provider-sec@v0.1.0", "capinaut-sec", "serve", "--stdio"], "env": {"CAPINAUT_SEC_IDENTITY": "${CAPINAUT_SEC_IDENTITY}"}}` |
| Claude Code (installer) | `~/.claude.json` or `<project>/.mcp.json` | same entry under `mcpServers.sec` |
| Codex (installer) | `$CODEX_HOME/config.toml` or `<project>/.codex/config.toml` | `[mcp_servers.sec]` with `command = "uvx"`, the same `args`, `env_vars = ["CAPINAUT_SEC_IDENTITY"]` and `startup_timeout_sec = 60` |

**Requirements.** [uv](https://docs.astral.sh/uv/getting-started/installation/) and, until the provider is on PyPI, git on your `PATH` (the harness runs `uvx`, which fetches and caches the server and Python 3.11+ on first start). `capinaut install` warns when either is missing.

**First start.** The first `uvx` run downloads a few hundred MB (the server, its dependencies and possibly Python), which can outlast Claude Code's MCP startup timeout. Warm the cache once with `uvx --from git+https://github.com/capinaut/provider-sec@v0.1.0 capinaut-sec --help`, or start Claude Code that first time with `MCP_TIMEOUT=120000`. Codex gets `startup_timeout_sec = 60` in its config.

**Your SEC identity.** SEC [requires every automated client](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) to send a name and contact email as its User-Agent, and blocks clients that don't. Set it to **your own** name and email in the shell you start the harness from:

```sh
export CAPINAUT_SEC_IDENTITY="Your Name you@example.com"
export CAPINAUT_SEC_MAX_RPS=8      # optional: requests per second to sec.gov, 1–10 (default 8)
```

The configs only reference the variable. Claude Code expands `${CAPINAUT_SEC_IDENTITY}` in `env` when it starts the server, and Codex forwards the variable through `env_vars` (Codex passes stdio servers only a default set of variables plus those listed). The value is never written into a harness config or a project. If you type it into `capinaut install`, it goes to `~/.config/capinaut/env` (mode 600) next to the key.

If the variable is unset, Claude Code still loads the config, shows `Missing environment variables: CAPINAUT_SEC_IDENTITY` in `claude mcp list`, and passes the literal text `${CAPINAUT_SEC_IDENTITY}`. The server then refuses to start with a message explaining the identity, and the connection shows as failed. In Codex, the server gets no identity and refuses to start the same way.

`CAPINAUT_SEC_MAX_RPS` reaches the server in Claude Code, which starts stdio servers with your environment. The Codex block forwards only the identity; the default rate is fine for interactive research.

**Command until PyPI.** The package isn't on PyPI yet, so the configs run it from git: `uvx --from git+https://github.com/capinaut/provider-sec@v0.1.0 capinaut-sec serve --stdio`. It is pinned to the provider's `v0.1.0` tag, so a later push to the provider can't change what runs on your machine; the pack bumps the tag when the provider releases. When it is published, the command becomes `uvx capinaut-sec serve --stdio` and the pack will switch to it; the connection name `sec` stays the same.

**Permissions.** `capinaut init` pre-approves the `mcp__sec` and `mcp__ceewire` tools in a research folder's `.claude/settings.json`, because Data Provider tools are read-only by protocol. The rules match by connection name, so they assume `sec` and `ceewire` are the pack's connections; if you have an unrelated MCP server named `sec`, rename it or remove those rules.

**Name.** SEC states that "EDGAR" is its registered trademark and may not be used in the trade name of an EDGAR-related business without a licence, so the provider is called Capinaut SEC. It is independent of the SEC. The connection is named `sec` rather than after the product, so any future rename won't change your configs, tool names or permission rules.

## Other providers

Any Capinaut-compatible provider works with the skills unchanged, because the skills call tools by their protocol names. Add it to your harness like any MCP server. The tools appear as `mcp__<name>__<tool>` in Claude Code and as `<name>` tools in Codex.
