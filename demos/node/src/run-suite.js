const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { writeAuditEvents } = require("../../../runtimes/demo-node/src/auditWriter");
const {
  createFixture,
  createFixtureWriter,
  otherTargetRef,
  recordedAt,
  targetRef,
} = require("../../../runtimes/demo-node/src/demoFixture");
const { evaluateGovernance } = require("../../../runtimes/demo-node/src/evaluateGovernance");
const { AdmissionError } = require("../../../runtimes/demo-node/src/humanDecisionWriter");
const { rebuildState } = require("../../../runtimes/demo-node/src/rebuildState");
const priorActs = require("../../../runtimes/human-decision-profile/prior-acts.json");

const approved = { event_id: "decision-01", decision: "APPROVE" };
const rejected = { event_id: "decision-reject", decision: "REJECT" };
const rejectAct = {
  ...priorActs[0],
  act_ref: "act-reject",
  event_id: rejected.event_id,
  decision: rejected.decision,
};

function observeOmission(inputs) {
  const evaluation = evaluateGovernance(inputs);
  return writeAuditEvents(inputs.auditLogPath, evaluation.auditEventsToWrite);
}

function case01Approval(inputs) {
  const writer = createFixtureWriter(inputs);
  const event = writer.admit("act-01", targetRef, { recordedAt });
  assert.equal(event.event_type, "HUMAN_DECISION");
  assert.deepEqual(event.object_refs, [targetRef]);
  const state = rebuildState(inputs);
  assert.deepEqual(state.decisions, [approved]);
  assert.deepEqual(observeOmission(inputs), []);
  return state;
}

function case02Omission(inputs) {
  const [omission] = observeOmission(inputs);
  assert.equal(omission.type, "OMISSION_DETECTED");
  const state = rebuildState(inputs);
  assert.deepEqual(state.decisions, []);
  assert.equal(state.omissionsDetected, 1);
  assert.equal(fs.readFileSync(inputs.decisionsPath, "utf8"), "");
  return state;
}

function case03DecisionAfterOmission(inputs) {
  observeOmission(inputs);
  const omissionBefore = fs.readFileSync(inputs.auditLogPath);
  const writer = createFixtureWriter(inputs, { priorActs: [rejectAct] });
  writer.admit("act-reject", targetRef, { recordedAt });
  const state = rebuildState(inputs);
  assert.deepEqual(state.decisions, [rejected]);
  assert.equal(state.humanDecisionPresent, true);
  assert.equal(state.omissionsDetected, 1);
  assert.deepEqual(fs.readFileSync(inputs.auditLogPath), omissionBefore);
  return state;
}

function rejectWithoutAppend(inputs, call, code) {
  const before = fs.readFileSync(inputs.decisionsPath);
  assert.throws(call, (error) => error instanceof AdmissionError && error.code === code);
  assert.deepEqual(fs.readFileSync(inputs.decisionsPath), before);
}

function case04SameActForAnotherProposal(inputs) {
  const writer = createFixtureWriter(inputs);
  const other = { ...inputs, targetRef: otherTargetRef };
  assert.equal(rebuildState(other).proposedChanges, 1);

  const [omissionA] = observeOmission(inputs);
  assert.equal(omissionA.payload.target_ref, targetRef);
  assert.equal(rebuildState(inputs).omissionsDetected, 1);
  assert.equal(rebuildState(other).omissionsDetected, 0);
  const [omissionB] = observeOmission(other);
  assert.equal(omissionB.payload.target_ref, otherTargetRef);
  assert.notEqual(omissionA.id, omissionB.id);

  writeAuditEvents(inputs.auditLogPath, [{
    ...omissionA,
    id: "legacy-omission",
    payload: { missing_event: "HUMAN_DECISION" },
  }]);
  const stateA = rebuildState(inputs);
  const stateB = rebuildState(other);
  assert.equal(stateA.omissionsDetected, 1);
  assert.equal(stateB.omissionsDetected, 1);
  assert.equal(stateA.auditEvents, 3);
  assert.equal(stateB.auditEvents, 3);

  rejectWithoutAppend(inputs, () => writer.admit("act-01", otherTargetRef, { recordedAt }), "ACT_TARGET_MISMATCH");
  writer.admit("act-01", targetRef, { recordedAt });
  rejectWithoutAppend(inputs, () => writer.admit("act-01", otherTargetRef, { recordedAt }), "ACT_TARGET_MISMATCH");
  assert.deepEqual(rebuildState(other).decisions, []);
  return {
    proposal: otherTargetRef,
    result: "ACT_TARGET_MISMATCH",
    unchanged_on_rejection: true,
    omissions_for_proposal_a: stateA.omissionsDetected,
    omissions_for_proposal_b: stateB.omissionsDetected,
    shared_audit_rows: stateB.auditEvents,
  };
}

