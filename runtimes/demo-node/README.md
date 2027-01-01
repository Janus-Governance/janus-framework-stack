# Janus Framework demo runtime (Node)

This Node demo uses fictitious actors, prior acts and proposals from the [shared demo profile](../human-decision-profile/README.md). It is an illustration. It does not establish conformity with Janus Core Lite v0.2 or readiness for production. Core Lite v0.2 remains the normative reference.

## Run

From this folder:

- `node demo.js`

From repo root:

- `node runtimes/demo-node/demo.js`

## Expected behavior

- Flow A illustrates a missing decision. It writes a simplified `OMISSION_DETECTED` row to a temporary demonstration file. The row lacks fields required for a canonical omission event under [Core §6](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md#6-omission-detection).
- Flow B incorporates a synthetic prior act as `HUMAN_DECISION` in a separate JSONL audit history.
- Flow C shows the event ID and its `APPROVE` or `REJECT` value for the exact proposal. Multiple decisions remain in append order.
- Flow D rejects the same act for proposal B, even though the synthetic authority has scope and competence for both proposals.

The view trusts the history in the private demo directory. It validates the stored records and displays them without revalidating authority or deriving a current verdict.

`omissionsDetected` counts rows linked to the selected proposal. `auditEvents` counts the entire illustrative log, including older rows without a proposal reference.

For exact console output and the six-case validation suite, see the [walkthrough](../../docs/demo-run.md).
