#!/usr/bin/env python3
"""Make data/claude-usage.json, the numbers behind claude-code.html.

It reads my Claude Code transcripts on this PC
(~/.claude/projects/<project folder>/*.jsonl) one line at a time, so it stays
light on memory, and writes only counts: no prompt text, no file paths, no
session names. The one exception is the list of short go-ahead replies
("Yes, merge it"), and a reply is kept only when every word in it is on
SAFE_WORDS and it was used at least three times.

From the repo root:
    python tools/claude_usage.py              rebuild data/claude-usage.json
    python tools/claude_usage.py --check      ...and print a summary to read
    python tools/claude_usage.py --examples F write candidate example prompts
                                              to F for a human to pick from
                                              (keep F out of the repo)
    python tools/claude_usage.py --publish    rebuild and push only the JSON
                                              to main (what the weekly job runs)

How-to: tools/claude-usage-howto.md
"""
import argparse
import collections
import datetime as dt
import glob
import hashlib
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT_REL = "data/claude-usage.json"
OUT = os.path.join(REPO, *OUT_REL.split("/"))
HOME = os.path.expanduser("~")
PROJECTS_DIR = os.path.join(HOME, ".claude", "projects")
# Working folders whose transcripts count. Claude Code keeps each one's
# transcripts in a folder named after the path (see project_folder()).
DEFAULT_PROJECTS = [os.path.join(HOME, "cannon-capture-game")]

# API list prices in US dollars per million tokens, checked December 25, 2026.
# I'm on the Max plan, so this is what the same tokens would cost on the API,
# not what I pay. Cache writes cost 1.25x input for the 5-minute cache and 2x
# for the 1-hour cache (Claude Code mostly writes the 1-hour one).
PRICES = {
    "claude-opus-5-6": {"name": "Opus 5.6", "in": 4.00, "out": 20.00, "cache_read": 0.20},
    "claude-opus-5-5": {"name": "Opus 5.5", "in": 4.00, "out": 20.00, "cache_read": 0.20},
    "claude-fable-5-2": {"name": "Fable 5.2", "in": 8.00, "out": 40.00, "cache_read": 0.20},
    "claude-sonnet-5-6": {"name": "Sonnet 5.6", "in": 2.00, "out": 10.00, "cache_read": 0.10},
    "claude-sonnet-5-5": {"name": "Sonnet 5.5", "in": 2.00, "out": 10.00, "cache_read": 0.10},
    "claude-haiku-5-5": {"name": "Haiku 5.5", "in": 0.10, "out": 0.50, "cache_read": 0.01},
}
WRITE_5M, WRITE_1H = 1.25, 2.0

# User messages that the app or another session wrote, not me.
SKIP_PREFIXES = (
    "<task-notification", "<side-sessions-event", "<ci-monitor-event", "<local-command",
    "<command-name", "<command-message", "<bash-", "Caveat:", "[Request interrupted",
    "<system-reminder>", "This session is being continued", "<artifact-content",
    "[Usage limit", "[Earlier usage-limit", "Base directory for this skill",
    "Your response above was cut off", "Another Claude session", "<cross-session-message",
    "Scheduled rerun", "[Image: original",
)
TASK_PREFIXES = ("Task (from the session", "Background (from the session")
BLOCK_RE = re.compile(
    r"<(artifact-view-context|pasted_content|system-reminder|artifact-content[\w-]*)\b[^>]*?(/>|>.*?</\1>)",
    re.S)
# The app can put notes ("Linked sessions now ...") in front of a typed message or
# a task, so prefixes are checked after these.
LEAD_RE = re.compile(r"^(?:\s*<system-reminder>.*?</system-reminder>)+\s*", re.S)
IMAGE_RE = re.compile(r"\[Image[^\]]*\]")
WORD_RE = re.compile(r"[^\W_]+(?:'[^\W_]+)?")

