/* 사이트맵 (/sitemap.xml) — 고정 페이지 3개 언어 + 발행된 칼럼 전부. 칼럼을 발행하면 자동으로 들어갑니다. */
const { rest, LANG_DIR, siteOf, columnPath, xml } = require("./_lib");

const PAGES = [
  ["index.html", "1.0", "weekly"], ["about.html", "0.8", "monthly"], ["treatments.html", "0.9", "monthly"],
  ["method.html", "0.7", "monthly"], ["insurance.html", "0.8", "monthly"], ["doctor.html", "0.8", "monthly"],
  ["space.html", "0.6", "monthly"], ["reviews.html", "0.7", "weekly"], ["columns.html", "0.9", "weekly"],
  ["visit.html", "0.9", "monthly"], ["notice.html", "0.6", "weekly"], ["reserve.html", "0.8", "monthly"],
  ["privacy.html", "0.2", "yearly"],
];
const LANGS = ["ko", "en", "ja"];

module.exports = async (req, res) => {
  const site = siteOf(req);
  const pageUrl = (l, f) => `${site}/${LANG_DIR[l]}${f === "index.html" ? "" : f}`;
  const alts = (fn) => LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${xml(fn(l))}"/>`).join("")
    + `<xhtml:link rel="alternate" hreflang="x-default" href="${xml(fn("ko"))}"/>`;
  const out = [];
  // 한국어로만 있는 페이지
  out.push(`<url><loc>${xml(`${site}/survey.html`)}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  for (const [f, pri, freq] of PAGES) for (const l of LANGS) {
    out.push(`<url><loc>${xml(pageUrl(l, f))}</loc>${alts((x) => pageUrl(x, f))}<changefreq>${freq}</changefreq><priority>${l === "ko" ? pri : (pri * 0.7).toFixed(1)}</priority></url>`);
  }
  let cols = [];
  try { cols = await rest("columns?select=slug,updated_at&order=published_at.desc&limit=1000"); } catch (e) {}
  for (const c of cols) for (const l of LANGS) {
    out.push(`<url><loc>${xml(site + columnPath(l, c.slug))}</loc>${alts((x) => site + columnPath(x, c.slug))}<lastmod>${new Date(c.updated_at).toISOString()}</lastmod><priority>${l === "ko" ? "0.8" : "0.4"}</priority></url>`);
  }
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${out.join("\n")}\n</urlset>\n`);
};
