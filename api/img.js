/* 네이버 블로그 사진 중계: /api/img?u=https://postfiles.pstatic.net/...
   네이버는 다른 사이트에서 사진을 바로 걸면 막기 때문에, 서버가 받아서 전해 줍니다.
   네이버 사진 주소만 받고, 한 번 받은 사진은 오래 캐시합니다. */
const ALLOW = /^https:\/\/(postfiles|blogfiles|mblogthumb-phinf)\.pstatic\.net\//;

module.exports = async (req, res) => {
  const u = String(req.query.u || "");
  if (!ALLOW.test(u) || u.length > 600) return res.status(400).end("bad url");
  try {
    const src = u.split("?")[0] + (u.startsWith("https://postfiles.") ? "?type=w966" : "");
    const r = await fetch(src, { headers: { "User-Agent": "Mozilla/5.0" } });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\//.test(type)) return res.status(404).end("not found");
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    res.status(200).end(buf);
  } catch (e) {
    res.status(502).end("error");
  }
};