# Short replies: at most QUICK_MAX_WORDS words and one of these shapes.
QUICK_MAX_WORDS = 8
QUICK_GROUPS = [
    ("verified", "Verified!", re.compile(r"\bverified\b")),
    ("ship", "Merge, deploy or ship it", re.compile(r"\b(merge|merged|deploy|ship|push|sync|redeploy|release|pr)\b")),
    ("resume", "Resume or try again", re.compile(r"\b(resume|try again|continue|interrupted|carry on|keep going)\b")),
    ("yes", "Yes, go ahead", re.compile(r"^(yes|yep|yeah|yup|sure|ok|okay|go|go ahead|do it|please do|sounds good|perfect|great)\b")),
    ("pick", "Pick an option", re.compile(r"^((build|go with|option|pick|choose|try) )?([a-d]|both|all)\b")),
]
SAFE_WORDS = set("""
yes yep yeah yup sure ok okay go ahead do it merge merged and deploy ship push sync beta
redeploy open the pr build fix them both here mock up verified thanks thank you try again
check now when green to main live a b c d please resume may continue turn on auto all that
this one start run test keep going interrupted process was got your done too with in me for
sounds good great perfect nice love i mockup version is
""".split())

# Kinds of work, matched by keywords on my own words. Rough, and one prompt
# can count in several.
KINDS = [
    ("visual", "Look and feel (UI, art, polish)",
     r"\b(look|looks|colou?rs?|glow\w*|ui|menus?|buttons?|icons?|fonts?|animat\w*|layout|mock-?ups?|design\w*|style|shadows?|theme|hud|visuals?|art|sprites?|pretty|ugly|polish\w*|cards?|lighting|background)\b"),
    ("bugs", "Bugs and fixes",
     r"\b(bugs?|broken|broke|fix|fixes|fixed|doesn'?t work|not working|freez\w*|crash\w*|errors?|glitch\w*|stuck|wrong)\b"),
    ("ship", "Shipping (merge, deploy, beta)",
     r"\b(merge\w*|deploy\w*|release\w*|beta|ship\w*|push\w*|pr|prs|live|publish\w*)\b"),
    ("bots", "Bot AI and balance",
     r"\b(bots?|ai|aim\w*|dour|pip|faye|astrea|rivet|vex|nightmare|difficulty|balance\w*)\b"),
    ("perf", "Speed and smoothness",
     r"\b(fps|lag\w*|perf\w*|smooth\w*|slow\w*|stutter\w*|frames?|jank\w*)\b"),
    ("phone", "Phone and playtesting",
     r"\b(phones?|redmi|mobile|adb|touch|android|playtest\w*|tested|testing)\b"),
    ("plan", "Reviews, plans and ideas",
     r"\b(review\w*|audit\w*|analy[sz]\w*|plan|plans|planning|roadmap|compare|research\w*|ideas?|suggest\w*|recommend\w*|thoughts|opinion|brainstorm\w*)\b"),
    ("tutorial", "Tutorial and levels",
     r"\b(tutorial|levels?|lessons?|how to play|onboarding|coach)\b"),
    ("online", "Online, rooms and accounts",
     r"\b(online|rooms?|multiplayer|server|accounts?|login|log in|2v2|pvp|lobby)\b"),
    ("maps", "Maps and the editor",
     r"\b(maps?|editor|paint|walls?|decor|portals?)\b"),
    ("story", "Characters and dialogue",
     r"\b(dialogue|lore|characters?|chatter|story)\b"),
    ("process", "How we work (sessions, tests, tools)",
     r"\b(sessions?|memory|claude\.md|workflow|tests?|ci|scripts?|tools?|worktrees?|model|effort|tokens?|usage)\b"),
]
KINDS = [(k, label, re.compile(rx)) for k, label, rx in KINDS]
LENGTH_BUCKETS = [(1, 3), (4, 10), (11, 30), (31, 100), (101, 300), (301, None)]

# Privacy filter for --examples. Anything that trips it is left out.
PRIVACY_RES = [
    re.compile(r"sk-[A-Za-z0-9_-]{6,}|gh[pousr]_[A-Za-z0-9]{6,}|github_pat_|AKIA[0-9A-Z]{8,}|xox[abprs]-|-----BEGIN", re.I),
    re.compile(r"\b(password|passwd|api[ _-]?key|secret|token\s*[:=]|bearer)\b", re.I),
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),                       # email addresses
    re.compile(r"@"),                                              # mentions, file refs
    re.compile(r"[A-Za-z]:\\|\\Users\\|/Users/|/home/|~/"),         # local paths
    re.compile(r"\b[0-9a-f]{20,}\b|[A-Za-z0-9+/=_-]{36,}", re.I),     # ids, keys, hashes
    re.compile(r"\b(discord|playtesters?|friends?|he said|she said|they said|told me|someone|reported|feedback from|dms?|wrote)\b", re.I),
    re.compile(r"[\"“”][^\"“”]{60,}[\"“”]"),                          # long quotes (other people's words)
    re.compile(r"<|>"),                                            # leftover tags or pasted blocks
]
URL_RE = re.compile(r"https?://\S+")
OK_URL_RE = re.compile(r"https?://(cannoncapture\.com|sleepymiemoo\.github\.io|github\.com/SleepyMieMoo)\b")


