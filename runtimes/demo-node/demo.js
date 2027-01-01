const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createFixture, createFixtureWriter, otherTargetRef, recordedAt, targetRef } = require("./src/demoFixture");
const { evaluateGovernance } = require("./src/evaluateGovernance");
const { writeAuditEvents } = require("./src/auditWriter");
const { AdmissionError } = require("./src/humanDecisionWriter");
const { rebuildState } = require("./src/rebuildState");

const logsDir = fs.mkdtempSync(path.join(os.tmpdir(), "janus-node-demo-"));
try {
  const omission = createFixture(logsDir, "omission");
  const approval = createFixture(logsDir, "approval");

  console.log("FLOW A — omission case");
  const missing = evaluateGovernance(omission);
  writeAuditEvents(omission.auditLogPath, missing.auditEventsToWrite);
  console.log(JSON.stringify(rebuildState(omission), null, 2));

  console.log("FLOW B — approved case");
  const writer = createFixtureWriter(approval);
  const event = writer.admit("act-01", targetRef, { recordedAt });
  console.log(JSON.stringify(event, null, 2));

  console.log("FLOW C — rebuild");
  console.log(JSON.stringify(rebuildState(approval), null, 2));

  console.log("FLOW D — reject the same act for another proposal");
  try {
    writer.admit("act-01", otherTargetRef, { recordedAt });
    throw new Error("Expected the writer to reject the other proposal");
  } catch (error) {
    if (!(error instanceof AdmissionError) || error.code !== "ACT_TARGET_MISMATCH") throw error;
    console.log(JSON.stringify({ target: otherTargetRef, result: error.code }, null, 2));
  }
} finally {
  fs.rmSync(logsDir, { recursive: true, force: true });
}
