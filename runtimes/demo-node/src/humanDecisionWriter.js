"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { types } = require("node:util");

const MAX_AUDIT_BYTES = 1024 * 1024;
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const TARGET = /^MANAGEMENT_LOG:[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const PRIOR_EVIDENCE = /^prior-act:[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const TIME = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/u;
const ACTION = "APPROVE_DOCUMENT";
const PROPOSAL = "DOCUMENT_PROPOSAL";
const CAPACITY = "DOCUMENT_APPROVER";
const EVENT_FIELDS = [
  "event_type", "event_id", "actor_ref", "scope_ref", "object_refs",
  "occurred_at", "recorded_at", "evidence_refs", "decision",
];

class AdmissionError extends Error {
  constructor(code) {
    super(code);
    this.name = "AdmissionError";
    this.code = code;
  }
}

function check(condition, code) {
  if (!condition) throw new AdmissionError(code);
}

function matches(pattern, value) {
  return typeof value === "string" && pattern.test(value);
}

function timestamp(value) {
  if (!matches(TIME, value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return !Number.isNaN(date.valueOf()) && date.toISOString().replace(".000Z", "Z") === value;
}

function snapshot(value, code, depth = 0) {
  check(depth <= 8, code);
  if (value === null || typeof value === "string") return value;
  check(typeof value === "object" && !types.isProxy(value), code);
  const prototype = Object.getPrototypeOf(value);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Array.isArray(value)) {
    check(prototype === Array.prototype, code);
    const length = descriptors.length.value;
    check(Reflect.ownKeys(descriptors).length === length + 1, code);
    return Array.from({ length }, (_, index) => {
      check(Object.hasOwn(descriptors, index), code);
      return dataValue(descriptors[index], code, depth);
    });
  }
  check(prototype === Object.prototype || prototype === null, code);
  const copy = Object.create(null);
  for (const key of Reflect.ownKeys(descriptors)) {
    check(typeof key === "string", code);
    copy[key] = dataValue(descriptors[key], code, depth);
  }
  return copy;
}

function dataValue(descriptor, code, depth) {
  check(descriptor && descriptor.enumerable && Object.hasOwn(descriptor, "value"), code);
  return snapshot(descriptor.value, code, depth + 1);
}

function fields(value, keys, code) {
  check(value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length
    && keys.every((key) => Object.hasOwn(value, key)), code);
}

function list(value, code) {
  check(Array.isArray(value), code);
  return value;
}

function uniqueTokens(value, pattern, code, min = 0, max = Infinity) {
  check(Array.isArray(value) && value.length >= min && value.length <= max
    && value.every((token) => matches(pattern, token))
    && new Set(value).size === value.length, code);
}

function decision(value) {
  return value === "APPROVE" || value === "REJECT";
}

function validateConfiguration(config) {
  const code = "INVALID_CONFIGURATION";
  fields(config, ["profile", "priorActs", "management", "writerRef", "auditPath"], code);
  const { profile, priorActs, management, writerRef, auditPath } = config;
  check(matches(TOKEN, writerRef) && typeof auditPath === "string"
    && auditPath.length > 0 && !auditPath.includes("\0"), code);
  fields(profile, ["profile_ref", "version", "policy", "writers", "authorities",
    "scopes", "grants"], code);
  fields(profile.policy, ["policy_ref", "version", "proposal_type", "action"], code);
  const { policy } = profile;
  check([profile.profile_ref, profile.version, policy.policy_ref, policy.version,
    policy.proposal_type, policy.action].every((part) => matches(TOKEN, part)), code);
  uniqueTokens(profile.writers, TOKEN, code);
  for (const authority of list(profile.authorities, code)) {
    fields(authority, ["actor_ref", "subject_ref", "capacity"], code);
    check(matches(TOKEN, authority.actor_ref) && matches(TOKEN, authority.subject_ref)
      && authority.capacity === CAPACITY, code);
  }
  for (const scope of list(profile.scopes, code)) {
    fields(scope, ["scope_ref", "object_refs"], code);
    check(matches(TOKEN, scope.scope_ref), code);
    uniqueTokens(scope.object_refs, TARGET, code, 1);
  }
  for (const grant of list(profile.grants, code)) {
    fields(grant, ["subject_ref", "capacity", "scope_ref", "action", "object_refs"], code);
    check(matches(TOKEN, grant.subject_ref) && matches(TOKEN, grant.scope_ref)
      && grant.capacity === CAPACITY && grant.action === ACTION, code);
    uniqueTokens(grant.object_refs, TARGET, code, 1);
  }
  for (const act of list(priorActs, code)) {
    fields(act, ["act_ref", "event_id", "actor_ref", "scope_ref", "object_refs", "occurred_at",
      "action", "decision"], code);
    check([act.act_ref, act.event_id, act.actor_ref, act.scope_ref]
      .every((part) => matches(TOKEN, part)) && timestamp(act.occurred_at)
      && act.action === ACTION && decision(act.decision), code);
    uniqueTokens(act.object_refs, TARGET, code, 1, 1);
  }
  for (const record of list(management, code)) {
    fields(record, ["record_id", "record_type"], code);
    check(matches(TOKEN, record.record_id) && matches(TOKEN, record.record_type), code);
  }
  check(profile.profile_ref === "janus-document-decision-candidate" && profile.version === "1"
    && policy.policy_ref === "document-approval" && policy.version === "1"
    && policy.proposal_type === PROPOSAL && policy.action === ACTION, "POLICY_UNRESOLVED");
}

function auditRow(line) {
  const code = "AUDIT_INVALID";
  let row;
  try {
    row = JSON.parse(line);
  } catch {
    throw new AdmissionError(code);
  }
  fields(row, EVENT_FIELDS, code);
  check(row.event_type === "HUMAN_DECISION" && matches(TOKEN, row.event_id)
    && matches(TOKEN, row.actor_ref) && matches(TOKEN, row.scope_ref)
    && timestamp(row.occurred_at) && timestamp(row.recorded_at)
    && row.occurred_at < row.recorded_at && decision(row.decision), code);
  uniqueTokens(row.object_refs, TARGET, code, 1, 1);
  uniqueTokens(row.evidence_refs, PRIOR_EVIDENCE, code, 1, 1);
  // Every conforming row is flat except its two arrays of strings.
  // Count actual JSON key tokens, including escaped spellings parsed to the same key.
  const keys = new Set();
  for (const token of line.matchAll(/"(?:[^"\\]|\\.)*"/gu)) {
    let end = token.index + token[0].length;
    while (/[ \t\r]/u.test(line[end] ?? "")) end += 1;
    if (line[end] === ":") {
      const key = JSON.parse(token[0]);
      check(!keys.has(key), code);
      keys.add(key);
    }
  }
  check(keys.size === EVENT_FIELDS.length, code);
  return row;
}

function loadAudit(fd) {
  const stat = fs.fstatSync(fd);
  check(stat.isFile() && stat.size <= MAX_AUDIT_BYTES, "AUDIT_INVALID");
  const bytes = Buffer.alloc(stat.size + 1);
  let read = 0;
  while (read < bytes.length) {
    const count = fs.readSync(fd, bytes, read, bytes.length - read, read);
    if (count === 0) break;
    read += count;
  }
  check(read === stat.size, "AUDIT_INVALID");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, read));
  } catch {
    throw new AdmissionError("AUDIT_INVALID");
  }
  if (!text) return { rows: [], byteCount: 0 };
  check(text.endsWith("\n"), "AUDIT_INVALID");
  const rows = [];
  const eventIds = new Set();
  const actRefs = new Set();
  for (const line of text.slice(0, -1).split("\n")) {
    const row = auditRow(line);
    const evidence = row.evidence_refs[0];
    check(!eventIds.has(row.event_id) && !actRefs.has(evidence), "AUDIT_INVALID");
    eventIds.add(row.event_id);
    actRefs.add(evidence);
    rows.push(row);
  }
  return { rows, byteCount: read };
}

