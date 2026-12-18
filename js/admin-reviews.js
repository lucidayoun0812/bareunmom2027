/* 관리자 · 치료 후기 승인 (운영 모드 전용) */
(() => {
  "use strict";
  const S = window.BMStore;
  if (!S || !S.live) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), attrs[k]);
      else if (k === "class") el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const KW = { kind: "친절해요", explain: "설명이 자세해요", careful: "꼼꼼하게 진료해요", clean: "시설이 깔끔해요",
    comfort: "마음이 편안해요", wait: "대기 시간이 짧아요", access: "찾아오기 편해요", revisit: "다시 오고 싶어요" };
  const CON = { pain: "근골격계 통증", disc: "목 · 허리 디스크 · 협착증", sports: "스포츠 손상", traffic: "교통사고", industrial: "산재",
    "herbal-insurance": "건강보험 한약", diet: "다이어트", growth: "성장", fertility: "난임 · 산후보약", gongjindan: "공진단", etc: "기타" };
  const LANG = { ko: "", en: "영어 페이지", ja: "일본어 페이지" };
  const stamp = (iso) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const toast = (msg) => { const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("is-on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("is-on"), 2600); };

  const tabBtn = $("#tab-btn-reviews");
  const badge = $("#rv-pending-count");
  const listEl = $("#rv-adm-list");
  let all = [];
  let filter = "pending";

  async function load() {
    const res = await S.reviews.adminList();
    if (!res.ok) { toast("후기를 불러오지 못했습니다."); return; }
    all = res.items;
    const n = (st) => all.filter((r) => r.status === st).length;
    $("#rvc-pending").textContent = n("pending");
    $("#rvc-approved").textContent = n("approved");
    $("#rvc-hidden").textContent = n("hidden");
    badge.textContent = n("pending");
    badge.hidden = !n("pending");
    if (!$("#tab-reviews").hidden) await render();
  }

  async function render() {
    const list = all.filter((r) => r.status === filter);
    if (!list.length) {
      listEl.replaceChildren(h("p", { class: "empty" }, { pending: "승인을 기다리는 후기가 없습니다.", approved: "게시 중인 후기가 없습니다.", hidden: "숨긴 후기가 없습니다." }[filter]));
      return;
    }
    const urls = await S.reviews.photoUrls(list.flatMap((r) => r.photos || []));
    listEl.replaceChildren(...list.map((r) => {
      const act = async (fn, okMsg) => { const res = await fn(); if (!res.ok) return toast("처리하지 못했습니다. 잠시 후 다시 시도해 주세요."); toast(okMsg); await load(); };
      const btns = [];
      if (r.status !== "approved") btns.push(h("button", { type: "button", class: "mini mini--ok", onclick: () => act(() => S.reviews.setStatus(r.id, "approved"), "후기를 게시했습니다.") }, "게시"));
      if (r.status !== "hidden") btns.push(h("button", { type: "button", class: "mini", onclick: () => act(() => S.reviews.setStatus(r.id, "hidden"), "후기를 숨겼습니다.") }, r.status === "approved" ? "게시 내리기" : "숨기기"));
      btns.push(h("button", { type: "button", class: "mini mini--danger", onclick: () => {
        if (!confirm(`${r.author}님의 후기와 사진을 완전히 삭제할까요? 되돌릴 수 없습니다.`)) return;
        act(() => S.reviews.remove(r), "후기를 삭제했습니다.");
      } }, "삭제"));
      return h("article", { class: "rv-adm" },
        (r.photos || []).length ? h("div", { class: "rv-adm__photos" }, r.photos.map((p) => urls[p]
          ? h("a", { href: urls[p], target: "_blank", rel: "noopener" }, h("img", { src: urls[p], alt: "후기 사진", loading: "lazy" }))
          : h("span", { class: "rv-adm__nophoto" }, "사진 없음"))) : null,
        h("div", { class: "rv-adm__body" },
          h("p", { class: "rv-adm__meta" },
            h("strong", {}, "★".repeat(r.rating) + "☆".repeat(5 - r.rating)),
            h("span", {}, r.author),
            r.concern ? h("span", {}, CON[r.concern] || r.concern) : null,
            LANG[r.lang] ? h("span", {}, LANG[r.lang]) : null,
            h("span", { class: "muted" }, "접수 " + stamp(r.created_at))),
          h("p", { class: "rv-adm__text" }, r.body),
          (r.keywords || []).length ? h("p", { class: "rv-adm__kw" }, r.keywords.map((k) => KW[k] || k).join(" · ")) : null,
          h("div", { class: "rv-adm__btns" }, btns)));
    }));
  }

  $$("#rv-filter [data-st]").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.st;
    $$("#rv-filter [data-st]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  }));
  $("#rv-reload").addEventListener("click", async () => { await load(); toast("최신 후기를 불러왔습니다."); });
  document.addEventListener("bm-admin-tab", (e) => { if (e.detail === "reviews") render(); });

  // 관리자 화면이 열리면 불러오기, 이후 2분마다 새 후기 확인
  const adm = $("#adm");
  const start = () => { if (!adm.hidden) { tabBtn.hidden = false; load(); } };
  new MutationObserver(start).observe(adm, { attributes: true, attributeFilter: ["hidden"] });
  start();
  setInterval(() => { if (!adm.hidden && !document.hidden) load(); }, 120000);
})();
