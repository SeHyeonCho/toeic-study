# Independent check (second full review and checks of new items), 2027-01-02

The learner (Korean university student, TOEIC exam 2027-02-28) must not score below 700, and studies from this app every day, so a wrong answer key, a wrong meaning or a second defensible option costs real points. You are an independent checker: you did not write these items and you don't know what earlier checkers found.

Rules
- Read /mnt/project-files/toeic/src/SPEC.md (formats) and WORKER-RULES.md. No mcp__hearthbot__ tools, no installs, no git. Scripts in /tmp/<your name>/. Do not edit any source file.
- Do NOT open anything under /mnt/project-files/toeic/src/verify/ except this file and the todo file your task names. Earlier reports must not steer you.
- WebSearch/WebFetch are allowed for dictionaries and grammar references only (Merriam-Webster, Oxford Learner's, Cambridge, Collins; for grammar, a reputable grammar reference). The fetch budget is shared by many agents (about 400 an hour in total): make at most one WebFetch every 45 seconds. If a fetch is refused for the rate limit, run `sleep 120` in Bash and carry on; do not give up and do not skip the rest.

Questions (cf pairs, Part 1-7, mock tests)
1. Blind solve first: with a script, print the items WITHOUT answer keys, explanations or translations (cf: hide `ans`, `k`, `tip`; P5: hide `a`, `why`, `no`, `k`, `clue`; P6/P7/P3/P4: hide `a`, `why`, `no`, `ev`, `k`, `qk`; P1: hide `a`, `sk`, `why`; P2: hide `a`, `rk`, `no`, `why`, `k`). Solve every question and save your answers BEFORE looking at the keys.
2. Then compare with the keys and check each item: exactly one defensible option; key right; explanations match the options at their positions; Korean translations faithful; P7 `ev` copied exactly from the text and proving the answer; tables/arithmetic; natural English; P5/P6 category `c` sensible.
3. Record your blind answer for every question id exactly as you first solved it (0-based index; for cf "a"/"b"). Question ids: P5/P1/P2 item id; passages (P3/P4/P6/P7) `<id>#1`, `<id>#2`...; cf `<pair id>#1`, `#2` in the order of `qs`.

Words (vocab)
- For every word check every field: spelling, `p` (part of speech as used in `ex` and on TOEIC), each sense in `m` (main TOEIC sense first), `ex` natural and using the word in that sense and part of speech, `exk` faithful, each collocation in `col` real with the right Korean, each form in `der` real with the right 품사 and meaning, `tip` accurate.
- Check on a dictionary page (WebSearch "<word> merriam-webster", then WebFetch the page) every word in your dictionary todo list, and any other word you doubt. Put the page URL in "dict" for each word you looked up.

Grammar topics
- Check every formula against a grammar reference or dictionary usage notes; put each example sentence into its formula and confirm it is correct English; solve each worked example blind (hide "a"), then compare.

Output: one JSON file at the path your task names, then wait 10 s and read it back:
{"by": "<the checker name your task gives>", "files": [...], "answers": {"<question id>": <your blind answer>, ...},
 "problems": [{"id": "...", "sev": "error" | "improve", "problem": "one line", "source": "URL or 'reasoning'", "patch": {...}}],
 "dict": {"<word id>": "<dictionary page URL>", ...}, "not_checked": ["ids you could not finish"], "notes": "blind score, category balance, anything else"}
- "error" = factually wrong or a second defensible answer. "improve" = clearly useful, keep these few. No style-only changes.
- patch: for a word, only the changed fields with full new values (never id/day/w); for a question, {"item": <the whole corrected item or passage>}.
- Every item you were given must be either fully checked or listed in "not_checked".
Final message: blind score, number of problems by kind with 2-3 examples, words looked up, anything not checked.
