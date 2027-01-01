"""Governed human-decision admission for the local document profile."""

import copy
import json
import os
import re
import stat
from datetime import datetime


_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
_UTC = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z")
_TARGET_PREFIX = "MANAGEMENT_LOG:"
_ACT_PREFIX = "prior-act:"
_PROPOSAL_TYPE = "DOCUMENT_PROPOSAL"
_ACTION = "APPROVE_DOCUMENT"
_CAPACITY = "DOCUMENT_APPROVER"
_AUDIT_LIMIT = 1024 * 1024


class AdmissionError(ValueError):
    """Rejection of a decision admission request or its configuration."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def _shape(record, fields):
    return (
        type(record) is dict
        and all(type(key) is str for key in record)
        and record.keys() == set(fields.split())
    )


def _id(value):
    return type(value) is str and _ID.fullmatch(value) is not None


def _ref(value, prefix):
    return type(value) is str and value.startswith(prefix) and _id(value[len(prefix):])


def _timestamp(value):
    if type(value) is not str or _UTC.fullmatch(value) is None:
        return False
    try:
        datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return False
    return True


def _choice(value, *allowed):
    return type(value) is str and value in allowed


def _targets(value, *, single=False):
    return (
        type(value) is list
        and bool(value)
        and (not single or len(value) == 1)
        and all(_ref(target, _TARGET_PREFIX) for target in value)
        and len(set(value)) == len(value)
    )


def _authority(record):
    return (
        _shape(record, "actor_ref subject_ref capacity")
        and _id(record["actor_ref"])
        and _id(record["subject_ref"])
        and _choice(record["capacity"], _CAPACITY)
    )


def _scope(record):
    return (
        _shape(record, "scope_ref object_refs")
        and _id(record["scope_ref"])
        and _targets(record["object_refs"])
    )


def _grant(record):
    return (
        _shape(record, "subject_ref capacity scope_ref action object_refs")
        and _id(record["subject_ref"])
        and _id(record["scope_ref"])
        and _choice(record["capacity"], _CAPACITY)
        and _choice(record["action"], _ACTION)
        and _targets(record["object_refs"])
    )


def _prior_act(record):
    return (
        _shape(record, "act_ref event_id actor_ref scope_ref object_refs occurred_at action decision")
        and all(_id(record[field]) for field in ("act_ref", "event_id", "actor_ref", "scope_ref"))
        and _targets(record["object_refs"], single=True)
        and _timestamp(record["occurred_at"])
        and _choice(record["action"], _ACTION)
        and _choice(record["decision"], "APPROVE", "REJECT")
    )


def _management_record(record):
    return (
        _shape(record, "record_id record_type")
        and _id(record["record_id"])
        and _id(record["record_type"])
    )


def _records(records, valid):
    return type(records) is list and all(valid(record) for record in records)


def _validate_configuration(profile, prior_acts, management, writer_ref):
    if not _shape(profile, "profile_ref version policy writers authorities scopes grants"):
        raise AdmissionError("INVALID_CONFIGURATION")
    policy = profile["policy"]
    writers = profile["writers"]
    if not (
        _id(profile["profile_ref"])
        and _id(profile["version"])
        and _shape(policy, "policy_ref version proposal_type action")
        and all(_id(value) for value in policy.values())
        and type(writers) is list
        and all(_id(writer) for writer in writers)
        and len(writers) == len(set(writers))
        and _records(profile["authorities"], _authority)
        and _records(profile["scopes"], _scope)
        and _records(profile["grants"], _grant)
        and _records(prior_acts, _prior_act)
        and _records(management, _management_record)
        and _id(writer_ref)
    ):
        raise AdmissionError("INVALID_CONFIGURATION")
    if (
        profile["profile_ref"] != "janus-document-decision-candidate"
        or profile["version"] != "1"
        or policy != {
            "policy_ref": "document-approval",
            "version": "1",
            "proposal_type": _PROPOSAL_TYPE,
            "action": _ACTION,
        }
    ):
        raise AdmissionError("POLICY_UNRESOLVED")


def _strict_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate object key")
    return result


def _invalid_constant(value):
    raise ValueError(f"Invalid JSON constant: {value}")


def _audit_event(record):
    if not _shape(
        record,
        "event_type event_id actor_ref scope_ref object_refs occurred_at recorded_at evidence_refs decision",
    ):
        return False
    evidence = record["evidence_refs"]
    return (
        _choice(record["event_type"], "HUMAN_DECISION")
        and all(_id(record[field]) for field in ("event_id", "actor_ref", "scope_ref"))
        and _targets(record["object_refs"], single=True)
        and _timestamp(record["occurred_at"])
        and _timestamp(record["recorded_at"])
        and record["occurred_at"] < record["recorded_at"]
        and type(evidence) is list
        and len(evidence) == 1
        and _ref(evidence[0], _ACT_PREFIX)
        and _choice(record["decision"], "APPROVE", "REJECT")
    )


def _history_keys(raw):
    if raw and not raw.endswith(b"\n"):
        raise AdmissionError("AUDIT_INVALID")
    event_ids = set()
    act_refs = set()
    try:
        lines = raw.decode("utf-8").split("\n")[:-1]
    except UnicodeDecodeError as error:
        raise AdmissionError("AUDIT_INVALID") from error
    for line in lines:
        try:
            record = json.loads(line, object_pairs_hook=_strict_object, parse_constant=_invalid_constant)
        except (ValueError, RecursionError) as error:
            raise AdmissionError("AUDIT_INVALID") from error
        if not _audit_event(record):
            raise AdmissionError("AUDIT_INVALID")
        event_id = record["event_id"]
        act_ref = record["evidence_refs"][0]
        if event_id in event_ids or act_ref in act_refs:
            raise AdmissionError("AUDIT_INVALID")
        event_ids.add(event_id)
        act_refs.add(act_ref)
    return event_ids, act_refs


def _append_audit(audit_path, event):
    data = (json.dumps(event, separators=(",", ":"), ensure_ascii=True) + "\n").encode("utf-8")
    lock_path = audit_path + ".lock"
    try:
        os.mkdir(lock_path, 0o700)
    except FileExistsError as error:
        raise AdmissionError("AUDIT_BUSY") from error
    except OSError as error:
        raise AdmissionError("AUDIT_IO") from error

    try:
        try:
            flags = os.O_RDWR | os.O_APPEND | os.O_NOFOLLOW | os.O_NONBLOCK
            with open(audit_path, "r+b", buffering=0, opener=lambda path, unused: os.open(path, flags)) as audit:
                info = os.fstat(audit.fileno())
                if not stat.S_ISREG(info.st_mode) or info.st_size > _AUDIT_LIMIT:
                    raise AdmissionError("AUDIT_INVALID")
                raw = audit.read(_AUDIT_LIMIT + 1)
                if len(raw) != info.st_size:
                    raise AdmissionError("AUDIT_INVALID")
                event_ids, act_refs = _history_keys(raw)
                if event["event_id"] in event_ids or event["evidence_refs"][0] in act_refs:
                    raise AdmissionError("REPLAY")
                if len(raw) + len(data) > _AUDIT_LIMIT:
                    raise AdmissionError("AUDIT_INVALID")
                if audit.write(data) != len(data):
                    raise AdmissionError("AUDIT_IO")
                os.fsync(audit.fileno())
        finally:
            os.rmdir(lock_path)
    except OSError as error:
        raise AdmissionError("AUDIT_IO") from error


class HumanDecisionWriter:
    """Admit a prior human act using independently provisioned local sources."""

    def __init__(self, *, profile, prior_acts, management, writer_ref, audit_path):
        try:
            path = os.fspath(audit_path)
        except TypeError as error:
            raise AdmissionError("INVALID_CONFIGURATION") from error
        if type(path) is not str or not path or "\0" in path:
            raise AdmissionError("INVALID_CONFIGURATION")
        _validate_configuration(profile, prior_acts, management, writer_ref)
        self._profile = copy.deepcopy(profile)
        self._prior_acts = copy.deepcopy(prior_acts)
        self._management = copy.deepcopy(management)
        self._writer_ref = writer_ref
        self._audit_path = os.path.abspath(path)

    def admit(self, act_ref, target_ref, *, recorded_at):
        if not (_id(act_ref) and _ref(target_ref, _TARGET_PREFIX) and _timestamp(recorded_at)):
            raise AdmissionError("INVALID_REQUEST")
        if self._writer_ref not in self._profile["writers"]:
            raise AdmissionError("WRITER_NOT_AUTHORIZED")

        acts = [item for item in self._prior_acts if item["act_ref"] == act_ref]
        if not acts:
            raise AdmissionError("PRIOR_ACT_REQUIRED")
        if len(acts) != 1:
            raise AdmissionError("PRIOR_ACT_AMBIGUOUS")
        [act] = acts
        if sum(item["event_id"] == act["event_id"] for item in self._prior_acts) != 1:
            raise AdmissionError("PRIOR_ACT_AMBIGUOUS")
        if act["occurred_at"] >= recorded_at:
            raise AdmissionError("ACT_NOT_PRIOR")
        if act["object_refs"] != [target_ref]:
            raise AdmissionError("ACT_TARGET_MISMATCH")

        authorities = [
            authority for authority in self._profile["authorities"]
            if authority["actor_ref"] == act["actor_ref"]
        ]
        if len(authorities) != 1:
            raise AdmissionError("AUTHORITY_UNRESOLVED")
        [authority] = authorities
        scopes = [scope for scope in self._profile["scopes"] if scope["scope_ref"] == act["scope_ref"]]
        if len(scopes) != 1 or target_ref not in scopes[0]["object_refs"]:
            raise AdmissionError("SCOPE_NOT_AUTHORIZED")
        grants = [
            grant for grant in self._profile["grants"]
            if grant["subject_ref"] == authority["subject_ref"]
            and grant["capacity"] == authority["capacity"]
            and grant["scope_ref"] == act["scope_ref"]
            and grant["action"] == act["action"]
            and target_ref in grant["object_refs"]
        ]
        if len(grants) != 1:
            raise AdmissionError("COMPETENCE_UNRESOLVED")

        target_id = target_ref[len(_TARGET_PREFIX):]
        targets = [record for record in self._management if record["record_id"] == target_id]
        if len(targets) != 1 or targets[0]["record_type"] != _PROPOSAL_TYPE:
            raise AdmissionError("TARGET_UNRESOLVED")

        event = {
            "event_type": "HUMAN_DECISION",
            "event_id": act["event_id"],
            "actor_ref": act["actor_ref"],
            "scope_ref": act["scope_ref"],
            "object_refs": act["object_refs"].copy(),
            "occurred_at": act["occurred_at"],
            "recorded_at": recorded_at,
            "evidence_refs": [_ACT_PREFIX + act_ref],
            "decision": act["decision"],
        }
        _append_audit(self._audit_path, event)
        return event
