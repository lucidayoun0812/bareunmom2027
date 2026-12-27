/* =========================================================
   진료 규칙 + 예약 · 휴진일 저장소
   - 예약 페이지(reserve.js)와 관리자 페이지(admin.js)가 함께 씁니다.
   - js/config.js 에 Supabase 주소 · 공개 키가 있으면 Supabase DB에 저장 (운영 모드)
     없으면 이 브라우저 localStorage에 저장 (시안 모드)
   - 진료 규칙은 supabase/schema.sql 의 is_valid_slot 과 같게 유지하세요.
   ========================================================= */
window.BMStore = (() => {
  "use strict";

  /* ---------- 진료 규칙 ---------- */
  const SLOT_MIN = 30;                       // 30분 단위
  // 요일별 [시작, 접수마감] (분). 마지막 예약 슬롯 = 접수마감 − 30분
  const HOURS = {
    0: null,                                 // 일요일 정기휴무
    1: [540, 1080], 2: [540, 1080], 3: [540, 1080], 4: [540, 1080], 5: [540, 1080],
    6: [540, 750],                           // 토 09:00 ~ 접수마감 12:30
  };
  const LUNCH = [750, 840];                  // 평일 12:30 ~ 14:00
  const CLOSED_MD = ["12-25", "01-01"];      // 매년 휴무

  const pad = (n) => String(n).padStart(2, "0");
  const toHM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const dow = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

  function slotsFor(key) {
    const h = HOURS[dow(key)];
    if (!h) return [];
    const out = [];
    for (let t = h[0]; t + SLOT_MIN <= h[1]; t += SLOT_MIN) {
      if (dow(key) !== 6 && t >= LUNCH[0] && t < LUNCH[1]) continue;
      out.push(t);
    }
    return out;
  }

  const ACTIVE = ["requested", "confirmed", "changed"]; // 시간을 차지하는 상태

  /* ---------- 연결 방식 ---------- */
  const cfg = window.BM_CONFIG || {};
  const live = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase && window.supabase.createClient);
  const sb = live ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, storageKey: "bm-admin-auth" },
  }) : null;

  // DB 행 → 화면용 (시간은 "HH:MM" 문자열, 빈 값은 undefined)
  const fromRow = (r) => ({ ...r, time: String(r.time).slice(0, 5), concern: r.concern || undefined, wish: r.wish || undefined });
  const isDup = (error) => error && (error.code === "23505" || /duplicate|unique/i.test(error.message || ""));

  /* ---------- 시안 모드: localStorage ---------- */
  const K_RES = "bm-demo-reservations";
  const K_CLOSED = "bm-demo-closed";
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const localAll = () => read(K_RES).map((r) => ({ status: "requested", source: "web", ...r, id: r.id || uid() }));

  /* ---------- 운영 모드: 불러온 값을 담아 두는 곳 ---------- */
  let resCache = [];
  let closedCache = [];

  const reservations = {
    all: () => (live ? resCache : localAll()),
    save: (list) => { if (!live) write(K_RES, list); },

    // 관리자: 전체 예약 불러오기
    async load() {
      if (!live) return { ok: true };
      const { data, error } = await sb.from("reservations").select("*").order("date").order("time");
      if (error) return { ok: false, error: "failed", detail: error.message };
      resCache = data.map(fromRow);
      return { ok: true };
    },

    // 해당 날짜에 이미 찬 시간 (불러온 목록 기준, exceptId: 시간 변경 시 자기 자신 제외)
    takenTimes(date, exceptId) {
      return this.all().filter((r) => r.date === date && ACTIVE.includes(r.status) && r.id !== exceptId).map((r) => r.time);
    },

    // 환자 예약 페이지: 그날 찬 시간 (개인정보 없이 시간만)
    async fetchTaken(date) {
      if (!live) return { ok: true, blocked: this.takenTimes(date) };
      const { data, error } = await sb.rpc("taken_slots", { p_date: date });
      if (error) return { ok: false, blocked: [] };
      return { ok: true, blocked: (data || []).map((t) => String(t).slice(0, 5)) };
    },

    // 환자 예약 페이지: 예약 요청 보내기 (서버가 규칙을 다시 검사)
    async submit(d) {
      if (!live) return this.add({ ...d, consent_at: new Date().toISOString() });
      const { data, error } = await sb.rpc("create_reservation", {
        p_date: d.date, p_time: d.time, p_name: d.name, p_phone: d.phone,
        p_visit: d.visit || "first", p_concern: d.concern || null, p_wish: d.wish || null, p_consent: true,
      });
      if (error) return { ok: false, error: "failed" };
      return data || { ok: false, error: "failed" };
    },

    // 관리자: 전화 예약 추가 (시안 모드에서는 웹 예약 저장도 이걸로)
    async add(data) {
      if (live) {
        const row = { date: data.date, time: data.time, name: data.name, phone: data.phone, visit: data.visit || "first",
          concern: data.concern || null, wish: data.wish || null, status: data.status || "requested", source: data.source || "phone" };
        const { error } = await sb.from("reservations").insert(row);
        if (error) return { ok: false, error: isDup(error) ? "slotTaken" : "failed" };
        await this.load();
        return { ok: true };
      }
      const list = localAll();
      if (list.some((r) => r.date === data.date && r.time === data.time && ACTIVE.includes(r.status))) return { ok: false, error: "slotTaken" };
      list.push({ status: "requested", source: "web", ...data, id: uid(), created_at: new Date().toISOString() });
      try { write(K_RES, list); } catch (e) { return { ok: false, error: "failed" }; }
      return { ok: true };
    },

    async update(id, patch) {
      if (live) {
        const { error } = await sb.from("reservations").update(patch).eq("id", id);
        if (error) return { ok: false, error: isDup(error) ? "slotTaken" : "failed" };
        await this.load();
        return { ok: true };
      }
      const list = localAll();
      const r = list.find((x) => x.id === id);
      if (!r) return { ok: false };
      const next = { ...r, ...patch };
      if (ACTIVE.includes(next.status) &&
          list.some((x) => x.id !== id && x.date === next.date && x.time === next.time && ACTIVE.includes(x.status))) {
        return { ok: false, error: "slotTaken" };
      }
      Object.assign(r, patch, { updated_at: new Date().toISOString() });
      write(K_RES, list);
      return { ok: true };
    },

    async remove(id) {
      if (live) {
        const { error } = await sb.from("reservations").delete().eq("id", id);
        if (error) return { ok: false, error: "failed" };
        await this.load();
        return { ok: true };
      }
      write(K_RES, localAll().filter((r) => r.id !== id));
      return { ok: true };
    },
  };

  const closed = {
    all: () => (live ? [...closedCache] : read(K_CLOSED)).sort((a, b) => a.date.localeCompare(b.date)),
    async load() {
      if (!live) return { ok: true };
      const { data, error } = await sb.from("closed_days").select("date, reason").order("date");
      if (error) return { ok: false, error: "failed" };
      closedCache = data;
      return { ok: true };
    },
    async add(date, reason) {
      if (live) {
        const { error } = await sb.from("closed_days").upsert({ date, reason: reason || "휴진" });
        if (error) return { ok: false, error: "failed" };
        return this.load();
      }
      const list = closed.all().filter((c) => c.date !== date);
      list.push({ date, reason: reason || "휴진" });
      write(K_CLOSED, list);
      return { ok: true };
    },
    async remove(date) {
      if (live) {
        const { error } = await sb.from("closed_days").delete().eq("date", date);
        if (error) return { ok: false, error: "failed" };
        return this.load();
      }
      write(K_CLOSED, closed.all().filter((c) => c.date !== date));
      return { ok: true };
    },
    has: (date) => closed.all().some((c) => c.date === date),
  };

  const isClosed = (key) => !HOURS[dow(key)] || CLOSED_MD.includes(key.slice(5)) || closed.has(key);

  /* ---------- 관리자 로그인 (운영 모드) ---------- */
  const auth = {
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: /invalid/i.test(error.message) ? "wrong" : "failed" };
      return this.check();
    },
    // 로그인 상태이고 관리자로 등록된 계정인지
    async check() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return { ok: false, error: "none" };
      const { data: admin, error } = await sb.rpc("is_admin");
      if (error) return { ok: false, error: "failed" };
      if (!admin) { await sb.auth.signOut(); return { ok: false, error: "notAdmin" }; }
      return { ok: true, email: data.session.user.email };
    },
    async signOut() { await sb.auth.signOut(); resCache = []; },
  };

  /* ---------- 치료 후기 (운영 모드 전용, supabase/reviews.sql) ---------- */
  const BUCKET = "review-photos";
  const newId = () => (crypto.randomUUID ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
  const reviews = {
    // 승인된 후기 (최신순)
    async list(limit = 60, before = null) {
      if (!live) return { ok: false, error: "offline", items: [] };
      const { data, error } = await sb.rpc("public_reviews", { p_limit: limit, p_before: before });
      if (error) return { ok: false, error: "failed", items: [] };
      return { ok: true, items: data || [] };
    },
    async summary() {
      if (!live) return { ok: false };
      const { data, error } = await sb.rpc("review_summary");
      if (error) return { ok: false };
      return { ok: true, ...data };
    },
    // 사진 주소 (비공개 저장소 → 하루짜리 서명 주소)
    async photoUrls(paths) {
      const out = {};
      if (!live || !paths.length) return out;
      const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, 60 * 60 * 24);
      (data || []).forEach((d) => { if (d.signedUrl) out[d.path] = d.signedUrl; });
      return out;
    },
    // 환자: 사진 1장 올리기 (Blob, jpg)
    async upload(blob) {
      const path = `u/${newId()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) return { ok: false };
      return { ok: true, path };
    },
    // 환자: 후기 보내기 (한의원 승인 후 공개)
    async submit(d) {
      if (!live) return { ok: false, error: "offline" };
      const { data, error } = await sb.rpc("submit_review", {
        p_name: d.name, p_rating: d.rating, p_body: d.body, p_keywords: d.keywords || [],
        p_concern: d.concern || null, p_photos: d.photos || [], p_lang: d.lang || "ko", p_consent: true,
      });
      if (error) return { ok: false, error: "failed" };
      return data || { ok: false, error: "failed" };
    },
    // 관리자
    async adminList() {
      const { data, error } = await sb.from("reviews").select("*").order("created_at", { ascending: false });
      if (error) return { ok: false, items: [] };
      return { ok: true, items: data };
    },
    async setStatus(id, status) {
      const patch = { status, approved_at: status === "approved" ? new Date().toISOString() : null };
      const { error } = await sb.from("reviews").update(patch).eq("id", id);
      return { ok: !error };
    },
    async remove(r) {
      if (r.photos && r.photos.length) await sb.storage.from(BUCKET).remove(r.photos);
      const { error } = await sb.from("reviews").delete().eq("id", r.id);
      return { ok: !error };
    },
  };

  /* ---------- 원장 의학 칼럼 (운영 모드 전용, supabase/columns.sql) ---------- */
  const COL_BUCKET = "column-images";
  const LIST_FIELDS = "id, slug, title, summary, category, cover, tags, published_at";
  const columns = {
    // 발행된 글 목록 (최신순)
    async list({ limit = 12, before = null, category = null } = {}) {
      if (!live) return { ok: false, items: [] };
      // 관리자로 로그인해 있어도 홈페이지 목록에는 '지금 공개된 글'만
      let q = sb.from("columns").select(LIST_FIELDS).eq("status", "published").lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false }).limit(limit);
      if (before) q = q.lt("published_at", before);
      if (category) q = q.eq("category", category);
      const { data, error } = await q;
      return error ? { ok: false, items: [] } : { ok: true, items: data || [] };
    },
    async get(slug) {
      if (!live) return { ok: false };
      const { data, error } = await sb.from("columns").select("*").eq("slug", slug).maybeSingle();
      if (error) return { ok: false };
      return data ? { ok: true, item: data } : { ok: false, error: "notFound" };
    },
    // 관리자
    async adminList() {
      const { data, error } = await sb.from("columns").select("*").order("updated_at", { ascending: false });
      return error ? { ok: false, items: [] } : { ok: true, items: data };
    },
    async save(c) {
      const row = { slug: c.slug, title: c.title, summary: c.summary, body: c.body, category: c.category,
        cover: c.cover || null, tags: c.tags || [], status: c.status, published_at: c.published_at || null };
      const q = c.id ? sb.from("columns").update(row).eq("id", c.id) : sb.from("columns").insert(row);
      const { data, error } = await q.select().single();
      if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? "slugTaken" : "failed", detail: error.message };
      return { ok: true, item: data };
    },
    // 글과 함께, 이 글에만 쓰인 사진도 지웁니다
    async remove(c) {
      const { error } = await sb.from("columns").delete().eq("id", c.id);
      if (error) return { ok: false };
      const marker = `/object/public/${COL_BUCKET}/`;
      const paths = new Set();
      [c.cover || "", ...String(c.body || "").match(/\]\(([^)\s]+)\)/g) || []].forEach((u) => {
        const i = u.indexOf(marker); if (i >= 0) paths.add(u.slice(i + marker.length).replace(/\)$/, ""));
      });
      if (paths.size) {
        const { data: rest } = await sb.from("columns").select("cover, body");
        const used = JSON.stringify(rest || []);
        const orphans = [...paths].filter((p) => !used.includes(p));
        if (orphans.length) await sb.storage.from(COL_BUCKET).remove(orphans);
      }
      return { ok: true };
    },
    async upload(blob) {
      const path = `img/${newId()}.jpg`;
      const { error } = await sb.storage.from(COL_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) return { ok: false };
      return { ok: true, url: sb.storage.from(COL_BUCKET).getPublicUrl(path).data.publicUrl };
    },
  };

  // 방문 통계 (관리자 전용)
  const stats = {
    async get(days) {
      if (!live) return { ok: false };
      const { data, error } = await sb.rpc("site_stats", { p_days: days });
      if (error) return { ok: false };
      return { ok: true, data };
    },
  };

  // 진료 전 설문 (관리자 전용, supabase/surveys.sql)
  const surveys = {
    async list() {
      if (!live) return { ok: false, items: [] };
      const { data, error } = await sb.from("surveys").select("id, survey, name, phone, summary, flags, done, created_at")
        .order("created_at", { ascending: false }).limit(1000);
      return error ? { ok: false, items: [] } : { ok: true, items: data || [] };
    },
    async setDone(id, done) {
      const { error } = await sb.from("surveys").update({ done }).eq("id", id);
      return { ok: !error };
    },
    async remove(id) {
      const { error } = await sb.from("surveys").delete().eq("id", id);
      return { ok: !error };
    },
    async stats(days) {
      if (!live) return { ok: false };
      const { data, error } = await sb.rpc("survey_stats", { p_days: days });
      return error ? { ok: false } : { ok: true, data };
    },
  };

  return { live, SLOT_MIN, HOURS, LUNCH, CLOSED_MD, ACTIVE, pad, toHM, dow, slotsFor, isClosed, reservations, closed, auth, reviews, columns, stats, surveys };
})();
