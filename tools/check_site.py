"""Site check for the portfolio. Run from anywhere: python tools/check_site.py

Checks every top-level .html page for:
- local links, #anchors, scripts, stylesheets, icons and images that don't exist
- images without alt text
- `table.stack` cells without a data-label (they stack badly on phones)
- duplicate ids and unclosed or mismatched tags
- a missing title, description or link-preview (og:) tag, and an og:url that doesn't match the page
- the inline head script and the footer differing from the other pages

Prints OK and exits 0 when everything passes; otherwise lists each problem and exits 1.
Standard library only.
"""

from __future__ import annotations

import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://sleepymiemoo.github.io/"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
# Elements whose end tag is never optional, so a mismatch is a real mistake.
MUST_CLOSE = {
    "a", "article", "blockquote", "button", "code", "div", "dl", "em", "figcaption", "figure", "footer",
    "h1", "h2", "h3", "h4", "h5", "h6", "header", "main", "nav", "ol", "script", "section", "span",
    "strong", "table", "ul",
}
REQUIRED_META = ["description", "og:title", "og:description", "og:url", "og:image", "twitter:card"]


class Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.refs: list[tuple[int, str, str]] = []  # (line, attribute, value)
        self.meta: dict[str, str] = {}
        self.title = ""
        self.problems: list[str] = []
        self.stack: list[tuple[str, int]] = []
        self.stack_tables = 0
        self.in_title = False
        self.in_head_script = False
        self.head_script = ""
        self.seen_head_script = False

    def problem(self, msg: str) -> None:
        self.problems.append(f"line {self.getpos()[0]}: {msg}")

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._tag(tag, attrs)
        if tag in MUST_CLOSE:
            self.stack.append((tag, self.getpos()[0]))

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._tag(tag, attrs)

    def _tag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k: (v or "") for k, v in attrs}
        line = self.getpos()[0]
        if "id" in a:
            self.ids.append(a["id"])
        for key in ("href", "src"):
            if key in a:
                self.refs.append((line, key, a[key]))
        if "srcset" in a:
            for part in a["srcset"].split(","):
                if part.strip():
                    self.refs.append((line, "srcset", part.strip().split()[0]))
        if tag == "meta":
            name = a.get("name") or a.get("property")
            if name:
                self.meta[name] = a.get("content", "")
        if tag == "title":
            self.in_title = True
        if tag == "script" and "src" not in a and not self.seen_head_script:
            self.in_head_script = True
        if tag == "img" and not a.get("alt", "").strip() and a.get("aria-hidden") != "true":
            self.problem(f"image without alt text: {a.get('src', '?')}")
        if tag == "table" and "stack" in a.get("class", "").split():
            self.stack_tables += 1
        if tag == "td" and self.stack_tables and "data-label" not in a:
            self.problem("cell in a stack table without data-label")

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.in_title = False
        if tag == "script" and self.in_head_script:
            self.in_head_script = False
            self.seen_head_script = True
        if tag == "table" and self.stack_tables:
            self.stack_tables -= 1
        if tag in VOID or tag not in MUST_CLOSE:
            return
        if not self.stack:
            self.problem(f"</{tag}> with nothing open")
            return
        open_tag, open_line = self.stack.pop()
        if open_tag != tag:
            self.problem(f"</{tag}> closes <{open_tag}> opened on line {open_line}")

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title += data
        if self.in_head_script:
            self.head_script += data


def footer_of(text: str) -> str:
    m = re.search(r"<footer>.*?</footer>", text, re.S)
    return m.group(0) if m else ""


def main() -> int:
    pages = sorted(ROOT.glob("*.html"))
    parsed: dict[str, Page] = {}
    texts: dict[str, str] = {}
    for path in pages:
        text = path.read_text(encoding="utf-8")
        page = Page()
        page.feed(text)
        page.close()
        for tag, line in page.stack:
            page.problems.append(f"line {line}: <{tag}> is never closed")
        parsed[path.name] = page
        texts[path.name] = text

    problems: list[str] = []
    for name, page in parsed.items():
        problems += [f"{name} {p}" for p in page.problems]
        dupes = sorted({i for i in page.ids if page.ids.count(i) > 1})
        if dupes:
            problems.append(f"{name}: duplicate ids {', '.join(dupes)}")
        if not page.title.strip():
            problems.append(f"{name}: no <title>")
        for key in REQUIRED_META:
            if not page.meta.get(key):
                problems.append(f"{name}: missing meta {key}")
        want_url = SITE if name == "index.html" else SITE + name
        if page.meta.get("og:url") and page.meta["og:url"] != want_url:
            problems.append(f"{name}: og:url is {page.meta['og:url']}, expected {want_url}")
        og_image = page.meta.get("og:image", "")
        if og_image.startswith(SITE) and not (ROOT / og_image[len(SITE):]).is_file():
            problems.append(f"{name}: og:image {og_image} has no file in the repo")

        for line, attr, value in page.refs:
            parts = urlsplit(value)
            if parts.scheme or value.startswith("//"):
                continue  # external (https:, mailto:, ...)
            target = name if not parts.path else unquote(parts.path)
            target_path = ROOT / target
            if not target_path.is_file():
                problems.append(f"{name} line {line}: {attr}={value} points to a missing file")
                continue
            if parts.fragment and target.endswith(".html"):
                target_ids = parsed[target].ids if target in parsed else []
                if parts.fragment not in target_ids:
                    problems.append(f"{name} line {line}: {attr}={value} points to a missing #{parts.fragment}")

    def compare(label: str, values: dict[str, str]) -> None:
        reference = values.get("index.html", "")
        for page_name, value in values.items():
            if value != reference:
                problems.append(f"{page_name}: {label} differs from index.html")

    compare("the inline head script", {n: p.head_script for n, p in parsed.items()})
    compare("the footer", {n: footer_of(t) for n, t in texts.items()})

    if problems:
        print(f"{len(problems)} problem(s) in {len(pages)} pages:")
        for p in problems:
            print(f"  - {p}")
        return 1
    print(f"OK: {len(pages)} pages checked")
    return 0


if __name__ == "__main__":
    sys.exit(main())
