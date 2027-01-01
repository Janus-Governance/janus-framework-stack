const { nextId } = require("./ids");
const { buildEvidence } = require("./buildEvidence");
const { rebuildState } = require("./rebuildState");

function evaluateGovernance({ nowIso, ...history }) {
  const { proposedChanges, humanDecisionPresent, auditEvents } = rebuildState(history);
  const requiredEvent = proposedChanges === 1 ? "HUMAN_DECISION" : null;

  const auditEventsToWrite = [];

  if (requiredEvent && !humanDecisionPresent) {
    const evidence = buildEvidence({ requiredEvent, present: humanDecisionPresent });
    auditEventsToWrite.push({
      id: nextId("audit", auditEvents),
      ts: nowIso,
      type: "OMISSION_DETECTED",
      evidence,
      source: "evaluateGovernance",
      payload: { missing_event: requiredEvent, target_ref: history.targetRef },
    });
  }

  return {
    requiredEvent,
    proposedChanges,
    humanDecisionPresent,
    auditEventsToWrite,
  };
}

module.exports = {
  evaluateGovernance,
};
