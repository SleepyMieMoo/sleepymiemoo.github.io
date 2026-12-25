# SleepyMie's portfolio site

The personal portfolio of SleepyMie, a junior QA / game tester looking for a remote junior QA or game tester role. Live at https://sleepymiemoo.github.io/. Its job is to get SleepyMie hired, so every change should make the site more truthful, more personal or easier for a hiring manager to read.

The repository is **public** and GitHub Pages publishes `main` as soon as it is pushed. Anything committed can be read by anyone.

## The two kinds of work here

1. **Keeping the QA work current** (`/update-qa`). New numbers, verified fixes, bug reports and test samples from Cannon Capture and ChocoNeko, added from time to time.
2. **Making it more personal** (`/personalize`). More of who SleepyMie is, in their own words. Personal facts only ever come from the owner.

Smaller edits (a typo, a link, a style tweak) need neither skill: just make them, run the checks and preview.

## How the site is built

Plain hand-written HTML, CSS and JavaScript. No build step, no framework, no package.json. GitHub Pages builds it with its default Jekyll (`_config.yml` only keeps the repo's own tooling off the live site).

| File | What it holds |
| --- | --- |
| `index.html`, `home.css`, `home.js` | Home: a swipeable carousel of "worlds" (Sleepy cat, Cannon Capture, ChocoNeko), each re-theming the page, with a thumbnail strip to switch. The Sleepy cat world is a night/day forest scene with a time hello ("It's 9:30 pm, good evening!") and a sky that follows the visitor's clock (golden light at dawn and dusk, a moon that crosses the night). "Use my clock" in Site settings turns that off. Only the home page loads `home.css` and `home.js` |
| `portfolio.html` | Portfolio: hero with the "Right now" card, About, Work (the three best pieces first, then the games and the rest), "It looked fine. I checked.", How I test (each skill links to its proof), Contact |
| `about-me.html` | Who SleepyMie is, the games shelf with the sleeping cat, How I work, My test bench, quotes from AI teammates and SleepyMie's own messages to them |
| `resume.html` | One-page résumé, also laid out for printing (check it still fits one page). Only facts that are already on the site |
| `cannon-capture.html` | Cannon Capture: numbers, what the unverified issues are, six testing examples and some smaller catches, tools asked for, how a change ships |
| `qa-samples.html` | Written QA samples, strongest first: bug reports, playtest log, API test report, fix verification log, test plan |
| `claude-code.html`, `claude-code.js` | How I use Claude Code: usage charts drawn from `data/claude-usage.json`, plus hand-picked example prompts |
| `data/claude-usage.json` | Made by `tools/claude_usage.py` from the owner's Claude Code transcripts; a weekly job on the owner's PC pushes it to `main` (see `tools/claude-usage-howto.md`) |
| `case-study-1.html`, `case-study-2.html` | ChocoNeko case studies |
| `styles.css` | All styles. Blueberry light and Blueberry Night dark themes as CSS custom properties |
| `theme.js`, `settings.js`, `menu.js`, `micro.js`, `fx.js` | Theme button, Site settings panel, phone menu, micro-interactions, night-sky effects (`fx.js` is on the home page and the portfolio only) |
| `freeze.js` | The "Try it" drawing of the CC-929 freeze in the portfolio's first Work card (portfolio only). Without JavaScript the before and after notes stay |
| `images/` | Link-preview images (1200x630 PNG) and Cannon Capture screenshots (`images/cannon/<name>-640.webp` and `-1280.webp`) |
| `fonts/` | Nunito, the site font: one Latin-only variable WOFF2 for every weight, kept on the site (not loaded from Google), with its SIL Open Font License (`OFL-nunito.txt`) |
| `tools/check_site.py` | The site check (see Checks) |
| `tools/claude_usage.py`, `tools/*weekly*.ps1` | The Claude Code usage counter and its weekly job (`tools/claude-usage-howto.md`) |

### Copied on every page: change one, change them all
- The inline `<script>` at the top of `<head>` (applies theme, effects, touches and reduce motion before first paint). Keep it byte-identical everywhere. The home page has a second inline script right after it (the clock sky hook that `theme.js` reads); that one is home-only.
- The header: brand, nav, theme, settings and menu buttons. The brand links to `index.html` (the home page uses `#top`). The portfolio nav uses `#work`-style anchors and has the extra "How I test" item; other pages link to `portfolio.html#...`. Each page marks its own nav item with `aria-current="page"` (the home page has none).
- The footer.
- The meta block: `<title>Page | SleepyMie</title>`, description, `og:*` tags with an `og:url` that matches the page, `og:image`, `twitter:card`, and the `<link rel="preload">` for `fonts/nunito-latin.woff2` just before the stylesheet link.

### Page building blocks (reuse these, don't invent new ones)
- Article pages: `<article class="cs ...">`, ending with the `btn ghost back` link to `portfolio.html#work`.
- Lists of proof: `ul.habits.proof` (a skill or claim in `<strong>`, one line, then a link to the example).
- QA samples: `section.report` with a `p.kicker` + `span.label`, `dl.fields`, `span.status` for outcomes, `span.ph` for `[placeholders]` (gather the gaps of one report into one line), `ul.attach` for evidence, `dl.fields.times` for a timeline. Reports have a "Who did what" row. Each new sample also gets an entry in the `ul.toc` list at the top.
- Tables: `table.stack` with a `data-label` on every `<td>` so they stack on phones. Wide tables go in `div.table-scroll` with the scroll hint.
- Cannon Capture: `ul.stats`, `div.case` for each testing example, `figure.shot` for screenshots.
- Screenshots: WebP at 640 and 1280 wide with `srcset`, `sizes`, `width`, `height`, `loading="lazy"`, `decoding="async"` and alt text that describes what is on screen. Small crops from a playtest are one WebP at their own size. Numbered markers on a screenshot: `div.annotated` with `ol.shot-key`.
- Case study media still to come: `div.media-ph` with `role="img"` and an `aria-label`.

### Styling rules
- Colours come from the theme's custom properties (`var(--accent)`, `var(--card)` ...). Never hard-code a colour; check both light and dark.
- Any new animation must switch off under `[data-motion='reduce']` and respect `[data-fx='lite'|'off']`, like the existing ones in `styles.css`.
- Keep it light. The site is meant to run well on a budget phone, like the games SleepyMie tests.
- Accessibility is part of the pitch: real alt text, `aria-hidden` on decoration, visible focus, headings in order.

## Writing voice

Read a page or two before writing. The site sounds like SleepyMie:
- First person, warm and plain. Short sentences, contractions, everyday words. A little playful in personal parts ("Heya!"), factual in QA parts.
- Specific over general: builds, dates, devices, counts, what was seen. "Every battle froze on its first frame" beats "a critical issue".
- Explain a technical term the first time, briefly: "a click probe (logging every step of a click)".
- British spelling: colour, behaviour, optimisation, favourite.
- In prose, prefer full stops, commas and colons to em dashes.
- When text talks about SleepyMie in the third person (quotes, captions), it uses they/them.
- Dates: "Nov 10, 2026" in report fields, "November 23, 2026" in datelines.

## Truth rules (this is a job-hunting site)

- **Never invent anything**: no numbers, dates, builds, devices, quotes, testimonials, employers, titles, skills or personal facts. Every new claim must trace to a GitHub issue, commit, log, or the owner's own words in chat.
- **AI agents write the code.** SleepyMie sets the direction, makes design calls, playtests, reports, verifies and approves releases. Never say or imply SleepyMie wrote the code.
- **ChocoNeko** is in development: its places are published but **not publicly launched**. Keep that wording.
- A detail that isn't known goes in a placeholder, `<span class="ph">[version]</span>`, never a guess.
- Write-ups made after the fact keep their "Retrospective write-up" label. Quotes from AI teammates are real, attributed and dated.
- Contact details: only what is already on the site (the kokonutsupport address and the ChocoNeko links). Add no other email, real name, location, age or account unless the owner says so in chat.

## Where QA facts come from

- **Cannon Capture**: GitHub `SleepyMieMoo/cannon-capture`. Every change is an issue; the label `verified` is SleepyMie's sign-off, usually after playing the change live. About 45 are tests, tools, notes or tidied code signed off on the agents' checks, and a few were signed off in batches, so never write that the whole count was verified by playing. The label `fixed - needs verify` means it is waiting for that. The live game is https://cannoncapture.com/. Counts the site uses:
  - tracked issues: `gh api -X GET search/issues -f q="repo:SleepyMieMoo/cannon-capture is:issue" --jq .total_count`
  - verified: same query plus `label:verified`
  - merged changes: `repo:SleepyMieMoo/cannon-capture is:pr is:merged`
  - current version: `gh api repos/SleepyMieMoo/cannon-capture/contents/package.json --jq .content | base64 -d`, the `"version"` line on `main`
- **ChocoNeko**: QA tracker `SleepyMieMoo/choconeko-qa` (public). The Roblox game is https://www.roblox.com/games/129419556998762/Choco-Neko.
- **The owner**: anything else (what they felt, what a playtester said, personal details) comes from asking them.

### Numbers live in several places: update them together
When Cannon Capture numbers or the version change, update every one and the date they were taken:
- `index.html`: the Cannon Capture world's card, if what it says about the game changes.
- `portfolio.html`: the "Right now" card, the About paragraph ("over 600 issues", "Since October"), the Cannon Capture Work card (issues, verified, version range, weeks), the QA samples Work card if a new sample was added.
- `resume.html`: the first Cannon Capture bullet and its date.
- `cannon-capture.html`: the 31 issues from friends' feedback and how many are done (Playtesting), the "Updated ..." dateline, the "In short" paragraph, `ul.stats`, the "Numbers are from ... on <date>" note, the block on the issues that aren't verified (its heading, the "about 45" behind-the-scenes issues and four counts), and "Where it got to".
- `qa-samples.html`: anything marked as still open, like the playtest log's retest of the released version (issue #1430).
- The `<meta name="description">` and `og:description` of any page whose summary changed.

## Where work runs

**Cloud first, to spare the owner's PC** (their rule, December 25, 2026; the PC's limits are in `CLAUDE.local.md`). Whatever can run from the pushed branch goes to a cloud session. What has to stay on the PC runs as one light step at a time.

