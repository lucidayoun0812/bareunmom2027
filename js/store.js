/* =========================================================
   진료 규칙 + 예약 · 휴진일 임시 저장소 (시안용)
   - 예약 페이지(reserve.js)와 관리자 페이지(admin.js)가 함께 씁니다.
   - 지금은 브라우저 localStorage에 저장하므로 "이 브라우저 안에서만" 보입니다.
   - 실제 운영 시 PRD Part 3처럼 서버(DB) 호출로 이 파일만 바꾸면 됩니다.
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

  /* ---------- 저장소 ---------- */
  const K_RES = "bm-demo-reservations";
  const K_CLOSED = "bm-demo-closed";
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const ACTIVE = ["requested", "confirmed", "changed"]; // 시간을 차지하는 상태

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const reservations = {
    all: () => read(K_RES).map((r) => ({ status: "requested", source: "web", ...r, id: r.id || uid() })),
    save: (list) => write(K_RES, list),
    // 해당 날짜에 이미 찬 시간 (exceptId: 시간 변경 시 자기 자신은 제외)
    takenTimes(date, exceptId) {
      return this.all().filter((r) => r.date === date && ACTIVE.includes(r.status) && r.id !== exceptId).map((r) => r.time);
    },
    add(data) {
      const list = this.all();
      if (list.some((r) => r.date === data.date && r.time === data.time && ACTIVE.includes(r.status))) return { ok: false, error: "slotTaken" };
      list.push({ status: "requested", source: "web", ...data, id: uid(), created_at: new Date().toISOString() });
      try { this.save(list); } catch (e) { return { ok: false, error: "failed" }; }
      return { ok: true };
    },
    update(id, patch) {
      const list = this.all();
      const r = list.find((x) => x.id === id);
      if (!r) return { ok: false };
      const next = { ...r, ...patch };
      if ((patch.date || patch.time) && ACTIVE.includes(next.status) &&
          list.some((x) => x.id !== id && x.date === next.date && x.time === next.time && ACTIVE.includes(x.status))) {
        return { ok: false, error: "slotTaken" };
      }
      Object.assign(r, patch, { updated_at: new Date().toISOString() });
      this.save(list);
      return { ok: true };
    },
    remove(id) { this.save(this.all().filter((r) => r.id !== id)); },
  };

  const closed = {
    all: () => read(K_CLOSED).sort((a, b) => a.date.localeCompare(b.date)),
    add(date, reason) {
      const list = closed.all().filter((c) => c.date !== date);
      list.push({ date, reason: reason || "휴진" });
      write(K_CLOSED, list);
    },
    remove(date) { write(K_CLOSED, closed.all().filter((c) => c.date !== date)); },
    has: (date) => closed.all().some((c) => c.date === date),
  };

  const isClosed = (key) => !HOURS[dow(key)] || CLOSED_MD.includes(key.slice(5)) || closed.has(key);

  return { SLOT_MIN, HOURS, LUNCH, CLOSED_MD, ACTIVE, pad, toHM, dow, slotsFor, isClosed, reservations, closed };
})();
