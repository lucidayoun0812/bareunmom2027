/* =========================================================
   치료 후기 — 앨범처럼 펼쳐 보는 후기 + 후기 쓰기
   - 데이터: js/store.js (BMStore.reviews) → Supabase (supabase/reviews.sql)
   - 환자가 보낸 후기는 한의원이 관리자 화면에서 승인해야 여기에 보입니다.
   ========================================================= */
(() => {
  "use strict";
  const T = window.BM_T || ((s) => s);
  const S = window.BMStore;
  const LANG = window.BM_LANG || "ko";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach((c) => c != null && el.append(c));
    return el;
  };

  const KEYWORDS = {
    kind: "친절해요", explain: "설명이 자세해요", careful: "꼼꼼하게 진료해요", clean: "시설이 깔끔해요",
    comfort: "마음이 편안해요", wait: "대기 시간이 짧아요", access: "찾아오기 편해요", revisit: "다시 오고 싶어요",
  };
  const CONCERNS = {
    pain: "근골격계 통증", disc: "목 · 허리 디스크 · 협착증", sports: "스포츠 손상", traffic: "교통사고",
    industrial: "산재", "herbal-insurance": "건강보험 한약", diet: "다이어트", growth: "성장",
    fertility: "난임 · 산후보약", gongjindan: "공진단", etc: "기타",
  };
  const RATING_TEXT = ["", "아쉬웠어요", "조금 아쉬워요", "보통이에요", "좋았어요", "최고예요"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const seoulDate = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  const fmtDate = (iso) => {
    const [y, m, d] = seoulDate(iso).split("-").map(Number);
    return LANG === "en" ? `${MON[m - 1]} ${d}, ${y}` : `${y}. ${String(m).padStart(2, "0")}. ${String(d).padStart(2, "0")}`;
  };
  const stars = (n, cls = "stars") => {
    const wrap = h("span", { class: cls, role: "img", "aria-label": T("별점 {n}점", { n }) });
    for (let i = 1; i <= 5; i++) wrap.append(h("i", { class: i <= n ? "on" : "", "aria-hidden": "true" }));
    return wrap;
  };

  /* ================= 앨범 ================= */
  const album = $("#album");
  const empty = $("#album-empty");
  const moreBtn = $("#album-more");
  const PAGE = 24;
  let items = [];
  let lastBefore = null;

  // 화면 폭에 맞춰 세로 줄 수를 정하고, 가장 짧은 줄에 차례로 붙인다 (최신 후기가 위쪽)
  const colCount = () => (innerWidth >= 1100 ? 3 : innerWidth >= 680 ? 2 : 1);
  let cols = [];
  function layout() {
    const n = colCount();
    if (cols.length !== n) {
      cols = Array.from({ length: n }, () => h("div", { class: "album__col" }));
      album.replaceChildren(...cols);
    } else cols.forEach((c) => c.replaceChildren());
    items.forEach((it) => {
      const shortest = cols.reduce((a, b) => (b.offsetHeight < a.offsetHeight ? b : a));
      shortest.append(it.el);
    });
  }
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (cols.length !== colCount()) layout(); }, 150); });

  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });

  function card(r, urls) {
    const photos = (r.photos || []).filter((p) => urls[p]);
    const el = h("article", { class: `rv-card${photos.length ? "" : " rv-card--text"}`, "data-reveal": "card" });
    if (photos.length) {
      const fig = h("figure", { class: `rv-card__photos rv-card__photos--${Math.min(photos.length, 4)}` });
      photos.forEach((p, i) => {
        const img = h("img", { src: urls[p], alt: T("{name}님이 올린 사진 {n}", { name: r.author, n: i + 1 }), loading: "lazy", decoding: "async" });
        // 사진이 한 장이면 원래 비율대로 (너무 길거나 넓으면 적당히 자름)
        if (photos.length === 1) img.addEventListener("load", () => {
          const k = img.naturalWidth / img.naturalHeight;
          if (k) img.style.aspectRatio = String(Math.min(1.5, Math.max(0.75, k)));
        }, { once: true });
        fig.append(img);
      });
      el.append(fig);
    }
    const body = h("div", { class: "rv-card__body" },
      h("div", { class: "rv-card__meta" }, stars(r.rating), h("time", { datetime: seoulDate(r.created_at), text: fmtDate(r.created_at) })),
      h("p", { class: "rv-card__text", text: r.body }),
    );
    if (r.keywords && r.keywords.length) {
      body.append(h("ul", { class: "rv-card__kw" }, r.keywords.filter((k) => KEYWORDS[k]).map((k) => h("li", { text: T(KEYWORDS[k]) }))));
    }
    body.append(h("p", { class: "rv-card__by" },
      h("span", { class: "rv-card__name", text: r.author }),
      r.concern && CONCERNS[r.concern] ? h("span", { text: T(CONCERNS[r.concern]) }) : null));
    el.append(body);
    return el;
  }

  async function loadMore() {
    moreBtn.disabled = true;
    const res = await S.reviews.list(PAGE, lastBefore);
    moreBtn.disabled = false;
    if (!res.ok) {
      if (!items.length) { empty.hidden = false; empty.querySelector("p").textContent = T("후기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."); }
      return;
    }
    const urls = await S.reviews.photoUrls(res.items.flatMap((r) => r.photos || []));
    const fresh = res.items.map((r) => ({ r, el: card(r, urls) }));
    items = items.concat(fresh);
    if (res.items.length) lastBefore = res.items[res.items.length - 1].created_at;
    empty.hidden = items.length > 0;
    moreBtn.hidden = res.items.length < PAGE;
    layout();
    fresh.forEach(({ el }, i) => { el.style.setProperty("--d", `${(i % 6) * 0.08}s`); io.observe(el); });
  }

  /* ================= 요약 (평균 별점 · 키워드) ================= */
  async function loadSummary() {
    const s = await S.reviews.summary();
    const box = $("#rv-summary");
    if (!s.ok || !s.count) { box.classList.add("is-empty"); return; }
    $("#rv-avg").textContent = Number(s.avg).toFixed(1);
    // 평균 별점: 빈 별 위에 채운 별을 평균만큼만 덮어 4.5 → 별 네 개 반
    const meter = h("span", { class: "stars-meter", role: "img", "aria-label": T("별점 {n}점", { n: Number(s.avg).toFixed(1) }) },
      stars(0, "stars stars--lg"), h("span", { class: "stars-meter__fill", style: `width:${(s.avg / 5) * 100}%` }, stars(5, "stars stars--lg")));
    $$(".stars", meter).forEach((x) => { x.removeAttribute("role"); x.removeAttribute("aria-label"); x.setAttribute("aria-hidden", "true"); });
    $("#rv-avg-stars").replaceChildren(meter);
    $("#rv-count").textContent = T("후기 {n}개", { n: s.count });
    const kw = Object.entries(s.keywords || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = kw.length ? kw[0][1] : 1;
    $("#rv-bars").replaceChildren(...kw.filter(([k]) => KEYWORDS[k]).map(([k, n]) =>
      h("li", { style: `--w:${Math.max(8, Math.round((n / max) * 100))}%` },
        h("span", { class: "rv-bars__label", text: T(KEYWORDS[k]) }),
        h("span", { class: "rv-bars__n", text: String(n) }))));
    box.classList.remove("is-empty");
  }

  /* ================= 후기 쓰기 ================= */
  const dlg = $("#rv-dlg");
  const form = $("#rv-form");
  const errEl = $("#rv-err");
  const state = { rating: 0, concern: null, keywords: new Set(), files: [] };

  // 별점
  const starBtns = $$("#rv-stars button");
  const ratingText = $("#rv-rating-text");
  const paintStars = (n) => starBtns.forEach((b, i) => b.classList.toggle("on", i < n));
  starBtns.forEach((b, i) => {
    b.addEventListener("click", () => {
      state.rating = i + 1; paintStars(state.rating);
      starBtns.forEach((x, j) => x.setAttribute("aria-checked", String(j === i)));
      ratingText.textContent = T(RATING_TEXT[state.rating]);
    });
    b.addEventListener("mouseenter", () => paintStars(i + 1));
    b.addEventListener("mouseleave", () => paintStars(state.rating));
  });

  // 진료 분야 (하나)
  $$("#rv-concern [data-value]").forEach((b) => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    $$("#rv-concern [data-value]").forEach((x) => x.setAttribute("aria-pressed", "false"));
    b.setAttribute("aria-pressed", String(on));
    state.concern = on ? b.dataset.value : null;
  }));

  // 키워드 (최대 5개)
  $$("#rv-keywords [data-value]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.value;
    if (state.keywords.has(k)) state.keywords.delete(k);
    else if (state.keywords.size < 5) state.keywords.add(k);
    b.setAttribute("aria-pressed", String(state.keywords.has(k)));
  }));

  // 본문 글자 수
  const bodyEl = $("#rv-body");
  const countEl = $("#rv-body-count");
  bodyEl.addEventListener("input", () => { countEl.textContent = bodyEl.value.length; });

  // 사진 (최대 4장, 올리기 전에 줄여서 위치정보 등 메타데이터 제거)
  const fileInput = $("#rv-files");
  const thumbs = $("#rv-thumbs");
  const addTile = $("#rv-add");
  function renderThumbs() {
    thumbs.querySelectorAll(".rv-thumb").forEach((t) => { URL.revokeObjectURL(t.dataset.url); t.remove(); });
    state.files.forEach((f, i) => {
      const url = URL.createObjectURL(f);
      const t = h("div", { class: "rv-thumb", "data-url": url },
        h("img", { src: url, alt: "" }),
        h("button", { type: "button", "aria-label": T("사진 {n} 빼기", { n: i + 1 }), text: "×" }));
      t.querySelector("button").addEventListener("click", () => { state.files.splice(i, 1); renderThumbs(); });
      thumbs.insertBefore(t, addTile);
    });
    addTile.hidden = state.files.length >= 4;
  }
  fileInput.addEventListener("change", () => {
    const picked = [...fileInput.files].filter((f) => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name));
    state.files = state.files.concat(picked).slice(0, 4);
    fileInput.value = "";
    renderThumbs();
  });

  async function shrink(file) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) {
      src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
    }
    const max = 1600;
    const w0 = src.width, h0 = src.height;
    const k = Math.min(1, max / Math.max(w0, h0));
    const c = document.createElement("canvas");
    c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
  }

  const showErr = (msg) => { errEl.textContent = msg; errEl.hidden = !msg; if (msg) errEl.scrollIntoView({ block: "nearest", behavior: "smooth" }); };

  function openForm() {
    form.hidden = false; $("#rv-done").hidden = true; showErr("");
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    document.body.classList.add("is-locked");
  }
  function closeForm() {
    if (dlg.open && typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  }
  dlg.addEventListener("close", () => document.body.classList.remove("is-locked"));
  $$("[data-open-review]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); openForm(); }));
  $$("[data-close-review]").forEach((b) => b.addEventListener("click", closeForm));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closeForm(); });

  function resetForm() {
    form.reset();
    state.rating = 0; state.concern = null; state.keywords.clear(); state.files = [];
    paintStars(0); ratingText.textContent = "";
    $$("#rv-form [aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", "false"));
    countEl.textContent = "0"; renderThumbs();
  }

  const submitBtn = $("#rv-submit");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showErr("");
    if (!S.live) return showErr(T("지금은 후기를 받을 수 없습니다. 잠시 후 다시 시도해 주세요."));
    if (form.website.value) { form.hidden = true; $("#rv-done").hidden = false; return; } // 스팸 로봇
    if (!state.rating) return showErr(T("별점을 선택해 주세요."));
    const body = bodyEl.value.trim();
    if (body.length < 10) { bodyEl.focus(); return showErr(T("후기를 10자 이상 써 주세요.")); }
    const name = $("#rv-name").value.trim();
    if (!name) { $("#rv-name").focus(); return showErr(T("이름을 입력해 주세요.")); }
    if (!$("#rv-consent").checked) { $("#rv-consent").focus(); return showErr(T("후기 게시와 개인정보 수집 · 이용에 동의해 주셔야 보낼 수 있습니다.")); }

    submitBtn.disabled = true;
    const label = submitBtn.textContent;
    try {
      const paths = [];
      for (let i = 0; i < state.files.length; i++) {
        submitBtn.textContent = T("사진 올리는 중 {i}/{n}", { i: i + 1, n: state.files.length });
        let blob;
        try { blob = await shrink(state.files[i]); } catch (err) { blob = null; }
        if (!blob) return showErr(T("읽을 수 없는 사진이 있습니다. 다른 사진을 골라 주세요."));
        const up = await S.reviews.upload(blob);
        if (!up.ok) return showErr(T("사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요."));
        paths.push(up.path);
      }
      submitBtn.textContent = T("보내는 중");
      const res = await S.reviews.submit({
        name, rating: state.rating, body, keywords: [...state.keywords], concern: state.concern, photos: paths, lang: LANG,
      });
      if (!res.ok) {
        const msg = {
          tooMany: "짧은 시간에 후기가 많이 접수되었습니다. 잠시 후 다시 시도해 주세요.",
          body: "후기를 10자 이상 1,000자 이하로 써 주세요.",
          name: "이름을 확인해 주세요.",
          photo: "사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.",
        }[res.error] || "후기를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.";
        return showErr(T(msg));
      }
      resetForm();
      form.hidden = true; $("#rv-done").hidden = false;
      $("#rv-done").focus();
    } finally {
      submitBtn.disabled = false; submitBtn.textContent = label;
    }
  });

  /* ================= 시작 ================= */
  if (!S.live) {
    empty.hidden = false;
    $("#rv-summary").classList.add("is-empty");
    return;
  }
  loadSummary();
  loadMore();
  moreBtn.addEventListener("click", loadMore);
})();
