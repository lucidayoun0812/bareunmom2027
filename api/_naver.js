/* 네이버 블로그 글(HTML) → 칼럼 임시저장용 글 (마크다운)
   - 블로그 편집기 3종(스마트에디터 ONE·2·옛 편집기)을 모두 처리합니다.
   - 사진은 /api/img 를 거쳐 네이버에서 불러옵니다. */
const BLOG_ID = "bareunclinic";
// 칼럼으로 가져오지 않는 블로그 분류 (개인 글)
const SKIP_CATS = ["읽은 책", "하루 일상", "좋은 생각"];

const ent = (s) => s
  .replace(/&nbsp;/g, " ").replace(/&#x3D;/gi, "=").replace(/&#x27;/gi, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&")
  .replace(/[​‌‍﻿]/g, "");
const strip = (s) => ent(s.replace(/<[^>]+>/g, ""));
const imgBase = (u) => ent(u).split("?")[0];

function inlineText(html) {
  let s = html.replace(/<span[^>]*class="[^"]*se-weight-bold[^"]*"[^>]*>([\s\S]*?)<\/span>/g, "\u0001$1\u0002")
    .replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, "\u0001$2\u0002")
    .replace(/<span[^>]*font-weight:\s*bold[^>]*>([\s\S]*?)<\/span>/gi, "\u0001$1\u0002");
  s = strip(s).replace(/\*/g, "＊").replace(/\s+/g, " ");
  s = s.replace(/\u0001(\s*)\u0002/g, "$1").replace(/\u0001(\s*)([^\u0001\u0002]*?)(\s*)\u0002/g, (m, a, t, b) => t ? `${a}**${t}**${b}` : a + b);
  return s.replace(/[\u0001\u0002]/g, "").replace(/\*\*\*\*/g, "").replace(/\*\*(\s+)\*\*/g, "$1").trim();
}
const allBold = (line) => /^\*\*[^*]+\*\*$/.test(line);

