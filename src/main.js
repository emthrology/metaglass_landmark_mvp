/* ============================================================
   main.js — 초기화 · 뷰 선택 · 센서 와이어업 · 메인 루프
   ------------------------------------------------------------
   흐름:
     1) 뷰 선택(?view 강제 또는 휴리스틱) + 글래스면 600×600 뷰포트 적용
     2) 랜드마크 로드(실패 시 에러 UX)
     3) 사용자 제스처로 센서 시작(iOS 권한)
     4) position → rankLandmarks → view.update
        heading  → view.update(화살표 갱신)
        action   → view.handleAction
        error    → 상태 UX
   ============================================================ */

import { loadLandmarks } from "./landmarks.js";
import { createSensors, parseMockConfig } from "./sensors.js";
import { rankLandmarks } from "./geo.js";
import { createHudView } from "./views/hud.js";
import { createListView } from "./views/list.js";
import { MAX_RANGE_M } from "./config.js";
import { t, getLocale, localizeLandmark } from "./i18n.js";

const statusEl = document.getElementById("status");
const appEl = document.getElementById("app");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
  statusEl.hidden = false;
  appEl.hidden = true;
}

function showApp() {
  statusEl.hidden = true;
  appEl.hidden = false;
}

/** ?view 강제, 없으면 화면 비율 휴리스틱(정사각·소형 → 글래스). 감지 수단은 "검증 필요". */
function chooseView() {
  const forced = new URLSearchParams(location.search).get("view");
  if (forced === "glass" || forced === "phone") return forced;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const squareish = Math.abs(w - h) < 120;
  return squareish && Math.max(w, h) <= 720 ? "glass" : "phone";
}

/** 글래스 뷰: 고정 600×600 뷰포트로 교체(문서 규격) */
function applyGlassViewport() {
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) {
    meta.setAttribute(
      "content",
      "width=600, height=600, initial-scale=1.0, user-scalable=no"
    );
  }
}

/** 센서 시작은 사용자 제스처 안에서(iOS 권한). 탭/Enter로 트리거. */
function gateStart(onStart) {
  setStatus(t("status_tap_to_start"));
  const trigger = () => {
    statusEl.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKey);
    setStatus(t("status_locating"));
    onStart();
  };
  const onClick = () => trigger();
  const onKey = (e) => {
    if (e.key === "Enter") trigger();
  };
  statusEl.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
}

async function main() {
  // 0) 로케일 적용 (?lang= 또는 기본 en). 문서 언어·타이틀 반영.
  document.documentElement.lang = getLocale();
  document.title = t("app_title");

  // 1) 뷰 선택
  const viewName = chooseView();
  document.body.classList.add(viewName === "glass" ? "view-glass" : "view-phone");
  if (viewName === "glass") applyGlassViewport();

  // 2) 데이터 로드 (현재 로케일로 name/description 현지화)
  let landmarks;
  try {
    landmarks = (await loadLandmarks()).map(localizeLandmark);
  } catch (err) {
    setStatus(t("status_data_load_failed"), true);
    console.error(err);
    return;
  }

  const view =
    viewName === "glass" ? createHudView(appEl) : createListView(appEl);

  // 메인 상태
  let currentRanked = [];
  let currentHeading = 0;
  let hasFix = false;

  const recompute = (lat, lng) => {
    currentRanked = rankLandmarks(landmarks, lat, lng, MAX_RANGE_M);
    view.update({ ranked: currentRanked, heading: currentHeading });
  };

  // 3) 센서
  const mockConfig = parseMockConfig(location.search);
  const sensors = createSensors({ mockConfig });

  sensors.onPosition(({ lat, lng }) => {
    if (!hasFix) {
      hasFix = true;
      showApp();
    }
    recompute(lat, lng);
  });

  sensors.onHeading((deg) => {
    currentHeading = deg;
    // 위치 재계산 없이 화살표만 갱신(폰 뷰는 heading 무시)
    if (hasFix) view.update({ ranked: currentRanked, heading: currentHeading });
  });

  sensors.onAction((action) => view.handleAction(action));

  // 백그라운드(화면 OFF·앱 전환) → 복귀 시: 멈췄을 수 있는 위치를 재취득하고
  // 현재 상태를 즉시 재렌더(프리즈된 화면 잔상 방지). 실제 백그라운드 지속 동작은 "검증 필요".
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && hasFix) {
      view.update({ ranked: currentRanked, heading: currentHeading });
      sensors.refresh();
    }
  });

  sensors.onError(({ type, message, code }) => {
    if (type === "gps" && !hasFix) {
      // 위치를 한 번도 못 잡았으면 치명적 — 진행 불가 안내(코드 우선, 없으면 일반 문구)
      setStatus(code ? t(code) : t("status_location_unavailable"), true);
    } else if (type === "orientation") {
      // 방위 실패는 비치명적: 위치/거리는 유효. 콘솔 경고만(뷰는 계속).
      console.warn("[sensors] orientation unavailable:", code, message);
    }
  });

  // 4) 시작 — mock은 권한 불필요하니 즉시, 실제는 제스처 게이트
  if (sensors.isMock) {
    setStatus(t("status_locating"));
    sensors.start();
  } else {
    gateStart(() => sensors.start());
  }
}

main();