def project_folder(path):
    """Claude Code's folder name for a working folder: C:\\a\\b.c -> C--a-b-c."""
    return re.sub(r"[^A-Za-z0-9-]", "-", os.path.abspath(path))


def parse_ts(ts):
    return dt.datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone()


def text_and_images(content):
    """(text, image count, has tool result) for a user message's content."""
    if isinstance(content, str):
        return content, 0, False
    parts, images = [], 0
    for b in content or []:
        if not isinstance(b, dict):
            continue
        t = b.get("type")
        if t == "tool_result":
            return "", 0, True
        if t == "text":
            parts.append(b.get("text", ""))
        elif t == "image":
            images += 1
    return "\n".join(parts), images, False


def own_words(raw):
    """What I typed, without pasted blocks, artifact context or image tags."""
    s = BLOCK_RE.sub(" ", raw)
    s = IMAGE_RE.sub(" ", s)
    return s.strip()


def quick_group(text, nwords):
    if nwords == 0 or nwords > QUICK_MAX_WORDS:
        return None
    low = text.lower().strip()
    for key, _label, rx in QUICK_GROUPS:
        if rx.search(low):
            return key
    return None


def price(model, usage):
    """(API-price dollars, the same with every cache write at the 5-minute rate)."""
    p = PRICES.get(model, PRICES["claude-opus-5-5"])
    inp = usage.get("input_tokens") or 0
    out = usage.get("output_tokens") or 0
    cr = usage.get("cache_read_input_tokens") or 0
    cw = usage.get("cache_creation_input_tokens") or 0
    split = usage.get("cache_creation") or {}
    w1h = split.get("ephemeral_1h_input_tokens") or 0
    w5m = split.get("ephemeral_5m_input_tokens") or 0
    if w1h + w5m != cw:  # no split given: count it all as 5-minute writes
        w1h, w5m = 0, cw
    base = (inp * p["in"] + out * p["out"] + cr * p["cache_read"]) / 1e6
    real = base + (w5m * WRITE_5M + w1h * WRITE_1H) * p["in"] / 1e6
    flat = base + cw * WRITE_5M * p["in"] / 1e6
    return real, flat


def tool_group(name):
    if name in ("Bash", "PowerShell") or name.startswith("mcp__terminal__"):
        return "Ran a command"
    if name in ("Edit", "Write", "NotebookEdit", "MultiEdit"):
        return "Edited or wrote a file"
    if name in ("Read", "Grep", "Glob"):
        return "Read or searched files"
    if "Claude_Browser" in name or "claude-in-chrome" in name or "Claude_Preview" in name:
        return "Used a browser"
    if name in ("Agent", "Task", "Workflow", "SendMessage") or "ccd_session" in name:
        return "Started or messaged another session"
    if "artifact" in name.lower() or name in ("SendUserFile",) or "visualize" in name:
        return "Made a page, mockup or file to show me"
    if "ccd_pr" in name:
        return "Checked a pull request"
    if name in ("Monitor", "TaskStop", "TaskOutput"):
        return "Watched a long job"
    if name in ("WebSearch", "WebFetch"):
        return "Searched the web"
    if name == "AskUserQuestion":
        return "Asked me a question"
    if name.startswith("mcp__ccd_turn__") or name.startswith("Todo") or name in ("TaskCreate", "TaskUpdate", "TaskList", "TaskGet"):
        return "Kept the task list"
    return "Other (loading tools and skills)"


def model_name(m):
    # A model that isn't in PRICES yet still gets a readable name:
    # claude-sonnet-5-5 -> Sonnet 5.5 (its price is a guess until it's added).
    if m in PRICES:
        return PRICES[m]["name"]
    got = re.fullmatch(r"claude-([a-z]+)-(\d+)-(\d+)(?:-\d{8})?", m)
    return f"{got[1].capitalize()} {got[2]}.{got[3]}" if got else m