function convertSE3(html, out) {
  const start = html.indexOf('class="se-main-container"');
  const end = html.indexOf("<!-- SE_DOC_END", start);
  const parts = html.slice(start, end > 0 ? end : undefined).split(/<div class="se-component se-/).slice(1);
  for (const p of parts) {
    const type = (p.match(/^([a-zA-Z]+)/) || [])[1];
    if (!type || type === "documentTitle") continue;
    if (type === "text" || type === "wrappingParagraph" || type === "sectionTitle" || type === "quotation") {
      const paras = [...p.matchAll(/<p class="se-text-paragraph[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ raw: m[1], t: inlineText(m[1]) }));
      if (type === "sectionTitle") { const t = paras.map((x) => x.t.replace(/\*\*/g, "")).join(" ").trim(); if (t) out.push("", `## ${t}`, ""); continue; }
      if (type === "quotation") { const ls = paras.map((x) => x.t).filter(Boolean); if (ls.length) out.push("", ...ls.map((l) => `> ${l}`), ""); continue; }
      for (const x of paras) {
        if (!x.t) { out.push(""); continue; }
        const big = /se-fs-fs(1[9]|[2-9]\d)/.test(x.raw);
        const plain = x.t.replace(/\*\*/g, "");
        if ((allBold(x.t) || big) && plain.length <= 40 && !/[.。]$/.test(plain)) out.push("", `## ${plain}`, "");
        else out.push(x.t);
      }
      continue;
    }
    if (type === "image" || type === "imageGroup" || type === "imageStrip") {
      const imgs = [...p.matchAll(/<img[^>]*?(?:data-lazy-src="([^"]+)"|src="(https:\/\/postfiles[^"]+)")/g)].map((m) => imgBase(m[1] || m[2]));
      const cap = inlineText((p.match(/<div class="se-module se-module-text se-caption"[\s\S]*?>([\s\S]*?)<\/div>/) || [])[1] || "").replace(/\*\*/g, "");
      [...new Set(imgs)].forEach((u, i, a) => out.push("", `![${i === a.length - 1 ? cap.replace(/[\[\]]/g, "") : ""}](naver:${u})`, ""));
      continue;
    }
    if (type === "horizontalLine") { out.push("", "---", ""); continue; }
    if (type === "oglink") {
      const href = ent((p.match(/href="([^"]+)"/) || [])[1] || "");
      const title = strip((p.match(/<strong class="se-oglink-title">([\s\S]*?)<\/strong>/) || [])[1] || href);
      if (href) out.push("", `[${title.replace(/[\[\]]/g, "")}](${href})`, "");
      continue;
    }
    if (type === "table") {
      out.meta.table++;
      for (const row of p.split(/<tr\b/).slice(1)) {
        const cells = [...row.matchAll(/<td[\s\S]*?<\/td>/g)].map((c) => inlineText(c[0]).replace(/\*\*/g, ""));
        if (cells.some(Boolean)) out.push(`- ${cells.join(" · ")}`);
      }
      out.push("");
      continue;
    }
    if (type === "placesMap") { out.meta.map++; continue; }
    out.meta.other.push(type === "material" ? "자료 첨부" : type);
  }
}

function convertSE2(html, out) {
  for (const p of html.split(/<div class="se_component se_/).slice(1)) {
    const type = (p.match(/^([a-zA-Z]+)/) || [])[1];
    if (!type || type === "documentTitle") continue;
    if (type === "paragraph" || type === "quotation") {
      const inner = [...p.matchAll(/<p class="se_textarea"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]).join("<br>");
      const lines = inner.split(/<br\s*\/?>/i).map(inlineText);
      if (type === "quotation") out.push("", ...lines.filter(Boolean).map((l) => `> ${l}`), "");
      else out.push(...lines);
      out.push("");
      continue;
    }
    if (type === "image") {
      const u = (p.match(/"src" : "(https:\/\/postfiles[^"]+)"/) || p.match(/src="(https:\/\/postfiles[^"]+)"/) || [])[1];
      if (u) out.push("", `![](naver:${imgBase(u)})`, "");
      continue;
    }
    if (type === "horizontalLine") { out.push("", "---", ""); continue; }
    out.meta.other.push(type);
  }
}

function convertOld(html, out) {
  const i = html.indexOf('<div id="postViewArea">');
  let s = html.slice(i, html.indexOf('<div id="post_footer_contents"', i));
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  s = s.replace(/<img[^>]*?(?:data-lazy-src="([^"]+)"|src="(https?:\/\/postfiles[^"]+)")[^>]*>/gi, (m, a, b) => `\n\u0003![](naver:${imgBase(a || b)})\n`);
  s = s.replace(/<img[^>]*>/gi, "").replace(/<\/?(p|div|br|tr|li|h\d|table|blockquote)\b[^>]*>/gi, "\n");
  for (const raw of s.split("\n")) {
    if (raw.startsWith("\u0003")) out.push("", raw.slice(1), "");
    else out.push(inlineText(raw));
  }
}

function cleanTitle(t) {
  let s = ent(t).replace(/\s+/g, " ").trim();
  s = s.replace(/^\[\s*[^\]]*한의원\s*\]\s*/, "");
  s = s.replace(/\s*[\[(（]\s*[^\])）]*(한의원|청주|가경동)[^\])）]*[\])）]\s*/g, " ");
  s = s.replace(/\s*\|\s*[^|]*(한의원|청주|가경동)[^|]*$/, "");
  s = s.replace(/[,.]?\s*(관절\s*)?청주[^,.?!]*?한의원\s*$/, "");
  s = s.replace(/[,.]?\s*청주 바른몸\s*한의원\s*$/, "").replace(/[,.]?\s*바른몸\s*한의원\s*$/, "");
  s = s.replace(/\s+/g, " ").replace(/[,|·\-–]\s*$/, "").trim();
  return s || ent(t).replace(/바른몸\s*한의원/g, "").replace(/\s+/g, " ").trim();
}

function category(title, blogCat, text) {
  if (/한의원 이야기/.test(blogCat) || /학회|강사 자격/.test(title)) {
    if (/공진단|한약|탕전|약재|생맥산|맥문동|감기약|상비/.test(title)) return "herbal";
    return "story";
  }
  if (/교통사고|산재/.test(title + " " + text.slice(0, 600))) return "accident";
  if (/스쿼트|운동선수|스포츠|재활/.test(title)) return "sports";
  if (/생리|자궁|난소|골반저|갱년기|임신|산후|난임/.test(title)) return "women";
  if (/아이|아기|소아|어린이|성장|야제/.test(title) || blogCat === "성장") return "kids";
  if (/다이어트|비만|체중/.test(title)) return "diet";
  if (/손목|발목|무릎|팔꿈치|엘보|족저|회전근개|건초|종아리|쥐 나|쥐가/i.test(title) && !/허리|척추|디스크/.test(title)) return "joint";
  if (/(^|[^손발])목|허리|척추|요통|추간판|디스크|추나|경추|요추|측만|교정|담 결|담이 결|골극/i.test(title) || blogCat === "영상·척추") return "spine";
  if (/어깨|관절|사타구니|서혜|골반|고관절|손가락|발가락/i.test(title) || /상지|하지/.test(blogCat)) return "joint";
  if (/바른 한약|처방/.test(blogCat) || /한약|공진단|탕|산$|환|약침/.test(title)) return "herbal";
  return "life";
}

