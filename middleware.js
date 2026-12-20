/* =========================================================
   방문 통계 기록 (Vercel Routing Middleware)
   - 페이지 요청마다 한 줄을 Supabase site_hits에 남깁니다. 페이지 응답은 기다리게 하지 않습니다.
   - 사람 방문: 브라우저가 페이지를 직접 열 때만 (미리 불러오기 · 이름 없는 로봇 제외)
   - 로봇: AI 서비스와 주요 검색엔진 로봇만 이름으로 구분해 기록
   - 개인정보(IP · 쿠키 · 브라우저 정보)는 저장하지 않습니다.
   ========================================================= */
export const config = {
  matcher: ["/((?!api/|images/|css/|js/|.*\\.(?:png|jpe?g|webp|gif|svg|ico|css|js|xml|txt|json|woff2?|map|mp4|pdf)$).*)"],
};

const SITE_HOST = "cjbareun.kr";
const SB_URL = "https://gvxqgttxrqxdiivluazl.supabase.co";
const SB_KEY = "sb_publishable_iUkbvV9Eu-zAmDfQAPxjIg_tkNW27pU"; // 공개용 키 (js/config.js와 같음)

// [이름, 무리] — ai_user: 사용자 질문에 답하려고 실시간으로 읽음 / ai_search: AI 검색용 수집 / ai_train: 학습용 수집
const BOTS = [
  ["ChatGPT-User", "ai_user"], ["Perplexity-User", "ai_user"], ["Claude-User", "ai_user"], ["MistralAI-User", "ai_user"],
  ["DuckAssistBot", "ai_user"], ["Gemini-Deep-Research", "ai_user"],
  ["OAI-SearchBot", "ai_search"], ["PerplexityBot", "ai_search"], ["Claude-SearchBot", "ai_search"],
  ["GPTBot", "ai_train"], ["ClaudeBot", "ai_train"], ["anthropic-ai", "ai_train"], ["CCBot", "ai_train"], ["Bytespider", "ai_train"],
  ["Meta-ExternalAgent", "ai_train"], ["Amazonbot", "ai_train"], ["Google-CloudVertexBot", "ai_train"], ["cohere-ai", "ai_train"],
  ["Googlebot", "search"], ["Yeti", "search"], ["Daumoa", "search"], ["bingbot", "search"], ["Applebot", "search"],
  ["DuckDuckBot", "search"], ["YandexBot", "search"], ["Baiduspider", "search"],
];
const BOTLIKE = /bot|crawl|spider|slurp|curl|wget|python|httpclient|headless|fetch|scrapy|java\/|go-http|axios|node/i;

// 들어온 곳: [주소에 들어 있는 글자, 이름, 무리]
const REFS = [
  ["chatgpt.com", "chatgpt", "ai"], ["chat.openai.com", "chatgpt", "ai"], ["perplexity.ai", "perplexity", "ai"],
  ["gemini.google.com", "gemini", "ai"], ["copilot.microsoft.com", "copilot", "ai"], ["claude.ai", "claude", "ai"],
  ["chat.deepseek.com", "deepseek", "ai"], ["wrtn.ai", "wrtn", "ai"], ["clova-x.naver.com", "clova", "ai"], ["liner.com", "liner", "ai"],
  ["blog.naver.com", "naver-blog", "blog"], ["m.blog.naver.com", "naver-blog", "blog"],
  ["search.naver.com", "naver", "search"], ["naver.com", "naver", "search"],
  ["google.", "google", "search"], ["daum.net", "daum", "search"], ["bing.com", "bing", "search"],
  ["yahoo.", "yahoo", "search"], ["duckduckgo.com", "duckduckgo", "search"],
  ["instagram.com", "instagram", "social"], ["facebook.com", "facebook", "social"], ["kakao", "kakao", "social"],
  ["youtube.com", "youtube", "social"], ["threads.net", "threads", "social"],
];
const UTM_AI = { "chatgpt.com": "chatgpt", "chatgpt": "chatgpt", "perplexity": "perplexity", "perplexity.ai": "perplexity",
  "copilot": "copilot", "gemini": "gemini", "claude": "claude", "claude.ai": "claude" };

function pagePath(url) {
  let p = url.pathname.replace(/\/index\.html$/, "/");
  if (/\/column\.html$/.test(p) && url.searchParams.get("slug")) p += "?slug=" + url.searchParams.get("slug").slice(0, 80);
  return p.slice(0, 200);
}

function source(url, referer) {
  const utm = (url.searchParams.get("utm_source") || "").toLowerCase();
  if (UTM_AI[utm]) return { entry: true, src: UTM_AI[utm], group: "ai" };
  if (!referer) return { entry: true, src: "direct", group: "direct" };
  let host = "";
  try { host = new URL(referer).hostname.toLowerCase(); } catch { return { entry: true, src: "direct", group: "direct" }; }
  if (host === SITE_HOST || host.endsWith("." + SITE_HOST)) return { entry: false, src: null, group: "internal" };
  for (const [k, name, group] of REFS) if (host.includes(k)) return { entry: true, src: name, group };
  return { entry: true, src: host.replace(/^www\./, "").slice(0, 40), group: "other" };
}

export default function middleware(request, context) {
  try {
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    const key = process.env.HIT_KEY;
    if (!key || url.hostname !== SITE_HOST) return;
    const path = pagePath(url);
    if (path === "/admin.html") return;
    const h = request.headers;
    const ua = h.get("user-agent") || "";
    const lang = path.startsWith("/en/") || path === "/en" ? "en" : path.startsWith("/ja/") || path === "/ja" ? "ja" : "ko";

    let row = null;
    const bot = BOTS.find(([name]) => ua.toLowerCase().includes(name.toLowerCase()));
    if (bot) {
      row = { p_kind: "bot", p_entry: false, p_src: null, p_src_group: null, p_bot: bot[0], p_bot_group: bot[1] };
    } else if (!BOTLIKE.test(ua) && h.get("sec-fetch-dest") === "document"
      && !/prefetch|prerender/i.test((h.get("sec-purpose") || "") + (h.get("purpose") || ""))) {
      const s = source(url, h.get("referer"));
      row = { p_kind: "view", p_entry: s.entry, p_src: s.src, p_src_group: s.group, p_bot: null, p_bot_group: null };
    }
    if (!row) return;

    const send = fetch(`${SB_URL}/rest/v1/rpc/log_hit`, {
      method: "POST",
      headers: { apikey: SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: key, p_path: path, p_lang: lang, ...row }),
    }).catch(() => {});
    if (context && typeof context.waitUntil === "function") context.waitUntil(send);
  } catch { /* 기록 실패는 페이지에 영향을 주지 않습니다 */ }
}
