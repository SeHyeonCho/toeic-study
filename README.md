# 토익 공부 앱

- `app/` 홈 화면에 추가해서 쓰는 웹앱(PWA). 문제 데이터는 `app/data/`.
- `src/` 문제 원본(JSON). 고친 뒤 `python3 build.py`로 `app/data/`를 다시 만들어요.
- `worker/` Cloudflare Worker: `app/`을 그대로 보여 주고, `/api/sync`로 폰·맥 기록을 합쳐요.
  - 기록은 KV에 동기화 코드의 해시를 키로 저장해요. 코드 자체는 저장하지 않아요.
  - 두 기기 기록은 답 하나하나에 붙은 고유 번호로 합쳐서, 오프라인에서 푼 기록도 사라지지 않아요.
  - 매일 한국 시간 오전 9시(cron `0 0 * * *`)에 `/api/push/*`로 등록한 기기에 공부 알림을 보내요.
- `DESIGN.md` 화면 디자인 기준(색, 글꼴, 부품).
- `toeic-quiz.html` 예전 아티팩트 퀴즈(기록 복사 버튼 추가).

## 올리기 (Cloudflare 화면에서)
1. KV 저장 공간: Storage & Databases → KV → Create → 이름 `toeic-records` → 나온 ID를 `worker/wrangler.jsonc`의 `REPLACE_WITH_KV_ID` 자리에 넣기
2. Workers & Pages → Create → Import a repository → `toeic-study` 고르기 → Root directory `worker` → Deploy
3. 나온 주소 `https://toeic-study.<계정>.workers.dev`를 폰에서 열고 홈 화면에 추가

- 동기화 코드는 처음 만든 하나만 받아요(`MAX_USERS`, 기본 1). 코드를 잃어버리면 KV에서 `meta:users`와 `u:`로 시작하는 키를 지우고 새로 만들어요.
- 무료 플랜 안에서 돌아가요(KV 쓰기 하루 1,000회 한도, 앱은 30초에 한 번·문제 세트 끝날 때만 저장).
- 터미널로 할 때: `cd worker && npx wrangler deploy`

## 아침 알림
- 폰 홈 화면에 추가한 앱에서 기록 탭 → 설정 → 아침 알림 → 켜기. iPhone은 iOS 16.4 이상, 홈 화면에 추가한 앱에서만 받을 수 있어요.
- 폰·맥 기록 잇기 코드가 있어야 켜져요. 알림 내용은 고정 문구라 기록은 알림 서버로 가지 않아요.
- 알림용 키(VAPID)는 Worker가 처음 쓸 때 만들어 KV(`meta:vapid`)에 둬요. 저장소에는 키가 없어요.
