/* 네이버 블로그 → 칼럼 자동 가져오기용 변환기
   - GET /api/blog-sync            → 블로그 최근 글 목록 (개인 글 분류는 뺌)
   - GET /api/blog-sync?logNo=123  → 그 글을 칼럼 형식으로 바꾼 결과
   공개된 블로그 글을 바꿔 주기만 하고, DB에 쓰지는 않습니다.
   실제 저장은 Supabase 안의 예약 작업(sync_naver_blog)이 15분마다 이 주소를 불러서 임시저장으로 넣습니다. */
const { listPosts, convertPost } = require("./_naver");
const { siteOf } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    const logNo = String(req.query.logNo || "");
    if (!logNo) return res.status(200).end(JSON.stringify({ items: await listPosts() }));
    if (!/^\d{9,15}$/.test(logNo)) return res.status(400).end(JSON.stringify({ error: "logNo" }));
    const meta = (await listPosts().catch(() => [])).find((x) => x.logNo === logNo) || {};
    res.status(200).end(JSON.stringify(await convertPost(logNo, meta, siteOf(req))));
  } catch (e) {
    res.status(502).end(JSON.stringify({ error: String(e.message || e) }));
  }
};