function withAuditFile(auditPath, flags, operation) {
  try {
    const fd = fs.openSync(auditPath, flags | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      return operation(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    if (error instanceof AdmissionError) throw error;
    throw new AdmissionError("AUDIT_IO");
  }
}

function readHumanDecisions(auditPath) {
  return withAuditFile(auditPath, fs.constants.O_RDONLY, (fd) => loadAudit(fd).rows);
}

function appendHumanDecision(auditPath, event) {
  const lock = auditPath + ".lock";
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    throw new AdmissionError(error.code === "EEXIST" ? "AUDIT_BUSY" : "AUDIT_IO");
  }
  try {
    withAuditFile(auditPath, fs.constants.O_RDWR | fs.constants.O_APPEND, (fd) => {
      const { rows, byteCount } = loadAudit(fd);
      check(!rows.some((row) => row.event_id === event.event_id
        || row.evidence_refs[0] === event.evidence_refs[0]), "REPLAY");
      const bytes = Buffer.from(JSON.stringify(event) + "\n", "utf8");
      check(byteCount + bytes.length <= MAX_AUDIT_BYTES, "AUDIT_INVALID");
      check(fs.writeSync(fd, bytes) === bytes.length, "AUDIT_IO");
      fs.fsyncSync(fd);
    });
  } finally {
    try {
      fs.rmdirSync(lock);
    } catch {
      throw new AdmissionError("AUDIT_IO");
    }
  }
}

function createHumanDecisionWriter(config) {
  const data = snapshot(config, "INVALID_CONFIGURATION");
  validateConfiguration(data);
  const { profile, priorActs, management, writerRef } = data;
  const auditPath = path.resolve(data.auditPath);
  return Object.freeze({
    admit(actRef, targetRef, options) {
      const request = snapshot(options, "INVALID_REQUEST");
      fields(request, ["recordedAt"], "INVALID_REQUEST");
      const { recordedAt } = request;
      check(matches(TOKEN, actRef) && matches(TARGET, targetRef)
        && timestamp(recordedAt), "INVALID_REQUEST");
      check(profile.writers.includes(writerRef), "WRITER_NOT_AUTHORIZED");

      const acts = priorActs.filter((item) => item.act_ref === actRef);
      check(acts.length > 0, "PRIOR_ACT_REQUIRED");
      check(acts.length === 1, "PRIOR_ACT_AMBIGUOUS");
      const act = acts[0];
      check(priorActs.filter((item) => item.event_id === act.event_id).length === 1,
        "PRIOR_ACT_AMBIGUOUS");
      check(act.occurred_at < recordedAt, "ACT_NOT_PRIOR");
      check(act.object_refs[0] === targetRef, "ACT_TARGET_MISMATCH");

      const authorities = profile.authorities.filter((entry) => entry.actor_ref === act.actor_ref);
      check(authorities.length === 1, "AUTHORITY_UNRESOLVED");
      const [authority] = authorities;
      const scopes = profile.scopes.filter((entry) => entry.scope_ref === act.scope_ref);
      check(scopes.length === 1 && scopes[0].object_refs.includes(targetRef), "SCOPE_NOT_AUTHORIZED");
      const grants = profile.grants.filter((grant) => grant.subject_ref === authority.subject_ref
        && grant.capacity === authority.capacity && grant.scope_ref === act.scope_ref
        && grant.action === act.action && grant.object_refs.includes(targetRef));
      check(grants.length === 1, "COMPETENCE_UNRESOLVED");

      const records = management.filter((record) => `MANAGEMENT_LOG:${record.record_id}` === targetRef);
      check(records.length === 1 && records[0].record_type === profile.policy.proposal_type,
        "TARGET_UNRESOLVED");

      const event = {
        event_type: "HUMAN_DECISION",
        event_id: act.event_id,
        actor_ref: act.actor_ref,
        scope_ref: act.scope_ref,
        object_refs: [...act.object_refs],
        occurred_at: act.occurred_at,
        recorded_at: recordedAt,
        evidence_refs: [`prior-act:${act.act_ref}`],
        decision: act.decision,
      };
      appendHumanDecision(auditPath, event);
      return event;
    },
  });
}

module.exports = { AdmissionError, createHumanDecisionWriter, readHumanDecisions };
