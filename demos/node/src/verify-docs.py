"""Compare the actual demo and rendered source with the public documentation."""

from html import unescape
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        self.hrefs.extend(value for key, value in attrs if key == "href" and value)


def text(root, name):
    return (root / name).read_text(encoding="utf-8")


def main(root, stdout):
    root = root.resolve()
    expected = stdout.read_text(encoding="utf-8")
    md = text(root, "docs/demo-run.md")
    html = text(root, "docs/demo-run.html")
    recorded_markdown = re.search(r"```text\n(.*?)```", md, re.S)
    recorded_html = re.search(r'<pre id="demo-output"><code>(.*?)</code></pre>', html, re.S)
    assert recorded_markdown and recorded_markdown[1] == expected, "docs/demo-run.md: demo output differs"
    assert recorded_html and unescape(recorded_html[1]) == expected, "docs/demo-run.html: demo output differs"
    assert "ACT_TARGET_MISMATCH" in expected and "decision-01" in expected
    for walk in (md, html):
        assert "v0.2.0 schema-drift scenario" in walk and "is outside the current suite" in walk

    snapshots = ["runtimes/demo-node/demo", "runtimes/demo-node/src/auditWriter",
                 "runtimes/demo-node/src/evaluateGovernance"]
    for name in snapshots:
        snippet = re.search(r"<pre><code>(.*?)</code></pre>", text(root, name + ".html"), re.S)
        assert snippet and unescape(snippet[1]) == text(root, name + ".js"), name + ": rendered source differs"

    demo_readme = "runtimes/demo-node/README.html"
    assert "<title>Janus Framework — Demo Runtime (Node)</title>" in text(root, demo_readme), (
        demo_readme + ": incorrect demo title"
    )
    active = ["docs/demo-run.md", "docs/demo-run.html", "runtimes/demo-node/README.md",
              demo_readme, "runtimes/human-decision-profile/README.md"]
    for name in active:
        contents = text(root, name)
        assert "fictitious actors" in contents
        assert "does not establish conformity with Janus Core Lite v0.2 or readiness for production" in contents
        assert "canonical omission event" in contents and "Core §6" in contents, name
        assert "HUMAN_DECISION_REGISTERED" not in contents

    runtime_links = {
        "docs/sdk.html": "../runtimes/python-sdk/example.py",
        "index.md": "runtimes/demo-node/demo.html",
    }
    public_pages = ["docs/demo-run.html", demo_readme, *runtime_links,
                    *[name + ".html" for name in snapshots]]
    for doc in ("janus-theorem", "omission-principle"):
        for suffix in (".md", ".html"):
            filename = "docs/" + doc + suffix
            page = text(root, filename)
            assert "Historical runtime illustration" in page and "92f6a828c64d8616598ece354e5f27e26a9e39ef" in page
            assert "was a label of the earlier demo" in page
        public_pages.append("docs/" + doc + ".html")

    for name in ("runtimes/python-sdk/README.md", "docs/sdk.html"):
        page = text(root, name)
        assert "runtimes/python-sdk/example.py" in page and "WRITER_REQUIRED" in page
    for name in public_pages:
        parser = Links()
        parser.feed(text(root, name))
        if name in runtime_links:
            assert runtime_links[name] in parser.hrefs, name + ": missing local runtime link"
        for href in parser.hrefs:
            url = urlsplit(href)
            if name in runtime_links or name.removesuffix(".html") in snapshots:
                assert not re.search(r"/(?:blob|tree)/main(?:/|$)", url.path), name + ": mutable source link"
            if url.scheme or not url.path:
                continue
            target = root / url.path.lstrip("/") if url.path.startswith("/") else (root / name).parent / url.path
            assert target.exists(), (name, href)

    print("PASS: walkthrough output, 3 rendered source files, historical scope and links")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
