/* =========================================================
   칼럼 본문 서식 → HTML (안전하게)
   원장님이 쓰기 쉬운 간단한 서식만 지원합니다.
     ## 소제목          ### 작은 소제목
     **굵게**           *기울임*
     - 목록             1. 번호 목록
     > 인용 · 강조 상자  ---  구분선
     ![사진 설명](주소)  [글자](링크)
   글 안의 HTML 은 모두 글자로 바꿔 보여 줍니다 (스크립트가 들어가지 않도록).
   ========================================================= */
(() => {
  "use strict";
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  // http(s) 주소, 같은 사이트 경로, tel:, mailto: 만 허용
  const safeUrl = (u) => {
    u = String(u || "").trim();
    if (/^(https?:\/\/|\/|\.\.?\/|#|tel:|mailto:)/i.test(u) || /^[\w-]+\.html(#[\w-]*)?$/.test(u)) return u;
    return "";
  };
  const inline = (s) => {
    let out = esc(s);
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
      const href = safeUrl(u.replace(/&amp;/g, "&"));
      if (!href) return t;
      const ext = /^https?:/i.test(href) && !href.includes("bareunmom");
      return `<a class="ulink" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ""}>${t}</a>`;
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    return out;
  };

  function render(src) {
    const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    const html = [];
    const toc = [];
    let para = [], list = null, quote = [];
    const flushPara = () => { if (para.length) { html.push(`<p>${para.map(inline).join("<br />")}</p>`); para = []; } };
    const flushList = () => { if (list) { html.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; } };
    const flushQuote = () => { if (quote.length) { html.push(`<blockquote>${quote.map(inline).join("<br />")}</blockquote>`); quote = []; } };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); };

    for (const raw of lines) {
      const line = raw.trimEnd();
      let m;
      if (!line.trim()) { flushAll(); continue; }
      if ((m = line.match(/^(#{2,3})\s+(.+)$/))) {
        flushAll();
        const lv = m[1].length, id = `s${toc.length + 1}`;
        if (lv === 2) toc.push({ id, text: m[2].replace(/\*/g, "") });
        html.push(`<h${lv}${lv === 2 ? ` id="${id}"` : ""}>${inline(m[2])}</h${lv}>`);
        continue;
      }
      if (/^-{3,}$/.test(line.trim())) { flushAll(); html.push("<hr />"); continue; }
      if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
        flushAll();
        const src = safeUrl(m[2]);
        if (src) html.push(`<figure><img src="${esc(src)}" alt="${esc(m[1])}" loading="lazy" decoding="async" />${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ""}</figure>`);
        continue;
      }
      if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); quote.push(m[1]); continue; }
      if ((m = line.match(/^\s*[-*•]\s+(.+)$/)) || (m = line.match(/^\s*(\d+)[.)]\s+(.+)$/))) {
        flushPara(); flushQuote();
        const ordered = m.length === 3;
        const tag = ordered ? "ol" : "ul";
        if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
        list.items.push(ordered ? m[2] : m[1]);
        continue;
      }
      flushList(); flushQuote();
      para.push(line.trim());
    }
    flushAll();
    return { html: html.join("\n"), toc };
  }

  // 글자 수로 읽는 시간 (한국어 약 500자/분)
  const readMinutes = (src) => Math.max(1, Math.round(String(src || "").replace(/\s+/g, "").length / 500));

  // 칼럼 분류 (값은 저장용, 이름은 화면용)
  const CATS = {
    spine: "목 · 허리", joint: "어깨 · 무릎 · 관절", sports: "스포츠 손상 · 재활", accident: "교통사고 · 산재",
    herbal: "한약 · 공진단", women: "여성 · 난임 · 산후", kids: "성장 · 소아", diet: "다이어트", life: "생활 건강", story: "한의원 이야기", etc: "기타",
  };

  window.BM_MD = { render, esc, readMinutes, CATS };
})();
