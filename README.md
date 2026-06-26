# 랜드마크 방위 안내 HUD (MVP)

Meta Ray-Ban Display 글래스용 **랜드마크 방위 안내 HUD**. 가까운 랜드마크 방향에
화살표 + 이름 + 거리를 단안 HUD로 띄운다. 글래스가 없을 때는 **거리순 리스트 + 탭**의
일반 모바일 웹앱(우아한 폴백)으로 동작한다.

- Vanilla HTML/CSS/JS · 0 의존성 · 빌드 없음 · 정적 서빙
- 자세한 컨텍스트·규칙은 [CLAUDE.md](CLAUDE.md) 참조

## 구조

```
index.html · styles.css · data/landmarks.json
src/ main.js · sensors.js · geo.js · landmarks.js · views/{hud,list}.js
```

## 로컬 실행

`geolocation`·`deviceorientation`은 secure context에서만 동작하지만 **localhost는 예외**라
HTTP 로컬 서버로 충분하다. 프로젝트 폴더에서 아래 중 하나를 실행한다.

**1) Python (의존성 0, 보통 이미 설치됨 — 추천)**
```bash
cd /Users/Dongmin/new_workspace/metaglass_landmark_mvp
python3 -m http.server 8080
```
→ `http://localhost:8080` 접속. 끄기: 해당 터미널에서 `Ctrl+C`

**2) Node (npx)**
```bash
cd /Users/Dongmin/new_workspace/metaglass_landmark_mvp
npx http-server -p 8080 -c-1     # -c-1 = 캐시 끔(파일 수정 즉시 반영)
```

> Python 서버는 캐시를 잡을 수 있으니 JSON·JS 수정 후엔 브라우저에서 강력 새로고침(⌘⇧R).
> 캐시가 거슬리면 위 `npx http-server -c-1`을 쓴다.

## 확인용 URL (mock 모드)

센서·글래스 없이 책상에서 로직을 검증한다.

| URL | 보이는 것 |
|---|---|
| `http://localhost:8080/?mock=1&view=glass` | 글래스 HUD — 화살표+거리. ↑↓ 포커스, Enter 상세, Esc 닫기 |
| `http://localhost:8080/?mock=1&view=glass&spin=10` | 화살표 회전 검증 — heading이 초당 10°씩 회전 |
| `http://localhost:8080/?mock=1&view=phone` | 폰 폴백 — 거리순 리스트, 항목 탭 → 상세 |
| `http://localhost:8080/?mock=1&lat=37.5854&lng=127.0192&view=phone` | 보문역 기준 — 위치 바꿔 거리·정렬 확인 |

### 글래스 시뮬레이터 (하드웨어 없이 HUD 미리보기)

`http://localhost:8080/tools/simulator.html`

600×600 단안 디스플레이를 **가산형 도파관(검정=투명)** 으로 근사해 장면 위에 띄우고,
위치·헤딩·자동 회전을 mock 센서로 **실시간 조작**한다. 입력은 무대 클릭 후 `↑↓←→`/`Enter`/`Esc`.
(브라우저가 iframe 블렌드를 미지원하면 "가산형 블렌드" 체크를 끈다.)

### mock 파라미터

| 파라미터 | 의미 | 기본값 |
|---|---|---|
| `mock=1` | mock 모드 ON (센서 구독 안 함) | off |
| `lat`, `lng` | 가짜 현재 위치(십진수 도) | 경복궁(37.5796, 126.9770) |
| `heading` | 가짜 방위(도, 북=0) | 0 |
| `spin` | 초당 N도로 heading 자동 회전 | 0 |
| `view` | `glass` 또는 `phone` 강제 (생략 시 화면 비율 휴리스틱) | 자동 |

## 실제 센서 / 글래스

- **폰 실기기·글래스**: 공개 HTTPS URL이 필요하다. `cloudflared tunnel --url http://localhost:8080`
  (또는 `ngrok http 8080`)로 로컬 서버를 공개 HTTPS로 노출하거나, Vercel 등에 배포한다.
- mock 없이 `http://localhost:8080/` 으로 열고 "탭하여 시작"을 누르면 실제 GPS·방위를 쓴다(iOS는 권한 제스처 필요).
