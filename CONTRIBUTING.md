# Contribuir

[English below](#contributing)

No hace falta saber programar. Lo que más ayuda es que alguien que conoce una central revise sus datos.

| Quiero… | Dónde |
|---|---|
| Corregir los datos de una central | [Formulario de corrección](https://github.com/Schuchhardt/curtailment-cl/issues/new?template=plant-data.yml) |
| Avisar de un error en una cifra, el sitio o el código | [Formulario de error](https://github.com/Schuchhardt/curtailment-cl/issues/new?template=bug.yml) |
| Cuestionar el método o preguntar algo | [Issue en blanco](https://github.com/Schuchhardt/curtailment-cl/issues/new) |
| Cambiar código o documentos | Un pull request, con las reglas de abajo |

Los issues son públicos. No pegues claves, contratos, datos personales ni información confidencial de una empresa. Puedes escribir en español o en inglés.

## Reglas del proyecto

1. **El registro oficial nunca entra a la estimación.** Solo se usa para comparar.
2. **Los límites de las pruebas de validación no se mueven para que una pase.** Si falla, se publica que falla.
3. **Mientras no pasen las cuatro pruebas, se habla de brecha no explicada**, no de vertimiento.
4. **Las diferencias se publican con su banda** y en tono neutral. Una brecha no dice nada sobre la intención de nadie.
5. **Las claves de las API nunca entran al repositorio.** Van en `.env`, que está fuera de git.

**El modelo está congelado hasta la prueba con diciembre de 2026**, cuyos datos deberían aparecer hacia el 20 de enero de 2027. Las ideas para mejorarlo son bienvenidas como issue, pero no se incorporan antes de publicar esa prueba. Las reglas están en [DECEMBER_2026_PROTOCOL.md](docs/DECEMBER_2026_PROTOCOL.md).

## Preparar y probar

Los comandos están [abajo, en inglés](#set-up-and-test). No necesitan clave.

---

## Contributing

You do not need to code. What helps most is someone who knows a plant checking its data.

| I want to… | Where |
|---|---|
| Correct the data of a plant | [Correction form](https://github.com/Schuchhardt/curtailment-cl/issues/new?template=plant-data.yml) |
| Report an error in a figure, the site or the code | [Bug form](https://github.com/Schuchhardt/curtailment-cl/issues/new?template=bug.yml) |
| Question the method or ask something | [Blank issue](https://github.com/Schuchhardt/curtailment-cl/issues/new) |
| Change code or documents | A pull request, following the rules below |

Issues are public. Do not paste keys, contracts, personal data or a company's confidential information. Spanish and English are both fine.

### Project rules

1. **The official registry never enters the estimate.** It is only used for comparison.
2. **Gate limits are not moved to make a gate pass.** If one fails, the failure is published.
3. **Until all four gates pass, a difference is an unexplained gap**, not curtailment.
4. **Differences are published with their band**, in neutral terms. A gap says nothing about anyone's intent.
5. **API keys never enter the repository.** They go in `.env`, which git ignores.

**The model is frozen until the December 2026 test**, whose data should appear around 20 January 2027. Ideas to improve it are welcome as issues, but none goes in before that test is published. The rules are in [DECEMBER_2026_PROTOCOL.md](docs/DECEMBER_2026_PROTOCOL.md).

### Set up and test

You need [uv](https://docs.astral.sh/uv/). These run on the frozen sample, with no network data and no key:

```sh
uv sync
uv run ruff check curtailment_cl tools tests
uv run pytest -q
```

For `web/` and `mcp/` you also need Node 22 and a dataset in `data/`. If you have none, load the sample first; **it overwrites files in `data/`**, so skip this if you built the full dataset:

```sh
mkdir -p data
cp -r fixtures/hourly fixtures/plants.parquet fixtures/plants.csv data/
uv run curtailment gates && uv run curtailment findings
uv run python -m curtailment_cl.export
(cd mcp && npm ci && npm test)
(cd web && npm ci && npm run build && npm test)     # needs Playwright with Chromium
```

### Before you open a pull request

- Code, comments and commits in English. Text on the site goes in both languages: `t("español", "English")`.
- Plant corrections go in [`curtailment_cl/overrides.json`](curtailment_cl/overrides.json), with a public source in the pull request.
- Do not type result figures by hand. The results tables in the README come from `tools/render_readme.py`.
- If a change moves a published figure, say which one, from what to what, and why.

Code contributions are published under the [MIT](LICENSE) licence and data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
