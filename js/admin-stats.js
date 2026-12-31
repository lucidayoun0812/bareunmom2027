/* 관리자 · 방문 통계 (운영 모드 전용) */
(() => {
  "use strict";
  const S = window.BMStore;
  if (!S || !S.live || !S.stats) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("ko-KR");

  const PAGES = {
    "/": "첫 화면", "/about.html": "한의원 소개", "/treatments.html": "진료과목", "/method.html": "치료 과정",
    "/insurance.html": "보험 진료", "/doctor.html": "원장 소개", "/space.html": "공간", "/reviews.html": "치료 후기",
    "/columns.html": "의학 칼럼 목록", "/visit.html": "오시는 길", "/notice.html": "공지사항", "/reserve.html": "온라인 예약",
    "/privacy.html": "개인정보처리방침", "/survey.html": "진료 전 설문",
  };
  function pageName(p) {
    let lang = "";
    let q = p;
    const m = p.match(/^\/(en|ja)(\/.*|$)/);
    if (m) { lang = m[1] === "en" ? " (영어)" : " (일본어)"; q = m[2] || "/"; }
    if (PAGES[q]) return PAGES[q] + lang;
    const col = q.match(/^\/column\/(.+)$/) || q.match(/^\/column\.html\?slug=(.+)$/);
    if (col) return "칼럼 · " + decodeURIComponent(col[1]) + lang;
    return p;
  }
  const SRC = {
    direct: "직접 입력 · 즐겨찾기 · 앱", naver: "네이버 검색", google: "구글", daum: "다음", bing: "빙", yahoo: "야후",
    duckduckgo: "DuckDuckGo", "naver-blog": "네이버 블로그", instagram: "인스타그램", facebook: "페이스북", kakao: "카카오",
    youtube: "유튜브", threads: "스레드", chatgpt: "ChatGPT", perplexity: "Perplexity", gemini: "Gemini", copilot: "Copilot",
    claude: "Claude", deepseek: "DeepSeek", wrtn: "뤼튼", clova: "클로바X", liner: "라이너",
  };
  const GRP = { search: "검색", ai: "AI", blog: "블로그", social: "SNS", direct: "직접", other: "기타 사이트" };
  const BOTGRP = { ai_user: "AI 실시간 읽기", ai_search: "AI 검색 수집", ai_train: "AI 학습 수집", search: "검색엔진" };
  const LANG = { ko: "한국어", en: "영어", ja: "일본어" };

  let days = 30;

  function table(rows, cols, empty = "아직 기록이 없습니다.") {
    if (!rows || !rows.length) return `<p class="st-empty">${empty}</p>`;
    const max = Math.max(...rows.map((r) => Number(r.n) || 0), 1);
    return `<table class="st-table"><tbody>${rows.map((r) => `<tr>
      <th scope="row">${cols.label(r)}${cols.sub ? `<span class="st-sub">${cols.sub(r)}</span>` : ""}</th>
      <td class="st-bar"><span style="width:${Math.max(2, Math.round((r.n / max) * 100))}%"></span></td>
      <td class="st-n">${num(r.n)}</td></tr>`).join("")}</tbody></table>`;
  }

  function chart(daily) {
    const el = $("#st-chart");
    if (!daily.length) { el.innerHTML = '<p class="st-empty">아직 기록이 없습니다.</p>'; return; }
    const max = Math.max(...daily.map((d) => d.visits), 1);
    const W = 720, H = 180, pad = 24, n = daily.length;
    const step = (W - pad) / n, bw = Math.max(2, step - 2);
    const y = (v) => H - 20 - (v / max) * (H - 40);
    const bars = daily.map((d, i) => {
      const x = pad + i * step, top = y(d.visits), h = H - 20 - top;
      const tip = `${d.day} · 방문 ${num(d.visits)} · 조회 ${num(d.views)} · AI 링크 ${num(d.ai_refs)} · AI 읽기 ${num(d.ai_reads)}`;
      const r = Math.min(4, bw / 2);
      const path = h > 0
        ? `M${x},${H - 20} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - 20} Z`
        : "";
      return `<g class="st-col"><rect x="${x - 1}" y="0" width="${step}" height="${H - 20}" fill="transparent"><title>${esc(tip)}</title></rect>${path ? `<path d="${path}"><title>${esc(tip)}</title></path>` : ""}</g>`;
    }).join("");
    const first = daily[0].day.slice(5).replace("-", "/"), last = daily[n - 1].day.slice(5).replace("-", "/");
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="하루 방문 수 막대 그래프, 최고 ${max}회">
      <line x1="${pad}" x2="${W}" y1="${y(max)}" y2="${y(max)}" class="st-grid-line"/>
      <text x="0" y="${y(max) + 4}" class="st-axis">${num(max)}</text>
      <line x1="${pad}" x2="${W}" y1="${H - 20}" y2="${H - 20}" class="st-base"/>
      <text x="0" y="${H - 16}" class="st-axis">0</text>
      ${bars}
      <text x="${pad}" y="${H - 4}" class="st-axis">${first}</text>
      <text x="${W}" y="${H - 4}" class="st-axis" text-anchor="end">${last}</text>
    </svg>`;
  }

  function cards(d) {
    const c = (label, v, today, hint) => `<div class="stat"><p class="stat__label">${label}</p><p class="stat__num">${num(v)}</p><p class="st-today">오늘 ${num(today)}${hint ? ` · ${hint}` : ""}</p></div>`;
    $("#st-cards").innerHTML =
      c("방문", d.total.visits, d.today.visits) +
      c("페이지 조회", d.total.views, d.today.views) +
      c("AI 답변 링크로 방문", d.total.ai_refs, d.today.ai_refs) +
      c("AI가 읽어 간 횟수", d.total.ai_reads, d.today.ai_reads, `AI 수집 ${num(d.total.ai_crawls)}`);
  }

  const SURVEY = { body: "체질 설문", diet: "다이어트 설문", pain: "통증 설문", car: "교통사고 설문", rhin: "비염 설문" };
  async function loadSurvey() {
    const box = $("#st-sv-cards");
    const want = days;
    const res = await S.surveys.stats(want);
    if (want !== days) return;
    if (!res.ok) { box.innerHTML = '<p class="st-empty">설문 통계를 불러오지 못했습니다.</p>'; $("#st-sv-kinds").innerHTML = ""; $("#st-sv-flags").innerHTML = ""; return; }
    const d = res.data;
    const c = (label, v, sub) => `<div class="stat"><p class="stat__label">${label}</p><p class="stat__num">${num(v)}</p><p class="st-today">${sub}</p></div>`;
    box.innerHTML = c("접수", d.total, `최근 ${want}일`) + c("오늘 접수", d.today, "오늘 0시부터")
      + c("차트 입력 대기", d.todo, "전체 기간") + c("‘확인 필요’가 있는 설문", d.flagged, `최근 ${want}일`);
    $("#st-sv-kinds").innerHTML = table(d.kinds, { label: (r) => esc(SURVEY[r.survey] || r.survey) }, "아직 접수된 설문이 없습니다.");
    $("#st-sv-flags").innerHTML = table(d.flags, { label: (r) => esc(r.flag) }, "아직 표시가 없습니다.");
  }

  async function load() {
    loadSurvey();
    const res = await S.stats.get(days);
    if (!res.ok) { $("#st-cards").innerHTML = '<p class="st-empty">통계를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>'; return; }
    const d = res.data;
    cards(d);
    chart(d.daily || []);
    $("#st-pages").innerHTML = table(d.pages, { label: (r) => esc(pageName(r.path)) });
    $("#st-sources").innerHTML = table(d.sources, { label: (r) => esc(SRC[r.src] || r.src || "-"), sub: (r) => esc(GRP[r.grp] || r.grp || "") });
    $("#st-airefs").innerHTML = table(d.ai_refs, { label: (r) => esc(SRC[r.src] || r.src) }, "아직 AI 답변 링크로 들어온 방문이 없습니다.");
    $("#st-aipages").innerHTML = table(d.ai_read_pages, { label: (r) => esc(pageName(r.path)) }, "아직 AI가 실시간으로 읽어 간 페이지가 없습니다.");
    $("#st-bots").innerHTML = table(d.bots, { label: (r) => esc(r.bot), sub: (r) => esc(BOTGRP[r.grp] || r.grp) });
    $("#st-langs").innerHTML = table(d.langs, { label: (r) => esc(LANG[r.lang] || r.lang) });
  }

  $$("#st-range [data-days]").forEach((b) => b.addEventListener("click", () => {
    days = Number(b.dataset.days);
    $$("#st-range [data-days]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    load();
  }));
  $("#st-reload").addEventListener("click", load);
  document.addEventListener("bm-admin-tab", (e) => { if (e.detail === "stats") load(); });

  // 관리자 화면이 열리면 탭 보이기 (관리자 계정일 때만 통계가 열립니다)
  const adm = $("#adm");
  const tabBtn = $("#tab-btn-stats");
  const start = () => { if (!adm.hidden) tabBtn.hidden = false; };
  new MutationObserver(start).observe(adm, { attributes: true, attributeFilter: ["hidden"] });
  start();
})();