| Where | What belongs there |
| --- | --- |
| **Cloud sessions** (the default once the branch is pushed) | The full look check: every changed page in light and dark, at 375 and 1280 px, plus the printed résumé. Link sweeps, accessibility passes, tidying CSS, a fresh read as a hiring manager |
| **The main session, on the owner's PC** | What needs this PC or the owner: QA facts (the session notes and the private tracker can only be read here), wording and feel, commits and publishing |
| **Helpers** (subagents of that session) | Questions that only need reading here, like tracing a claim to its source. Only one writes a given file, and `styles.css` has one writer at a time |

- **Pushing a branch is public too.** Anyone can read it on GitHub, even before it's merged. So before the first push the owner has seen every new personal or quoted line, word for word, and said yes. That comes before any cloud work on the branch.
- **Light on the PC.** One command at a time, no parallel downloads, long logs read line by line, one browser tab and a handful of screenshots. Check the free memory before a preview.
- **Send the facts with the job.** A helper or cloud session can't see the chat, and the cloud can't see this PC or the private tracker. Give it each fact with its source: an issue, a commit, or the owner's words and the date. Without a source it leaves a placeholder, never a guess.
- **Someone else checks new claims.** Before the owner sees new text, a helper that didn't write it traces every new number, date, quote and "I did" to its source.
- **A cloud session ends at a pull request.** It never pushes to or merges `main`, because that publishes the site. The pull request says which commit `python tools/check_site.py` passed on, what was looked at and what wasn't.
- **Two lessons from Cannon Capture's cloud runs.** Push the branch after every round, because unpushed work can be lost with the cloud machine. And the owner can't open a preview that runs there, so share pictures.
- Keep it small: a few helpers for a big job, none for a small one.

## Checks and preview

- `python tools/check_site.py` checks every page: local links and `#anchors` resolve, images exist and have alt text, `stack` tables have `data-label`s, the head script and footer match on every page, and each page has its title and link-preview tags. Run it before every commit; it must print `OK`.
- Preview locally: the `site` server in `.claude/launch.json` (`python -m http.server 8000`, open http://localhost:8000/). Look at the changed parts here, in light and dark and at phone width (375px). The full sweep of every page runs in the cloud.

## Git and publishing

- Work on a branch, not `main`. Commit messages follow the history: a short summary line ("Update portfolio with Cannon Capture QA work through 0.100.118"), then a few plain lines on what changed per page.
- **Merging or pushing to `main` publishes the live site.** Only do it when the owner says so in chat, after they've seen the preview.
- After a publish, the Pages build takes a minute or two. Check https://sleepymiemoo.github.io/ shows the change.

Machine-specific notes (local paths, this PC's limits) live in `CLAUDE.local.md`, which is not committed.
