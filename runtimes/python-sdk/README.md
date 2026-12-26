# Janus Python SDK (v0.1)

Minimal append-only event logger for Janus governance demos.
No external dependencies.

[Janus Core Lite v0.2 Stable](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md) is the normative reference for Framework guidance. The SDK is illustrative and makes no claim of Core Lite conformity. Its legacy output labels (`E+` and `E-`) summarize observed and missing expectations in the demo. Core §5 defines evidence, including the conditions for verified omission. Entries labeled `OMISSION_DETECTED` use a simplified format that lacks fields required by [Core §6](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md#6-omission-detection) for a canonical omission event.

---

## Quick Start

Run from the root of a fresh checkout to reproduce the sample output. The demo writes `runtimes/python-sdk/janus/janus_events.jsonl` and keeps it between runs. Running the demo again in the same checkout appends events to that history and can change the output.

**Step 1 — Run the quickstart demo:**

```sh
python3 runtimes/python-sdk/quickstart.py
```

Expected output:

```
E+: ['event_ok']
E-: []
---
E+: ['event_ok']
E-: ['event_missing']
```

**Step 2 — View the governance report:**

```sh
python3 runtimes/python-sdk/janus/cli.py report
```

Expected output:

```
Janus Report
E+: ['event_ok']
E-: ['event_missing']
ECR: 50.0%
Status: ⚠️ Missing expected events
```

---

## Secondary example

`example.py` demonstrates additional SDK features: `@governed`, `report()`, and `human_decision()`.
Use a separate fresh checkout for this example.

```sh
python3 runtimes/python-sdk/example.py
```

---

## Minimal usage

```python
import janus

janus.expect("hello")
janus.trace("hello")
janus.evaluate()
```
