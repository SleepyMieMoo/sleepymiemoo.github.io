---
name: personalize
description: Make the portfolio more personal, in SleepyMie's own voice. Interviews the owner a few questions at a time, then works their answers into the About me page, the home page or a new section, and shows the wording before anything is committed. Use when the owner says "make it more personal", "add more about me", "it feels too formal", "add my hobbies / setup / story" or wants a part of the site to sound more like them.
---

# Make the site more personal

Read `CLAUDE.md` first, especially **Writing voice** and **Truth rules**. Personal facts only ever come from the owner's own words in this conversation. The site is public: nothing personal goes on it until the owner has seen the exact wording.

## 1. See what's there

Read `about-me.html`, the home page `index.html` (the worlds carousel: the Sleepy cat hello, and one world per game), and the hero, "Right now" card and About section of `portfolio.html`. Note what already says who SleepyMie is, and what's missing.

## 2. Pick a focus with the owner

Ask what they'd like to work on this time (AskUserQuestion, with these as options and room for their own):
- **My story**: how they got into games and testing, what made them want QA as a job.
- **Outside of testing**: hobbies, art, music, pets, what they play for fun right now.
- **My setup**: the PC, the budget phone, the tools they like, and why low-end devices matter to them.
- **What I'm learning / looking for**: skills they're building, the kind of team and role they want, how they like to work.
- **Look and feel**: the mascot, a photo or drawing of their own, colours, small touches that feel like them.

## 3. Interview, a few questions at a time

Ask two or three open questions in plain chat, then follow up on what they say. Prefer "tell me about a time..." to yes/no. Keep their phrasing: words they use about themselves are better than anything written for them. Stop when there's enough for the section; this can be done over several sessions.

Before using any detail that identifies them or where they are (real name, age, school, city, time zone, face photo, other accounts), ask whether they want it on a public site. The default is no.

## 4. Draft the wording in chat first

- Write it as SleepyMie: first person, warm, plain, a little playful. Short paragraphs.
- Offer two versions when tone matters (for example, a playful one and a calmer one) and let them pick or mix.
- Show the plain text before the HTML, and point out any sentence you inferred rather than took from their words, so they can fix it.
- Keep the portfolio's purpose in mind: personal parts should still help a hiring manager see why SleepyMie would be good to work with. Tie a hobby or story to how they test where it fits naturally, and don't force it where it doesn't.

## 5. Put it on the page

- Prefer `about-me.html` for longer personal parts; keep the home page short and calm (the hello line, a world's card) and the portfolio hero short (the lead, the "Right now" card, the games chips).
- Reuse the site's building blocks and theme variables (see `CLAUDE.md`). A new section on About me is a `section` with an `h2` inside `article.cs.about`. Images the owner provides go in `images/` as WebP with alt text they approve.
- If the home page, portfolio or About me summary changes, update that page's meta description and `og:description` to match.

## 6. Check, preview, hand over

1. `python tools/check_site.py` must print `OK`.
2. Start the `site` preview (`.claude/launch.json`) and look at the changed pages in light and dark and at 375px wide.
3. Give the owner the preview link and the final wording. Commit on the branch once they're happy. Publishing is `/publish`, only when they ask.
