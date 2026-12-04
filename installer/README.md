# capinaut

Installer for the [Capinaut Harness Pack](https://github.com/capinaut/harness-pack): fundamental research skills (`deep-dive`, `thesis`, `monitor`, `decision`, `comps`, `memo`), the Data Provider connections (CEEWire for Central and Eastern Europe and Turkey, Capinaut SEC for US companies), and research folders in the Capinaut research folder format.

```sh
npm install -g https://github.com/capinaut/harness-pack/releases/download/v0.1.0/capinaut-0.1.0.tgz
capinaut install --harness codex            # or --harness claude; --providers ceewire|sec for one
capinaut init ~/research                    # a research folder with Methods, Mandates and rules
capinaut add-skills anthropics/skills       # skills from any git repo or folder
capinaut check ~/research                   # validate citations and structure
```

It is not on the npm registry: install it from the tarball on a [GitHub release](https://github.com/capinaut/harness-pack/releases). Don't run `npx capinaut`: the `capinaut` name on npm is not Capinaut's.

Configs reference the `CEEWIRE_API_KEY` and `CAPINAUT_SEC_IDENTITY` environment variables; their values are never written into a config. The `sec` connection runs locally with `uvx` ([uv](https://docs.astral.sh/uv/)).

Requires Node.js 22.18 or later. Apache-2.0.
