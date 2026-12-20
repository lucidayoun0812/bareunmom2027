/* =========================================================
   검색 · 공유용 태그를 모든 페이지 <head> 에 넣습니다.
   사용법:  node tools/seo-head.js https://새도메인
   (도메인을 바꾸면 주소만 바꿔 다시 실행하세요. 여러 번 실행해도 안전합니다.)
   - canonical · 언어별 대체 주소(hreflang) · 공유 미리보기(og) · 한의원 정보(JSON-LD)
   - 칼럼 글 보기(column.html)는 서버 함수(api/column.js)가 글마다 따로 채웁니다.
   ========================================================= */
const fs = require("fs"), path = require("path");
const SITE = (process.argv[2] || "https://cjbareun.kr").replace(/\/$/, "");
const root = path.join(__dirname, "..");
const LANGS = { ko: "", en: "en/", ja: "ja/" };
const LOCALE = { ko: "ko_KR", en: "en_US", ja: "ja_JP" };
const SITE_NAME = { ko: "청주 바른몸한의원", en: "Bareunmom Korean Medicine Clinic", ja: "清州 バルンモム韓医院" };
// 검색 엔진 소유 확인 태그 (한국어 홈 index.html 에만 들어감). 지우면 확인이 풀립니다.
const VERIFY = [
  '<meta name="google-site-verification" content="I2Pk9yymnFpv_5G3LKudBHoIjOopLyNaegRsbU-UE4w" />',
  '<meta name="naver-site-verification" content="0750d5067fc59d91217027cd83fd0e957f78ec06" />',
];
const START = "<!-- seo:start -->", END = "<!-- seo:end -->";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const url = (lang, file) => `${SITE}/${LANGS[lang]}${file === "index.html" ? "" : file}`;

const CLINIC = (lang) => ({
  "@context": "https://schema.org",
  "@type": ["MedicalClinic", "LocalBusiness"],
  "@id": `${SITE}/#clinic`,
  name: SITE_NAME[lang],
  alternateName: ["바른몸한의원", "Bareunmom Korean Medicine Clinic"],
  url: url(lang, "index.html"),
  image: `${SITE}/images/og-v2-${lang}.jpg`,
  telephone: "+82-43-238-3328",
  medicalSpecialty: "Korean Medicine",
  address: { "@type": "PostalAddress", streetAddress: "풍산로 18, 4층 (터미널타워)", addressLocality: "청주시 흥덕구", addressRegion: "충청북도", addressCountry: "KR" },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "09:00", closes: "18:30" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "09:00", closes: "13:00" },
  ],
  founder: { "@type": "Person", name: "송규진", jobTitle: "대표원장 · 한의사" },
});

let n = 0;
for (const [lang, dir] of Object.entries(LANGS)) {
  for (const file of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".html"))) {
    const p = path.join(root, dir, file);
    let s = fs.readFileSync(p, "utf8");
    // 이전에 넣은 블록과 흩어진 og 태그 정리
    s = s.replace(new RegExp(`\\s*${START}[\\s\\S]*?${END}`), "")
         .replace(/\s*<meta property="og:[^>]*\/>/g, "").replace(/\s*<meta name="twitter:[^>]*\/>/g, "")
         .replace(/\s*<meta name="robots"[^>]*\/>/g, "");
    let block;
    if (file === "admin.html") {
      block = `<meta name="robots" content="noindex, nofollow" />`;
    } else if (file === "column.html") {
      block = `<meta property="og:type" content="article" />\n  <meta property="og:site_name" content="${SITE_NAME[lang]}" />\n  <meta property="og:locale" content="${LOCALE[lang]}" />\n  <meta name="twitter:card" content="summary_large_image" />`;
    } else {
      const title = (s.match(/<title>([^<]*)<\/title>/) || [])[1] || SITE_NAME[lang];
      const desc = (s.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
      const alts = Object.keys(LANGS).filter((l) => fs.existsSync(path.join(root, LANGS[l], file)));
      block = [
        `<link rel="canonical" href="${url(lang, file)}" />`,
        ...alts.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l, file)}" />`),
        `<link rel="alternate" hreflang="x-default" href="${url("ko", file)}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${SITE_NAME[lang]}" />`,
        `<meta property="og:locale" content="${LOCALE[lang]}" />`,
        `<meta property="og:url" content="${url(lang, file)}" />`,
        `<meta property="og:title" content="${title}" />`,
        `<meta property="og:description" content="${desc}" />`,
        `<meta property="og:image" content="${SITE}/images/og-v2-${lang}.jpg" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
      ].join("\n  ");
      if (file === "index.html" || file === "visit.html") block += `\n  <script type="application/ld+json">${JSON.stringify(CLINIC(lang))}</script>`;
      if (lang === "ko" && file === "index.html") block += VERIFY.map((t) => `\n  ${t}`).join("");
      if (lang === "ko" && file === "index.html") block += `\n  <link rel="alternate" type="application/rss+xml" title="바른몸한의원 원장 칼럼" href="${SITE}/rss.xml" />`;
    }
    // <meta name="description"> 다음 (없으면 <title> 다음)에 넣기
    const anchor = /(<meta name="description"[^>]*\/>)/.test(s) ? /(<meta name="description"[^>]*\/>)/ : /(<\/title>)/;
    s = s.replace(anchor, `$1\n  ${START}\n  ${block}\n  ${END}`);
    fs.writeFileSync(p, s); n++;
  }
}
console.log(`${n} pages updated for ${SITE}`);