const AD = [
  [/완치/g, "완치"], [/특효/g, "특효"], [/100\s?%/g, "100%"], [/보장/g, "보장"], [/부작용[이은도]?\s?(전혀\s?)?없/g, "부작용 없음"],
  [/최고/g, "최고"], [/유일/g, "유일"], [/(\d[\d,]*\s?원|만\s?원)(?![가-힣])/g, "가격"], [/할인|이벤트/g, "할인·이벤트"],
  [/치료\s?후기|체험/g, "치료 경험담"], [/전문\s?(한의원|병원|클리닉)/g, "'전문' 표현"],
];

/** 블로그 RSS → 최근 글 목록 */
async function listPosts() {
  const r = await fetch(`https://rss.blog.naver.com/${BLOG_ID}.xml`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`rss ${r.status}`);
  const xml = await r.text();
  const cd = (s, tag) => ((s.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`)) || [])[1] || "").trim();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const it = m[1];
    const logNo = (cd(it, "guid").match(/(\d{9,})/) || [])[1];
    return { logNo, title: ent(cd(it, "title")), category: ent(cd(it, "category")), date: new Date(cd(it, "pubDate")).toISOString() };
  }).filter((x) => x.logNo && !SKIP_CATS.includes(x.category));
}

/** 블로그 글 하나 → 칼럼 임시저장용 글 */
async function convertPost(logNo, meta, site) {
  const r = await fetch(`https://blog.naver.com/PostView.naver?blogId=${BLOG_ID}&logNo=${logNo}&redirect=Dlog&widgetTypeCall=true&directAccess=false`,
    { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`post ${r.status}`);
  const html = await r.text();
  const lines = []; lines.meta = { table: 0, map: 0, other: [] };
  if (html.includes('class="se-main-container"')) convertSE3(html, lines);
  else if (html.includes('class="se_component')) convertSE2(html, lines);
  else convertOld(html, lines);

  const imgUrl = (u) => `${site}/api/img?u=${encodeURIComponent(u)}`;
  let body = lines.map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const imgs = [...new Set([...body.matchAll(/\(naver:([^)]+)\)/g)].map((m) => m[1]))];
  body = body.replace(/\(naver:([^)]+)\)/g, (m, u) => `(${imgUrl(u)})`);
  const title = cleanTitle(meta.title || (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "제목 없음");
  const textOnly = body.replace(/!\[[^\]]*\]\([^)]+\)/g, "").replace(/[#>*\-]/g, " ");

  const sentences = body.split("\n").filter((l) => l && !/^(!\[|#|>|-|\d+\.|\[)/.test(l)).map((l) => l.replace(/\*\*/g, ""));
  let summary = "";
  for (const s of sentences) { if (/송원장입니다|안녕하세요/.test(s) && !summary) continue; if ((summary + " " + s).length > 160) break; summary = (summary + " " + s).trim(); }
  if (!summary && sentences[0]) summary = sentences[0].slice(0, 157) + "…";

  const notes = [];
  if (imgs.length) notes.push(`사진 ${imgs.length}장을 한 장씩 확인해 주세요. 환자 얼굴·진료기록·검사 영상·후기지, 교과서·논문·다른 회사 그림, 가격표가 있으면 그 줄을 지워 주세요.`);
  const gk = (body.match(/가경동/g) || []).length;
  if (gk) notes.push(`옛 위치 '가경동' 표현 ${gk}곳 — 지금 위치(터미널타워 4층)에 맞게 고쳐 주세요.`);
  if (/후기/.test(title)) notes.unshift("⚠ 환자 치료 경험담(후기) 글입니다. 의료법상 치료 경험담을 의료기관 홈페이지에 싣는 것은 금지될 수 있습니다.");
  const hits = []; for (const [re, name] of AD) { const n = (body.match(re) || []).length; if (n) hits.push(`${name} ${n}곳`); }
  if (hits.length) notes.push(`의료광고 확인이 필요한 표현: ${hits.join(", ")}`);
  if (lines.meta.table) notes.push(`표 ${lines.meta.table}개를 목록으로 바꿨습니다.`);
  if (lines.meta.map) notes.push(`지도 ${lines.meta.map}개는 옮기지 않았습니다.`);
  if (lines.meta.other.length) notes.push(`옮기지 못한 요소: ${[...new Set(lines.meta.other)].join(", ")}`);
  const memo = [
    "> **[편집 메모 · 발행 전에 이 상자를 지워 주세요]**",
    `> 네이버 블로그에서 자동으로 가져온 글입니다 · 블로그 분류 '${meta.category || "-"}' · https://blog.naver.com/${BLOG_ID}/${logNo}`,
    ...notes.map((n) => `> - ${n}`),
  ].join("\n");

  return {
    slug: `blog-${logNo}`, title: title.slice(0, 120), summary: summary.slice(0, 300),
    category: category(title, meta.category || "", textOnly), cover: imgs[0] ? imgUrl(imgs[0]) : null,
    body: `${memo}\n\n${body}`.slice(0, 40000),
  };
}

module.exports = { listPosts, convertPost };
