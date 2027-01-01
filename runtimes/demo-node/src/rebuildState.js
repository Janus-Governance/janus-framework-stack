const fs = require("fs");
const { readHumanDecisions } = require("./humanDecisionWriter");

function readJsonArray(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array in ${filePath}`);
  }
  return parsed;
}

function rebuildState({ managementLogPath, auditLogPath, decisionsPath, targetRef }) {
  const management = readJsonArray(managementLogPath);
  const audit = readJsonArray(auditLogPath);

  const targets = management.filter((entry) =>
    typeof entry?.record_id === "string" && "MANAGEMENT_LOG:" + entry.record_id === targetRef
  );
  const proposedChanges = targets.length === 1 && targets[0].record_type === "DOCUMENT_PROPOSAL" ? 1 : 0;
  // This view reads an audit file protected by the demo's private directory.
  const history = readHumanDecisions(decisionsPath);
  const decisions = proposedChanges === 1
    ? history.filter((event) => event.object_refs.includes(targetRef))
      .map(({ event_id, decision }) => ({ event_id, decision }))
    : [];
  const omissionsDetected = proposedChanges === 1
    ? audit.filter((event) =>
      event?.type === "OMISSION_DETECTED" && event.payload?.target_ref === targetRef
    ).length
    : 0;

  return {
    proposedChanges,
    humanDecisionPresent: decisions.length > 0,
    decisions,
    omissionsDetected,
    auditEvents: audit.length,
  };
}

module.exports = {
  rebuildState,
};
