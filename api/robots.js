/* robots.txt — 관리자 화면과 서버 함수는 검색에서 빼고, 사이트맵 위치를 알려 줍니다. */
const { siteOf } = require("./_lib");

module.exports = (req, res) => {
  const site = siteOf(req);
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=86400");
  res.status(200).send(`User-agent: *
Allow: /
Disallow: /admin.html
Disallow: /api/

Sitemap: ${site}/sitemap.xml

#DaumWebMasterTool:6b73429498019bb2c86f5b00cc37092b634765f409e965203254df7d7a47bc0b:ubzIveTGtsxhBV8rQHuYmA==
`);
};
