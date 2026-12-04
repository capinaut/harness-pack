# capinaut (Claude Code plugin)

The Claude Code packaging of the [Capinaut Harness Pack](../../README.md).

```text
/plugin install capinaut --marketplace capinaut/harness-pack
```

(or `/plugin marketplace add capinaut/harness-pack`, then `/plugin install capinaut@capinaut`)

- `skills/`: the six flow skills. **This folder is the single source of the skills**; the `capinaut` installer bundles a copy when it is packed.
- `.mcp.json`: the Data Provider connections. Set the variables for the ones you use in the environment Claude Code starts from:
  - `ceewire`: CEEWire (Central and Eastern Europe and Turkey), Streamable HTTP with `Authorization: Bearer ${CEEWIRE_API_KEY}`.
  - `sec`: Capinaut SEC (US companies), a local stdio server that Claude Code starts with `uvx` (install [uv](https://docs.astral.sh/uv/)). It needs `CAPINAUT_SEC_IDENTITY`, your name and email, which SEC requires as the User-Agent. See [docs/providers.md](../../docs/providers.md).

Skills appear as `/capinaut:deep-dive`, `/capinaut:thesis`, `/capinaut:monitor`, `/capinaut:decision`, `/capinaut:comps` and `/capinaut:memo`. The tools appear as `mcp__plugin_capinaut_ceewire__<tool>` and `mcp__plugin_capinaut_sec__<tool>`.

Use them inside a research folder created with `capinaut init <folder>` (the installer; see the [pack README](../../README.md)) (standing instructions, Methods, Mandates and permission rules).

## Privacy

The plugin itself collects nothing and sends nothing anywhere. Tool calls go only to the Data Providers you connect (here CEEWire, with your key, and the Capinaut SEC server on your own machine, which calls only sec.gov). Every Capinaut-compatible provider accepts the protocol's privacy baseline, declared in `describe_provider`: queries are used only to serve and bill you, and are never sold, shared or used for training. Field Notes are never sent to a provider.
