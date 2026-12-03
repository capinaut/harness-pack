# capinaut

Installer for the [Capinaut Harness Pack](https://github.com/capinaut/harness-pack): fundamental research skills (`deep-dive`, `thesis`, `monitor`, `decision`, `comps`, `memo`), the CEEWire Data Provider connection, and research folders in the Capinaut research folder format.

```sh
npx capinaut install --harness codex            # or --harness claude
npx capinaut init ~/research                    # a research folder with Methods, Mandates and rules
npx capinaut add-skills anthropics/skills       # skills from any git repo or folder
npx capinaut check ~/research                   # validate citations and structure
```

The API key is never written to disk by `install`: configs reference the `CEEWIRE_API_KEY` environment variable.

Requires Node.js 22.18 or later. Apache-2.0.
