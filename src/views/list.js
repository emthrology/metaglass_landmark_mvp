/* ============================================================
   views/list.js — 폰 폴백 뷰 (세로 리스트, 스크롤 허용)
   ------------------------------------------------------------
   - HUD를 흉내 내지 않는다. 거리순 리스트 + 탭 상세.
   - 방향(화살표)·방위 미사용. heading 무시.
   - 계약: update({ranked}), handleAction(action)  ('back'만 처리)
   ============================================================ */

import { formatDistance } from "../geo.js";
import { t } from "../i18n.js";

function escapeHtml(s) {
  return String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

export function createListView(root) {
  let ranked = [];
  let detailItem = null;

  function render() {
    if (detailItem) {
      renderDetail(detailItem);
      return;
    }
    if (ranked.length === 0) {
      root.innerHTML = `<div class="list-empty">${t("list_empty")}</div>`;
      return;
    }
    root.innerHTML = `
      <h1 class="list-title">${t("list_title")}</h1>
      <ul class="list">${ranked
        .map(
          (lm, i) => `
        <li class="list-item" data-idx="${i}" role="button" tabindex="0">
          <span class="list-name">${escapeHtml(lm.name)}</span>
          <span class="list-dist">${formatDistance(lm.distanceM)}</span>
        </li>`
        )
        .join("")}</ul>`;
    root.querySelectorAll(".list-item").forEach((el) => {
      el.addEventListener("click", () => {
        detailItem = ranked[Number(el.dataset.idx)];
        render();
      });
    });
  }

  // 상세 이미지 갤러리(세로 스크롤). 깨진 이미지는 figure째 숨겨 빈 자리/캡션이 남지 않게 한다.
  function renderGallery(lm) {
    const images = lm.images || [];
    if (images.length === 0) return "";
    const figures = images
      .map(
        (im) => `
        <figure class="list-figure">
          <img class="list-photo" src="${escapeHtml(im.src)}" alt="${escapeHtml(
          lm.name
        )}" loading="lazy" decoding="async"
            onerror="this.closest('.list-figure').style.display='none'">
          ${
            im.caption
              ? `<figcaption class="list-caption">${escapeHtml(
                  im.caption
                )}</figcaption>`
              : ""
          }
        </figure>`
      )
      .join("");
    return `<div class="list-gallery">${figures}</div>`;
  }

  function renderDetail(lm) {
    root.innerHTML = `
      <div class="list-detail">
        <button class="list-back" type="button">${t("list_back")}</button>
        <h1 class="list-detail-name">${escapeHtml(lm.name)}</h1>
        <div class="list-detail-dist">${formatDistance(lm.distanceM)}</div>
        <p class="list-detail-desc">${escapeHtml(lm.description || "")}</p>
        ${renderGallery(lm)}
      </div>`;
    root.querySelector(".list-back").addEventListener("click", () => {
      detailItem = null;
      render();
    });
  }

  return {
    update({ ranked: r = [] } = {}) {
      ranked = r;
      // 상세가 열려 있으면 같은 id로 재바인딩해 거리 갱신 유지(없어지면 닫기)
      if (detailItem) {
        detailItem = ranked.find((l) => l.id === detailItem.id) || null;
      }
      render();
    },
    handleAction(action) {
      if (action === "back" && detailItem) {
        detailItem = null;
        render();
      }
    },
  };
}
