# DESIGN.md

Design notes for the TOEIC study app. The look is called "시험지" (exam paper): a white page, English set in a book serif, Korean UI in a clean sans, one green accent, and black pill buttons.

The structure of this file follows the DESIGN.md templates from the `getdesign` package (MIT).

## Principles

- One thing at a time. The home screen leads with a single "지금 할 것" card and one start button. Everything else is a short list below it.
- Questions get the whole screen. A question screen shows a thin progress bar, the question, and the options. Main actions sit at the bottom, where a thumb reaches.
- Feedback comes from below. After an answer, a green (right) or red (wrong) band rises from the bottom with the result, the explanation, and a large next button.
- English reads like a book. Every English word, sentence, passage and option uses the serif. Korean explanations and UI text use the sans.
- No emoji. Icons are thin line SVGs (1.8px stroke, round caps) that take the text colour. Arrow and play characters are not used as text, because iOS can draw them as emoji. Every icon-only button has an `aria-label`.

## Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#ffffff` | `#111315` | Page |
| `--tint` | `#f4f5f6` | `#1b1e21` | Cards, lists, hero |
| `--tint2` | `#eceef0` | `#24282c` | Secondary buttons, chips, tracks |
| `--line` | `#e3e5e8` | `#2b2f34` | Dividers, option borders |
| `--ink` | `#15171a` | `#eceef0` | Main text |
| `--sub` | `#5b6168` | `#a3a9b0` | Secondary text |
| `--faint` | `#6a7179` | `#8b929a` | Captions (kept at 4.5:1 or more on `--bg`) |
| `--acc` | `#00785c` | `#45c59f` | Right answers, done states |
| `--acc-soft` | `#e5f3ee` | `#14302a` | Right-answer band and option |
| `--bad` | `#bf3a2b` | `#f0806f` | Wrong answers |
| `--bad-soft` | `#fbebe8` | `#3a1f1b` | Wrong-answer band and option |
| `--btn` / `--btn-ink` | `#15171a` / `#ffffff` | `#eceef0` / `#111315` | Primary button |

Dark mode follows the device setting. The user can force light or dark in 기록 > 설정 > 화면 밝기 (`data-theme` on `<html>`).

## Type

- Sans: Pretendard Variable, subset to the characters the app uses (`app/fonts/pretendard.woff2`).
- Serif: Source Serif 4 (`app/fonts/sourceserif.woff2`), class `.en`.
- Sizes: 12, 13.5, 14, 15, 16, 18, 21, 26, 44 (word card), 80 (result score).
- Text inputs are 16px or larger so iOS Safari does not zoom in.

## Components

- **Hero**: `--tint` card, 24px radius, label, title, one primary button.
- **List row** (`.li`): 60px minimum height, bold title, small grey line, chevron on the right.
- **Button** (`.btn`): 54px pill. Primary is black, `.sec` is grey, `.ok` green, `.bad` red, `.ng` soft red.
- **Option** (`.o`): 58px row with a lettered circle. Selected = ink border; right = green; wrong = red.
- **Word card** (`.wcard`): the front shows only the word. Tap to flip to part of speech, meaning and example. After flipping, swipe right for 맞았어요 or left for 틀렸어요; the card border and the hint under it show which side is which. Swiping before flipping only flips. Buttons do the same, and either way the next card comes up at once.
- **Self-graded words** (cards, 뜻 떠올리기, 듣고 떠올리기): one tap records the answer and moves on, with no answer band. A back button sits at the left of the bottom bar on every word, front or back, and is off only on the first word. A word already answered opens on its answer with the earlier choice outlined; tapping the other choice changes it, tapping the same one or the forward arrow moves on unchanged. A second tap within 0.35 s of a choice is ignored. The result screen has 마지막 단어 다시 고르기 for a last tap made by mistake. 뜻 보고 쓰기 moves on at once only when the typed answer is right; a wrong one stays to show the answer. Part 5 to 7 and listening keep their explanation band.
- **Feedback band** (`.qbar.fb`): fixed to the bottom, up to 62% of the screen, scrolls inside.
- **Question sheet** (`.qside`): on phones, Part 6/7 questions sit in a sheet over the passage that folds to 170px. On screens 900px and wider the passage and questions sit side by side.


