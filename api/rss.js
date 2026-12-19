/* RSS (/rss.xml) — 최근 칼럼 30편. 네이버 서치어드바이저에 제출하면 새 칼럼을 빨리 가져갑니다. */
const { rest, siteOf, columnPath, xml } = require("./_lib");
globalThis.window = globalThis.window || {};
require("../js/md.js");
const MD = globalThis.window.BM_MD;

module.exports = async (req, res) => {
  const site = siteOf(req);
  let cols = [];
  try { cols = await rest("columns?select=slug,title,summary,body,category,cover,published_at&order=published_at.desc&limit=30"); } catch (e) {}
  const items = cols.map((c) => {
    const url = site + columnPath("ko", c.slug);
    const desc = c.summary || c.body.replace(/[#>*\-\[\]()!]/g, "").replace(/\s+/g, " ").slice(0, 200);
    return `<item><title>${xml(c.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid>`
      + `<pubDate>${new Date(c.published_at).toUTCString()}</pubDate><category>${xml(MD.CATS[c.category] || MD.CATS.etc)}</category>`
      + `<dc:creator>송규진 원장</dc:creator><description>${xml(desc)}</description>`
      + (c.cover ? `<enclosure url="${xml(c.cover)}" type="image/jpeg" length="0"/>` : "") + `</item>`;
  });
  res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>바른몸한의원 원장 의학 칼럼</title>
<link>${xml(site)}/columns.html</link>
<atom:link href="${xml(site)}/rss.xml" rel="self" type="application/rss+xml"/>
<description>청주 바른몸한의원 송규진 원장이 직접 쓰는 의학 칼럼</description>
<language>ko</language>
${items.join("\n")}
</channel>
</rss>
`);
};
