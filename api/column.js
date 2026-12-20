/* =========================================================
   칼럼 글 한 편을 '완성된 페이지'로 내보냅니다 (검색 엔진 · 공유 미리보기용).
   /column/<slug>, /en/column/<slug>, /ja/column/<slug>  →  vercel.json 이 이 함수로 보냅니다.
   화면 틀은 배포된 column.html 을 그대로 쓰고, 글 내용만 채워 넣습니다.
   ========================================================= */
const { rest, LANG_DIR, siteOf, columnPath, xml } = require("./_lib");
globalThis.window = globalThis.window || {};
require("../js/md.js");
const MD = globalThis.window.BM_MD;

const SITE_NAME = { ko: "청주 바른몸한의원", en: "Bareunmom Korean Medicine Clinic, Cheongju", ja: "清州 バルンモム韓医院" };
const AUTHOR = { ko: "송규진 원장", en: "Dr. Song Gyujin", ja: "ソン・ギュジン院長" };
const READ = { ko: (n) => `${n}분 읽기`, en: (n) => `${n} min read`, ja: (n) => `${n}分で読めます` };
const CAT = {
  en: { spine: "Neck · Back", joint: "Shoulder · Knee · Joints", sports: "Sports Injury · Rehab", accident: "Car Accident · Workplace Injury", herbal: "Herbal Medicine · Gongjindan", women: "Women · Fertility · Postpartum", kids: "Growth · Children", diet: "Weight care", life: "Everyday Health", story: "Clinic Stories", etc: "Other" },
  ja: { spine: "首・腰", joint: "肩・膝・関節", sports: "スポーツ外傷・リハビリ", accident: "交通事故・労災", herbal: "韓方薬・コンジンダン", women: "女性・不妊・産後", kids: "成長・小児", diet: "ダイエット", life: "生活と健康", story: "韓医院だより", etc: "その他" },
};
// 칼럼 분류 → 관련 진료 안내 (칼럼과 진료과목을 서로 이어 검색엔진이 사이트를 깊게 읽도록)
const REL = {
  spine: [["disc", { ko: "목 · 허리 디스크 · 협착증 비수술 치료", en: "Non-surgical care for disc herniation and stenosis", ja: "椎間板ヘルニア・狭窄症の非手術治療" }],
          ["chuna", { ko: "추나요법 (건강보험 적용)", en: "Chuna manual therapy (covered by health insurance)", ja: "推拿(チュナ)療法(健康保険適用)" }]],
  joint: [["ultrasound", { ko: "초음파 진단 · 가이드 약침", en: "Ultrasound diagnosis and guided pharmacopuncture", ja: "超音波診断・ガイド下薬鍼" }]],
  sports: [["ultrasound", { ko: "초음파 진단 · 가이드 약침", en: "Ultrasound diagnosis and guided pharmacopuncture", ja: "超音波診断・ガイド下薬鍼" }]],
  accident: [["traffic", { ko: "교통사고 · 자동차보험 치료", en: "Traffic accident care (auto insurance)", ja: "交通事故・自動車保険の治療" }],
             ["industrial", { ko: "산재보험 치료", en: "Workers' compensation care", ja: "労災保険の治療" }]],
  herbal: [["herbal-insurance", { ko: "첩약 건강보험", en: "Herbal medicine covered by health insurance", ja: "煎じ薬の健康保険" }],
           ["gongjindan", { ko: "원장이 직접 조제하는 공진단", en: "Gongjindan made by the director", ja: "院長が自ら調剤する供辰丹" }]],
  women: [["fertility", { ko: "난임 · 산후보약", en: "Fertility and postpartum care", ja: "不妊・産後の補薬" }]],
  kids: [["growth", { ko: "성장 클리닉", en: "Growth clinic", ja: "成長クリニック" }]],
  diet: [["diet", { ko: "한방 다이어트", en: "Korean medicine diet program", ja: "韓方ダイエット" }]],
};
const REL_HEAD = { ko: "이 글과 관련된 진료", en: "Related treatment", ja: "この記事に関連する診療" };
const relBox = (lang, cat) => {
  const list = REL[cat];
  if (!list) return "";
  return `<aside class="ar-rel-tx"><p class="ar-rel-tx__h">${REL_HEAD[lang]}</p><ul>${list.map(([id, t]) =>
    `<li><a href="treatments.html#${id}">${xml(t[lang])} →</a></li>`).join("")}</ul></aside>`;
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ymd = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
const fmtDate = (lang, iso) => {
  const [y, m, d] = ymd(iso).split("-").map(Number);
  return lang === "en" ? `${MON[m - 1]} ${d}, ${y}` : `${y}. ${String(m).padStart(2, "0")}. ${String(d).padStart(2, "0")}`;
};
// id="…" 인 요소의 안쪽 내용을 바꾸기 (빈 요소만 대상으로 씀)
const fillId = (html, id, inner) => html.replace(new RegExp(`(<([a-z0-9]+)\\b[^>]*\\bid="${id}"[^>]*>)([\\s\\S]*?)(</\\2>)`), (m, open, tag, _old, close) => open + inner + close);
const setAttrById = (html, id, attr, val) => html.replace(new RegExp(`(<[a-z0-9]+\\b[^>]*\\bid="${id}")`), `$1 ${attr}="${xml(val)}"`);

module.exports = async (req, res) => {
  const lang = ["en", "ja"].includes(req.query.lang) ? req.query.lang : "ko";
  const slug = String(req.query.slug || "");
  const site = siteOf(req);
  const dir = LANG_DIR[lang];

  try {
    const tplRes = await fetch(`${site}/${dir}column.html`);
    let html = await tplRes.text();
    html = html.replace("<head>", `<head>\n  <base href="/${dir}" />`);

    const rows = /^[a-z0-9-]{1,80}$/.test(slug)
      ? await rest(`columns?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`)
      : [];
    const c = rows[0];
    if (!c) {
      html = html.replace(/<title>[^<]*<\/title>/, `<title>Not found | ${SITE_NAME[lang]}</title>`)
        .replace("<head>", '<head>\n  <meta name="robots" content="noindex" />');
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=60");
      return res.status(404).send(html);
    }

    const url = `${site}${columnPath(lang, c.slug)}`;
    const desc = c.summary || c.body.replace(/[#>*\-\[\]()!]/g, "").replace(/\s+/g, " ").slice(0, 150);
    const catName = lang === "ko" ? (MD.CATS[c.category] || MD.CATS.etc) : (CAT[lang][c.category] || CAT[lang].etc);
    const { html: body, toc } = MD.render(c.body);
    const image = c.cover || `${site}/images/og-v2-${lang}.jpg`;

    // <head>: 제목 · 설명 · 주소 · 공유 미리보기 · 구조화 데이터
    const ld = {
      "@context": "https://schema.org", "@type": "Article", headline: c.title, description: desc, image: [image],
      datePublished: c.published_at, dateModified: c.updated_at, inLanguage: "ko", mainEntityOfPage: url,
      author: { "@type": "Person", name: "송규진", jobTitle: "한의사 · 바른몸한의원 대표원장", url: `${site}/doctor.html` },
      publisher: { "@type": "MedicalClinic", name: "청주 바른몸한의원", url: `${site}/` },
      keywords: (c.tags || []).join(", "),
    };
    const head = [
      `<link rel="canonical" href="${xml(url)}" />`,
      ...["ko", "en", "ja"].map((l) => `<link rel="alternate" hreflang="${l}" href="${xml(site + columnPath(l, c.slug))}" />`),
      `<meta property="og:url" content="${xml(url)}" />`,
      `<meta property="og:title" content="${xml(c.title)}" />`,
      `<meta property="og:description" content="${xml(desc)}" />`,
      `<meta property="og:image" content="${xml(image)}" />`,
      `<meta property="article:published_time" content="${xml(c.published_at)}" />`,
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
    ].join("\n  ");
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${xml(c.title)} | ${SITE_NAME[lang]}</title>`)
      .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${xml(desc)}" />\n  ${head}`);

    // 언어 전환 링크 → 같은 글의 다른 언어 주소
    html = html.replace(/(<nav class="lang"[\s\S]*?<\/nav>)/, (nav) => nav
      .replace(/<a href="[^"]*column\.html" lang="(ko|en|ja)"/g, (m, l) => `<a href="${columnPath(l, c.slug)}" lang="${l}"`));

    // 본문
    html = html.replace('<body class="page-sub">', '<body class="page-sub" data-ssr="1">')
      .replace('<article class="ar" id="ar" hidden>', '<article class="ar" id="ar">');
    html = html.replace('id="ar-cat" href="columns.html"', `id="ar-cat" href="columns.html?c=${xml(c.category)}"`);
    html = fillId(html, "ar-cat", xml(catName));
    html = fillId(html, "ar-title", xml(c.title));
    html = fillId(html, "ar-sum", xml(c.summary || ""));
    html = fillId(html, "ar-date", xml(fmtDate(lang, c.published_at)));
    html = setAttrById(html, "ar-date", "datetime", ymd(c.published_at));
    html = fillId(html, "ar-read", xml(READ[lang](MD.readMinutes(c.body))));
    html = fillId(html, "ar-cover", c.cover ? `<img src="${xml(c.cover)}" alt="" />` : "");
    html = fillId(html, "ar-body", body + relBox(lang, c.category));
    html = fillId(html, "ar-tags", (c.tags || []).map((t) => `<li>#${xml(t)}</li>`).join(""));
    if (toc.length >= 3) {
      html = html.replace('class="ar__layout" id="ar-layout"', 'class="ar__layout has-toc" id="ar-layout"');
      html = html.replace(/(<nav class="ar__toc" id="ar-toc"[^>]*><p>Contents<\/p><ol[^>]*>)(<\/ol>)/,
        `$1${toc.map((t) => `<li><a href="${xml(columnPath(lang, c.slug))}#${t.id}">${xml(t.text)}</a></li>`).join("")}$2`);
    }
    // 빈 표지 자리 정리 · 요약이 없으면 숨김
    if (!c.cover) html = html.replace(/\s*<figure class="ar__cover" id="ar-cover"[^>]*><\/figure>/, "");
    if (!c.summary) html = setAttrById(html, "ar-sum", "hidden", "");

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    // 5분 동안 캐시, 그 뒤에도 새로 만드는 동안은 예전 것을 보여 줌
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
    return res.status(200).send(html);
  } catch (e) {
    // 문제가 생기면 예전 방식(브라우저에서 불러오기)으로 넘김
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(302, { Location: `/${dir}column.html?p=${encodeURIComponent(slug)}` });
    return res.end();
  }
};
