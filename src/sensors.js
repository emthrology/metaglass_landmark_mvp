/* ============================================================
   sensors.js — GPS · 방위 · 입력 구독 (+ mock 공급자)
   ------------------------------------------------------------
   실제 센서와 mock이 "동일 인터페이스"로 동작한다:
     onPosition({lat,lng,accuracy})   위치 갱신
     onHeading(deg)                    평활된 방위(0~360, 북=0)
     onAction('next'|'prev'|'select'|'back')   의미 단위 입력
     onError({type,message})           권한/미지원/실패
   뷰·main 은 실제인지 mock인지 모르게 한다.
   입력은 글래스=keydown / 폰=tap 두 어댑터가 같은 action 스트림으로 모인다.
   ============================================================ */

import { createHeadingSmoother } from "./geo.js";
import { HEADING_SMOOTHING_ALPHA } from "./config.js";

/** mock 기본값 — 경복궁(데이터셋 한가운데) */
const DEFAULT_MOCK = { lat: 37.579617, lng: 126.977041, heading: 0, spin: 0 };

/** 키 → 의미 단위 액션 매핑 (글래스 방향키/Enter/Esc) */
const KEY_TO_ACTION = {
  ArrowRight: "next",
  ArrowDown: "next",
  ArrowLeft: "prev",
  ArrowUp: "prev",
  Enter: "select",
  Escape: "back",
};

/**
 * URL 쿼리에서 mock 설정 파싱. (순수 함수, 테스트 가능)
 * ?mock=1 이 아니면 null. lat/lng/heading/spin 누락 시 기본값.
 * @param {string} search  예: location.search
 * @returns {{lat:number,lng:number,heading:number,spin:number}|null}
 */
export function parseMockConfig(search = "") {
  const p = new URLSearchParams(search);
  if (p.get("mock") !== "1") return null;
  const num = (key, def) => {
    const v = parseFloat(p.get(key));
    return Number.isFinite(v) ? v : def;
  };
  return {
    lat: num("lat", DEFAULT_MOCK.lat),
    lng: num("lng", DEFAULT_MOCK.lng),
    heading: num("heading", DEFAULT_MOCK.heading),
    spin: num("spin", DEFAULT_MOCK.spin),
  };
}

/**
 * 센서 허브 생성.
 * @param {object} [opts]
 * @param {object|null} [opts.mockConfig]  parseMockConfig() 결과. 있으면 mock 모드.
 * @param {number} [opts.smoothingAlpha]   방위 평활 계수(0.1~0.2)
 */
