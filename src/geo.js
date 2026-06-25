/* ============================================================
   geo.js — 좌표·방위 계산 (순수 함수)
   ------------------------------------------------------------
   규칙:
   - 위경도 입력은 모두 "도(degree)". 내부 계산만 라디안.
   - 각도 단위는 함수명·인자명에 명시한다(...Deg / ...Rad).
   - 부수효과 없음 → mock 데이터로 단위 테스트 가능.
   ============================================================ */

const EARTH_RADIUS_M = 6371000; // 평균 지구 반지름 (m)

/** 도 → 라디안 */
export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/** 라디안 → 도 */
export function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

/** 임의의 각도(도)를 0~360 범위로 정규화 */
export function normalizeDeg(deg) {
  return ((deg % 360) + 360) % 360;
}

/**
 * 두 좌표 사이 거리 (haversine, 미터).
 * @param {number} lat1 @param {number} lng1 @param {number} lat2 @param {number} lng2  (도)
 * @returns {number} 거리(m)
 */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lng2 - lng1);

  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * 현재 위치 → 목표의 방위각 (0~360°, 북=0, 시계방향).
 * @returns {number} bearing(도)
 */
export function bearingDeg(lat1, lng1, lat2, lng2) {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return normalizeDeg(toDeg(Math.atan2(y, x)));
}

/**
 * 상대 방위 (화살표가 가리킬 각도, −180~+180°).
 * 0=정면, +=오른쪽, −=왼쪽.
 * @param {number} bearingToTargetDeg  현재→목표 방위(0~360)
 * @param {number} deviceHeadingDeg    기기(머리) 헤딩(0~360)
 */
export function relativeBearingDeg(bearingToTargetDeg, deviceHeadingDeg) {
  return ((bearingToTargetDeg - deviceHeadingDeg + 540) % 360) - 180;
}

/**
 * 거리 표기 문자열. <1000m → "350m", 이상 → "1.2km".
 * 글래스 HUD·폰 리스트가 동일 포맷을 쓰도록 공유.
 */
export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

/**
 * 랜드마크 목록에 거리·방위를 붙이고, 컷오프 안의 것만 거리순 정렬해 반환.
 * 표시 개수 제한(limit)은 뷰가 결정한다(여기선 자르지 않음).
 * @param {Array<{lat:number,lng:number}>} landmarks
 * @param {number} lat @param {number} lng   현재 위치(도)
 * @param {number} maxRangeM                  최대 표시 반경(m)
 * @returns {Array} {...landmark, distanceM, bearingDeg} 거리 오름차순
 */
export function rankLandmarks(landmarks, lat, lng, maxRangeM) {
  return landmarks
    .map((lm) => ({
      ...lm,
      distanceM: haversineMeters(lat, lng, lm.lat, lm.lng),
      bearingDeg: bearingDeg(lat, lng, lm.lat, lm.lng),
    }))
    .filter((lm) => lm.distanceM <= maxRangeM)
    .sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * 방위 저역통과 스무딩기.
 * 0/360 경계 문제 때문에 sin·cos를 따로 필터링한 뒤 atan2로 합친다(선형 평균 금지).
 * 상태를 가지므로 헤딩 스트림 1개당 인스턴스 1개를 만들어 쓴다.
 * @param {number} alpha  평활 계수(0.1~0.2 권장). 클수록 빠르고 떨림 많음.
 */
export function createHeadingSmoother(alpha = 0.15) {
  let sx = null; // sin 성분 누적
  let cy = null; // cos 성분 누적

  return {
    /** 원시 헤딩(도)을 넣고 평활된 헤딩(0~360°)을 받는다. */
    update(rawHeadingDeg) {
      const rad = toRad(rawHeadingDeg);
      const s = Math.sin(rad);
      const c = Math.cos(rad);
      if (sx === null) {
        sx = s;
        cy = c;
      } else {
        sx += alpha * (s - sx);
        cy += alpha * (c - cy);
      }
      return normalizeDeg(toDeg(Math.atan2(sx, cy)));
    },
    /** 내부 상태 초기화(센서 재시작 시). */
    reset() {
      sx = null;
      cy = null;
    },
  };
}