### Long text
- **Headword** (`.wfit .word`): never breaks inside a word. It shrinks from 44px to fit its line (down to 20px), using a container query and the word's width measured from Source Serif 4's character widths (`wordEm` in app.js). A phrase breaks only at spaces, sized so it takes at most two lines. Checked against all 1,000 words at 320 to 440px widths with the font's metrics: nothing overflows and no phrase runs to three lines; the smallest card size is about 24px at 320px and 31px at 375px.
- **Korean** breaks only between words (`word-break: keep-all`), with `overflow-wrap: break-word` so a run longer than the line still breaks instead of leaving the screen. Headings and buttons use `text-wrap: balance`, paragraphs `pretty`, so one word is not left alone on a line where the browser supports it.
- **Meanings with several senses** (`a; b; c`) show one sense per line; notes in brackets are smaller and grey.
- **Bottom bar**: buttons don't wrap their text. With four buttons (back, wrong, right, forward) the forward arrow is hidden under 360px, since tapping the same choice moves on.
- **Word set grid**: 3 columns under 400px, 4 above, 5 on wide screens, so labels like 951~1000 stay on one line.


### Carrying on
- Every unfinished session is kept by kind (`DB.runs`, keyed like `v:d3:m`, `p5`, `rev`, `cf`, `weak`, `wrong:p5`, `m1`; retries are `re:<kind>`, a record's 틀린 N개 is `rw:<record>`, 복습할 단어만 and 틀린 단어 전부 are `wrev` and `wwrong`); word sets keep theirs in `setState`. Tapping the same thing again carries on where it stopped, whichever way it was left (나가기, back gesture, closing the app, doing something else first). Finishing clears it. The setup screen for Part 5 to 7, listening and dictation offers 하던 것 이어서 하기 or 새 문제로 시작하기. 오늘 lists up to three unfinished sessions, newest first, in a small 하던 것 row above 지금 할 것; each carries on or can be dropped with ×, which forgets the place but keeps answers already recorded. The morning reminder opens today's next step, which carries on by itself if that kind was left unfinished.
- The place is saved on every answer and again whenever the app goes to the background (`visibilitychange`), since iOS may close a home-screen app without `pagehide`. The app also asks for persistent storage where the browser supports it.
- A mock test is kept too. Leaving it (나가기 and back ask first) pauses it: listening starts the stopped question's audio again, and reading keeps the time that was left, so the clock does not run while the app is away or in the background. The mock screen offers 이어서 풀기 or 처음부터 새로 풀기; starting over asks before throwing away the answers.
- Retries of wrong words are saved as their own kind (`v:d3:re`, `v:s3:re`) so the Day's or set's score stays the full one. Older retries that were saved under the Day itself are skipped when showing the score (their label ends in `· 틀린 것만`); the records are left as they are.
- Places travel with the sync code (1.2.0 server): each place (`r:<kind>` run, `s:<set>` word-set position) keeps the newer copy, and a finished or dropped place is kept as a dated empty entry for 90 days so an older copy on the other device can't bring it back. The same mock sitting (same start time) answered on two devices keeps both devices' answers. A server from before 1.2.0 ignores places, so each device keeps its own and records still merge.
- Word sessions come in a new order each time they are opened: words already checked keep their order at the front, so going back still matches, and only the rest are shuffled. 틀린 것만 다시 is shuffled too.

### Words: progress and review
- 50-word set K holds exactly Day 2K-1 and Day 2K, so a finished set counts for both Days (the newer of the Day's own round and the set's round is shown). 오늘 offers the next unfinished set, in the 단어만 공부하기 mode last used, when a set was the last thing used for words; otherwise it offers Days.
- 1.3.0 added Days 41~46 (1,150 words, 23 sets). Words sort by Day, so sets 1~20 keep their words. The number of Days is read from the data. Days 41~43 (connectors, prepositions, adverbs) come before the other unfinished Days, and the sets holding them before the other sets, because Part 5 asks about them in nearly every set; finished Days stay finished.
- Wrong words come back after 1, 3 and 7 days. Right words come back after 7 (plus 0 to 6 days, spread by the word so one day's words don't all return together), 21 and 60 days, then they are done; a wrong word that passes its 7-day check joins at 21 days. At most 20 right words are due a day, oldest first, so words seen before this came in return a little at a time; wrong words are never held back. The icon number follows the same cap.

- 뜻 보고 쓰기: if the written word is another word from the list whose meaning shares a sense with this one (submit / hand in, approve / authorize), it isn't graded: the note says that word fits too but a different word is being learned, and asks once more, without showing the answer. A wrong mark can be changed with 맞은 걸로 바꾸기, recorded as a fix of the wrong answer.

### Mock tests and the last two weeks
- 오늘 offers mock 1 on the first weekend day, exam date or not, so the learner sees where they stand early. Mock 2 comes on a weekend in the last three weeks before the exam (two weeks after mock 1 without an exam date), at least a week after mock 1. One mock a day: a mock finished today shows as done and the other waits. No mock on the exam day or the day before. A mock already started is offered any day except those two.
- New Part 5 questions are spread over every day up to the exam; words still finish two weeks before it. Listening (every 4 days) and Part 6·7 (every 2 days) use their usual amount, or less when the unseen ones would run out before the exam, never under two thirds of it. In the last two weeks 오늘 adds a 15-question round of the weakest types.
- The mock result compares the estimate with 700: the goal counts as met only when the low end of the range reaches 700.

### Content checks
- Every item that ships has a check record on its current content (src/verify/records.json); build.py stops when one is missing, stale, or its blind answers differ from the key. Old items need one independent check and a dictionary check for words; new items two checkers who don't see each other. After the second review found only translation, tip and explanation misses, those fields were swept once more in every item.
- 2027-01-02 second full review (src/verify/v2): all 1,000 words and 40 confusable pairs field by field, 245 of them against Merriam-Webster / Oxford Learner's / Cambridge pages; every Part 1~7 and mock question solved blind again by a separate checker. Fixes are applied from the reports' patches; new content is checked the same way before it goes in.
- 14 confusable pairs had both answers swapped before 1.2.3. Answers saved without the `cf2` mark (any older version, any device) are read the other way round, and those words drop out of old wrong lists; the saved events themselves are left as they are.

### Grammar
- 연습 → 문법 공식: one page per Part 5 type. Formulas are written with words (관사 + (부사) + [형용사] + 명사), brackets mark the slot and show in the accent colour. Worked sentences show the sentence and its options; the steps that put the words into the formula, and the answer, open with 풀이 보기. Then the usual mistakes and a button to that type's Part 5 questions.

### Practice choices
- 오늘's Part tasks count finished units of that kind today: a Part 5 or Part 1~2 question, or a passage/talk once all its questions are answered. So two short Part 7 passages finish 'two passages' however many questions they have.
- Weak types go by each type's last 20 answers (at least 5 to show). 20 is about two sessions of one type: one slip moves it by 5%, and old mistakes stop counting once the type is learned. Weak-type practice draws from Part 1~7, dictation and confusable words; a session with no questions never opens, from any path.
- Part 2's voices are picked from the question's id, so replaying it keeps the same speakers.

### Mock test estimate
- ETS publishes no conversion table: each test form is equated, and its score user guide gives the measurement error as about 25 points per section. So the result shows a range: the middle follows a widely shared unofficial table (the same for listening and reading), and each section is widened by 25 points. It is labelled as an estimate and compared with 700: met only when the low end reaches it. From 1.3.0 the middle is 45 lower for listening and 60 lower for reading, because reviewers judged these mocks easier than the real test (by about 30~60 and 30~80). Old results show it too, since it is worked out from the numbers right.

### Phone features
Each one is used only where the browser has it, and does nothing otherwise (the Claude preview, older phones).
- **Back**: screens go into the browser history, so the back gesture and Android's back button return to the previous screen. Leaving a question this way saves the place, as 나가기 does. During a mock test it asks first. Card swipes that start within 24px of the screen edge are left to the back gesture. Whether an iPhone home-screen app gets the swipe-back gesture on current iOS is still to be checked on the phone after installing; the handling is the same either way.
- **Screen on**: a screen wake lock is held only while listening, taking dictation, 듣고 떠올리기 or a mock test, taken again after coming back from another app, and released when the question closes (home-screen apps on iOS 18.4 and later).
- **Icon number**: the home-screen icon shows how many words are due for review today, cleared when none are left. The app saves its review dates in the `toeic-meta` cache so the service worker can recount them when the morning reminder arrives (iOS 16.4 and later, home-screen app only).
- **Morning reminder**: tapping it opens what was in progress, or else today's first unfinished study. An app that is already open with a question on screen is left alone.
- **Sound on silent**: the audio session is set to `playback`. Whether iPhone then speaks with the ring switch on silent is not confirmed for speech synthesis.

## Motion

- Screens fade in (180ms). The feedback band slides up (240ms). Word cards flip with a short tilt (260ms).
- Everything is turned off under `prefers-reduced-motion: reduce`.

## Phone details

- `viewport-fit=cover` with `env(safe-area-inset-*)` padding for the notch and home bar.
- The bottom bar moves above the on-screen keyboard (Visual Viewport API).
- Long words wrap with `overflow-wrap: anywhere`.
- Touch targets are at least 44px.