class Turn:
    """From one prompt (or a task handed over by another session) to the next."""
    __slots__ = ("kind", "session", "start", "model", "effort", "steps", "cost", "cost_flat", "out",
                 "last", "words", "quick", "kinds", "images", "text")

    def __init__(self, kind, session, start):
        self.kind, self.session, self.start = kind, session, start
        self.model = self.effort = None
        self.steps, self.cost, self.cost_flat, self.out = 0, 0.0, 0.0, 0
        self.last = start
        self.words, self.quick, self.kinds, self.images, self.text = 0, None, (), 0, ""


def first_timestamp(path):
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            m = re.search(r'"timestamp":"([^"]+)"', line)
            if m:
                return m.group(1)
    return "9999"


def scan(project_dirs, until, keep_text=False):
    """Stream every transcript once. Returns the collected pieces."""
    seen_msg, seen_user, seen_tool = set(), set(), set()
    turns, days, tools, limits = [], {}, collections.Counter(), {}
    sessions = {}

    def day_row(d):
        r = days.get(d)
        if r is None:
            r = days[d] = {"prompts": 0, "tasks": 0, "steps": 0, "in": 0, "out": 0, "cr": 0, "cw": 0,
                           "cost": 0.0, "cost_by_model": collections.Counter(), "sessions": set()}
        return r

    def add_response(d, msg, turn, session):
        # One API response is spread over several lines (one content block
        # each) that share message.id: usage once per id, tool calls per line.
        mid = msg.get("id")
        if d.get("timestamp") and parse_ts(d["timestamp"]).date() <= until:
            for b in msg.get("content") or []:
                if isinstance(b, dict) and b.get("type") == "tool_use" and b.get("id") not in seen_tool:
                    seen_tool.add(b.get("id"))
                    tools[tool_group(b.get("name", ""))] += 1
        if not mid or mid in seen_msg:
            return
        seen_msg.add(mid)
        t = parse_ts(d["timestamp"])
        if t.date() > until:
            return
        model = msg.get("model")
        u = msg.get("usage") or {}
        cost, flat = price(model, u)
        r = day_row(t.date())
        r["steps"] += 1
        r["in"] += u.get("input_tokens") or 0
        r["out"] += u.get("output_tokens") or 0
        r["cr"] += u.get("cache_read_input_tokens") or 0
        r["cw"] += u.get("cache_creation_input_tokens") or 0
        r["cost"] += cost
        r["cost_by_model"][model_name(model)] += cost
        r["sessions"].add(session)
        if turn is not None:
            if turn.model is None:
                turn.model = model
                turn.effort = d.get("perTurnEffort") or d.get("effort") or "unknown"
            turn.steps += 1
            turn.cost += cost
            turn.cost_flat += flat
            turn.out += u.get("output_tokens") or 0
            if t > turn.last:
                turn.last = t

    files = []
    for proj in project_dirs:
        files += glob.glob(os.path.join(proj, "*.jsonl"))
    files.sort(key=first_timestamp)

    for path in files:
        sid = os.path.basename(path)[:-6]
        turn = None
        session_turns = []
        with open(path, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if '"type":"user"' not in line and '"type":"assistant"' not in line:
                    continue
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                typ, msg = d.get("type"), d.get("message") or {}
                if typ == "assistant":
                    if msg.get("model") == "<synthetic>":
                        for b in msg.get("content") or []:
                            m = re.search(r"hit your (.+?) limit", (b or {}).get("text", "")) if isinstance(b, dict) else None
                            if m and d.get("timestamp"):
                                t = parse_ts(d["timestamp"])
                                kind = m.group(1)
                                kind = kind[:1].upper() + kind[1:]
                                if t.date() <= until:
                                    limits.setdefault((kind, t.date()), t)
                        continue
                    add_response(d, msg, turn, sid)
                    continue
                if typ != "user" or msg.get("role") != "user" or d.get("isSidechain") or d.get("isMeta"):
                    continue
                raw, images, is_result = text_and_images(msg.get("content"))
                if is_result:
                    continue
                raw = raw.strip()
                origin = d.get("turnOrigin")
                uid = d.get("uuid")
                ts = d.get("timestamp")
                head = LEAD_RE.sub("", raw)
                if not ts or not head:
                    continue
                if head.startswith(TASK_PREFIXES):
                    kind = "task"
                elif origin in ("human", None) and not head.startswith(SKIP_PREFIXES):
                    kind = "prompt"
                else:
                    continue  # app or session text: the current turn goes on
                if uid in seen_user:  # a forked session repeats its parent's messages
                    turn = None
                    continue
                seen_user.add(uid)
                t = parse_ts(ts)
                if t.date() > until:
                    turn = None
                    continue
                turn = Turn(kind, sid, t)
                if kind == "prompt":
                    own = own_words(raw)
                    words = WORD_RE.findall(own)
                    turn.words = len(words)
                    turn.images = images
                    turn.quick = quick_group(own, len(words))
                    low = own.lower()
                    turn.kinds = tuple(k for k, _l, rx in KINDS if rx.search(low)) if not turn.quick else ()
                    if keep_text:
                        turn.text = own
                turns.append(turn)
                session_turns.append(turn)
        # Helper agents a session started write their own files next to it.
        for sub in sorted(glob.glob(os.path.join(os.path.dirname(path), sid, "subagents", "*.jsonl"))):
            with open(sub, encoding="utf-8", errors="replace") as fh:
                for line in fh:
                    if '"type":"assistant"' not in line:
                        continue
                    try:
                        d = json.loads(line)
                    except ValueError:
                        continue
                    msg = d.get("message") or {}
                    if d.get("type") != "assistant" or msg.get("model") == "<synthetic>" or not d.get("timestamp"):
                        continue
                    t = parse_ts(d["timestamp"])
                    owner = None
                    for st in session_turns:
                        if st.start <= t:
                            owner = st
                    add_response(d, msg, owner, sid)
        if session_turns:
            sessions[sid] = session_turns
    return turns, days, tools, limits, sessions


def median(xs):
    return statistics.median(xs) if xs else 0


def r2(x):
    return round(x, 2)


def build(turns, days, tools, limits, sessions, until):
    prompts = [t for t in turns if t.kind == "prompt"]
    tasks = [t for t in turns if t.kind == "task"]
    for t in turns:
        r = days.get(t.start.date())
        if r is None:
            r = days[t.start.date()] = {"prompts": 0, "tasks": 0, "steps": 0, "in": 0, "out": 0, "cr": 0, "cw": 0,
                                        "cost": 0.0, "cost_by_model": collections.Counter(), "sessions": set()}
        r["tasks" if t.kind == "task" else "prompts"] += 1
    first = min(days)
    model_names = sorted({m for r in days.values() for m in r["cost_by_model"]},
                         key=lambda n: -sum(r["cost_by_model"][n] for r in days.values()))

    day_rows = []
    d = first
    while d <= until:
        r = days.get(d)
        if r:
            day_rows.append({
                "d": d.isoformat(), "prompts": r["prompts"], "tasks": r["tasks"], "sessions": len(r["sessions"]),
                "steps": r["steps"], "in": r["in"], "out": r["out"], "cr": r["cr"], "cw": r["cw"],
                "cost": r2(r["cost"]), "cost_by_model": {m: r2(r["cost_by_model"][m]) for m in model_names if r["cost_by_model"][m]},
            })
        else:
            day_rows.append({"d": d.isoformat(), "prompts": 0, "tasks": 0, "sessions": 0, "steps": 0,
                             "in": 0, "out": 0, "cr": 0, "cw": 0, "cost": 0, "cost_by_model": {}})
        d += dt.timedelta(days=1)

    def setting(t):
        return f"{model_name(t.model)} · {t.effort}" if t.model else "no reply"

    week_rows = []
    weeks = collections.OrderedDict()
    for row in day_rows:
        day = dt.date.fromisoformat(row["d"])
        wk = day - dt.timedelta(days=day.weekday())
        w = weeks.setdefault(wk, {"w": wk.isoformat(), "days": 0, "prompts": 0, "tasks": 0, "steps": 0, "in": 0,
                                  "out": 0, "cr": 0, "cw": 0, "cost": 0.0, "cost_by_model": collections.Counter(),
                                  "sessions": set(), "settings": collections.Counter()})
        w["days"] += 1
        for k in ("prompts", "tasks", "steps", "in", "out", "cr", "cw"):
            w[k] += row[k]
        w["cost"] += row["cost"]
        w["cost_by_model"].update(row["cost_by_model"])
        r = days.get(day)
        if r:
            w["sessions"] |= r["sessions"]
    for t in prompts:
        wk = t.start.date() - dt.timedelta(days=t.start.weekday())
        if wk in weeks:
            weeks[wk]["settings"][setting(t)] += 1
    for wk, w in weeks.items():
        w["partial"] = w["days"] < 7
        w["sessions"] = len(w["sessions"])
        w["cost"] = r2(w["cost"])
        w["cost_by_model"] = {m: r2(v) for m, v in w["cost_by_model"].items() if v}
        w["settings"] = dict(w["settings"].most_common())
        week_rows.append(w)

    by_setting = collections.defaultdict(list)
    for t in prompts:
        if t.model:
            by_setting[(model_name(t.model), t.effort)].append(t)
    order = {"low": 0, "medium": 1, "high": 2, "xhigh": 3, "max": 4}
    settings = []
    for (m, e), ts in sorted(by_setting.items(), key=lambda kv: (kv[0][0] != "Opus 5.5", kv[0][0], order.get(kv[0][1], 9))):
        mins = [max(0.0, (t.last - t.start).total_seconds() / 60) for t in ts]
        settings.append({
            "model": m, "effort": e, "prompts": len(ts),
            "steps_mean": round(sum(t.steps for t in ts) / len(ts), 1),
            "steps_median": median([t.steps for t in ts]),
            "cost_mean": r2(sum(t.cost for t in ts) / len(ts)),
            "cost_median": r2(median([t.cost for t in ts])),
            "cost_total": r2(sum(t.cost for t in ts)),
            "out_mean": round(sum(t.out for t in ts) / len(ts)),
            "minutes_median": round(median(mins), 1),
            "quick_share": round(sum(1 for t in ts if t.quick) / len(ts), 3),
        })

    lim = [{"kind": k, "d": day.isoformat(), "time": t.strftime("%H:%M")}
           for (k, day), t in sorted(limits.items(), key=lambda kv: kv[1])]

    kinds_c = collections.Counter(k for t in prompts for k in t.kinds)
    real_asks = [t for t in prompts if not t.quick]
    kinds = [{"key": k, "label": label, "prompts": kinds_c[k]} for k, label, _rx in KINDS]
    kinds.sort(key=lambda r: -r["prompts"])

    lengths = []
    for lo, hi in LENGTH_BUCKETS:
        n = sum(1 for t in prompts if t.words >= lo and (hi is None or t.words <= hi))
        lengths.append({"label": f"{lo}–{hi}" if hi else f"{lo}+", "prompts": n})

    quick_c = collections.Counter(t.quick for t in prompts if t.quick)
    phrases = collections.Counter()
    shown = {}
    for t in prompts:
        if t.quick and t.text:
            key = re.sub(r"\s+", " ", t.text.strip().lower()).rstrip(" .!")
            phrases[key] += 1
            shown.setdefault(key, t.text.strip())
    top_phrases = [{"text": shown[k], "n": n} for k, n in phrases.most_common(40)
                   if n >= 3 and all(w in SAFE_WORDS for w in WORD_RE.findall(k))][:12]

    hours = [0] * 24
    weekdays = [0] * 7
    for t in prompts:
        hours[t.start.hour] += 1
        weekdays[t.start.weekday()] += 1

    sess_prompts = [sum(1 for t in ts if t.kind == "prompt") for ts in sessions.values()]
    started_by_session = sum(1 for ts in sessions.values() if ts[0].kind == "task")

    tot = {k: sum(r[k] for r in day_rows) for k in ("steps", "in", "out", "cr", "cw")}
    total_cost = sum(row["cost"] for row in day_rows)
    tz = dt.datetime.now().astimezone().strftime("UTC%z")
    tz = tz[:-2] + ":" + tz[-2:]

    return {
        "generated": dt.datetime.now().astimezone().isoformat(timespec="minutes"),
        "through": until.isoformat(),
        "first_day": first.isoformat(),
        "timezone": tz,
        "pricing": {"checked": "2026-12-25", "unit": "USD per million tokens",
                    "cache_write_5m": WRITE_5M, "cache_write_1h": WRITE_1H,
                    "models": {v["name"]: {k: v[k] for k in ("in", "out", "cache_read")} for v in PRICES.values()}},
        "totals": {
            "prompts": len(prompts), "tasks": len(tasks), "sessions": len(sessions),
            "sessions_started_by_session": started_by_session,
            "days_active": sum(1 for r in day_rows if r["prompts"] or r["steps"]),
            "steps": tot["steps"], "tokens": {"in": tot["in"], "out": tot["out"], "cache_read": tot["cr"], "cache_write": tot["cw"]},
            "cost": r2(total_cost),
            "images": sum(t.images for t in prompts), "prompts_with_images": sum(1 for t in prompts if t.images),
            "quick": sum(quick_c.values()), "words": sum(t.words for t in prompts),
        },
        "models": model_names,
        "days": day_rows,
        "weeks": week_rows,
        "settings": settings,
        "limits": lim,
        "kinds": kinds,
        "kinds_base": len(real_asks),
        "lengths": lengths,
        "words_median": median([t.words for t in prompts]),
        "words_median_real": median([t.words for t in real_asks]),
        "words_max": max((t.words for t in prompts), default=0),
        "quick": {"groups": [{"key": k, "label": label, "prompts": quick_c[k]} for k, label, _rx in QUICK_GROUPS],
                  "top": top_phrases},
        "hours": hours,
        "weekdays": weekdays,
        "tools": [{"label": k, "n": n} for k, n in tools.most_common()],
        "session_stats": {"prompts_median": median(sess_prompts), "prompts_max": max(sess_prompts, default=0)},
    }


def private(text):
    if any(rx.search(text) for rx in PRIVACY_RES):
        return True
    return any(not OK_URL_RE.match(u) for u in URL_RE.findall(text))


def write_examples(turns, path):
    """Candidate example prompts for a human to pick from. Never publish the file as is."""
    picks = collections.defaultdict(list)
    for t in turns:
        if t.kind != "prompt" or t.quick or not (8 <= t.words <= 160) or private(t.text):
            continue
        key = t.kinds[0] if t.kinds else "other"
        picks[key].append(t)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("Candidate example prompts after the privacy filter. Pick by hand; keep this file out of the repo.\n\n")
        for key, ts in sorted(picks.items()):
            ts.sort(key=lambda t: hashlib.sha1(t.text.encode()).hexdigest())
            fh.write(f"===== {key} ({len(ts)} candidates) =====\n")
            for t in ts[:25]:
                fh.write(f"--- {t.start:%Y-%m-%d %H:%M} · {model_name(t.model) if t.model else '?'} · {t.effort} · "
                         f"{t.steps} steps · ${t.cost:.2f} · {t.words} words\n{t.text}\n\n")


def git(*args, check=True, input=None, env=None):
    p = subprocess.run(["git", "-C", REPO, *args], capture_output=True, text=True, input=input, env=env,
                       encoding="utf-8")
    if check and p.returncode != 0:
        raise SystemExit(f"git {' '.join(args)} failed:\n{p.stderr.strip()}")
    return p.stdout.strip()


def git_net(*args):
    """fetch/push: plain first, then through gh's credential helper (Git Credential Manager can crash here)."""
    p = subprocess.run(["git", "-C", REPO, *args], capture_output=True, text=True, encoding="utf-8")
    if p.returncode == 0:
        return
    p2 = subprocess.run(["git", "-C", REPO, "-c", "credential.helper=", "-c",
                         "credential.helper=!gh auth git-credential", *args], capture_output=True, text=True,
                        encoding="utf-8")
    if p2.returncode != 0:
        raise SystemExit(f"git {' '.join(args)} failed:\n{p.stderr.strip()}\n{p2.stderr.strip()}")


def publish(data_text, through):
    """Commit only data/claude-usage.json on top of origin/main and push it.

    Uses a temporary index, so whatever branch or changes this clone has are left alone."""
    git_net("fetch", "origin", "main")
    base = git("rev-parse", "origin/main")
    old = subprocess.run(["git", "-C", REPO, "show", f"{base}:{OUT_REL}"], capture_output=True, text=True,
                         encoding="utf-8")
    if old.returncode == 0:
        try:
            a, b = json.loads(old.stdout), json.loads(data_text)
            a.pop("generated", None)
            b.pop("generated", None)
            if a == b:
                print("No change since the last push.")
                return
        except ValueError:
            pass
    blob = git("hash-object", "-w", "--stdin", input=data_text)
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, GIT_INDEX_FILE=os.path.join(tmp, "index"))
        git("read-tree", base, env=env)
        git("update-index", "--add", "--cacheinfo", f"100644,{blob},{OUT_REL}", env=env)
        tree = git("write-tree", env=env)
    msg = f"Update Claude Code usage numbers through {dt.date.fromisoformat(through):%B} {dt.date.fromisoformat(through).day}, {through[:4]}\n\nWeekly refresh of data/claude-usage.json by tools/claude_usage.py --publish."
    commit = git("commit-tree", tree, "-p", base, "-m", msg)
    git_net("push", "origin", f"{commit}:refs/heads/main")
    print(f"Pushed {commit[:7]} to main.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", action="append", help="a working folder whose transcripts count, with the folders inside it (repeatable)")
    ap.add_argument("--until", help="last day to count, YYYY-MM-DD (default: yesterday, so every day is complete)")
    ap.add_argument("--check", action="store_true", help="print a summary")
    ap.add_argument("--examples", metavar="FILE", help="write privacy-filtered candidate example prompts to FILE")
    ap.add_argument("--publish", action="store_true", help="push only the JSON to origin/main")
    ap.add_argument("--out", default=OUT, help="where to write the JSON (not used with --publish)")
    a = ap.parse_args()

    until = dt.date.fromisoformat(a.until) if a.until else dt.date.today() - dt.timedelta(days=1)
    dirs = []
    for p in a.project or DEFAULT_PROJECTS:
        # The folder itself plus every folder inside it, like the worktrees
        # sessions make (C--a-b gets C--a-b-cc-fix and C--a-b-repo--claude-worktrees-x).
        name = project_folder(p).lower()
        found = sorted(os.path.join(PROJECTS_DIR, n) for n in os.listdir(PROJECTS_DIR)
                       if (n.lower() == name or n.lower().startswith(name + "-"))
                       and os.path.isdir(os.path.join(PROJECTS_DIR, n)))
        if not found:
            raise SystemExit(f"No transcripts for {p} (looked in {PROJECTS_DIR} for {project_folder(p)})")
        dirs.extend(d for d in found if d not in dirs)
    # The text stays in memory only, for the go-ahead list and --examples.
    turns, days, tools, limits, sessions = scan(dirs, until, keep_text=True)
    data = build(turns, days, tools, limits, sessions, until)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"

    if a.examples:
        write_examples(turns, a.examples)
        print(f"Wrote candidates to {a.examples}")
    if a.publish:
        publish(text, data["through"])
    else:
        os.makedirs(os.path.dirname(a.out), exist_ok=True)
        with open(a.out, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
        print(f"Wrote {a.out} ({len(text) // 1024} KB), {data['first_day']} to {data['through']}.")
    if a.check:
        t = data["totals"]
        print(json.dumps({k: v for k, v in t.items()}, indent=1))
        print("\nsetting                prompts steps/p  $/p (1h writes)  $/p (all 5m)  median min")
        prompts = [x for x in turns if x.kind == "prompt" and x.model]
        for s in data["settings"]:
            ts = [x for x in prompts if model_name(x.model) == s["model"] and x.effort == s["effort"]]
            flat = sum(x.cost_flat for x in ts) / len(ts)
            print(f"{s['model'] + ' ' + s['effort']:22} {s['prompts']:7} {s['steps_mean']:7} {s['cost_mean']:10.2f} {flat:13.2f} {s['minutes_median']:11}")
        print("\nlimits:", [(x["kind"], x["d"], x["time"]) for x in data["limits"]])
        print("quick:", data["quick"])
        print("kinds:", [(k["key"], k["prompts"]) for k in data["kinds"]], "of", data["kinds_base"])
        print("lengths:", data["lengths"], "median", data["words_median"], data["words_median_real"], "max", data["words_max"])
        print("hours:", data["hours"])
        print("weekdays:", data["weekdays"])
        print("tools:", data["tools"])
        print("sessions:", data["session_stats"])
        print("weeks:", [(w["w"], w["prompts"], w["sessions"], w["cost"], w["partial"]) for w in data["weeks"]])


if __name__ == "__main__":
    main()
