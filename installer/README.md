# capinaut

Installer for the [Capinaut Harness Pack](https://github.com/capinaut/harness-pack): fundamental research skills (`deep-dive`, `thesis`, `monitor`, `decision`, `comps`, `memo`), the Data Provider connections (CEEWire for Central and Eastern Europe and Turkey, Capinaut EDGAR for US companies), and research folders in the Capinaut research folder format.

```sh
npx capinaut install --harness codex            # or --harness claude; --providers ceewire|sec for one
npx capinaut init ~/research                    # a research folder with Methods, Mandates and rules
npx capinaut add-skills anthropics/skills       # skills from any git repo or folder
npx capinaut check ~/research                   # validate citations and structure
```

Configs reference the `CEEWIRE_API_KEY` and `CAPINAUT_EDGAR_IDENTITY` environment variables; their values are never written into a config. The `sec` connection runs locally with `uvx` ([uv](https://docs.astral.sh/uv/)).

Requires Node.js 22.18 or later. Apache-2.0.
