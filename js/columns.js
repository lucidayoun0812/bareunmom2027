/* =========================================================
   원장 의학 칼럼 — 목록(columns.html) · 글 보기(column.html)
   데이터: js/store.js (BMStore.columns) → Supabase (supabase/columns.sql)
   ========================================================= */
(() => {
  "use strict";
  const T = window.BM_T || ((s) => s);
  const S = window.BMStore;
  const MD = window.BM_MD;
  const LANG = window.BM_LANG || "ko";
  const CATS = MD.CATS;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k === "html") el.innerHTML = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const seoul = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  const fmtDate = (iso) => {
    const [y, m, d] = seoul(iso).split("-").map(Number);
    return LANG === "en" ? `${MON[m - 1]} ${d}, ${y}` : `${y}. ${String(m).padStart(2, "0")}. ${String(d).padStart(2, "0")}`;
  };
  const catName = (c) => T(CATS[c] || CATS.etc);
  // 배포된 사이트: /column/<slug> (서버가 완성된 페이지로 보냄) · 로컬 미리보기: column.html?p=<slug>
  const CLEAN = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && location.protocol !== "file:";
  const LANG_DIR = LANG === "ko" ? "/" : `/${LANG}/`;
  const postUrl = (slug) => CLEAN ? `${LANG_DIR}column/${encodeURIComponent(slug)}` : `column.html?p=${encodeURIComponent(slug)}`;

  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
  const reveal = (els) => els.forEach((el, i) => { el.style.setProperty("--d", `${(i % 3) * 0.1}s`); io.observe(el); });

  const cover = (c, cls) => h("div", { class: cls },
    c.cover ? h("img", { src: c.cover, alt: "", loading: "lazy", decoding: "async" }) : h("div", { class: "cl-noimg", "aria-hidden": "true", text: "正" }));
  const meta = (c) => h("p", { class: "cl-meta" },
    h("span", { class: "cl-cat", text: catName(c.category) }),
    h("time", { datetime: seoul(c.published_at), text: fmtDate(c.published_at) }));

  function card(c) {
    return h("a", { class: "cl-card", href: postUrl(c.slug), "data-reveal": "card" },
      cover(c, "cl-card__img"),
      h("h3", { text: c.title }),
      c.summary ? h("p", { class: "cl-sum", text: c.summary }) : null,
      meta(c));
  }
  function feature(c) {
    return h("a", { class: "cl-feature", href: postUrl(c.slug), "data-reveal": "card" },
      cover(c, "cl-feature__img"),
      h("div", { class: "cl-feature__body" },
        h("p", { class: "eyebrow", text: "Latest" }),
        h("h2", { text: c.title }),
        c.summary ? h("p", { class: "cl-sum", text: c.summary }) : null,
        meta(c)));
  }

  /* ================= 목록 ================= */
  const listRoot = $("#cl-list");
  if (listRoot) {
    const PAGE = 13;
    const featEl = $("#cl-feature"), grid = $("#cl-grid"), empty = $("#cl-empty"), more = $("#cl-more");
    const filter = $("#cl-filter");
    let cat = new URLSearchParams(location.search).get("c");
    if (cat && !CATS[cat]) cat = null;
    let last = null;

    // 분류 단추
    filter.append(h("button", { type: "button", "data-cat": "", "aria-pressed": String(!cat), text: T("전체") }),
      ...Object.keys(CATS).map((k) => h("button", { type: "button", "data-cat": k, "aria-pressed": String(cat === k), text: catName(k) })));
    filter.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]"); if (!b) return;
      cat = b.dataset.cat || null;
      $$("[data-cat]", filter).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      history.replaceState(null, "", cat ? `?c=${cat}` : location.pathname);
      load(true);
    });

    async function load(reset) {
      if (reset) { last = null; featEl.replaceChildren(); grid.replaceChildren(); }
      more.disabled = true;
      const res = await S.columns.list({ limit: PAGE, before: last, category: cat });
      more.disabled = false;
      if (!res.ok) { empty.hidden = false; $("p", empty).textContent = T("칼럼을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."); return; }
      let items = res.items;
      if (items.length) last = items[items.length - 1].published_at;
      if (reset && items.length) { const f = feature(items[0]); featEl.append(f); reveal([f]); items = items.slice(1); }
      const cards = items.map(card);
      grid.append(...cards); reveal(cards);
      empty.hidden = !!(featEl.children.length || grid.children.length);
      if (!empty.hidden) $("p", empty).textContent = cat ? T("이 분류에는 아직 글이 없습니다.") : T("곧 송규진 원장의 첫 칼럼이 올라옵니다.");
      more.hidden = res.items.length < PAGE;
    }
    more.addEventListener("click", () => load(false));
    if (S.live) load(true); else empty.hidden = false;
  }

  /* ================= 글 보기 ================= */
  const ar = $("#ar");
  if (ar) {
    const SSR = document.body.dataset.ssr === "1";
    const slug = new URLSearchParams(location.search).get("p") || decodeURIComponent((location.pathname.match(/\/column\/([^/?#]+)/) || [])[1] || "");
    // 예전 주소(column.html?p=…)로 들어오면 새 주소로 옮김
    if (CLEAN && !SSR && slug && /column\.html$/.test(location.pathname)) { location.replace(postUrl(slug) + location.hash); return; }
    // 언어를 바꿔도 같은 글로 가도록 (서버가 만든 페이지는 이미 맞춰져 있음)
    if (slug && !SSR) $$(".lang a").forEach((a) => a.setAttribute("href", `${a.getAttribute("href").split("?")[0]}?p=${encodeURIComponent(slug)}`));
    const missing = () => { ar.hidden = true; $("#ar-missing").hidden = false; document.title = T("글을 찾을 수 없습니다") + " | " + document.title.split("|").pop().trim(); };
    const setMeta = (sel, attr, val) => { let m = $(sel); if (!m) { m = document.createElement("meta"); const [k, v] = sel.match(/\[(\w+)="([^"]+)"\]/).slice(1); m.setAttribute(k, v); document.head.append(m); } m.setAttribute(attr, val); };

    (async () => {
      if (!slug || !S.live) return missing();
      const res = await S.columns.get(slug);
      if (!res.ok) return missing();
      const c = res.item;
      if (!SSR) render(c);
      setupPage(c);
    })();

    function render(c) {
      const site = document.title.split("|").pop().trim();
      document.title = `${c.title} | ${site}`;
      setMeta('meta[name="description"]', "content", c.summary || c.title);
      setMeta('meta[property="og:title"]', "content", c.title);
      setMeta('meta[property="og:description"]', "content", c.summary || "");
      if (c.cover) setMeta('meta[property="og:image"]', "content", c.cover);

      $("#ar-cat").textContent = catName(c.category);
      $("#ar-cat").href = `columns.html?c=${c.category}`;
      $("#ar-title").textContent = c.title;
      $("#ar-sum").textContent = c.summary || "";
      $("#ar-sum").hidden = !c.summary;
      $("#ar-date").textContent = fmtDate(c.published_at);
      $("#ar-date").setAttribute("datetime", seoul(c.published_at));
      $("#ar-read").textContent = T("{n}분 읽기", { n: MD.readMinutes(c.body) });
      if (c.cover) $("#ar-cover").append(h("img", { src: c.cover, alt: "" })); else $("#ar-cover").remove();

      const { html, toc } = MD.render(c.body);
      $("#ar-body").innerHTML = html;
      if (toc.length >= 3) {
        $("#ar-layout").classList.add("has-toc");
        $("#ar-toc ol").replaceChildren(...toc.map((t) => h("li", {}, h("a", { href: `#${t.id}`, text: t.text }))));
      }
      $("#ar-tags").replaceChildren(...(c.tags || []).map((t) => h("li", { text: `#${t}` })));
    }

    async function setupPage(c) {
      // 목차: 누르면 그 소제목으로 부드럽게 이동 · 읽는 위치 표시
      const tocLinks = $$("#ar-toc a");
      const idOf = (a) => a.getAttribute("href").split("#")[1];
      const heads = tocLinks.map((a) => document.getElementById(idOf(a))).filter(Boolean);
      tocLinks.forEach((a) => a.addEventListener("click", (e) => {
        const el = document.getElementById(idOf(a));
        if (!el) return;
        e.preventDefault(); el.scrollIntoView({ behavior: "smooth" });
        history.replaceState(null, "", `${location.pathname}${location.search}#${el.id}`);
      }));
      if (heads.length) {
        const spy = () => {
          let cur = 0; heads.forEach((el, i) => { if (el.getBoundingClientRect().top < 160) cur = i; });
          tocLinks.forEach((a, i) => a.classList.toggle("is-on", i === cur));
        };
        addEventListener("scroll", spy, { passive: true }); spy();
      }

      // 공유
      $("#ar-share").addEventListener("click", async () => {
        const data = { title: c.title, text: c.summary || c.title, url: location.href };
        if (navigator.share) { try { await navigator.share(data); } catch (e) {} return; }
        try { await navigator.clipboard.writeText(location.href); $("#ar-share").textContent = T("주소를 복사했습니다"); }
        catch (e) { prompt(T("이 주소를 복사해 주세요"), location.href); }
      });

      ar.hidden = false;
      reveal($$("[data-reveal]", ar).filter((el) => !el.classList.contains("is-in")));

      // 함께 읽으면 좋은 글
      const rel = await S.columns.list({ limit: 4, category: c.category });
      let items = (rel.items || []).filter((x) => x.id !== c.id);
      if (items.length < 3) {
        const more = await S.columns.list({ limit: 6 });
        (more.items || []).forEach((x) => { if (x.id !== c.id && !items.some((y) => y.id === x.id)) items.push(x); });
      }
      items = items.slice(0, 3);
      if (items.length) {
        const cards = items.map(card);
        $("#ar-related-grid").append(...cards);
        $("#ar-related").hidden = false;
        reveal(cards);
      }
    }
  }
})();
