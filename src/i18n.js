/* ============================================================
   i18n.js — UI 문구 사전 + 로케일 해석 + 콘텐츠 현지화
   ------------------------------------------------------------
   - 로케일은 ?lang= 으로 강제, 없거나 미지원이면 DEFAULT_LOCALE(en).
   - UI 문구: t(key) 로 가져온다. 키 없으면 en → 키 자체 순으로 폴백.
   - 랜드마크 콘텐츠(name/description): 기본 필드 = en, name_ko 처럼 _<locale>
     변형이 있으면 그걸 쓴다. localizeLandmark(lm) 가 처리.
   - 새 문구 추가 = 아래 STRINGS 의 두 언어에 같은 키를 넣는다(한 곳).
   ============================================================ */

import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./config.js";

const STRINGS = {
  en: {
    app_title: "Landmark Compass",
    status_tap_to_start: "Tap to start",
    status_locating: "Locating…",
    status_data_load_failed: "Failed to load data",
    status_location_unavailable: "Location unavailable",
    hud_empty: "No landmarks nearby",
    hud_hint_detail: "Esc to close · ←→ to switch",
    hud_hint_list: "↑↓ move · Enter for details",
    list_title: "Nearby landmarks",
    list_empty: "No landmarks nearby",
    list_back: "← List",
    err_gps_unsupported: "This device or browser doesn't support location.",
    err_gps_denied: "Location permission required.",
    err_gps_update_failed: "Failed to update location.",
    err_orientation_denied: "Compass permission denied.",
    err_orientation_failed: "Compass permission request failed.",
  },
  ko: {
    app_title: "랜드마크 방위 안내",
    status_tap_to_start: "탭하여 시작",
    status_locating: "위치 확인 중…",
    status_data_load_failed: "데이터 로드 실패",
    status_location_unavailable: "위치를 사용할 수 없습니다.",
    hud_empty: "근처에 랜드마크 없음",
    hud_hint_detail: "Esc 닫기 · ←→ 전환",
    hud_hint_list: "↑↓ 이동 · Enter 상세",
    list_title: "근처 랜드마크",
    list_empty: "근처에 랜드마크가 없습니다",
    list_back: "← 목록",
    err_gps_unsupported: "이 기기/브라우저는 위치를 지원하지 않습니다.",
    err_gps_denied: "위치 권한이 필요합니다.",
    err_gps_update_failed: "위치 갱신 실패",
    err_orientation_denied: "방위 권한이 거부되었습니다.",
    err_orientation_failed: "방위 권한 요청에 실패했습니다.",
  },
};

/** ?lang= 읽어 지원 언어면 반환, 아니면 DEFAULT_LOCALE. (Node 임포트 시 location 없으면 기본값) */
function resolveLocale() {
  const search = typeof location !== "undefined" ? location.search : "";
  const q = new URLSearchParams(search).get("lang");
  return q && SUPPORTED_LOCALES.includes(q) ? q : DEFAULT_LOCALE;
}

let locale = resolveLocale();

/** 현재 로케일 코드(예: "en"). */
export function getLocale() {
  return locale;
}

/** 테스트/수동 전환용. 지원 언어만 적용. */
export function setLocale(next) {
  if (SUPPORTED_LOCALES.includes(next)) locale = next;
}

/** UI 문구. 현재 로케일 → en → 키 순 폴백. */
export function t(key) {
  const table = STRINGS[locale] || STRINGS[DEFAULT_LOCALE];
  if (table && key in table) return table[key];
  const base = STRINGS[DEFAULT_LOCALE];
  return base && key in base ? base[key] : key;
}

/**
 * 랜드마크 콘텐츠 현지화. (순수 함수, 테스트 가능)
 * name/description 의 _<locale> 변형이 있으면 사용, 없으면 기본(en) 유지.
 * 기본 로케일이면 원본 그대로 반환.
 */
export function localizeLandmark(lm) {
  if (locale === DEFAULT_LOCALE) return lm;
  const s = `_${locale}`;
  return {
    ...lm,
    name: lm[`name${s}`] || lm.name,
    description: lm[`description${s}`] || lm.description,
  };
}
