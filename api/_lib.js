/* 서버 함수 공용: Supabase 읽기 (공개 키 · 발행된 글만 보임) */
const SUPABASE_URL = "https://gvxqgttxrqxdiivluazl.supabase.co";
const SUPABASE_KEY = "sb_publishable_iUkbvV9Eu-zAmDfQAPxjIg_tkNW27pU"; // 공개용 키 (js/config.js 와 같음)

async function rest(pathAndQuery) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, { headers: { apikey: SUPABASE_KEY, Accept: "application/json" } });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return r.json();
}

const LANG_DIR = { ko: "", en: "en/", ja: "ja/" };
const siteOf = (req) => `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
const columnPath = (lang, slug) => `/${LANG_DIR[lang] || ""}column/${encodeURIComponent(slug)}`;
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

module.exports = { rest, LANG_DIR, siteOf, columnPath, xml };
