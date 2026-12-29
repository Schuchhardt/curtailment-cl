# curtailment-cl MCP server

Lets an assistant query the curtailment-cl dataset: hourly available solar energy, estimated from physics, for solar plants
all over Chile, next to the official reduction registry of the Coordinador Eléctrico Nacional. It is read-only, runs
locally over stdio and makes no network requests. It is an independent project, not affiliated with the Coordinador.

## Install

Needs Node 20 or later and the dataset in `../data` (or the folder in `CURTAILMENT_DATA`).

```sh
cd mcp
npm ci
npm run build
npm test      # starts the server and checks its figures against the files
```

## Configure

Replace `/path/to/curtailment-cl` with the absolute path of your clone.

**Claude Code**

```sh
claude mcp add curtailment-cl -- node /path/to/curtailment-cl/mcp/dist/index.js
```

**Claude Desktop**: in Settings, Developer, Edit Config (`claude_desktop_config.json`), then restart the app:

```json
{
  "mcpServers": {
    "curtailment-cl": {
      "command": "node",
      "args": ["/path/to/curtailment-cl/mcp/dist/index.js"],
      "env": { "CURTAILMENT_DATA": "/path/to/curtailment-cl/data" }
    }
  }
}
```

`env` is only needed when the data is somewhere else than `data/` in the clone.

## Tools

| Tool | What it answers |
| --- | --- |
| `list_plants` | Which plants exist, by region, name or coupled storage, with the error of each estimate |
| `plant_summary` | Injected, available (with band), registry and estimated gap of one plant, in total and by month |
| `hourly` | The hourly rows of one plant, at most 744 per call |
| `compare_registry` | Registry against estimated gap, for the fleet or a plant, by month or hour of day |
| `gate_status` | The four validation gates and what each result means |
| `siting_rank` | Busbars ranked by hours of near-zero price, or by cost for a load running N hours a day |
| `siting_busbar` | The full price profile of one busbar |

Questions to try: "How does the registry compare with the estimated gap by hour of day?", "Summarise the largest plant in Atacama",
"Where would a load that runs 10 hours a day pay the least for energy?"

## Reading the results

- Results of the first five tools carry the gate status and a caveat. Unless `all_gates_pass` is true, available minus injected is an
  unexplained gap, not curtailment. It says nothing about anyone's intent. Fields named `physical_*` hold that estimated gap.
- `low` and `high` are 5-95 % bounds of the hourly error. For sums the bounds are added up, which gives a band wider than 90 %.
- The gap is given separately for hours with a registry entry and for zero-price hours without one. Days without output and partial
  outages count in neither.
- Dates are local (America/Santiago), hours go from 1 to 24 and name the end of the hour. `end_utc` is the same instant in UTC.
- Lists come as `columns` plus `rows`. Every capped list states the total, the number returned and the cap.
- Siting results use marginal cost only: no transmission, capacity or contract charges.
- Files are read on each call, so a rebuilt dataset needs no restart. Rebuild all files together: the gates describe the hourly data they
  were computed from. If they do not cover every month of it, results say so and `all_gates_pass` is false.

No dataset? The main README has a sample that needs no key ("Probar sin key, con la muestra").
