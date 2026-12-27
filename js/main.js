(() => {
  "use strict";
  const T = window.BM_T || ((s, v) => { if (v) for (const k in v) s = s.split("{" + k + "}").join(v[k]); return s; });
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------- 0. 인트로 (세션당 1회) ---------- */
  const intro = $("#intro");
  const rail = $("#rail");
  const showRail = () => setTimeout(() => rail.classList.add("is-ready"), 1400);
  let introSeen = false;
  try { introSeen = sessionStorage.getItem("bm-intro") === "1"; } catch (e) {}

  if (!introSeen && !reduce) {
    intro.hidden = false;
    document.body.classList.add("is-locked");
    const enter = () => {
      if (intro.classList.contains("is-entering")) return;
      try { sessionStorage.setItem("bm-intro", "1"); } catch (e) {}
      intro.classList.add("is-entering");
      setTimeout(() => intro.classList.add("is-leaving"), 1300);
      setTimeout(() => {
        intro.hidden = true;
        document.body.classList.remove("is-locked");
        startHero();
        showRail();
      }, 2100);
    };
    intro.addEventListener("click", enter);
    document.addEventListener("keydown", function onKey(e) {
      if (intro.hidden) return document.removeEventListener("keydown", onKey);
      if (["Enter", " ", "Escape"].includes(e.key)) { e.preventDefault(); enter(); }
    });
    $(".intro__enter", intro).focus({ preventScroll: true });
  } else {
    requestAnimationFrame(() => { startHero(); showRail(); });
  }

  /* ---------- 1. Hero 슬라이드 ---------- */
  function startHero() {
    const hero = $("#hero");
    const slides = $$(".hero__slide", hero);
    const copy = $("#hero-copy");
    const dotsWrap = $(".hero__dots", hero);
    const texts = $$(".hero__text", hero);
    let idx = 0, timer = null, busy = false;

    const dots = slides.map((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-label", T("{n}번 사진", { n: i + 1 }));
      b.setAttribute("aria-selected", i === 0 ? "true" : "false");
      b.addEventListener("click", () => go(i));
      dotsWrap.appendChild(b);
      return b;
    });

    copy.classList.add("is-in");

    function go(next) {
      if (busy || next === idx) return;
      busy = true;
      // 이전 사진이 완전히 사라진 뒤 다음 사진이 나타남 (mode="wait")
      slides[idx].classList.remove("is-active");
      copy.classList.remove("is-in");
      dots[idx].setAttribute("aria-selected", "false");
      dots[next].setAttribute("aria-selected", "true");
      const wait = reduce ? 0 : 1400;
      setTimeout(() => {
        idx = next;
        slides[idx].classList.add("is-active");
        texts.forEach((t, i) => t.classList.toggle("is-active", i === idx));
        void copy.offsetWidth;
        copy.classList.add("is-in");
        busy = false;
      }, wait);
    }
    const play = () => { stop(); timer = setInterval(() => go((idx + 1) % slides.length), 5000); };
    const stop = () => { if (timer) clearInterval(timer); timer = null; };

    if (!reduce) {
      play();
      hero.addEventListener("mouseenter", stop);
      hero.addEventListener("mouseleave", play);
      document.addEventListener("visibilitychange", () => (document.hidden ? stop() : play()));
    }
  }

  /* ---------- 2. 스크롤 등장 ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add("is-in");
      io.unobserve(en.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });

  // 카드 목록은 계단식 지연
  $$("[data-reveal='card']").forEach((el) => {
    const siblings = $$(":scope > [data-reveal='card']", el.parentElement);
    el.style.setProperty("--d", `${siblings.indexOf(el) * 0.1}s`);
  });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  /* ---------- 3. 헤더·레일 색 자동 전환 ---------- */
  const topbar = $("#topbar");
  const darkSections = $$(".on-dark").filter((el) => !el.closest(".intro"));
  const isDarkAt = (y) => darkSections.some((s) => {
    const r = s.getBoundingClientRect();
    return r.top <= y && r.bottom >= y;
  });
  const navLinks = $$(".rail a[data-section]");
  const navTargets = navLinks.map((a) => document.getElementById(a.dataset.section));
  function onScroll() {
    const dark = isDarkAt(44);
    topbar.classList.toggle("is-dark", dark);
    // 밝은 섹션 위에서는 글자가 겹치지 않도록 반투명 백자색 바탕
    topbar.classList.toggle("is-solid", !dark && window.scrollY > 80);
    // 어두운 섹션(첫 화면 사진 제외)에서는 짙은 반투명 바탕
    const hero = $(".hero");
    topbar.classList.toggle("is-dark-solid", dark && !(hero && hero.getBoundingClientRect().bottom > 44));
    rail.classList.toggle("is-dark", isDarkAt(window.innerHeight / 2) && $(".footer").getBoundingClientRect().top > window.innerHeight / 2); // 푸터는 메뉴 위를 덮음
    const mid = window.innerHeight * 0.4;
    let current = -1;
    navTargets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= mid) current = i; });
    navLinks.forEach((a, i) => a.classList.toggle("is-current", i === current));
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* ---------- 모바일 메뉴 ---------- */
  const burger = $("#burger");
  const menu = $("#mobile-menu");
  function setMenu(open) {
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", T(open ? "메뉴 닫기" : "메뉴 열기"));
    topbar.classList.toggle("menu-open", open);
    document.body.classList.toggle("is-locked", open);
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add("is-open"));
    } else {
      menu.classList.remove("is-open");
      setTimeout(() => { if (!menu.classList.contains("is-open")) menu.hidden = true; }, 500);
    }
  }
  burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
  $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setMenu(false); });

  /* ---------- 4. 진료 안내 아코디언 ---------- */
  $$(".treat__head").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".treat");
      const open = !item.classList.contains("is-open");
      item.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
    });
  });

  /* ---------- 5. Space 입자 ---------- */
  const canvas = $("#space-canvas");
  if (canvas && !reduce) {
    const ctx = canvas.getContext("2d");
    const mobile = window.innerWidth < 768;
    const N = mobile ? 30 : 60;
    let w = 0, h = 0, dpr = 1, parts = [], running = false, raf = 0;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = (anyY) => ({
      x: Math.random() * w,
      y: anyY ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.6,
      vy: 0.15 + Math.random() * 0.45,
      vx: 0.1 + Math.random() * 0.25,
      a: 0.08 + Math.random() * 0.22,
      ph: Math.random() * Math.PI * 2,
    });
    const tick = (t) => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y -= p.vy;
        p.x += p.vx + Math.sin(t / 2400 + p.ph) * 0.2;
        if (p.y < -10 || p.x > w + 10) Object.assign(p, spawn(false), { x: Math.random() * w * 0.9 });
        ctx.beginPath();
        ctx.fillStyle = `rgba(190, 220, 208, ${p.a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (running) raf = requestAnimationFrame(tick);
    };
    resize();
    parts = Array.from({ length: N }, () => spawn(true));
    window.addEventListener("resize", resize);
    new IntersectionObserver(([en]) => {
      running = en.isIntersecting;
      cancelAnimationFrame(raf);
      if (running) raf = requestAnimationFrame(tick);
    }).observe(canvas);
  }

  /* ---------- 6. 무한 갤러리 ---------- */
  const track = $("#gallery-track");
  if (track) {
    const originals = $$(".gcard", track);
    originals.forEach((c) => { const k = c.cloneNode(true); k.setAttribute("aria-hidden", "true"); track.appendChild(k); });
    const cards = $$(".gcard", track);
    const gallery = track.parentElement;
    let x = 0, speed = reduce ? 0 : 0.5, pauseUntil = 0, lastCentered = null, target = null, visible = false;
    const gap = 28;
    const setWidth = () => originals.reduce((s, c) => s + c.offsetWidth + gap, 0);
    let loopW = setWidth();
    window.addEventListener("resize", () => { loopW = setWidth(); });

    function frame(now) {
      const cx = gallery.clientWidth / 2;
      if (target !== null) {
        const d = target - x;
        x += d * 0.12;
        if (Math.abs(d) < 0.5) { x = target; target = null; pauseUntil = now + 2400; }
      } else if (now > pauseUntil) {
        x += speed;
      }
      if (x >= loopW) { x -= loopW; if (target !== null) target -= loopW; }
      if (x < 0) { x += loopW; if (target !== null) target += loopW; }
      track.style.transform = `translate3d(${-x}px,0,0)`;

      let best = null, bestD = Infinity;
      for (const c of cards) {
        const center = c.offsetLeft - x + c.offsetWidth / 2;
        const dist = Math.abs(center - cx);
        const k = Math.min(dist / 540, 1);
        c.style.transform = `scale(${1.14 - k * 0.28})`;
        c.style.opacity = String(1 - k * 0.5);
        if (dist < bestD) { bestD = dist; best = c; }
      }
      // 중앙에 오면 약 1초 멈추고 설명 노출
      if (target === null && bestD < 1.5 && best !== lastCentered && speed) {
        lastCentered = best;
        pauseUntil = now + 1000;
      }
      cards.forEach((c) => c.classList.toggle("is-center", c === best && (bestD < 40)));
      if (visible) requestAnimationFrame(frame);
    }
    new IntersectionObserver(([en]) => {
      const was = visible; visible = en.isIntersecting;
      if (visible && !was) requestAnimationFrame(frame);
    }).observe(gallery);

    const step = (dir) => {
      const cx = gallery.clientWidth / 2;
      const base = target ?? x;
      // 현재 중앙 카드 기준으로 다음/이전 카드 중심을 맞춤
      const centers = cards.map((c) => c.offsetLeft + c.offsetWidth / 2 - cx);
      const sorted = centers.filter((v) => (dir > 0 ? v > base + 2 : v < base - 2));
      if (!sorted.length) return;
      target = dir > 0 ? Math.min(...sorted) : Math.max(...sorted);
    };
    $("#gal-next").addEventListener("click", () => step(1));
    $("#gal-prev").addEventListener("click", () => step(-1));

    // 터치 스와이프
    let sx = null;
    gallery.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    gallery.addEventListener("touchend", (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      sx = null;
    });
  }

  /* ---------- 7. 시적 문구 (들어올 때마다 재생) ---------- */
  const poem = $("#poem");
  new IntersectionObserver(([en]) => {
    poem.classList.toggle("is-in", en.isIntersecting);
  }, { rootMargin: "0px 0px -30% 0px" }).observe(poem);

  /* ---------- 8. 오늘 진료 상태 (서울 시간) ---------- */
  const status = $("#today-status");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", weekday: "short", hour: "2-digit", minute: "2-digit", month: "2-digit", day: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).reduce((o, p) => ((o[p.type] = p.value), o), {});
  const dayIdx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const md = `${parts.month}-${parts.day}`;
  const holiday = md === "12-25" || md === "01-01";
  $$(".hours tr[data-day]").forEach((tr) => {
    const d = tr.dataset.day;
    const hit = d === "1-5" ? dayIdx >= 1 && dayIdx <= 5 : Number(d) === dayIdx;
    tr.classList.toggle("is-today", hit && !holiday);
  });
  let msg;
  if (holiday || dayIdx === 0) msg = T("오늘은 휴무입니다.");
  else if (dayIdx === 6) msg = mins < 9 * 60 ? T("오늘은 09:00에 진료를 시작합니다.") : mins < 12 * 60 + 30 ? T("지금 진료 중입니다 · 접수마감 12:30") : T("오늘 진료가 종료되었습니다.");
  else if (mins < 9 * 60) msg = T("오늘은 09:00에 진료를 시작합니다.");
  else if (mins >= 12 * 60 + 30 && mins < 14 * 60) msg = T("지금은 점심시간입니다 · 14:00 진료 재개");
  else if (mins < 18 * 60) msg = T("지금 진료 중입니다 · 접수마감 18:00");
  else msg = T("오늘 진료가 종료되었습니다.");
  status.textContent = msg;

  /* ---------- 9. 최근 공지 ---------- */
  const latest = $("#latest-notice");
  const notices = window.NOTICES || [];
  if (latest && notices.length) {
    const n = [...notices].sort((a, b) => b.date.localeCompare(a.date))[0];
    $(".latest-notice__title", latest).textContent = n.title;
    latest.href = `notice.html#${n.id}`;
    latest.hidden = false;
  }

  $("#year").textContent = new Date().getFullYear();
})();
