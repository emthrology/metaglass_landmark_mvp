/* ============================================================
   views/hud.js — 글래스 뷰 (600×600, 무스크롤, 고대비)
   ------------------------------------------------------------
   - 가까운 1~3개만 화살표+거리+이름으로 표시.
   - 화살표는 relativeBearingDeg(목표방위, 머리헤딩)만큼 회전(0=정면, +우, −좌).
   - 방향키 next/prev 로 포커스 이동, Enter(select) 상세, Esc(back) 닫기.
   - 계약: update({ranked, heading}), handleAction(action)
   ============================================================ */

import { formatDistance, relativeBearingDeg } from "../geo.js";
import { HUD_LIMIT } from "../config.js";
import { t } from "../i18n.js";

function escapeHtml(s) {
  return String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

export function createHudView(root) {
  let ranked = [];
  let heading = 0;
  let focusIndex = 0;
  let detailOpen = false;

  const shown = () => ranked.slice(0, HUD_LIMIT);

  function clampFocus() {
    const n = shown().length;
    focusIndex = n === 0 ? 0 : ((focusIndex % n) + n) % n;
  }

  function render() {
    const items = shown();

    if (items.length === 0) {
      root.innerHTML = `<div class="hud-empty">${t("hud_empty")}</div>`;
      return;
    }

    if (detailOpen) {
      const lm = items[focusIndex];
      root.innerHTML = `
        <div class="hud-detail">
          <div class="hud-detail-name">${escapeHtml(lm.name)}</div>
          <div class="hud-detail-dist">${formatDistance(lm.distanceM)}</div>
          <p class="hud-detail-desc">${escapeHtml(lm.description || "")}</p>
          <div class="hud-hint">${t("hud_hint_detail")}</div>
        </div>`;
      return;
    }

    const rows = items
      .map((lm, i) => {
        const rel = relativeBearingDeg(lm.bearingDeg, heading);
        return `
          <li class="hud-item ${i === focusIndex ? "focused" : ""}">
            <span class="hud-arrow" style="transform: rotate(${rel.toFixed(
              1
            )}deg)">↑</span>
            <span class="hud-dist">${formatDistance(lm.distanceM)}</span>
            <span class="hud-name">${escapeHtml(lm.name)}</span>
          </li>`;
      })
      .join("");
    root.innerHTML = `<ul class="hud-list">${rows}</ul><div class="hud-hint">${t(
      "hud_hint_list"
    )}</div>`;
  }

  return {
    update({ ranked: r = [], heading: h } = {}) {
      ranked = r;
      if (typeof h === "number") heading = h;
      clampFocus();
      render();
    },
    handleAction(action) {
      const n = shown().length;
      if (n === 0) return;
      if (action === "next") focusIndex = (focusIndex + 1) % n;
      else if (action === "prev") focusIndex = (focusIndex - 1 + n) % n;
      else if (action === "select") detailOpen = true;
      else if (action === "back") detailOpen = false;
      else return;
      render();
    },
  };
}