export function createSensors({
  mockConfig = null,
  smoothingAlpha = HEADING_SMOOTHING_ALPHA,
} = {}) {
  const positionCbs = [];
  const headingCbs = [];
  const actionCbs = [];
  const errorCbs = [];
  const smoother = createHeadingSmoother(smoothingAlpha);
  const cleanups = [];
  let started = false;

  const emitPosition = (lat, lng, accuracy) =>
    positionCbs.forEach((cb) => cb({ lat, lng, accuracy }));
  const emitHeading = (deg) => headingCbs.forEach((cb) => cb(deg));
  const emitAction = (action) => actionCbs.forEach((cb) => cb(action));
  // code = i18n 키(있으면 UI가 번역). message = 디버그/폴백용(브라우저 원문 등).
  const emitError = (type, message, code) =>
    errorCbs.forEach((cb) => cb({ type, message, code }));

  // ---- 입력: keydown → 의미 단위 액션 (글래스/키보드) ----
  function startKeyInput() {
    const handler = (e) => {
      const action = KEY_TO_ACTION[e.key];
      if (!action) return;
      e.preventDefault();
      emitAction(action);
    };
    window.addEventListener("keydown", handler);
    cleanups.push(() => window.removeEventListener("keydown", handler));
  }

  // ---- GPS ----
  function startGps() {
    if (!("geolocation" in navigator)) {
      emitError("gps", "geolocation unsupported", "err_gps_unsupported");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        emitPosition(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy
        ),
      (err) => emitError("gps", err.message, "err_gps_denied"),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
    cleanups.push(() => navigator.geolocation.clearWatch(id));
  }

  // ---- 방위 (deviceorientation) ----
  function handleOrientation(e) {
    let raw;
    if (typeof e.webkitCompassHeading === "number") {
      // iOS/Safari: 시계방향·북 기준 → 그대로 사용
      raw = e.webkitCompassHeading;
    } else if (typeof e.alpha === "number") {
      // 표준: alpha 는 반시계 → 나침반 헤딩으로 변환
      raw = (360 - e.alpha) % 360;
    } else {
      return;
    }
    emitHeading(smoother.update(raw));
  }

  async function startOrientation() {
    const DOE = window.DeviceOrientationEvent;
    // iOS 13+: 사용자 제스처 안에서 권한 요청 필요. 없으면 이벤트가 조용히 안 옴.
    if (DOE && typeof DOE.requestPermission === "function") {
      try {
        const res = await DOE.requestPermission();
        if (res !== "granted") {
          emitError("orientation", "orientation permission denied", "err_orientation_denied");
          return;
        }
      } catch {
        emitError("orientation", "orientation permission request failed", "err_orientation_failed");
        return;
      }
    }
    const evt =
      "ondeviceorientationabsolute" in window
        ? "deviceorientationabsolute"
        : "deviceorientation";
    window.addEventListener(evt, handleOrientation);
    cleanups.push(() => window.removeEventListener(evt, handleOrientation));
  }

  // ---- mock 공급자 (책상 테스트) ----
  function startMock(cfg) {
    // 위치는 고정값 1회 방출 (mock에선 변하지 않음)
    emitPosition(cfg.lat, cfg.lng, 5);

    if (cfg.spin) {
      // heading 을 초당 spin° 회전 → 화살표 회전을 눈으로 검증
      let h = cfg.heading;
      let last = performance.now();
      let raf;
      const tick = (now) => {
        const dt = (now - last) / 1000;
        last = now;
        h = (h + cfg.spin * dt) % 360;
        emitHeading(smoother.update(h));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cleanups.push(() => cancelAnimationFrame(raf));
    } else {
      emitHeading(smoother.update(cfg.heading));
    }

    // 책상에서도 키보드로 입력 검증 가능하게 유지
    startKeyInput();

    // dev 채널: 시뮬레이터(tools/simulator.html)가 헤딩·위치를 실시간 주입. mock 한정.
    const onMessage = (e) => {
      const d = e.data;
      if (!d || d.type !== "mock-sensor") return;
      if (typeof d.heading === "number") emitHeading(smoother.update(d.heading));
      if (typeof d.lat === "number" && typeof d.lng === "number") {
        emitPosition(d.lat, d.lng, 5);
      }
    };
    window.addEventListener("message", onMessage);
    cleanups.push(() => window.removeEventListener("message", onMessage));
  }

  return {
    isMock: Boolean(mockConfig),
    onPosition: (cb) => positionCbs.push(cb),
    onHeading: (cb) => headingCbs.push(cb),
    onAction: (cb) => actionCbs.push(cb),
    onError: (cb) => errorCbs.push(cb),

    /** 폰 탭 등 다른 입력 어댑터가 같은 action 스트림으로 밀어넣을 때 사용 */
    dispatchAction: (action) => emitAction(action),

    /**
     * 위치 1회 재취득. 백그라운드 복귀 시 watchPosition 재개 지연을 메우는 용도.
     * mock은 설정값을 즉시 재방출.
     */
    refresh() {
      if (mockConfig) {
        emitPosition(mockConfig.lat, mockConfig.lng, 5);
        return;
      }
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            emitPosition(
              pos.coords.latitude,
              pos.coords.longitude,
              pos.coords.accuracy
            ),
          (err) => emitError("gps", err.message, "err_gps_update_failed"),
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
      }
    },

    /** 구독 시작. iOS 권한 때문에 사용자 제스처(탭/클릭) 안에서 호출할 것. */
    start() {
      if (started) return;
      started = true;
      if (mockConfig) {
        startMock(mockConfig);
      } else {
        startGps();
        startOrientation(); // async — 권한 흐름은 내부에서 처리
        startKeyInput();
      }
    },

    /** 모든 구독 해제 */
    stop() {
      cleanups.forEach((fn) => fn());
      cleanups.length = 0;
      started = false;
    },
  };
}
