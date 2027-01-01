# 토익 공부 앱

- `app/` 홈 화면에 추가해서 쓰는 웹앱(PWA). 문제 데이터는 `app/data/`.
- `src/` 문제 원본(JSON). 고친 뒤 `python3 build.py`로 `app/data/`를 다시 만들어요.
- `worker/` Cloudflare Worker: `app/`을 그대로 보여 주고, `/api/sync`로 폰·맥 기록을 합쳐요.
  - 기록은 KV에 동기화 코드의 해시를 키로 저장해요. 코드 자체는 저장하지 않아요.
  - 두 기기 기록은 답 하나하나에 붙은 고유 번호로 합쳐서, 오프라인에서 푼 기록도 사라지지 않아요.
  - 하던 곳(푸는 중인 Part, 모의고사, 단어 묶음 위치)도 같이 넘어가요. 종류마다 더 나중에 바뀐 쪽을 쓰고, 끝내거나 지운 것은 다른 기기에서 되살아나지 않아요. Worker 1.2.0 이상이 필요하고, 그 전 서버에서는 기록만 합쳐져요.
  - 매일 한국 시간 오전 9시(cron `0 0 * * *`)에 `/api/push/*`로 등록한 기기에 공부 알림을 보내요.
- `DESIGN.md` 화면 디자인 기준(색, 글꼴, 부품).
- `toeic-quiz.html` 예전 아티팩트 퀴즈(기록 복사 버튼 추가).

## 처음 쓰는 순서

### 1. Cloudflare에 올리기 (한 번만)
1. Cloudflare 대시보드 → **Workers & Pages** → **Create application** → **GitHub** → `toeic-study` 고르기
2. 설정 화면에서 Root directory(프로젝트 경로)를 `worker`로 넣고 **Save and Deploy**
3. 배포가 끝나면 나오는 `https://toeic-study.<계정>.workers.dev` 주소를 복사해 두기

- 기록 저장 공간(KV)은 따로 만들지 않아도 돼요. `wrangler.jsonc`의 KV에 ID가 없으면 wrangler 4.45.0 이상이 첫 배포 때 만들어 연결해요. 이 기능은 아직 Cloudflare 베타예요.
- 첫 배포가 KV 오류로 실패하면: Storage & Databases → KV → Create로 `toeic-records`를 만들고, 그 ID를 `wrangler.jsonc`의 `{ "binding": "RECORDS" }`에 `"id": "..."`로 넣은 뒤 다시 배포해요.
- 터미널로 할 때: `cd worker && npm install && npx wrangler deploy`
- main에 올릴 때마다 자동으로 배포되는지 확인하기: Workers의 **Settings → Build**에 Git repository가 `toeic-study`, Branch control의 production branch가 `main`, Root directory가 `worker`로 나와야 해요. 연결돼 있으면 올린 커밋마다 GitHub에 Workers Builds 체크가 생기고, **Deployments**에 그 커밋이 올라와요. Git repository가 비어 있거나 저장소가 안 보이면 Connect로 다시 연결하고, GitHub의 Cloudflare 앱에 `toeic-study` 접근을 허락해요.

### 2. iPhone 홈 화면에 추가
1. Safari로 주소를 열기
2. **더 보기(…)** → **공유** (탭이 위나 아래에 있는 배치면 바로 **공유**)
3. **홈 화면에 추가** → **웹 앱으로 열기** 켜기 → **추가**
4. 홈 화면의 토익 아이콘으로 열기 (이후로는 이 아이콘으로만 열기)
- 새 버전이 배포되면 앱을 완전히 닫았다가 다시 열면 바뀌어요. 홈 화면에 다시 추가하지 않아도 되고, 기록과 하던 곳은 그대로 남아요.

### 3. 폰·맥 기록 잇기
1. 폰 앱: 기록 탭 → 폰·맥 기록 잇기 → **새 코드 만들기** → **코드 보기**
2. 맥: 같은 주소를 열고 기록 탭 → **다른 기기 코드 넣기** → 폰의 24자 코드를 직접 보고 입력 → **연결하기**
- 코드는 이 앱의 열쇠예요. 채팅이나 메모에 적지 말고, 기기에 직접 옮겨 적어요.

### 4. 아침 알림 켜기
- 폰 앱: 기록 탭 → 설정 → 아침 알림 → **켜기** → 알림 허용 → **시험 알림**으로 바로 확인

### 5. 예전 퀴즈 기록 옮기기
1. 예전 토익 퀴즈 페이지에서 **기록 복사하기**
2. 새 앱: 기록 탭 → 백업과 옮기기 → **붙여 넣기** → 붙여 넣고 **가져오기**

### 운영 메모
- 동기화 코드는 처음 만든 하나만 받아요(`MAX_USERS`, 기본 1). 코드를 잃어버리면 KV에서 `meta:users`와 `u:`로 시작하는 키를 지우고 새로 만들어요.
- 무료 플랜 안에서 돌아가요(KV 쓰기 하루 1,000회 한도, 앱은 30초에 한 번·문제 세트 끝날 때만 저장).
- 앱을 고치면 `app/app.js`의 `VERSION`과 `app/sw.js`의 `CACHE`를 같이 올려요. 그래야 폰에 저장된 예전 파일 대신 새 파일이 나와요.

## 아침 알림
- 폰 홈 화면에 추가한 앱에서 기록 탭 → 설정 → 아침 알림 → 켜기. iPhone은 iOS 16.4 이상, 홈 화면에 추가한 앱에서만 받을 수 있어요.
- 폰·맥 기록 잇기 코드가 있어야 켜져요. 알림 내용은 고정 문구라 기록은 알림 서버로 가지 않아요.
- 알림용 키(VAPID)는 Worker가 처음 쓸 때 만들어 KV(`meta:vapid`)에 둬요. 저장소에는 키가 없어요.
