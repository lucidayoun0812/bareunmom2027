/* 관리자 · 원장 의학 칼럼 쓰기 (운영 모드 전용) */
(() => {
  "use strict";
  const S = window.BMStore, MD = window.BM_MD;
  if (!S || !S.live || !MD) return;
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
  const toast = (msg) => { const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("is-on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("is-on"), 2600); };
  const stamp = (iso) => iso ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "";
  const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const autoSlug = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `c-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random().toString(36).slice(2, 6)}`; };

  const tabBtn = $("#tab-btn-columns");
  const listView = $("#co-listview"), listEl = $("#co-list"), ed = $("#co-ed");
  const f = {
    title: $("#co-title"), summary: $("#co-summary"), cat: $("#co-cat"), tags: $("#co-tags"), body: $("#co-body"),
    slug: $("#co-slug"), date: $("#co-date"),
  };
  f.cat.append(...Object.entries(MD.CATS).map(([k, v]) => h("option", { value: k }, v)));

  let all = [], filter = "all", cur = null, cover = null, dirty = false;

  /* ---------- 목록 ---------- */
  async function load() {
    const res = await S.columns.adminList();
    if (!res.ok) { toast("칼럼을 불러오지 못했습니다."); return; }
    all = res.items;
    $("#coc-all").textContent = all.length;
    $("#coc-published").textContent = all.filter((c) => c.status === "published").length;
    $("#coc-draft").textContent = all.filter((c) => c.status === "draft").length;
    renderList();
  }
  function renderList() {
    const list = all.filter((c) => filter === "all" || c.status === filter);
    if (!list.length) {
      listEl.replaceChildren(h("div", { class: "empty" }, all.length ? "이 상태의 칼럼이 없습니다." : "아직 쓴 칼럼이 없습니다. ‘새 칼럼 쓰기’로 첫 글을 시작해 보세요."));
      return;
    }
    listEl.replaceChildren(...list.map((c) => {
      const live = c.status === "published" && new Date(c.published_at) <= new Date();
      const badge = c.status === "draft" ? ["임시저장", "co-badge"] : live ? ["발행", "co-badge co-badge--on"] : ["예약 발행", "co-badge co-badge--sch"];
      return h("article", { class: "co-item" },
        h("div", { class: "co-item__img" }, c.cover ? h("img", { src: c.cover, alt: "", loading: "lazy" }) : h("span", {}, "正")),
        h("div", { class: "co-item__body" },
          h("p", { class: "co-item__meta" }, h("span", { class: badge[1] }, badge[0]), h("span", {}, MD.CATS[c.category] || "기타"),
            h("span", { class: "muted" }, c.status === "published" ? `발행 ${stamp(c.published_at)}` : `수정 ${stamp(c.updated_at)}`)),
          h("h3", {}, c.title),
          c.summary ? h("p", { class: "muted small" }, c.summary) : null,
          h("div", { class: "rv-adm__btns" },
            h("button", { type: "button", class: "mini mini--ok", onclick: () => open(c) }, "고치기"),
            live ? h("a", { class: "mini", href: `/column/${encodeURIComponent(c.slug)}`, target: "_blank", rel: "noopener" }, "보기 ↗") : null,
            h("button", { type: "button", class: "mini mini--danger", onclick: async () => {
              if (!confirm(`‘${c.title}’ 칼럼을 완전히 삭제할까요? 되돌릴 수 없습니다.`)) return;
              const r = await S.columns.remove(c);
              if (!r.ok) return toast("삭제하지 못했습니다.");
              toast("칼럼을 삭제했습니다."); load();
            } }, "삭제"))));
    }));
  }
  $$("#co-filter [data-st]").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.st;
    $$("#co-filter [data-st]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderList();
  }));

  /* ---------- 쓰기 ---------- */
  const backupKey = () => `bm-col-backup-${cur ? cur.id : "new"}`;
  const snapshot = () => ({ title: f.title.value, summary: f.summary.value, cat: f.cat.value, tags: f.tags.value, body: f.body.value, slug: f.slug.value, date: f.date.value, cover, at: Date.now() });
  function fill(v) {
    f.title.value = v.title || ""; f.summary.value = v.summary || ""; f.cat.value = MD.CATS[v.cat] ? v.cat : "etc";
    f.tags.value = v.tags || ""; f.body.value = v.body || ""; f.slug.value = v.slug || ""; f.date.value = v.date || "";
    setCover(v.cover || null);
  }
  function open(c) {
    cur = c || null; dirty = false;
    fill(c ? { title: c.title, summary: c.summary, cat: c.category, tags: (c.tags || []).join(", "), body: c.body, slug: c.slug, date: toLocalInput(c.published_at), cover: c.cover }
      : { cat: "etc", slug: autoSlug() });
    // 저장하지 않은 채 닫힌 글이 있으면 되살리기
    try {
      const b = JSON.parse(localStorage.getItem(backupKey()) || "null");
      const newer = b && (!c || b.at > new Date(c.updated_at).getTime());
      if (newer && (b.title || b.body) && confirm("저장하지 않은 채 닫힌 글이 있습니다. 이어서 쓸까요?")) { fill(b); dirty = true; }
      else if (b) localStorage.removeItem(backupKey());
    } catch (e) {}
    $("#co-err").hidden = true;
    stateText();
    listView.hidden = true; ed.hidden = false; ed.classList.remove("is-pv");
    preview(); counts();
    scrollTo(0, 0);
    f.title.focus();
  }
  function stateText() {
    const pub = cur && cur.status === "published";
    $("#co-state").textContent = !cur ? "새 글" : pub ? "발행된 글 고치는 중" : "임시저장 글";
    $("#co-unpub").hidden = !pub;
    $("#co-pub").textContent = pub ? "고친 내용 발행" : "발행하기";
    $("#co-saved").textContent = cur ? `마지막 저장 ${stamp(cur.updated_at)}` : "";
  }
  function close() {
    if (dirty && !confirm("저장하지 않은 내용이 있습니다. 목록으로 돌아갈까요? (내용은 이 브라우저에 잠시 보관됩니다)")) return;
    ed.hidden = true; listView.hidden = false; cur = null; dirty = false;
    load();
  }
  $("#co-new").addEventListener("click", () => open(null));
  $("#co-back").addEventListener("click", close);
  $("#co-pv-toggle").addEventListener("click", () => { ed.classList.toggle("is-pv"); $("#co-pv-toggle").textContent = ed.classList.contains("is-pv") ? "글쓰기로" : "미리보기"; });

  // 미리보기 · 글자 수 · 임시 보관
  let pt, bt;
  function preview() {
    $("#pv-cat").textContent = MD.CATS[f.cat.value] || "";
    $("#pv-title").textContent = f.title.value || "제목";
    $("#pv-sum").textContent = f.summary.value;
    $("#pv-body").innerHTML = MD.render(f.body.value).html;
  }
  function counts() {
    $("#co-sum-n").textContent = f.summary.value.length;
    const n = f.body.value.replace(/\s+/g, "").length;
    $("#co-body-n").textContent = `${f.body.value.length.toLocaleString()}자 · 읽는 시간 약 ${MD.readMinutes(f.body.value)}분`;
    $("#co-url").textContent = `${location.origin}/column/${f.slug.value || "…"}`;
    return n;
  }
  ed.addEventListener("input", () => {
    dirty = true; counts();
    clearTimeout(pt); pt = setTimeout(preview, 200);
    clearTimeout(bt); bt = setTimeout(() => { try { localStorage.setItem(backupKey(), JSON.stringify(snapshot())); } catch (e) {} }, 800);
  });
  ed.addEventListener("change", () => { preview(); });
  addEventListener("beforeunload", (e) => { if (dirty && !ed.hidden) { e.preventDefault(); e.returnValue = ""; } });

  // 서식 단추
  function wrapSel(before, after = before, placeholder = "") {
    const ta = f.body, s = ta.selectionStart, e = ta.selectionEnd;
    const sel = ta.value.slice(s, e) || placeholder;
    ta.setRangeText(before + sel + after, s, e, "end");
    if (!ta.value.slice(s, e)) ta.setSelectionRange(s + before.length, s + before.length + sel.length);
    ta.focus(); ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function prefixLines(fn) {
    const ta = f.body, v = ta.value;
    const s = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
    let e = v.indexOf("\n", ta.selectionEnd); if (e < 0) e = v.length;
    const lines = v.slice(s, e).split("\n").map(fn);
    ta.setRangeText(lines.join("\n"), s, e, "end");
    ta.focus(); ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function insertBlock(text) {
    const ta = f.body, s = ta.selectionStart, v = ta.value;
    const pre = s > 0 && v[s - 1] !== "\n" ? "\n\n" : s > 1 && v[s - 2] !== "\n" ? "\n" : "";
    ta.setRangeText(`${pre}${text}\n\n`, s, ta.selectionEnd, "end");
    ta.focus(); ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  $$(".co-tools [data-md]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.md;
    if (k === "b") return wrapSel("**", "**", "강조할 말");
    if (k === "h2") return prefixLines((l) => `## ${l.replace(/^#+\s*/, "") || "소제목"}`);
    if (k === "h3") return prefixLines((l) => `### ${l.replace(/^#+\s*/, "") || "작은 소제목"}`);
    if (k === "ul") return prefixLines((l) => `- ${l.replace(/^\s*([-*•]|\d+[.)])\s+/, "")}`);
    if (k === "ol") { let i = 0; return prefixLines((l) => `${++i}. ${l.replace(/^\s*([-*•]|\d+[.)])\s+/, "")}`); }
    if (k === "quote") return prefixLines((l) => `> ${l.replace(/^>\s?/, "")}`);
    if (k === "hr") return insertBlock("---");
    if (k === "link") {
      const url = prompt("연결할 주소를 넣어 주세요 (예: https://… 또는 reserve.html)", "https://");
      if (url && url !== "https://") wrapSel("[", `](${url.trim()})`, "링크 글자");
    }
  }));

  // 사진 줄이기 (긴 쪽 1600px, 위치정보 제거)
  async function shrink(file, max = 1600) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) { src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
    const k = Math.min(1, max / Math.max(src.width, src.height));
    const c = document.createElement("canvas");
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
  }
  async function uploadFile(file) {
    if (!file) return null;
    toast("사진을 올리는 중입니다…");
    let blob; try { blob = await shrink(file); } catch (e) { blob = null; }
    if (!blob) { toast("읽을 수 없는 사진입니다."); return null; }
    const r = await S.columns.upload(blob);
    if (!r.ok) { toast("사진을 올리지 못했습니다."); return null; }
    toast("사진을 올렸습니다."); return r.url;
  }
  function setCover(url) {
    cover = url;
    $("#co-cover-img").hidden = !url; if (url) $("#co-cover-img").src = url; else $("#co-cover-img").removeAttribute("src");
    $("#co-cover-del").hidden = !url;
  }
  $("#co-cover-file").addEventListener("change", async (e) => {
    const url = await uploadFile(e.target.files[0]); e.target.value = "";
    if (url) { setCover(url); dirty = true; ed.dispatchEvent(new Event("input")); }
  });
  $("#co-cover-del").addEventListener("click", () => { setCover(null); dirty = true; ed.dispatchEvent(new Event("input")); });
  $("#co-img-file").addEventListener("change", async (e) => {
    const url = await uploadFile(e.target.files[0]); e.target.value = "";
    if (url) insertBlock(`![](${url})`);
  });

  /* ---------- 저장 ---------- */
  const err = (m) => { $("#co-err").textContent = m; $("#co-err").hidden = !m; if (m) $("#co-err").scrollIntoView({ block: "center", behavior: "smooth" }); return false; };
  async function save(status) {
    err("");
    const title = f.title.value.trim();
    if (!title) { f.title.focus(); return err("제목을 써 주세요."); }
    if (status === "published" && f.body.value.trim().length < 50) { f.body.focus(); return err("본문을 조금 더 써 주세요. (50자 이상이어야 발행할 수 있습니다)"); }
    // 블로그에서 옮겨 온 글: 편집 메모 상자를 지워야 발행 가능
    if (status === "published" && f.body.value.includes("[편집 메모")) {
      f.body.focus(); f.body.setSelectionRange(0, 0); f.body.scrollTop = 0;
      return err("본문 맨 위의 ‘편집 메모’ 상자(> 로 시작하는 줄들)를 확인하고 지운 뒤 발행해 주세요. 임시저장은 그대로 할 수 있습니다.");
    }
    let slug = f.slug.value.trim().toLowerCase();
    if (!slug) slug = f.slug.value = autoSlug();
    if (!SLUG_RE.test(slug)) { $(".co-adv").open = true; f.slug.focus(); return err("주소 이름은 영문 소문자, 숫자, 하이픈(-)만 쓸 수 있습니다."); }
    const tags = [...new Set(f.tags.value.split(/[,，]/).map((t) => t.trim().replace(/^#/, "").slice(0, 30)).filter(Boolean))].slice(0, 10);
    let published_at = f.date.value ? new Date(f.date.value).toISOString() : (cur && cur.published_at) || null;
    if (status === "published" && !published_at) published_at = new Date().toISOString();

    const btns = $$(".co-ed__actions button"); btns.forEach((b) => (b.disabled = true));
    const r = await S.columns.save({ id: cur && cur.id, slug, title, summary: f.summary.value.trim(), body: f.body.value,
      category: f.cat.value, cover, tags, status, published_at });
    btns.forEach((b) => (b.disabled = false));
    if (!r.ok) return err(r.error === "slugTaken" ? "같은 주소 이름을 쓰는 글이 이미 있습니다. 주소 이름을 바꿔 주세요." : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    try { localStorage.removeItem(backupKey()); localStorage.removeItem("bm-col-backup-new"); } catch (e) {}
    cur = r.item; dirty = false;
    f.date.value = toLocalInput(cur.published_at);
    stateText();
    const future = status === "published" && new Date(cur.published_at) > new Date();
    toast(status === "draft" ? "임시저장했습니다. 홈페이지에는 보이지 않습니다." : future ? `${stamp(cur.published_at)}에 자동으로 공개됩니다.` : "발행했습니다. 홈페이지 칼럼에 바로 보입니다.");
    return true;
  }
  ed.addEventListener("submit", (e) => { e.preventDefault(); save("published"); });
  $("#co-draft").addEventListener("click", () => save("draft"));
  $("#co-unpub").addEventListener("click", () => { if (confirm("이 글을 홈페이지에서 내릴까요? (임시저장 상태로 바뀝니다)")) save("draft"); });

  /* ---------- 시작 ---------- */
  document.addEventListener("bm-admin-tab", (e) => { if (e.detail === "columns" && ed.hidden) load(); });
  const adm = $("#adm");
  const start = () => { if (!adm.hidden) { tabBtn.hidden = false; load(); } };
  new MutationObserver(start).observe(adm, { attributes: true, attributeFilter: ["hidden"] });
  start();
})();
