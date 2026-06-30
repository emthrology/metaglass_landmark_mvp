/* ============================================================
   landmarks.js — landmarks.json 로드 · 검증 · 캐시
   ------------------------------------------------------------
   - 불량 항목은 건너뛰고(콘솔 경고) 정상 항목만 반환한다.
     깨진 좌표가 거리 계산을 오염시키지 않게 하는 게 목적.
   - 성공 시 localStorage에 캐시 → 다음 로드/오프라인 폴백.
   - 전체 로드 실패(네트워크 실패 + 캐시 없음)는 throw → 호출부가 에러 UX 표시.
   ============================================================ */

const DATA_URL = "data/landmarks.json"; // index.html 기준 상대 경로
const CACHE_KEY = "landmarks_cache_v1";

let cached = null; // 메모리 캐시(세션 내 재요청 방지)

/**
 * 단일 랜드마크 유효성 검사. (순수 함수, 테스트 가능)
 * 필수: id(비지 않은 문자열), name(비지 않은 문자열), lat(−90~90), lng(−180~180).
 * category/description은 선택.
 * @returns {boolean}
 */
export function isValidLandmark(lm) {
  if (!lm || typeof lm !== "object") return false;
  if (typeof lm.id !== "string" || lm.id.trim() === "") return false;
  if (typeof lm.name !== "string" || lm.name.trim() === "") return false;
  if (typeof lm.lat !== "number" || !Number.isFinite(lm.lat)) return false;
  if (typeof lm.lng !== "number" || !Number.isFinite(lm.lng)) return false;
  if (lm.lat < -90 || lm.lat > 90) return false;
  if (lm.lng < -180 || lm.lng > 180) return false;
  return true;
}

/**
 * 랜드마크 이미지 목록 정규화. (순수 함수, 테스트 가능)
 * - 각 항목은 문자열(src) 또는 {src, caption} 형태를 허용 → {src, caption?}로 통일.
 * - src는 비지 않은 문자열이어야 하고, 번들 상대경로만 허용(외부 URL은 스킵).
 *   (CLAUDE.md: 외부 네트워크 호출 없음.)
 * - 이미지는 장식적이라 불량 항목만 건너뛰고 랜드마크 자체는 탈락시키지 않는다.
 * @param {unknown} images
 * @returns {Array<{src: string, caption?: string}>}
 */
export function normalizeImages(images) {
  if (!Array.isArray(images)) return [];
  const out = [];
  for (const item of images) {
    const src = typeof item === "string" ? item : item && item.src;
    if (typeof src !== "string" || src.trim() === "") {
      console.warn("[landmarks] 불량 이미지 건너뜀(src 없음):", item);
      continue;
    }
    if (/^(https?:)?\/\//i.test(src.trim())) {
      console.warn("[landmarks] 외부 URL 이미지 스킵(번들 상대경로만 허용):", src);
      continue;
    }
    const out_item = { src: src.trim() };
    if (item && typeof item.caption === "string" && item.caption.trim() !== "") {
      out_item.caption = item.caption.trim();
    }
    out.push(out_item);
  }
  return out;
}

/**
 * 목록에서 정상 항목만 골라내고 불량은 경고. (순수 함수, 테스트 가능)
 * @param {unknown} list
 * @returns {Array}
 */
export function validateLandmarks(list) {
  if (!Array.isArray(list)) {
    console.warn("[landmarks] 최상위가 배열이 아님 — 빈 목록으로 처리");
    return [];
  }
  const valid = [];
  const seenIds = new Set();
  for (const lm of list) {
    if (!isValidLandmark(lm)) {
      console.warn("[landmarks] 불량 항목 건너뜀:", lm);
      continue;
    }
    if (seenIds.has(lm.id)) {
      console.warn(`[landmarks] 중복 id 건너뜀: ${lm.id}`);
      continue;
    }
    seenIds.add(lm.id);
    valid.push({ ...lm, images: normalizeImages(lm.images) });
  }
  return valid;
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(list) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    /* localStorage 비활성 환경 — 캐시 생략 */
  }
}

/**
 * 랜드마크 로드. 네트워크 실패 시 localStorage 캐시로 폴백.
 * 정상 항목이 하나도 없으면 throw.
 * @returns {Promise<Array>}
 */
export async function loadLandmarks() {
  if (cached) return cached;

  let validated = null;
  try {
    const res = await fetch(DATA_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    validated = validateLandmarks(await res.json());
    if (validated.length > 0) writeCache(validated);
  } catch (err) {
    console.warn("[landmarks] 네트워크 로드 실패 — 캐시 폴백 시도:", err);
    const fallback = readCache();
    if (fallback) validated = validateLandmarks(fallback);
  }

  if (!validated || validated.length === 0) {
    throw new Error("Failed to load landmark data.");
  }

  cached = validated;
  return cached;
}
