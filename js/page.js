// 서브페이지 공통: 스크롤 등장 · 모바일 메뉴 · 문구 섹션
(() => {
  "use strict";
  const T = window.BM_T || ((s, v) => { if (v) for (const k in v) s = s.split("{" + k + "}").join(v[k]); return s; });
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // 카드 목록 계단식 지연
  $$("[data-reveal='card']").forEach((el) => {
    const sib = $$(":scope > [data-reveal='card']", el.parentElement);
    el.style.setProperty("--d", `${sib.indexOf(el) * 0.1}s`);
  });
  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  // 한 줄씩 나타나는 문구 (들어올 때마다 재생)
  $$(".poem").forEach((poem) => {
    new IntersectionObserver(([en]) => poem.classList.toggle("is-in", en.isIntersecting),
      { rootMargin: "0px 0px -30% 0px" }).observe(poem);
  });

  // 모바일 메뉴
  const burger = $("#burger"), menu = $("#mobile-menu"), topbar = $("#topbar");
  if (burger && menu) {
    const setMenu = (open) => {
      burger.setAttribute("aria-expanded", String(open));
      burger.setAttribute("aria-label", T(open ? "메뉴 닫기" : "메뉴 열기"));
      topbar.classList.toggle("menu-open", open);
      document.body.classList.toggle("is-locked", open);
      if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add("is-open")); }
      else { menu.classList.remove("is-open"); setTimeout(() => { if (!menu.classList.contains("is-open")) menu.hidden = true; }, 500); }
    };
    burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
    $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setMenu(false); });
  }

  // 어두운 섹션 위에서는 헤더를 밝은 글씨로
  const darks = $$(".on-dark");
  const onScroll = () => {
    const dark = darks.some((s) => { const r = s.getBoundingClientRect(); return r.top <= 44 && r.bottom >= 44; });
    topbar.classList.toggle("is-dark", dark);
    topbar.classList.toggle("is-solid", !dark);
    topbar.classList.toggle("is-dark-solid", dark); // 어두운 섹션에서도 글이 비치지 않게 짙은 반투명 바탕
    const rail = $("#rail");
    if (rail) rail.classList.toggle("is-dark", darks.some((s) => { if (s.matches(".footer")) return false; // 푸터는 메뉴 위를 덮음
      const r = s.getBoundingClientRect(); const m = innerHeight / 2; return r.top <= m && r.bottom >= m; }));
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const y = $("#year");
  if (y) y.textContent = new Date().getFullYear();
})();
