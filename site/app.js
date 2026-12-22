/* PyWire front end: renders site/data/articles.json as a desktop of windows. No framework, no build step. */
(() => {
  const PAGE_SIZE = 20;
  const LW_PAGE = 5;
  const SECTION_ORDER = ["agents", "ai", "python", "mcp", "web", "data", "security", "community"];
  const AGGREGATORS = new Set(["Planet Python", "PyCoder's Weekly"]);
  const $ = (s) => document.querySelector(s);
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const topic = params.get("topic");
  const view = params.get("view");
  const page = Math.max(1, parseInt(params.get("page") || "1", 10));
  let query = params.get("q") || "";
  let DATA = null, TOPICS = {};

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
  const ext = (a) => `href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener"`;

  function ago(iso) {
    const d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function link(p) {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) if (v !== "" && v != null) u.set(k, v);
    const s = u.toString();
    return s ? `?${s}` : "./";
  }
  function diverse(list, n, perSource = 2) {
    const seen = {}, out = [];
    for (const a of list) {
      if ((seen[a.source] = (seen[a.source] || 0) + 1) <= perSource) out.push(a);
      if (out.length >= n) break;
    }
    return out;
  }

  // ---------- themes & mode
  function setTheme(t) {
    root.dataset.skin = t;
    try { localStorage.setItem("pywire-skin", t); } catch (e) {}
    document.querySelectorAll("[data-set-theme]").forEach((b) =>
      b.setAttribute("aria-current", String(b.dataset.setTheme === t)));
  }
  document.querySelectorAll("[data-set-theme]").forEach((b) =>
    b.addEventListener("click", () => { setTheme(b.dataset.setTheme); $(".themes").open = false; }));
  setTheme(root.dataset.skin);

  const modeBtn = $("#mode");
  function setMode(m, remember) {
    root.dataset.mode = m;
    const label = m === "dark" ? "Switch to light mode" : "Switch to dark mode";
    modeBtn.setAttribute("aria-label", label);
    modeBtn.title = label;
    if (remember) try { localStorage.setItem("pywire-mode", m); } catch (e) {}
    if (DATA) redrawArt();
  }
  setMode(root.dataset.mode, false);
  modeBtn.addEventListener("click", () => setMode(root.dataset.mode === "dark" ? "light" : "dark", true));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem("pywire-mode"); } catch (err) {}
    if (!saved) setMode(e.matches ? "dark" : "light", false);
  });

  $("#today").textContent = new Date().toLocaleDateString("en-US",
    { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  // ---------- small renderers
  const tag = (t) => `<a class="tag" style="--tc:var(--t-${esc(t)})" href="${link({ topic: t })}">${esc(TOPICS[t] || t)}</a>`;
  function hl(s) {
    const safe = esc(s);
    if (!query) return safe;
    const q = esc(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return safe.replace(new RegExp(`(${q})`, "ig"), "<mark>$1</mark>");
  }
  const meta = (a) => `<div class="meta"><b>${esc(a.source)}</b><span class="sep">·</span><time datetime="${esc(a.published)}">${ago(a.published)}</time>${
    a.related?.length ? `<span class="sep">·</span><a href="${esc(safeUrl(a.related[0].url))}" target="_blank" rel="noopener" title="${esc(a.related.map((r) => r.source).join(", "))}">+${a.related.length} related</a>` : ""}</div>`;
  const bar = (label, color, right = "", icon = '<span class="ico"></span>') =>
    `<div class="win-bar" style="--bar:var(--p-${color})">${icon}<span>${label}</span><span class="grow"></span>${right}<span class="stripes"></span></div>`;

  // ---------- generative art for the top story (seeded, so a story always gets the same picture)
  function rng(seed) {
    let t = seed >>> 0;
    return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function art(seed, t) {
    const r = rng(seed * 9973 + 17), W = 320, H = 380;
    const dark = root.dataset.mode === "dark" || root.dataset.skin === "terminal";
    const line = dark ? "rgba(238,232,224,.62)" : "rgba(30,34,40,.55)";
    const dot = dark ? "rgba(255,255,255,.13)" : "rgba(0,0,0,.14)";
    const fills = { python: "#ffd43b", web: "#3ddc97", data: "#9b7bff", ai: "#ff8a3d", agents: "#ff4fa3", mcp: "#2bd1e6", security: "#ff5a4f", community: "#ffd43b" };
    const sun = fills[t] || "#ffd43b";
    const cx = 150 + r() * 70, cy = 110 + r() * 50, rad = 70 + r() * 25;
    let paths = "";
    const N = 46, f = 0.012 + r() * 0.01, f2 = 0.006 + r() * 0.006, amp = 55 + r() * 35, base = 175 + r() * 50, ph = r() * 6;
    for (let i = 0; i < N; i++) {
      let d = "";
      for (let x = -20; x <= W + 20; x += 8) {
        const y = base + amp * Math.sin(f * x + ph + i * 0.045) + (i - N / 2) * 2.1 * Math.cos(f2 * x + ph);
        d += `${x === -20 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      paths += `<path d="${d}"/>`;
    }
    const plus = (x, y) => `<path d="M${x - 6} ${y}h12M${x} ${y - 6}v12"/>`;
    const sx = 60 + r() * 60, sy = 300 + r() * 30;
    return `<svg class="art" viewBox="0 0 ${W} ${H}" role="img" aria-label="Decorative artwork">
      <defs><pattern id="g${seed}" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${dot}"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#g${seed})"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${sun}"/>
      <ellipse cx="${(W / 2).toFixed(0)}" cy="${(H / 2 + 10).toFixed(0)}" rx="132" ry="150" transform="rotate(${(r() * 50 - 25).toFixed(0)} ${W / 2} ${H / 2})" fill="none" stroke="${line}" stroke-dasharray="2 4"/>
      <g fill="none" stroke="${line}" stroke-width=".7">${paths}</g>
      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="9" fill="${sun}"/>
      <g stroke="${line}" stroke-width="1.2">${plus(20, 20)}${plus(W - 20, 20)}${plus(20, H - 20)}${plus(W - 20, H - 20)}</g>
    </svg>`;
  }
  function redrawArt() {
    const holder = $("#art");
    if (holder) holder.innerHTML = art(+holder.dataset.seed, holder.dataset.topic);
  }

  // ---------- windows
  function heroWin(a) {
    return `<article class="win hero">
      ${bar("top_story.py", "top")}
      <div class="hero-body">
        <div>
          <span class="chip">Top story</span>${tag(a.topic)}
          <h2><a ${ext(a)}>${esc(a.title)}</a></h2>
          ${a.summary ? `<p class="lede">${esc(a.summary)}</p>` : ""}
          ${meta(a)}
        </div>
        <div id="art" data-seed="${a.id}" data-topic="${esc(a.topic)}">${art(a.id, a.topic)}</div>
      </div>
    </article>`;
  }
  function coverWin(a) {
    const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/></svg>';
    const who = a.related?.length
      ? a.related.map((r) => `<a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">${esc(r.source)} ↗</a>`).join(" ")
      : `<span>${esc(a.source)}</span>`;
    return `<div class="win cover"><span class="lbl">${icon}${a.related?.length ? "Also covered by" : "Reported by"}</span>${who}
      <span class="grow"></span><a class="more" href="${link({ topic: a.topic })}">More ${esc(TOPICS[a.topic])} →</a></div>`;
  }
  const storyWin = (a) => `<article class="win story">
      ${bar("story.py", a.topic)}
      <div class="win-body">
        ${tag(a.topic)}
        <h3><a ${ext(a)}>${hl(a.title)}</a></h3>
        ${a.summary ? `<p>${hl(a.summary)}</p>` : ""}
        ${meta(a)}
      </div>
    </article>`;

  let lwRows = [], lwPage = 0;
  function liveWireWin(articles) {
    const day = articles.filter((a) => Date.now() - new Date(a.published) < 86400000);
    lwRows = diverse(day.length >= 10 ? day : articles.slice(0, 40), 25, 3);
    lwPage = 0;
    const pulse = '<svg class="bar-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h4l3-8 6 16 3-8h4"/></svg>';
    return `<section class="win" aria-label="Live Wire">
      ${bar("Live Wire", "agents", `<span class="count">${day.length} in 24h</span>`, pulse)}
      <div id="lw"></div>
    </section>`;
  }
  function drawLiveWire() {
    const el = $("#lw");
    if (!el) return;
    const pages = Math.max(1, Math.ceil(lwRows.length / LW_PAGE));
    const rows = lwRows.slice(lwPage * LW_PAGE, (lwPage + 1) * LW_PAGE);
    el.innerHTML = `<ol class="lw">${rows.map((a) => `<li>
        <span class="when">${ago(a.published)}</span> <span class="src">· ${esc(a.source)}</span>
        <h4><a ${ext(a)}>${esc(a.title)}</a></h4></li>`).join("")}</ol>
      <div class="pager"><button type="button" data-lw="-1" ${lwPage === 0 ? "disabled" : ""}>← Newer</button>
        <span>${lwPage + 1} / ${pages}</span>
        <button type="button" data-lw="1" ${lwPage >= pages - 1 ? "disabled" : ""}>Older →</button></div>`;
    el.querySelectorAll("[data-lw]").forEach((b) => b.addEventListener("click", () => { lwPage += +b.dataset.lw; drawLiveWire(); }));
  }

  function radarWin(releases, n = 9) {
    if (!releases.length) return "";
    return `<section class="win" aria-label="Release Radar">
      ${bar("Release Radar", "data", `<a href="${link({ view: "releases" })}">View all →</a>`, "")}
      <div class="radar">${releases.slice(0, n).map(radarRow).join("")}</div>
    </section>`;
  }
  const radarRow = (r) => {
    const fresh = r.published && Date.now() - new Date(r.published) < 86400000 * 2;
    return `<a class="rr${fresh ? " fresh" : ""}" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener" title="${esc(r.package)} ${esc(r.version)}">
      <b>${esc(r.package)}</b><code>${esc(r.version)}</code><span>${r.published ? ago(r.published).replace(" ago", "") + " ago" : ""}</span></a>`;
  };

  function topicWin(t, list) {
    const [lead, ...rest] = list;
    return `<section class="win topic">
      ${bar(`<a href="${link({ topic: t })}">${esc(TOPICS[t])} →</a>`, t, "", "")}
      <div class="win-body">
        <article class="lead"><h3><a ${ext(lead)}>${esc(lead.title)}</a></h3>${lead.summary ? `<p>${esc(lead.summary)}</p>` : ""}${meta(lead)}</article>
        ${rest.map((a) => `<article class="item"><h4><a ${ext(a)}>${esc(a.title)}</a></h4>${meta(a)}</article>`).join("")}
      </div>
    </section>`;
  }
  function sourcesWin(sources) {
    const live = sources.filter((s) => s.live).length;
    return `<section class="win">
      ${bar(`<a href="${link({ view: "sources" })}">sources.log →</a>`, "community", `<span class="count">${live}/${sources.length} live</span>`, "")}
      <div class="win-body"><ul class="src-list">${[...sources].sort((a, b) => a.name.localeCompare(b.name)).map((s) =>
        `<li><span class="dot ${s.live ? "on" : "off"}"></span>${esc(s.name)}</li>`).join("")}</ul></div>
    </section>`;
  }

  // ---------- pages
  function frontPage(d) {
    const arts = d.articles, recent = arts.slice(0, 40);
    const top = recent.find((a) => a.related?.length)
      || recent.find((a) => !AGGREGATORS.has(a.source) && a.summary && a.summary.length > 80) || arts[0];
    const rest = arts.filter((a) => a !== top);
    const four = diverse(rest.filter((a) => a.summary), 4, 1);
    const used = new Set([top, ...four]);
    const sections = SECTION_ORDER.map((t) => {
      const list = diverse(arts.filter((a) => a.topic === t && !used.has(a)), 5);
      return list.length ? topicWin(t, list) : "";
    }).join("");
    return `<div class="front">
        <div class="col">${heroWin(top)}${coverWin(top)}<div class="grid2">${four.map(storyWin).join("")}</div></div>
        <aside class="col">${liveWireWin(arts)}${radarWin(d.releases)}</aside>
      </div>
      <div class="grid3">${sections}${sourcesWin(d.sources)}</div>`;
  }

  function listPage(d) {
    let arts = d.articles;
    if (topic) arts = arts.filter((a) => a.topic === topic);
    if (query) {
      const q = query.toLowerCase();
      arts = arts.filter((a) => `${a.title} ${a.summary} ${a.source}`.toLowerCase().includes(q));
    }
    const name = query ? `search("${esc(query)}")` : topic ? `${esc(topic)}.py` : "all_stories.py";
    const pages = Math.max(1, Math.ceil(arts.length / PAGE_SIZE));
    const slice = arts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const base = { topic, q: query };
    const pager = pages > 1 ? `<div class="pager">
        ${page > 1 ? `<a href="${link({ ...base, page: page - 1 === 1 ? "" : page - 1 })}">← Newer</a>` : "<button disabled>← Newer</button>"}
        <span>${page} / ${pages}</span>
        ${page < pages ? `<a href="${link({ ...base, page: page + 1 })}">Older →</a>` : "<button disabled>Older →</button>"}</div>` : "";
    return `<div class="front">
      <section class="win list">
        ${bar(name, topic || (query ? "top" : "python"), `<span class="count">${arts.length} stories</span>`)}
        <div class="win-body">${slice.length ? slice.map((a) => `<article class="row">${tag(a.topic)}
          <h3><a ${ext(a)}>${hl(a.title)}</a></h3>${a.summary ? `<p>${hl(a.summary)}</p>` : ""}${meta(a)}</article>`).join("")
          : `<p class="empty">Nothing on the wire matches that yet.</p>`}</div>
        ${pager}
      </section>
      <aside class="col">${liveWireWin(d.articles.filter((a) => !topic || a.topic === topic))}${radarWin(d.releases)}</aside>
    </div>`;
  }

  function sourcesPage(d) {
    const rows = [...d.sources].sort((a, b) => a.name.localeCompare(b.name)).map((s) => `
      <tr><td><span class="dot ${s.live ? "on" : "off"}"></span>${esc(s.name)}</td>
      <td>${tag(s.topic)}</td><td>${s.count}</td>
      <td><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">feed ↗</a></td></tr>`).join("");
    return `<section class="win">${bar("sources.log", "community", `<span class="count">${d.sources.filter((s) => s.live).length} of ${d.sources.length} live</span>`)}
      <div class="win-body"><table class="sources"><thead><tr><th>Source</th><th>Section</th><th>Stories</th><th>Feed</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }
  function releasesPage(d) {
    return `<section class="win">${bar("release_radar.py", "data", `<span class="count">${d.releases.length} packages</span>`)}
      <div class="win-body"><div class="release-grid">${d.releases.map(radarRow).join("")}</div></div></section>`;
  }

  // ---------- chrome
  function nav() {
    const items = [["Front Page", {}], ...Object.entries(TOPICS).map(([k, v]) => [v, { topic: k }]),
      ["Releases", { view: "releases" }], ["Sources", { view: "sources" }]];
    const html = items.map(([label, p]) => {
      const current = (p.topic && p.topic === topic) || (p.view && p.view === view) || (!p.topic && !p.view && !topic && !view && !query);
      return `<a href="${link(p)}"${current ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
    }).join("");
    $("#nav").innerHTML = html;
    $("#footer-nav").innerHTML = html + `<a href="data/articles.json">JSON API</a><a href="rss.xml">RSS</a>`;
  }

  function render() {
    const d = DATA;
    $("#content").innerHTML = view === "sources" ? sourcesPage(d)
      : view === "releases" ? releasesPage(d)
      : (topic || query || page > 1) ? listPage(d) : frontPage(d);
    drawLiveWire();
    document.title = query ? `Search: ${query} · PyWire` : topic ? `${TOPICS[topic] || topic} · PyWire`
      : view ? `${view[0].toUpperCase()}${view.slice(1)} · PyWire` : "PyWire: Python & AI news";
  }

  // search lives in the header, so it keeps focus while the page redraws
  const search = $("#search");
  search.value = query;
  let st;
  search.addEventListener("input", () => {
    clearTimeout(st);
    st = setTimeout(() => {
      query = search.value.trim();
      history.replaceState(null, "", link({ topic, q: query }));
      if (DATA) { nav(); render(); }
    }, 180);
  });
  addEventListener("keydown", (e) => {
    const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === "/" && !typing) { e.preventDefault(); search.focus(); search.select(); }
    if (e.key === "Escape" && e.target === search && search.value) { search.value = ""; search.dispatchEvent(new Event("input")); }
  });

  // "new stories" toast: check for a fresh build every 5 minutes
  function watch() {
    setInterval(() => {
      fetch("data/articles.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => {
        if (d.generated === DATA.generated) return;
        const newest = DATA.articles[0]?.published || "";
        const n = d.articles.filter((a) => a.published > newest).length;
        if (!n) return;
        const t = $("#toast");
        t.textContent = `↑ ${n} new ${n === 1 ? "story" : "stories"}`;
        t.hidden = false;
        t.onclick = () => location.reload();
      }).catch(() => {});
    }, 5 * 60 * 1000);
  }

  fetch("data/articles.json", { cache: "no-cache" })
    .then((r) => r.json())
    .then((d) => {
      DATA = d;
      TOPICS = d.topics;
      nav();
      const live = d.sources.filter((s) => s.live).length;
      $("#health").innerHTML = `<span class="dot on"></span>${live} of ${d.sources.length} sources live · Last sync ${esc(new Date(d.generated).toUTCString().slice(17, 22))} UTC · ${d.articles.length} stories`;
      render();
      watch();
    })
    .catch(() => { $("#content").innerHTML = `<p class="loading">Couldn't load the wire. Run <code>python3 build.py</code> first.</p>`; });
})();
