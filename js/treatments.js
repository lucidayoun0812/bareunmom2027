// 진료과목: 바로가기 현재 위치 표시
(() => {
  "use strict";
  const links = [...document.querySelectorAll(".tx-nav a")];
  const sections = links.map((a) => document.querySelector(a.getAttribute("href")));
  const scroller = document.querySelector(".tx-nav__scroll");
  let current = null;

  function update() {
    const line = 180;
    let idx = -1;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) idx = i; });
    const a = links[idx] || null;
    if (a === current) return;
    links.forEach((l) => l.classList.toggle("is-current", l === a));
    current = a;
    // 현재 칩이 가로 스크롤 영역 안에 보이도록
    if (a) scroller.scrollTo({ left: a.offsetLeft - scroller.clientWidth / 2 + a.offsetWidth / 2, behavior: "smooth" });
  }
  addEventListener("scroll", update, { passive: true });
  update();
})();
