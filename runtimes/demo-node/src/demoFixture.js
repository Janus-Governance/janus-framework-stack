const fs = require("node:fs");
const path = require("node:path");
const management = require("../../human-decision-profile/management.json");
const priorActs = require("../../human-decision-profile/prior-acts.json");
const profile = require("../../human-decision-profile/profile.json");
const { createHumanDecisionWriter } = require("./humanDecisionWriter");

const targetRef = "MANAGEMENT_LOG:proposal-a";
const otherTargetRef = "MANAGEMENT_LOG:proposal-b";
const recordedAt = "2026-03-06T00:02:00Z";

function createFixture(root, name) {
  const directory = path.join(root, name);
  fs.mkdirSync(directory, { mode: 0o700 });
  const inputs = {
    managementLogPath: path.join(directory, "MANAGEMENT_LOG.json"),
    auditLogPath: path.join(directory, "omission-demo.json"),
    decisionsPath: path.join(directory, "AUDIT_LOG.jsonl"),
    targetRef,
    nowIso: recordedAt,
  };
  fs.writeFileSync(inputs.managementLogPath, JSON.stringify(management) + "\n");
  fs.writeFileSync(inputs.auditLogPath, "[]\n");
  fs.writeFileSync(inputs.decisionsPath, "", { flag: "wx", mode: 0o600 });
  return inputs;
}

function createFixtureWriter(inputs, options = {}) {
  return createHumanDecisionWriter({
    profile,
    priorActs,
    ...options,
    management: JSON.parse(fs.readFileSync(inputs.managementLogPath, "utf8")),
    writerRef: "writer-demo",
    auditPath: inputs.decisionsPath,
  });
}

module.exports = { createFixture, createFixtureWriter, otherTargetRef, recordedAt, targetRef };
