# Omission as Structured Evidence

## 1. Core Idea

Most systems record what happened.
Janus also records what should have happened but did not.

In Janus, omission is not silence.
Omission is structured evidence.

This document is informative. [Janus Core Lite v0.2 Stable](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md) is the normative source and defines the conditions for E−.

## 2. Classical Model vs Janus Model

Classical systems:
- positive event recorded
- absence remains silent

Janus:
- E+ = evidence explicitly recorded in a system of record
- E− = evidence derived from a verified absence that satisfies the expectation, scope, observation, and schema-context requirements in Core §5
- governance evaluation uses evidence without redefining the Core evidence classes

## 3. Why This Matters

Omissions are often the most critical failures in socio-technical systems.
Examples:
- missing validation
- missing human decision
- missing required review
- missing protocol step

## 4. Canonical Janus Expression

E+ = explicit evidence
E− = verified omission evidence under Core §5

For governance-required activity:

E+ and E− are evidence classes, not interchangeable verdict labels.

A missing event supports E− only when every condition in Core §5 is met. A conforming omission record uses the Core-defined `OMISSION_DETECTED` governance event.

## 5. Historical runtime illustration

The following counts describe a historical illustrative dataset reported in the Framework v0.2.0 documentation. For the current synthetic decision example and its specific checks, see the [Node demo walkthrough](demo-run.md). [Framework v0.2.0 text](https://github.com/Janus-Governance/janus-framework-stack/blob/92f6a828c64d8616598ece354e5f27e26a9e39ef/docs/omission-principle.md#5-runtime-demonstration)

Historical dataset

1000 CHANGE_PROPOSED
→ 464 HUMAN_DECISION_REGISTERED
→ 536 OMISSION_DETECTED (E−)

Consistency:
The arithmetic is a property of this generated example, not a normative Core equation.

`HUMAN_DECISION_REGISTERED` was a label of the earlier demo. The canonical human-authority event in Core Lite v0.2 is `HUMAN_DECISION`.

## 6. Principle

What did not happen, when it was required to happen, is part of system truth.
