# How I use Claude Code: how the page updates

`claude-code.html` draws its numbers from `data/claude-usage.json`. That file is made on my PC by `tools/claude_usage.py` from my Claude Code transcripts (`~/.claude/projects/<project folder>/*.jsonl`). The page script is `claude-code.js`; its styles are the `.usage` block at the end of `styles.css`.

## Rebuild the numbers by hand

From the repo root:

```powershell
python tools/claude_usage.py --check
```

This writes `data/claude-usage.json` (counts only: no prompt text, paths or session names) and prints a summary. By default it counts whole days up to yesterday. Useful options:

- `--until 2026-12-04`: stop at another day.
- `--project <working folder>`: whose transcripts count, along with the folders inside it (the worktrees sessions make, like `cc-fix` or `.claude/worktrees/x`). Repeat it for more than one. The default is `~/cannon-capture-game`.
- `--examples <file outside the repo>`: write candidate example prompts that passed the privacy filter, to pick from by hand. The page's examples are written into `claude-code.html` and only change when I edit them.

The script reads one line at a time and takes about 10 seconds, so it's fine on this PC.

## The weekly job

`tools/weekly-claude-usage.ps1` runs `claude_usage.py --publish`, which recounts and pushes only `data/claude-usage.json` to `main` as one commit on top of `origin/main`. It doesn't touch the checked-out branch or any other file. If nothing changed it pushes nothing. Its log is `%LOCALAPPDATA%\sleepymie-claude-usage\weekly.log`.

Install it from the clone that stays on `main` (Monday 10:00 by default, or the next time the PC is on):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\install-weekly-job.ps1
```

Run it once now, or remove it:

```powershell
Start-ScheduledTask -TaskName 'SleepyMie Claude usage page'
Unregister-ScheduledTask -TaskName 'SleepyMie Claude usage page' -Confirm:$false
```

Because the job pushes to `main` from elsewhere, pull before editing here, and don't commit a hand-made `data/claude-usage.json` over a newer one.

## What counts

- **Prompt:** a message I typed or a button I pressed (`turnOrigin` `human`), minus compaction summaries and text the app adds. The app can put a note (`<system-reminder>`) in front of a typed message or a task, so those notes are skipped before the message is classified. Tasks one session hands to another count as `tasks`, not prompts. Forked sessions repeat their parent's messages, so prompts are deduplicated by message id.
- **Step:** one API response. A response is spread over several transcript lines that share `message.id`, so usage is counted once per id (tool calls once per tool-use id).
- **A prompt's cost and steps:** everything from that prompt to my next one in the same session, helper agents included.
- **API price:** list prices in `PRICES` (checked December 5, 2026). Cache writes at 1.25x input (5-minute cache) or 2x (1-hour cache, which Claude Code mostly uses). I'm on the Max plan, so this is an equivalent, not a bill.
- **Limit hits:** the app's own "You've hit your ... limit" messages, one per kind per day.
- **Kinds of work and quick replies:** keyword rules (`KINDS`, `QUICK_GROUPS`) on my own words, so they're rough. The list of most-used replies only keeps replies used at least three times whose every word is on `SAFE_WORDS`.

## When something changes

- New model: add it to `PRICES` (and a colour class in `claude-code.js` if it should get its own colour).
- New injected message type showing up as a prompt: add its opening text to `SKIP_PREFIXES`.
- Run `python tools/check_site.py` after editing the page, and preview it with the `site` server in `.claude/launch.json`.
