"""Incorporate a preprovisioned synthetic act through the SDK."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from janus import HumanDecisionWriter, human_decision


def main():
    fixtures = Path(__file__).resolve().parents[1] / "human-decision-profile"
    profile = json.loads((fixtures / "profile.json").read_text(encoding="utf-8"))
    prior_acts = json.loads((fixtures / "prior-acts.json").read_text(encoding="utf-8"))
    management = json.loads((fixtures / "management.json").read_text(encoding="utf-8"))
    with TemporaryDirectory(prefix="janus-python-decision-") as directory:
        audit_path = Path(directory) / "audit.jsonl"
        audit_path.touch(mode=0o600)
        writer = HumanDecisionWriter(
            profile=profile,
            prior_acts=prior_acts,
            management=management,
            writer_ref="writer-demo",
            audit_path=audit_path,
        )
        event = human_decision("act-01", "MANAGEMENT_LOG:proposal-a", writer=writer)
        print(event["event_type"], event["event_id"], event["actor_ref"])


if __name__ == "__main__":
    main()
