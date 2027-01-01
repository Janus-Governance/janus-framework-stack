# Janus Demo — 60 Second Walkthrough

## Purpose

This Node demo uses fictitious actors, prior acts and proposals. It does not establish conformity with Janus Core Lite v0.2 or readiness for production.

The illustrative `OMISSION_DETECTED` row lacks fields required by Core §6 for a canonical omission event. The decision view trusts the private audit file, displays recorded decisions in order, and derives no current verdict.

## Run from the repository root

```sh
node runtimes/demo-node/demo.js
```

- Flow A records a missing-decision illustration in a separate file.
- Flow B appends a prior act for proposal A.
- Flow C displays the recorded decision for that proposal.
- Flow D rejects reuse of the same act for proposal B, although B is also in scope.

## Expected output

```text
FLOW A — omission case
{
  "proposedChanges": 1,
  "humanDecisionPresent": false,
  "decisions": [],
  "omissionsDetected": 1,
  "auditEvents": 1
}
FLOW B — approved case
{
  "event_type": "HUMAN_DECISION",
  "event_id": "decision-01",
  "actor_ref": "authority-docs",
  "scope_ref": "scope-docs",
  "object_refs": [
    "MANAGEMENT_LOG:proposal-a"
  ],
  "occurred_at": "2026-03-06T00:01:00Z",
  "recorded_at": "2026-03-06T00:02:00Z",
  "evidence_refs": [
    "prior-act:act-01"
  ],
  "decision": "APPROVE"
}
FLOW C — rebuild
{
  "proposedChanges": 1,
  "humanDecisionPresent": true,
  "decisions": [
    {
      "event_id": "decision-01",
      "decision": "APPROVE"
    }
  ],
  "omissionsDetected": 0,
  "auditEvents": 0
}
FLOW D — reject the same act for another proposal
{
  "target": "MANAGEMENT_LOG:proposal-b",
  "result": "ACT_TARGET_MISMATCH"
}
```

## Public Node suite

The six scenarios cover approval, omission, rejection after a recorded omission, wrong-target admission and per-proposal omission counts, repeated observations, and deterministic reconstruction. The command writes its report to `demos/node/outputs/janus-validation-suite.json`.

Case 04 replaces the [v0.2.0 schema-drift scenario](https://github.com/Janus-Governance/janus-framework-stack/blob/92f6a828c64d8616598ece354e5f27e26a9e39ef/demos/node/src/run-suite.js). The transition from a schema without a `decision` field to one that adds it is outside the current suite.

```sh
node demos/node/src/run-suite.js
```

Use `node demos/node/src/run-suite.js --stdout` to print the same report to standard output.
