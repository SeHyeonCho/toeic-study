# TOEIC quiz content spec

Learner: Korean university student aiming for TOEIC 650~700 (needs 600+). Everything the learner reads in explanations is in **Korean**, friendly polite tone (해요체, e.g. "~라서 B가 맞아요."). English items must be **newly written, original** TOEIC-style items. Never copy or closely paraphrase ETS official tests, 기출, or published prep books.

Level: mostly what a 650~750 test-taker meets (Part 5 difficulty roughly easy 40% / medium 45% / hard 15%). Business/office/everyday settings typical of TOEIC (offices, hiring, shipping, travel, hotels, restaurants, events, maintenance, retail, finance basics). Natural modern American business English. Names: varied, international, fictional companies (e.g. "Brightline Logistics"). No real brands.

Output: a single JSON file (UTF-8, array, `ensure_ascii` off is fine) at the exact path your task names. Validate it with `python3 -c "import json;json.load(open(PATH))"` before finishing, and run the checks your task lists. Do not edit any other file.

Answer index `a` is 0-based. Spread correct positions evenly (each of A/B/C/D about 25%). Every item must have exactly one defensible answer; distractors must be clearly wrong for a stated reason (grammar, meaning, collocation), not "slightly less good".

## Vocabulary — `vocab-XX.json`
```
{"id":"negotiate","day":7,"w":"negotiate","p":"동","m":"협상하다","ex":"Ms. Park negotiated a lower price with the supplier.","exk":"박 씨는 공급업체와 더 낮은 가격을 협상했어요.","col":"negotiate a contract 계약을 협상하다 · negotiate with ~와 협상하다","der":"negotiation 명 협상 · negotiable 형 협상 가능한","tip":""}
```
- `id`: the headword lowercased, spaces → `-` (e.g. `in-charge-of`). Unique.
- `p`: one of `명`, `동`, `형`, `부`, `명·동`, `형·부`, `전`, `접`, `구` (구 = phrase/phrasal verb/idiom).
- `m`: Korean meaning(s) as tested on TOEIC, short; separate senses with `; `.
- `ex`: one natural TOEIC-style English sentence (8~20 words) using the word. `exk`: Korean translation (해요체 or plain is fine, keep consistent: 해요체).
- `col`: 1~2 common collocations with Korean, joined by ` · `. `der`: related forms with 품사 abbreviation and meaning, joined by ` · ` (empty string if none worth it).
- `tip`: optional Korean note on a common trap (confusable word, preposition, meaning shift). Empty string if none. Use it for maybe 1 in 4 words.
- Exactly 25 words per Day unless told otherwise. Prefer words that actually show up in TOEIC Parts 5~7 and LC; avoid very basic words (e.g. "meeting", "office", "buy") and very rare ones.
- Do not repeat any headword listed in `/mnt/project-files/toeic/src/USED-WORDS.txt`, and no duplicates inside your file. Different forms of the same word count as duplicates (e.g. if `approve` is used, don't add `approval` as a headword; put it in `der`).

## Part 5 — `p5-XX.json`
```
{"id":"p5:021","c":"품사","q":"The new software allows employees to track their expenses more ------- than before.","o":["efficient","efficiently","efficiency","efficiencies"],"a":1,"k":"새 소프트웨어 덕분에 직원들은 예전보다 더 효율적으로 경비를 관리할 수 있다.","clue":"동사 track ~ 뒤, more ___ than","why":"동사 track을 꾸미는 자리라 부사 efficiently가 맞아요.","no":["efficient는 형용사라 동사를 꾸밀 수 없어요.","","efficiency는 명사(효율)라 동사를 꾸밀 수 없어요.","efficiencies도 명사(복수형)예요."]}
```
- `c`: one of `품사`, `동사`, `연결어`, `대명사·관계사`, `준동사·비교`, `어휘`.
  - 품사: word form (noun/verb/adj/adv slot). 동사: tense, voice, agreement, mood. 연결어: prepositions vs conjunctions vs conjunctive adverbs. 대명사·관계사: pronoun case/reflexive, who/which/whose/that/what. 준동사·비교: to-infinitive/gerund/participle, comparative/superlative. 어휘: vocabulary/collocation choice among same part of speech.
- `q`: one sentence with the blank written exactly as `-------` (7 hyphens), once.
- `o`: 4 options. `k`: Korean translation of the completed sentence. `clue`: the key words/structure to spot, short Korean+English. `why`: why the answer is right (1~2 sentences). `no`: 4 strings, one per option, empty string `""` at the correct index, others say briefly why that option is wrong.

## Part 6 — `p6.json`
```
{"id":"p6:01","type":"이메일","title":"Re: Office relocation","text":"Dear Mr. Lim,\n\nThank you for ... {{1}} ...\n\n{{4}} ...","k":"(Korean translation of the whole passage, with the correct answers filled in)","qs":[{"c":"동사","o":["...","...","...","..."],"a":2,"why":"...","no":["...","...","","..."]}, ... 4 items]}
```
- 10 passages; types mixed: 이메일, 공지, 광고, 기사, 편지, 메모. 110~170 words each.
- 4 blanks marked `{{1}}`..`{{4}}` in order. 3 are grammar/vocab/connector blanks (`c` as in Part 5), 1 is a **sentence insertion** blank (`c`:"문장 넣기", options are 4 full English sentences, only one fits the context logically). Sentence-insertion blanks should require reading surrounding sentences; at least 1 of the 3 others per passage should depend on context beyond its own sentence (e.g. tense from a date mentioned earlier, a connector linking two sentences).
- Use `\n\n` between paragraphs.

## Part 7 — `p7.json`
```
{"id":"p7:01","type":"이메일","title":"...","text":"...","k":"(Korean translation of the passage)","qs":[{"q":"What is the purpose of the e-mail?","qk":"이메일의 목적은?","o":["...","...","...","..."],"a":0,"why":"(Korean: why correct, mentioning the clue)","ev":"(the exact English sentence/phrase from the text that proves it)"}]}
```
- 15 passages: mostly single passages (e-mail, text-message chain, notice, advertisement, article, form/invoice, web page, memo), plus 2 double passages (put both texts in `text` separated by `\n\n---\n\n` and label each with a first line like `[E-mail]` / `[Schedule]`). Text-message chains: each line `Name (10:05 A.M.): message`.
- Single passages 90~220 words with 2~4 questions; double passages 5 questions with at least 1 needing info from both texts.
- Question types mixed: purpose/main idea, detail, NOT true, inference ("most likely"), vocabulary-synonym ("The word 'X' in paragraph 1, line 2, is closest in meaning to"), intention ("At 10:05 A.M., what does Ms. X mean when she writes, '...'?"), sentence position ("In which of the positions marked [1], [2], [3], and [4] does the following sentence best belong?" — then mark [1]..[4] in the text). Correct options should paraphrase the text, not copy it word for word. `ev` must be copied exactly from `text`.

## Listening (read aloud by the device's speech engine)
Keep sentences natural when spoken; avoid symbols that TTS reads badly (write "percent", "10:30 A.M." is fine, avoid "&", "/", parentheses inside speech).

### Part 2 — `lc2.json`
```
{"id":"l2:01","q":"When does the training session start?","r":["In the main conference room.","At nine thirty tomorrow.","Yes, I trained there."],"a":1,"k":"교육은 언제 시작하나요?","rk":["대회의실에서요.","내일 9시 반에요.","네, 저는 거기서 교육받았어요."],"why":"When(언제)으로 물었으니 시간으로 답한 B가 맞아요.","no":["Where에 맞는 답이에요.","","의문사 의문문에는 Yes/No로 답하지 않고, trained로 소리만 비슷하게 한 함정이에요."]}
```
- 3 responses, one correct. Mix: wh-questions, yes/no, choice (A or B), suggestions/requests, statements, tag/negative questions; include common traps (similar sound, repeated word, wrong wh-word answer) and indirect correct answers ("I'll check the schedule.") in ~30% of items.
- `sp`: optional — the engine alternates voices automatically; nothing needed.

### Part 3 — `lc3.json` and Part 4 — `lc4.json`
```
{"id":"l3:01","title":"Ordering office supplies","lines":[{"s":"W","t":"Hi, I'm calling about..."},{"s":"M","t":"..."}],"k":"(Korean translation, line by line, joined by \\n)","qs":[{"q":"Why is the woman calling?","qk":"여자가 전화한 이유는?","o":["...","...","...","..."],"a":0,"why":"(Korean, cite what was said)"}]}
```
- Part 3: conversations, speakers `W`, `M`, optionally `M2`/`W2` for 3-person talks (at least 2 of 12). 6~10 turns, 80~130 words. Exactly 3 questions each (purpose/topic, detail, next action/suggestion, "what does the man mean when he says..." intention in at least 2 conversations).
- Part 4: talks by one speaker `s`:"N" (narrator) — announcements, voicemails, tours, advertisements, meeting excerpts, broadcasts. 90~140 words, split into lines of 1~2 sentences. Exactly 3 questions each.
- Questions are printed on screen; options printed too (real TOEIC prints both for Parts 3–4).

### Part 1 — `lc1.json`
Real Part 1 shows a photo. We have no photos, so the screen shows a short **Korean scene description** instead, and the 4 English statements are read aloud.
```
{"id":"l1:01","scene":"사무실 책상 앞에서 여자가 서류를 상자에 넣고 있다. 책상 위에는 노트북이 닫혀 있다.","st":["She's typing on a laptop.","She's putting some papers into a box.","She's opening a window.","She's hanging a picture on the wall."],"a":1,"sk":["노트북으로 타이핑하고 있다.","서류를 상자에 넣고 있다.","창문을 열고 있다.","벽에 그림을 걸고 있다."],"why":"(Korean: why correct; why the traps are wrong)"}
```
- The scene must contain enough detail to judge every statement, but must not translate the correct statement word for word (describe the scene naturally; key nouns may appear). Include typical traps: wrong action with a right object, a word that sounds similar, an object that is not there, "being + p.p." (is being cleaned) vs state (has been placed).
- Mix people photos (one person / several people) and scenery-only photos (objects, "has been placed", "are stacked").

### Part 7 — triple passages (mock tests only)
Like double passages but three texts separated by `\n\n---\n\n`, 5 questions, at least 2 needing two texts.

## Full practice tests — `mock1-*.json`, `mock2-*.json`
Each test mirrors the real TOEIC layout (200 questions). All ids are prefixed with the test, e.g. `m1:l2:07`, `m1:p5:12`, `m1:p7:03`.
- `mockN-lc.json`: `{"p1":[6 items as lc1],"p2":[25 items as lc2],"p3":[13 conversations × 3 qs as lc3],"p4":[10 talks × 3 qs as lc4]}` → 6+25+39+30 = 100. Part 3: at least 2 three-speaker conversations and 2–3 conversations with a graphic replaced by a short text table in `"table"` (string, lines separated by `\n`) that a question refers to ("Look at the graphic."). Part 4: 2 talks with `"table"` too.
- `mockN-p56.json`: `{"p5":[30 items as p5],"p6":[4 passages as p6]}` → 30+16 = 46. Part 5 mix roughly: 품사 7, 동사 5, 연결어 5, 대명사·관계사 3, 준동사·비교 3, 어휘 7.
- `mockN-p7.json`: `{"p7":[...]}` → 54 questions: 10 single passages totalling 29 questions (2–4 each), 2 double passages × 5, 3 triple passages × 5.
- Difficulty like a real test where a 700-scorer gets roughly 70–75% right: easy 35%, medium 45%, hard 20%.
