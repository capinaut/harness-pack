# capinaut (Claude Code plugin)

The Claude Code packaging of the [Capinaut Harness Pack](../../README.md).

```text
/plugin install capinaut --marketplace capinaut/harness-pack
```

(or `/plugin marketplace add capinaut/harness-pack`, then `/plugin install capinaut@capinaut`)

- `skills/`: the six flow skills. **This folder is the single source of the skills**; the `capinaut` npm installer bundles a copy at publish time.
- `.mcp.json`: the CEEWire Data Provider connection (Streamable HTTP, `Authorization: Bearer ${CEEWIRE_API_KEY}`). Set `CEEWIRE_API_KEY` in the environment Claude Code starts from.

Skills appear as `/capinaut:deep-dive`, `/capinaut:thesis`, `/capinaut:monitor`, `/capinaut:decision`, `/capinaut:comps` and `/capinaut:memo`. The CEEWire tools appear as `mcp__plugin_capinaut_ceewire__<tool>`.

Use them inside a research folder created with `npx capinaut init <folder>` (standing instructions, Methods, Mandates and permission rules).

## Privacy

The plugin itself collects nothing and sends nothing anywhere. Tool calls go only to the Data Providers you connect (here CEEWire, with your key). Every Capinaut-compatible provider accepts the protocol's privacy baseline, declared in `describe_provider`: queries are used only to serve and bill you, and are never sold, shared or used for training. Field Notes are never sent to a provider.
