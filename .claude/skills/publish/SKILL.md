---
name: publish
description: Publish the portfolio's finished branch to the live site (merge into main, push, confirm GitHub Pages rebuilt it). Only when the owner asks for it.
disable-model-invocation: true
---

# Publish the site

Pushing `main` publishes https://sleepymiemoo.github.io/ to anyone. Only run this when the owner has asked to publish in this conversation.

1. Make sure the work is committed on its branch (`git status` clean) and `python tools/check_site.py` prints `OK`.
2. Show the owner what is about to go live: `git log --oneline main..HEAD` and `git diff --stat main...HEAD`. If they haven't seen it in the preview yet, offer that first.
3. `git fetch origin`. If `origin/main` has commits the branch doesn't, rebase the branch onto it and run the check again.
4. Merge into `main` without rewriting history (`git switch main`, `git merge --ff-only <branch>`; if that fails, stop and tell the owner why), then `git push origin main`.
5. Wait for the Pages build: `gh api repos/SleepyMieMoo/sleepymiemoo.github.io/pages/builds/latest --jq '{status, commit, error: .error.message}'` until `status` is `built` for the pushed commit (usually a minute or two). If it reports `errored`, show the error.
6. Open the changed pages on https://sleepymiemoo.github.io/ (add `?v=<short commit>` to skip the cache) and confirm the change is there. Tell the owner it's live, with links.
7. Offer to delete the merged branch.
