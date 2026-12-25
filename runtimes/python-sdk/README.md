# Janus Python SDK (v0.1)

Minimal append-only event logger for Janus governance demos.
No external dependencies.

[Janus Core Lite v0.2 Stable](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md) is the normative reference for Framework guidance. The SDK is illustrative. Its legacy output labels (`E+` and `E-`) summarize observed and missing expectations in the demo.

---

## Quick Start

Run from the root of a fresh checkout. The quickstart uses a disposable demo log. Its output summarizes the example's expectations.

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