function case05Stress(inputs) {
  const evaluations = 1000;
  const writer = createFixtureWriter(inputs);
  let missing = 0;
  for (let index = 0; index < evaluations; index += 1) {
    if (index === 50) writer.admit("act-01", targetRef, { recordedAt });
    if (evaluateGovernance(inputs).auditEventsToWrite.length === 1) missing += 1;
  }
  assert.equal(missing, 50);
  assert.deepEqual(rebuildState(inputs).decisions, [approved]);
  return { scripted_evaluations: evaluations, missing_decision_observations: missing };
}

function case06DeterministicRebuild(inputs) {
  const writer = createFixtureWriter(inputs, { priorActs: [...priorActs, rejectAct] });
  writer.admit("act-01", targetRef, { recordedAt });
  writer.admit("act-reject", targetRef, { recordedAt });
  rejectWithoutAppend(inputs, () => writer.admit("act-01", targetRef, { recordedAt }), "REPLAY");
  const before = fs.readFileSync(inputs.decisionsPath);
  const state = rebuildState(inputs);
  assert.deepEqual(state.decisions, [approved, rejected]);
  assert.deepEqual(rebuildState(inputs), state);
  assert.deepEqual(fs.readFileSync(inputs.decisionsPath), before);
  return { decisions: state.decisions, replay_count: 2, outputs_identical: true };
}

function runSuite() {
  const cases = [
    ["case-01-happy-path", case01Approval],
    ["case-02-omission", case02Omission],
    ["case-03-human-decision", case03DecisionAfterOmission],
    ["case-04-other-proposal", case04SameActForAnotherProposal],
    ["case-05-stress", case05Stress],
    ["case-06-deterministic-rebuild", case06DeterministicRebuild],
  ];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "janus-public-suite-"));
  let results;
  try {
    results = cases.map(([case_id, run]) => {
      try {
        return { case_id, observed_status: run(createFixture(root, case_id)), pass: true };
      } catch (error) {
        process.stderr.write(`${case_id}: ${error.message}\n`);
        return { case_id, observed_status: { error: error.message }, pass: false };
      }
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const passed = results.filter((result) => result.pass).length;
  const report = JSON.stringify({
    suite_name: "Janus Framework Node demo validation",
    scope: "SYNTHETIC_DEMO_ONLY",
    conformance_claim: false,
    total_cases: results.length,
    passed_cases: passed,
    failed_cases: results.length - passed,
    overall_status: passed === results.length ? "PASS" : "FAIL",
    cases: results,
  }, null, 2) + "\n";
  if (process.argv[2] === "--stdout") {
    process.stdout.write(report);
  } else {
    const outputs = path.join(__dirname, "..", "outputs");
    fs.mkdirSync(outputs, { recursive: true });
    fs.writeFileSync(path.join(outputs, "janus-validation-suite.json"), report, "utf8");
  }
  if (passed !== results.length) process.exitCode = 1;
}

runSuite();
