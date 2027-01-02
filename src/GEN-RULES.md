# Rules for new content (2027-01-02 expansion)

Why: the learner (Korean university student, TOEIC exam on 2027-02-28) must not score below 700. The app runs out of new questions in mid-January, some grammar points never appear as answers, vocabulary questions are too few, and the existing items are a bit easier than the real test. New items fix that.

Follow /mnt/project-files/toeic/src/SPEC.md (formats, Korean 해요체 explanations, answer index `a` 0-based) and WORKER-RULES.md (shared-folder rules: no mcp__hearthbot__ tools, no installs, create only your own output file, read it back after ~10 s). Differences from those files:
- You may use WebSearch/WebFetch only to check a word's meaning, part of speech or usage in a dictionary (Merriam-Webster, Oxford Learner's, Cambridge, Collins). Never look at, copy or closely paraphrase real TOEIC tests, 기출, ETS samples or prep books. Every sentence and passage is newly written by you.
- Before writing, read the existing files of your kind (named in your task) so you don't repeat their situations, names or sentences.

Level and difficulty (harder than before)
- Target a real test where a 700 scorer gets about 70–75% right: easy 30%, medium 45%, hard 25%.
- Part 5/6 vocabulary (어휘) items: four options of the same part of speech that look plausible; the right one is the only one that fits the collocation or meaning (e.g. "meet the deadline" vs reach/arrive/achieve). Don't make the wrong ones absurd.
- Word-form (품사) items: include harder slots (adverb between be and p.p., noun after a preposition + adjective, adjective after become/remain/find + object).
- Every item must have exactly one defensible answer. If you can argue for a second option, rewrite it.

Grammar points that must appear as correct answers somewhere in each Part 5 file (spread them, 1–3 items each):
가정법 과거·과거완료 (If ... had p.p., would have p.p.), 도치 (Should you have questions / Had we known / Only after / Not until / Rarely), 분사구문 (When completed / Having reviewed / Once approved), 사역·지각동사 (have/make/let + 동사원형, have + 목적어 + p.p.), 명사절 접속사 (whether/if/that/what), 관계부사 (where/when), 복합관계사 (whoever/whatever/however), 비교급 강조 (much/even/far/still), the 비교급 the 비교급, as ~ as, another / the other / others, each / every / few / little / all of / a number of, so/such ~ that, by vs until, despite / although, due to / because, 감정 분사 (interested / interesting), 동명사 vs to부정사 목적어 (avoid/consider/postpone + -ing; plan/agree/hesitate + to), 주장·요구·제안 that + 동사원형, 미래완료 (will have p.p. by), 수일치, 재귀대명사 강조용법, 전치사 어휘 (within, throughout, prior to, upon, regarding, along with, in addition to, instead of).

Part 5 category mix per 50 items: 어휘 17 (including about 5 preposition-choice items, which count as 어휘), 품사 11, 동사 7, 연결어 6, 대명사·관계사 4, 준동사·비교 5. Answer positions A/B/C/D about 25% each.

Self-check before finishing (the checker will also do this separately, blind):
- Print your items without answers, solve them fresh, and fix any item where your blind answer differs from `a` or where a second option works.
- Check `why`/`no` match the option positions, `no` has "" exactly at `a`, Korean translations are faithful.
- Validate JSON and counts. Final message: path, counts by category/type, and any item you're unsure of.
