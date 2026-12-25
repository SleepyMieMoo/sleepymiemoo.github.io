---
name: update-qa
description: Refresh and expand the QA / game tester details on the portfolio from real work. Pulls the latest Cannon Capture numbers and newly verified fixes from GitHub (plus ChocoNeko's QA tracker), picks the stories worth showing with the owner, then updates every page that repeats those numbers and adds new testing examples or QA samples. Use when the owner says "update the QA stuff", "add my latest testing work", "refresh the numbers", "add a new bug report sample" or similar.
---

# Update the QA work on the portfolio

Read `CLAUDE.md` first, especially **Truth rules**, **Where QA facts come from** and **Numbers live in several places**. Work on a branch, never on `main`.

## 1. Find out what's already on the site

- `cannon-capture.html`: the "Updated ..." dateline and the "Numbers are from ... on <date>" note give the date of the last refresh. Note the current `ul.stats` numbers and version.
- The examples and smaller catches under "How I test it" and the samples listed in the `ul.toc` of `qa-samples.html`, so nothing gets added twice.

## 2. Gather what's new since then (read-only)

Use the date from step 1 as `SINCE` (YYYY-MM-DD).

```bash
R=SleepyMieMoo/cannon-capture
for q in "is:issue" "is:issue label:verified" "is:issue label:\"fixed - needs verify\"" "is:pr is:merged"; do
  echo "$q: $(gh api -X GET search/issues -f q="repo:$R $q" --jq .total_count)"
done
gh api repos/$R/contents/package.json --jq .content | base64 -d | grep '"version"'
gh issue list -R $R --state closed --label verified --search "closed:>=$SINCE" --limit 300 --json number,title,closedAt,labels
gh issue list -R SleepyMieMoo/choconeko-qa --state all --search "updated:>=$SINCE" --limit 100 --json number,title,state,closedAt,labels
```

From the verified list, shortlist 3 to 6 candidates that show QA skill best. Good signs: the owner found it in their own playtest; it only showed on the live site, a phone or one browser; it needed evidence (logs, numbers, a probe, a recording); a fix that "worked" but still failed a retest; a regression the owner caught; a follow-up found after "it works". For each candidate, read the issue body and comments (`gh issue view <n> -R $R --comments`) and note the facts: build, devices, what was seen, what was asked for, cause, fix version, verification date.

## 3. Check with the owner before writing

Show a short summary: the new numbers next to the old ones, and the shortlist (one line each, with the issue link). Then ask, using AskUserQuestion where the answer is a choice:
- Which stories to feature, and where: a new example on `cannon-capture.html`, a full bug report in `qa-samples.html`, a line on the portfolio page, or not at all.
- Whether a new example replaces a current one, is added (then the number in the "How I test it" heading changes) or is a short item in "Smaller catches".
- What only they know: what they noticed first, what it felt like as a player, which device or browser, what a playtester said.

Never fill a gap with a guess. Leave it out, or use a `<span class="ph">[...]</span>` placeholder in a QA sample.

Ideas for expanding the QA samples, when the owner has the real material: a Cannon Capture test plan for a real change; a device and browser matrix from real runs (budget Android phone, PC browsers); the release checklist behind "19 automated live checks + my playtest"; a regression pass after a big upgrade. Each one is labelled honestly, like the existing samples.

## 4. Write it

- Update every number in the **Numbers live in several places** list together, with the new date and version. Keep phrases like "in seven weeks" true (recount weeks from October 7, 2026, or reword).
- New examples follow the existing `div.case` pattern: **What I noticed**, **What I did**, **Outcome**, with build numbers and a link to the full report if there is one.
- New bug reports follow the CC-929 report in `qa-samples.html`: `section.report` with an id, kicker and label, `dl.fields` (ID, date found, who did what, severity, priority, component, status), environment, preconditions, steps, expected, actual, reproduction rate, evidence, notes, and a `table.stack` of fixes and retests. Add it to the `ul.toc`, strongest first. The playtest log is the pattern for a test session: goal, time, build, who did what, result, the notes worth reading, and what is still open.
- Update the portfolio's "Right now" card, its three "start with these" pieces, the QA samples Work card and `resume.html` if what's newest or strongest has changed, and the home page's Cannon Capture world if what it says about the game changes.
- Follow the **Writing voice**: SleepyMie's first person, plain and specific. AI agents wrote the fixes; SleepyMie found, reported, retested and verified.

## 5. Check, preview, hand over

1. `python tools/check_site.py` must print `OK`.
2. Start the `site` preview (`.claude/launch.json`) and look at every changed page in light and dark and at 375px wide.
3. Give the owner the preview link and a short list of what changed on each page, quoting any sentence that states a new fact so they can confirm it.
4. Commit on the branch once they're happy (message like "Update portfolio with Cannon Capture QA work through 0.100.NNN"). Publishing is a separate step: `/publish`, only when the owner asks.
