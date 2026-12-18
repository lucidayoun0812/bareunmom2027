// 공지사항 목록: 분류 필터 · 펼쳐보기 · 링크(#공지id)로 바로 열기
(() => {
  "use strict";
  const T = window.BM_T || ((s, v) => { if (v) for (const k in v) s = s.split("{" + k + "}").join(v[k]); return s; });
  const list = document.getElementById("nt-list");
  const empty = document.getElementById("nt-empty");
  const tabs = [...document.querySelectorAll("#nt-filter [data-cat]")];
  const data = [...(window.NOTICES || [])].sort((a, b) =>
    (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.date.localeCompare(a.date));

  const today = new Date();
  const isNew = (d) => (today - new Date(d + "T00:00:00+09:00")) / 864e5 < 7;
  const fmt = (d) => d.replace(/-/g, ". ");

  function bodyHTML(n) {
    const wrap = document.createElement("div");
    let ul = null;
    n.body.forEach((line) => {
      if (line.startsWith("- ")) {
        if (!ul) { ul = document.createElement("ul"); wrap.appendChild(ul); }
        const li = document.createElement("li");
        li.textContent = line.slice(2);
        ul.appendChild(li);
      } else {
        ul = null;
        const p = document.createElement("p");
        p.textContent = line;
        wrap.appendChild(p);
      }
    });
    if (n.link) {
      const a = document.createElement("a");
      a.className = "btn btn--sm";
      a.href = n.link.href;
      a.textContent = n.link.label;
      wrap.appendChild(a);
    }
    return wrap;
  }

  function render(cat) {
    list.innerHTML = "";
    const items = data.filter((n) => cat === "all" || n.category === cat);
    empty.hidden = items.length > 0;
    items.forEach((n, i) => {
      const li = document.createElement("li");
      li.className = "nt__item" + (n.pinned ? " is-pinned" : "");
      li.id = n.id;
      li.style.setProperty("--d", `${i * 0.06}s`);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nt__row";
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", `${n.id}-body`);
      btn.innerHTML = `
        <span class="nt__meta">
          ${n.pinned ? '<span class="nt__pin">' + T("고정") + '</span>' : ""}
          <span class="nt__cat nt__cat--${n.category}"></span>
        </span>
        <span class="nt__title"></span>
        <time class="nt__date" datetime="${n.date}">${fmt(n.date)}</time>
        <span class="nt__icon" aria-hidden="true"></span>`;
      btn.querySelector(".nt__cat").textContent = T(n.category);
      const title = btn.querySelector(".nt__title");
      title.textContent = n.title;
      if (isNew(n.date)) {
        const b = document.createElement("span");
        b.className = "nt__new";
        b.textContent = "N";
        b.setAttribute("aria-label", T("새 글"));
        title.appendChild(b);
      }

      const body = document.createElement("div");
      body.className = "nt__body";
      body.id = `${n.id}-body`;
      body.appendChild(bodyHTML(n));

      btn.addEventListener("click", () => toggle(li));
      li.append(btn, body);
      list.appendChild(li);
      requestAnimationFrame(() => li.classList.add("is-in"));
    });
  }

  function toggle(li, force) {
    const open = force ?? !li.classList.contains("is-open");
    li.classList.toggle("is-open", open);
    li.querySelector(".nt__row").setAttribute("aria-expanded", String(open));
    if (open) history.replaceState(null, "", `#${li.id}`);
  }

  tabs.forEach((t) => t.addEventListener("click", () => {
    tabs.forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    render(t.dataset.cat);
  }));

  render("all");

  // notice.html#공지id 로 들어오면 해당 공지를 펼침
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && target.classList.contains("nt__item")) {
    toggle(target, true);
    setTimeout(() => target.scrollIntoView({ block: "center" }), 100);
  }
})();
