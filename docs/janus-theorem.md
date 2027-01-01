# Illustrative Janus Governance Completeness Model

## 1. Context

Janus is a governance evaluation model where actions that require oversight must produce structured evidence.

This document is informative. It presents an illustrative completeness model; it does not add a Core requirement or establish conformity. [Janus Core Lite v0.2 Stable](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md) remains the normative source.

Janus distinguishes two types of evidence:

E+ = evidence explicitly recorded in a system of record
E− = evidence derived from a verified absence that meets all conditions in Core §5

## 2. Core Rule

[Core Lite v0.2 Stable §7](https://github.com/Janus-Governance/janus-governance-core/blob/janus-core-lite-v0.2.0/core/lite/JANUS_CORE_LITE_v0.2.md#7-truth-condition) requires relevant, referenceable E+ or E− for the claim being supported. When support relies on E−, the claim stays within the verified omission's scope and cutoff. The applicable policy or profile determines whether that support is sufficient for the conclusion. Core §6 defines `OMISSION_DETECTED` as the event that records an instance of E− meeting the conditions in Core §5.

Interpretation, escalation, and accountability MAY require human judgment. Governance evaluation flows may produce `OMISSION_DETECTED`; they do not originate `HUMAN_DECISION`.

## 3. Informative Interpretation

This document uses “completeness” only as an informal description of examining recorded evidence and verified omissions within a defined evaluation. Core Lite v0.2 does not define E+ and E− as Boolean outcomes, an exhaustive partition, a union called “governance truth”, or an equation for all governance outcomes.

## 4. Deterministic Rebuild

Given all log records, relevant schemas, and referenced evidence artifacts, an implementation SHOULD be able to deterministically rebuild governance-relevant views and findings. This is the rebuildability rule stated by Core §4; it is not a completeness proof.

## 5. Historical runtime illustration

The following counts describe a historical illustrative dataset reported in the Framework v0.2.0 documentation. They are separate from the [current synthetic decision demo](demo-run.md), and they provide no evidence of conformity with the Core. [Framework v0.2.0 text](https://github.com/Janus-Governance/janus-framework-stack/blob/92f6a828c64d8616598ece354e5f27e26a9e39ef/docs/janus-theorem.md#5-runtime-illustration)

Example:

1000 CHANGE_PROPOSED  
→ 464 HUMAN_DECISION_REGISTERED
→ 536 OMISSION_DETECTED (E−)

Dataset accounting only: 464 + 536 = 1000.

`HUMAN_DECISION_REGISTERED` was a label of the earlier demo. The canonical human-authority event in Core Lite v0.2 is `HUMAN_DECISION`.

## 6. Principle

This illustrative model adds no completeness definition to the Core. Core Lite v0.2 Stable governs how E+ and E− support claims.
