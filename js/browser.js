/* Drift — tabs, toolbar, new tab page, search results, web views, boot. */
(function (D) {
  "use strict";
  const { $, $$, esc, icon, html } = D;

  const tabs = [];
  let activeId = null;
  const webviews = new Map(); // tabId -> wrapper element

  const active = () => tabs.find((t) => t.id === activeId);

  /* Open tabs (with their back/forward history) are saved to this profile in localStorage,
     so they come back after a reload or the next time Drift opens. */
  let restoring = false;
  function saveSession() {
    if (restoring) return;
    const p = D.profile();
    if (!p) return;
    p.session = {
      active: Math.max(0, tabs.findIndex((t) => t.id === activeId)),
      tabs: tabs.map((t) => {
        const start = Math.max(0, t.hist.length - 25);
        return { hist: t.hist.slice(start).map((e) => ({ ...e })), hi: Math.max(0, t.hi - start) };
      }),
    };
    D.save();
  }
  function restoreSession() {
    const ss = D.profile().session;
    if (!ss || !Array.isArray(ss.tabs) || !ss.tabs.length) return false;
    restoring = true;
    ss.tabs.forEach((st) => {
      if (!st.hist?.length) return;
      tabs.push({ id: D.uid(), hist: st.hist, hi: Math.min(st.hi || 0, st.hist.length - 1), loading: false, dismissedBar: false });
    });
    restoring = false;
    if (!tabs.length) return false;
    activeId = (tabs[ss.active] || tabs[tabs.length - 1]).id;
    return true;
  }
  const cur = (t) => t.hist[t.hi];

  /* ---------------- Tabs ---------------- */
  function newTab(entry = { type: "home", view: "search" }, focus = true) {
    const t = { id: D.uid(), hist: [entry], hi: 0, loading: false, dismissedBar: false, opener: entry.type === "web" ? activeId : null };
    tabs.push(t);
    if (focus) activeId = t.id;
    renderAll();
    if (focus && entry.type === "home" && entry.view === "search") setTimeout(() => $(".search-home input")?.focus(), 60);
    return t;
  }

  const canReturn = (t) => !!t.opener && tabs.some((x) => x.id === t.opener);
  /** Back one page; on a tab's first page, close it and return to the tab it was opened from. */
  function goBack() {
    const t = active();
    if (t.hi > 0) { t.hi--; return renderAll(); }
    if (canReturn(t)) { const to = t.opener; closeTab(t.id); activeId = to; renderAll(); }
  }
  D.goBack = goBack;

  function closeTab(id) {
    const i = tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    tabs.splice(i, 1);
    webviews.get(id)?.remove();
    webviews.delete(id);
    if (!tabs.length) return newTab();
    if (activeId === id) activeId = (tabs[i] || tabs[i - 1]).id;
    renderAll();
  }

  function nav(entry, t = active()) {
    t.hist = t.hist.slice(0, t.hi + 1);
    t.hist.push(entry);
    t.hi = t.hist.length - 1;
    if (t.id === activeId) renderAll();
    else renderTabs();
  }
  D.nav = nav;

  /** "www.youtube.com/watch…" → "YouTube" when it's a known shortcut, else a tidy site name. */
  function siteName(u) {
    const h = D.host(u).replace(/^www\./, "");
    const sc = (D.profile().shortcuts || []).find((s) => !/^drift:/.test(s.url) && D.host(s.url).replace(/^www\./, "") === h);
    if (sc) return sc.name;
    const base = h.split(".").slice(-2, -1)[0] || h;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }

  function tabMeta(t) {
    const e = cur(t);
    if (e.type === "web") return { title: e.title || siteName(e.url), fav: `<img src="${esc(D.favicon(e.url))}" alt="" onerror="this.style.visibility='hidden'">` };
    const map = {
      search: ["New Tab", "logo"],
      results: [e.q || "Search", "logo"],
      ai: ["Drift AI", "sparkles"],
      settings: ["Settings", "sliders"],
    };
    const [title, ic] = map[e.view] || map.search;
    return { title, fav: ic === "logo" ? D.logo(16) : icon(ic) };
  }

  function renderTabs() {
    saveSession();
    const wrap = $("#tabs");
    wrap.innerHTML = tabs
      .map((t) => {
        const m = tabMeta(t);
        const spin = t.loading && /spinner|both/.test(D.settings().loadStyle || "both");
        return `<div class="tab ${t.id === activeId ? "active" : ""} ${spin ? "loading" : ""}" data-tab="${t.id}" title="${esc(m.title)}">
          <span class="fav">${spin ? icon("reload") : m.fav}</span><span class="title">${esc(m.title)}</span>
          <button class="close" data-close="${t.id}" title="Close tab">${icon("x")}</button></div>`;
      })
      .join("");
    $(".tab.active", wrap)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.body.classList.toggle("tab-loading", !!active()?.loading && /bar|both/.test(D.settings().loadStyle || "both"));
  }

  /* ---------------- Bookmarks (Chrome-style star + bar) ---------------- */
  const entryUrl = (e) => (e.type === "web" ? e.url : e.view === "results" ? `drift://search?q=${encodeURIComponent(e.q)}${e.vt && e.vt !== "all" ? "&vt=" + e.vt : ""}` : "drift://" + e.view);
  const bookmarks = () => (D.profile().bookmarks = D.profile().bookmarks || []);
  const bmFav = (u) => (/^drift:/.test(u) ? D.logo(16) : `<img src="${esc(D.favicon(u))}" alt="" onerror="this.replaceWith(document.createTextNode('•'))">`);
  function toggleBookmark() {
    const t = active(), e = cur(t), url = entryUrl(e);
    const list = bookmarks(), i = list.findIndex((b) => b.url === url);
    if (i >= 0) { list.splice(i, 1); D.toast("Bookmark removed", "star", 1400); }
    else { list.push({ title: tabMeta(t).title, url }); D.toast("Bookmarked", "star", 1400); }
    D.save();
    renderToolbar();
    renderBookmarks();
  }
  function renderBookmarks() {
    const bar = $("#bookmarks-bar");
    const show = D.settings().showBookmarks !== false;
    bar.hidden = !show;
    document.documentElement.dataset.bookmarks = show ? "on" : "off";
    if (!show) return;
    const list = bookmarks();
    bar.innerHTML = list.length
      ? list.map((b, i) => `<button class="bm" data-bm="${i}" title="${esc(b.title)}\n${esc(b.url)}">${bmFav(b.url)}<span>${esc(b.title)}</span></button>`).join("") +
        `<span class="grow"></span><button class="bm all" data-bm-all>${icon("folder")}<span>All bookmarks</span></button>`
      : `<span class="bm-empty">${icon("star")} Click the star in the address bar to bookmark pages here.</span>`;
  }
  function wireBookmarks() {
    const bar = $("#bookmarks-bar");
    bar.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-bm]");
      if (b) return D.openUrl(bookmarks()[+b.dataset.bm].url, { inPlace: true });
      const all = ev.target.closest("[data-bm-all]");
      if (all) D.dropdown(all, bookmarks().map((x) => ({ label: x.title, iconHtml: `<span class="bm-ic">${bmFav(x.url)}</span>`, onClick: () => D.openUrl(x.url, { inPlace: true }) })), { align: "right", width: 260 });
    });
    bar.addEventListener("auxclick", (ev) => {
      const b = ev.target.closest("[data-bm]");
      if (b && ev.button === 1) D.openUrl(bookmarks()[+b.dataset.bm].url);
    });
    bar.addEventListener("contextmenu", (ev) => {
      const b = ev.target.closest("[data-bm]");
      if (!b) return;
      ev.preventDefault();
      const i = +b.dataset.bm, bm = bookmarks()[i];
      D.dropdown(b, [
        { label: "Open in new tab", icon: "plus", onClick: () => D.openUrl(bm.url) },
        { label: "Open in about:blank", icon: "shield", onClick: () => D.openCloaked("blank", bm.url) },
        { label: "Edit", icon: "edit", onClick: () => D.prompt("Edit bookmark", [{ name: "title", label: "Name", value: bm.title }, { name: "url", label: "URL", value: bm.url }], (v) => {
          bm.title = v.title || bm.title; bm.url = v.url ? (/^drift:/.test(v.url) ? v.url : D.normalizeUrl(v.url)) : bm.url; D.save(); renderBookmarks(); renderToolbar();
        }, "Save") },
        { label: "Delete", icon: "trash", onClick: () => { bookmarks().splice(i, 1); D.save(); renderBookmarks(); renderToolbar(); } },
      ]);
    });
  }

  function renderToolbar() {
    const t = active();
    const e = cur(t);
    $("#back").disabled = t.hi === 0 && !canReturn(t);
    $("#back").title = t.hi === 0 && canReturn(t) ? "Back (closes this tab and returns to where you were)" : "Back";
    $("#fwd").disabled = t.hi >= t.hist.length - 1;
    const omni = $("#omni");
    if (document.activeElement !== omni) {
      omni.value = e.type === "web" ? e.url : e.view === "results" ? e.q : e.view === "search" ? "" : "drift://" + e.view;
    }
    $("#omni-icon").innerHTML = icon(e.type === "web" ? (/^https:/.test(e.url) ? "lock" : "globe") : "search");
    $("#omni-ext").hidden = e.type !== "web";
    const starred = bookmarks().some((b) => b.url === entryUrl(e));
    $("#omni-star").classList.toggle("on", starred);
    $("#omni-star").title = starred ? "Remove bookmark" : "Bookmark this page (Alt+D)";
  }

  function renderProfileBtn() {
    const p = D.profile();
    const b = $("#profile-btn");
    b.style.background = p.color;
    b.innerHTML = D.avatar(p);
    b.title = p.name;
  }

  function renderViewport() {
    const t = active();
    const e = cur(t);
    webviews.forEach((w, id) => (w.hidden = !(id === t.id && e.type === "web")));
    const home = $("#home");
    if (e.type === "web") {
      home.hidden = true;
      D.bg.pause(true);
      showWeb(t, e);
    } else {
      home.hidden = false;
      D.bg.pause(false);
      renderHome(t, e);
    }
  }

  function renderAll() {
    saveSession();
    if ((D.settings().cloak || "none") === "none") document.title = tabMeta(active()).title + " · Drift";
    renderTabs();
    renderToolbar();
    renderViewport();
  }

  /* ---------------- Web views ---------------- */
  /** Sites that refuse to be shown inside another page (X-Frame-Options / CSP). */
  const NO_FRAME = /(^|\.)(google\.[a-z.]+|youtube\.com|github\.com|discord\.com|x\.com|twitter\.com|instagram\.com|facebook\.com|tiktok\.com|twitch\.tv|reddit\.com|spotify\.com|chatgpt\.com|openai\.com|claude\.ai|amazon\.[a-z.]+|netflix\.com|linkedin\.com|microsoft\.com|live\.com|yahoo\.com|duckduckgo\.com|stackoverflow\.com|apple\.com|roblox\.com|pinterest\.com|whatsapp\.com|tumblr\.com|quora\.com|paypal\.com|ebay\.com)$/i;
  /** A frame-friendly version of a URL where one exists (YouTube videos play through their embed player). */
  function frameUrl(u) {
    try {
      const x = new URL(u);
      const h = x.hostname.replace(/^(www|m)\./, "");
      let id = "";
      if (h === "youtube.com" && x.pathname === "/watch") id = x.searchParams.get("v");
      else if (h === "youtube.com" && /^\/(shorts|live)\//.test(x.pathname)) id = x.pathname.split("/")[2];
      else if (h === "youtu.be") id = x.pathname.slice(1);
      // YouTube's player refuses to run without a website address (error 153), which a double-clicked file doesn't have.
      if (id) return location.protocol === "file:" ? null : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
      if (NO_FRAME.test(x.hostname)) return null;
    } catch { /* not a URL */ }
    return u;
  }

  function showWeb(t, e) {
    let w = webviews.get(t.id);
    if (!w) {
      w = html(`<div class="webwrap">
        <div class="webbar">${icon("info")}<span class="grow">Some sites refuse to load inside other pages. If this one stays blank, pop it out:</span>
          <button class="chip-btn" data-pop="reader">${icon("book")} Reader view</button>
          <button class="chip-btn" data-pop="browser">${icon("ext")} New tab</button>
          <button class="chip-btn" data-pop="blank">${icon("shield")} about:blank</button>
          <button class="icon-btn" data-pop="dismiss" title="Hide" style="width:26px;height:26px">${icon("x")}</button></div>
        <div class="frame-holder"><div class="noframe" hidden></div><iframe class="webview" referrerpolicy="no-referrer-when-downgrade"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-presentation allow-pointer-lock allow-storage-access-by-user-activation"
          allow="fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; display-capture; encrypted-media; picture-in-picture; gamepad; geolocation"></iframe></div></div>`);
      const f = $("iframe", w);
      f.addEventListener("load", () => {
        t.loading = false;
        try {
          const title = f.contentDocument?.title;
          if (title) cur(t).title = title;
        } catch { /* cross-origin */ }
        renderTabs();
      });
      w.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-pop]");
        if (!b) return;
        const url = cur(t).url;
        if (b.dataset.pop === "back") return t.hi > 0 || canReturn(t) ? goBack() : nav({ type: "home", view: "search" });
        if (b.dataset.pop === "dismiss") { t.dismissedBar = true; $(".webbar", w).hidden = true; return; }
        if (b.dataset.pop === "reader") { $("iframe", w).hidden = true; $(".webbar", w).hidden = true; $(".noframe", w).hidden = false; return showReader(t, cur(t), w); }
        if (b.dataset.pop === "browser") window.open(url, "_blank", "noopener");
        if (b.dataset.pop === "blank" && !D.openCloaked("blank", url)) D.toast("Pop-up blocked — allow pop-ups for this page.", "shield");
      });
      $("#viewport").appendChild(w);
      webviews.set(t.id, w);
    }
    w.hidden = false;
    const f = $("iframe", w);
    if (w.dataset.url !== e.url) {
      w.dataset.url = e.url;
      const fu = frameUrl(e.url);
      const nf = $(".noframe", w);
      nf.hidden = !!fu;
      f.hidden = !fu;
      $(".webbar", w).hidden = t.dismissedBar || !fu || fu !== e.url;
      if (fu) {
        t.loading = true;
        f.src = fu;
      } else {
        f.removeAttribute("src");
        const yt = ytId(e.url);
        if (yt) showVideoCard(t, e, w, yt);
        else if (APP_SITE.test(D.host(e.url))) showAppCard(e, w);
        else showReader(t, e, w);
      }
      renderTabs();
    }
  }

  /* Reader view: for sites that refuse to show inside other pages, fetch a read-only copy of the
     page's text and pictures and show it in Drift's own design. Links keep you in the reader. */
  const READER_CSS_SKEL = `<div class="skel" style="height:34px;width:70%"></div><div class="skel" style="height:14px"></div><div class="skel" style="height:14px;width:92%"></div><div class="skel" style="height:14px;width:80%"></div><div class="skel" style="height:220px;margin-top:10px"></div>`;
  function ytId(u) {
    try {
      const x = new URL(u), h = x.hostname.replace(/^(www|m)\./, "");
      if (h === "youtube.com" && x.pathname === "/watch") return x.searchParams.get("v");
      if (h === "youtube.com" && /^\/(shorts|live)\//.test(x.pathname)) return x.pathname.split("/")[2];
      if (h === "youtu.be") return x.pathname.slice(1);
    } catch {}
    return "";
  }
  /** When Drift runs from a file, YouTube won't play inside it, so show the video's card instead. */
  async function showVideoCard(t, e, w, id) {
    const nf = $(".noframe", w);
    nf.innerHTML = `<div class="yt-card"><button class="yt-thumb" data-pop="browser"><img src="https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg" alt=""><span class="yt-play">${icon("play")}</span></button>
      <h2 class="yt-title">YouTube video</h2><p class="yt-by"></p>
      <div class="nf-actions"><button class="btn-ghost" data-pop="back">${icon("left")} Back</button><button class="btn-primary" data-pop="browser">${icon("ext")} Watch on YouTube</button></div>
      <small>Videos play right inside Drift when it's opened from a website (for example on Cloudflare Pages). A double-clicked file can't play YouTube videos inside it.</small></div>`;
    try {
      const j = await (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`)).json();
      if (w.dataset.url !== e.url) return;
      $(".yt-title", nf).textContent = j.title || "YouTube video";
      $(".yt-by", nf).textContent = j.author_name || "";
      e.title = j.title || e.title;
      renderTabs();
    } catch { /* keep the generic title */ }
  }

  // Sites that are apps (live video, chat, feeds): a text copy of them is useless, so offer the real site.
  const APP_SITE = /(^|\.)(twitch\.tv|discord\.com|tiktok\.com|spotify\.com|instagram\.com|x\.com|twitter\.com|facebook\.com|netflix\.com|roblox\.com|whatsapp\.com|chatgpt\.com|claude\.ai|google\.com|live\.com|microsoft\.com|paypal\.com|amazon\.com|ebay\.com)$/;
  function showAppCard(e, w) {
    $(".noframe", w).innerHTML = `<div class="nf-card"><img src="${esc(D.favicon(e.url))}" alt=""><h2>${esc(siteName(e.url))} opens in its own tab</h2>
      <p>${esc(D.host(e.url))} is a full app (sign-in, live video, chat) and doesn't allow other pages to show it, so Drift opens the real site for you.</p>
      <div class="nf-actions"><button class="btn-ghost" data-pop="back">${icon("left")} Back</button><button class="btn-primary" data-pop="browser">${icon("ext")} Open ${esc(siteName(e.url))}</button>
      <button class="btn-ghost" data-pop="blank">${icon("shield")} Open in about:blank</button></div><small>${esc(e.url)}</small></div>`;
  }

  async function showReader(t, e, w) {
    const nf = $(".noframe", w), url = e.url;
    nf.innerHTML = `<div class="reader"><div class="rd-bar"><img src="${esc(D.favicon(url))}" alt=""><div class="grow"><b>${esc(siteName(url))}</b>
        <small>Reader view — a read-only copy. Sign-in, videos and buttons need the full site.</small></div>
        <button class="chip-btn" data-pop="back">${icon("left")} Back</button>
        <button class="chip-btn" data-pop="browser">${icon("ext")} Open full site</button>
        <button class="chip-btn" data-pop="blank">${icon("shield")} about:blank</button></div>
      <article class="rd-body">${READER_CSS_SKEL}</article></div>`;
    t.loading = true;
    renderTabs();
    const body = $(".rd-body", nf);
    body.onclick = (ev) => {
      const a = ev.target.closest("a[href]");
      if (!a) return;
      ev.preventDefault();
      ev.stopPropagation();
      const href = a.getAttribute("href");
      if (/^https?:/.test(href)) D.openUrl(href, { inPlace: !(ev.metaKey || ev.ctrlKey) });
    };
    try {
      const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 25000);
      const r = await fetch("https://r.jina.ai/" + url, { signal: ctl.signal });
      clearTimeout(stop);
      if (!r.ok) throw new Error(r.status === 429 ? "busy" : "reader " + r.status);
      const txt = await r.text();
      if (w.dataset.url !== url) return;
      const title = (/^Title:\s*(.*)$/m.exec(txt) || [])[1] || "";
      let md = txt.split(/^Markdown Content:\s*$/m)[1] ?? txt;
      md = md.replace(/^\s*\[\s*\]\([^)]*\)\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
      if (md.length < 40) throw new Error("empty");
      if (title) { e.title = title; }
      body.innerHTML = (title ? `<h1 class="rd-title">${esc(title)}</h1><div class="rd-src">${esc(D.host(url))}</div>` : "") + D.markdown(md);
    } catch (err) {
      if (w.dataset.url !== url) return;
      body.innerHTML = `<div class="empty">${icon("info")}<div>${err.message === "busy" ? "Too many pages opened in the last minute — wait a few seconds, then try again." : `Drift couldn't get a readable copy of ${esc(D.host(url))}.`}</div><br>
        <button class="btn-ghost" data-retry>${icon("reload")} Try again</button></div>`;
      $("[data-retry]", body).onclick = () => showReader(t, e, w);
    } finally {
      if (w.dataset.url === url) { t.loading = false; renderTabs(); }
    }
  }

  /** Open a URL according to the user's "open links in" setting. */
  D.openUrl = (url, { inPlace = false } = {}) => {
    if (/^drift:\/\//.test(url)) {
      const view = url.replace("drift://", "").split(/[?#]/)[0] || "search";
      const qs = new URLSearchParams(url.split("?")[1] || "");
      if (view === "search" && qs.get("q")) {
        const entry = { type: "home", view: "results", q: qs.get("q"), engine: D.engineKey(D.settings().engine), vt: qs.get("vt") || "all" };
        return inPlace ? nav(entry) : newTab(entry);
      }
      if (view === "ai") D.ai.startFresh();
      return inPlace ? nav({ type: "home", view }) : newTab({ type: "home", view });
    }
    const s = D.settings();
    if (s.openIn === "browser") return window.open(url, "_blank", "noopener");
    if (s.openIn === "blank") {
      if (!D.openCloaked("blank", url)) D.toast("Pop-up blocked — allow pop-ups for this page.", "shield");
      return;
    }
    // App sites (Twitch, Discord, TikTok…) refuse to run inside other pages: open the real site in a new browser tab.
    if (APP_SITE.test(D.host(url))) {
      const win = window.open(url, "_blank");
      if (win) { try { win.opener = null; } catch {} D.toast(`${siteName(url)} opened in a new tab`, "ext", 2200); return; }
      D.toast("Pop-ups are blocked — allow pop-ups for this page so sites like this open in a new tab.", "ext", 5000);
    }
    const t = active();
    const e = cur(t);
    if (inPlace || (e.type === "home" && e.view === "search")) nav({ type: "web", url });
    else newTab({ type: "web", url });
  };

  /* ---------------- Search actions ---------------- */
  function remember(q) {
    const p = D.profile();
    p.recent = [q, ...(p.recent || []).filter((x) => x !== q)].slice(0, 8);
    D.save();
  }

  function doSearch(q, engine = D.settings().engine) {
    q = q.trim();
    if (!q) return;
    if (D.looksLikeUrl(q)) return D.openUrl(D.normalizeUrl(q), { inPlace: true });
    remember(q);
    engine = D.engineKey(engine);
    const e = D.ENGINES[engine];
    if (e.inapp) return nav({ type: "home", view: "results", q, engine });
    window.open(e.url.replace("%s", encodeURIComponent(q)), "_blank", "noopener");
  }
  D.doSearch = doSearch;

  /** Wires a search box: engine chip, suggestions with keyboard nav, submit. */
  function wireSearchBox(wrap, { engine, onEngine, vt = () => "all" }) {
    const go = (q) => {
      q = q.trim();
      if (!q) return;
      const e = engine();
      if (vt() !== "all" && D.ENGINES[e]?.inapp && !D.looksLikeUrl(q)) { remember(q); return nav({ type: "home", view: "results", q, engine: e, vt: vt() }); }
      doSearch(q, e);
    };
    const input = $("input", wrap);
    const chip = $(".engine-chip", wrap);
    let list = null, items = [], hl = -1;
    const close = () => { list?.remove(); list = null; hl = -1; };
    // Reuse one dropdown and swap its rows, so it doesn't close and re-open (flash) on every key press.
    const paint = (arr, label) => {
      items = arr;
      hl = -1;
      if (!arr.length) return close();
      if (!list) {
        list = html(`<div class="dropdown suggest-list" style="position:absolute"></div>`);
        wrap.appendChild(list);
      }
      list.innerHTML = label ? `<div class="dd-label">${label}</div>` : "";
      arr.forEach((s, i) => {
        const b = html(`<button class="dd-item" data-i="${i}">${icon(label ? "regen" : "search")}<span></span></button>`);
        const v = input.value.trim().toLowerCase();
        $("span", b).innerHTML = s.toLowerCase().startsWith(v) && v ? esc(s.slice(0, v.length)) + "<b>" + esc(s.slice(v.length)) + "</b>" : esc(s);
        b.onmousedown = (ev) => { ev.preventDefault(); input.value = s; close(); go(s); };
        list.appendChild(b);
      });
    };
    const load = D.debounce(async () => {
      const v = input.value.trim();
      if (!v) return paint(D.profile().recent || [], "Recent");
      if (!D.settings().suggestions || D.looksLikeUrl(v)) return close();
      const s = await D.suggest(v);
      if (document.activeElement === input && input.value.trim() === v) paint(s);
    }, 140);
    input.addEventListener("input", load);
    input.addEventListener("focus", load);
    input.addEventListener("blur", () => setTimeout(close, 120));
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!list) return;
        e.preventDefault();
        hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        $$(".dd-item", list).forEach((b, i) => b.classList.toggle("hl", i === hl));
        input.value = items[hl];
      } else if (e.key === "Enter") {
        e.preventDefault();
        close();
        go(input.value);
      } else if (e.key === "Escape") close();
    });
    $(".go", wrap)?.addEventListener("click", () => go(input.value));
  }

  /* ---------------- Home ---------------- */
  function navPill(view) {
    const items = [["search", "Search", "search"], ["ai", "AI", "sparkles"], ["settings", "Settings", "sliders"]];
    const v = view === "results" ? "search" : view;
    return `<nav class="navpill">${items.map(([k, n, ic]) => `<button class="${v === k ? "active" : ""}" data-view="${k}">${icon(ic)}<span>${n}</span></button>`).join("")}</nav>`;
  }

  function renderHome(t, e) {
    const home = $("#home");
    home.classList.toggle("fill", e.view === "ai");
    document.body.classList.toggle("bg-soft", e.view === "ai");
    document.body.classList.toggle("bg-mid", e.view === "results" || e.view === "settings");
    home.innerHTML = `<div class="home-top">
        <div class="wordmark">${D.logo(30)}<span>Drift</span></div>
        <div class="top-right">${navPill(e.view)}
          <a class="orbix-link" href="${D.ORBIX_URL}" target="_blank" rel="noopener" title="Orbix Studio"><span class="orb">${icon("sparkles")}</span><span>Orbix Studio</span>${icon("ext", "ext")}</a>
        </div></div><div data-view-root></div>`;
    $$(".navpill button", home).forEach((b) => (b.onclick = () => {
      if (b.dataset.view === "ai") D.ai.startFresh(); // AI always opens on a new chat
      if (b.dataset.view === e.view) { if (e.view === "ai") D.ai.newChat(); return; }
      nav({ type: "home", view: b.dataset.view });
    }));
    const vr = $("[data-view-root]", home);
    home.scrollTop = 0;
    if (e.view === "ai") return D.ai.mount(vr);
    if (e.view === "settings") return D.settingsView.mount(vr);
    if (e.view === "results") return renderResults(vr, t, e);
    renderSearchHome(vr);
  }

  function greeting() {
    const h = new Date().getHours();
    const part = h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return `${part}, <b>${esc(D.profile().name.split(" ")[0])}</b> · <span class="clock">${time}</span>`;
  }

  let clockTimer = 0;
  function renderSearchHome(root) {
    const s = D.settings();
    let engine = D.engineKey(s.engine);
    const view = html(`<div class="search-home view">
      <div data-logo></div>
      <div class="logo-underline"></div>
      ${s.showClock ? `<div class="greeting" data-greet>${greeting()}</div>` : ""}
      <div class="searchbox-wrap">
        <div class="searchbox">
          <button class="engine-chip" title="Drift Search, powered by Bing">${D.engineChipHtml(engine)}</button>
          <span class="sep"></span>
          <input placeholder="Search the web or enter a URL" autocomplete="off" spellcheck="false">
          <button class="go" title="Search">${icon("search")}</button>
        </div>
      </div>
      <div class="filters">
        <button class="chip-btn" data-vt="all">${icon("globe")} Web</button>
        <button class="chip-btn" data-vt="images">${icon("image")} Images</button>
        <button class="chip-btn" data-vt="videos">${icon("video")} Videos</button>
        <button class="chip-btn" data-vt="news">${icon("news")} News</button>
        <span class="filters-sep"></span>
        <button class="chip-btn" data-q="ai">${icon("sparkles")} Ask AI</button>
        <button class="chip-btn" data-q="image">${icon("wand")} Make an image</button>
      </div>
      <div class="section-label">${icon("compass")} Shortcuts</div>
      <div class="shortcuts"></div>
      <div class="home-foot"><button data-foot="news">What's new</button><a href="${D.ORBIX_URL}" target="_blank" rel="noopener" style="color:inherit">Orbix Studio</a><button data-foot="cloak">Open cloaked</button></div>
      <div class="home-tagline">${D.logo(14)}<b>Drift Browser</b><span>a small web demo</span><span class="tl-sep">·</span><span>Not a school bypass</span></div>
    </div>`);
    root.appendChild(view);
    D.flipLogo($("[data-logo]", view), "DRIFT", 3);
    const wrap = $(".searchbox-wrap", view);
    wireSearchBox(wrap, { engine: () => engine, onEngine: (k) => { engine = k; markFilters(); }, vt: () => vt });
    const input = $("input", wrap);
    let vt = "all";
    const markFilters = () => $$("[data-vt]", view).forEach((b) => b.classList.toggle("on", D.ENGINES[engine]?.inapp && b.dataset.vt === vt));
    markFilters();
    $$("[data-vt]", view).forEach((b) => (b.onclick = () => {
      vt = b.dataset.vt;
      if (!D.ENGINES[D.engineKey(engine)].inapp) { engine = "bing"; $(".engine-chip", wrap).innerHTML = D.engineChipHtml(engine); }
      markFilters();
      const q = input.value.trim();
      q ? nav({ type: "home", view: "results", q, engine, vt }) : input.focus();
    }));
    $$("[data-q]", view).forEach((b) => (b.onclick = () => {
      const k = b.dataset.q;
      const q = input.value.trim();
      if (k === "ai" || k === "image") {
        nav({ type: "home", view: "ai" });
        if (q) setTimeout(() => (k === "ai" ? D.ai.ask(q) : D.ai.ask("/image " + q)), 30);
        return;
      }
    }));
    $("[data-foot=news]", view).onclick = D.showWhatsNew;
    $("[data-foot=cloak]", view).onclick = () => D.openCloaked("blank") || D.toast("Pop-up blocked — allow pop-ups for this page.", "shield");
    renderShortcuts($(".shortcuts", view));
    clearInterval(clockTimer);
    clockTimer = setInterval(() => { const g = $("[data-greet]"); g ? (g.innerHTML = greeting()) : clearInterval(clockTimer); }, 15000);
    setTimeout(() => input.focus(), 40);
  }

  function renderShortcuts(el) {
    const p = D.profile();
    el.innerHTML =
      p.shortcuts.map((s, i) => {
        const internal = /^drift:/.test(s.url);
        const ic = internal ? D.logo(34) : `<img src="https://www.google.com/s2/favicons?sz=128&domain=${esc(D.host(s.url))}" alt="" onerror="this.outerHTML='<span class=letter>${esc((s.name[0] || "?").toUpperCase())}</span>'">`;
        return `<button class="shortcut" data-i="${i}" title="${esc(s.url)}"><span class="sq">${ic}</span><span class="label">${esc(s.name)}</span><span class="ed" data-ed="${i}" title="Edit">${icon("edit")}</span><span class="rm" data-rm="${i}" title="Remove">${icon("x")}</span></button>`;
      }).join("") +
      `<button class="shortcut add" data-add><span class="sq">${icon("plus")}</span><span class="label">Add</span></button>`;
    el.onclick = (e) => {
      const rm = e.target.closest("[data-rm]");
      if (rm) {
        e.stopPropagation();
        p.shortcuts.splice(+rm.dataset.rm, 1);
        D.save();
        return renderShortcuts(el);
      }
      const ed = e.target.closest("[data-ed]");
      if (ed) {
        e.stopPropagation();
        const s = p.shortcuts[+ed.dataset.ed];
        return D.prompt("Edit shortcut", [{ name: "name", label: "Name", value: s.name }, { name: "url", label: "URL", value: s.url }], (v) => {
          s.name = v.name || s.name; s.url = v.url ? (/^drift:/.test(v.url) ? v.url : D.normalizeUrl(v.url)) : s.url; D.save(); renderShortcuts(el);
        }, "Save");
      }
      if (e.target.closest("[data-add]")) {
        return D.prompt("Add shortcut", [{ name: "name", label: "Name", placeholder: "My site" }, { name: "url", label: "URL", placeholder: "example.com" }], (v) => {
          if (!v.url) return false;
          const url = D.normalizeUrl(v.url);
          p.shortcuts.push({ name: v.name || D.host(url), url });
          D.save();
          renderShortcuts(el);
        }, "Add");
      }
      const b = e.target.closest("[data-i]");
      if (b) D.openUrl(p.shortcuts[+b.dataset.i].url, { inPlace: true });
    };
    el.oncontextmenu = (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      e.preventDefault();
      const s = p.shortcuts[+b.dataset.i];
      D.dropdown(b, [
        { label: "Open", icon: "ext", onClick: () => D.openUrl(s.url, { inPlace: true }) },
        { label: "Open in about:blank", icon: "shield", onClick: () => D.openCloaked("blank", s.url) },
        { label: "Edit", icon: "edit", onClick: () => D.prompt("Edit shortcut", [{ name: "name", label: "Name", value: s.name }, { name: "url", label: "URL", value: s.url }], (v) => {
          s.name = v.name || s.name; s.url = v.url ? (/^drift:/.test(v.url) ? v.url : D.normalizeUrl(v.url)) : s.url; D.save(); renderShortcuts(el);
        }) },
        { label: "Remove", icon: "trash", onClick: () => { p.shortcuts.splice(+b.dataset.i, 1); D.save(); renderShortcuts(el); } },
      ]);
    };
  }

  /* ---------------- Results (Drift Search) ---------------- */
  const VTABS = [["all", "All", "search"], ["images", "Images", "image"], ["videos", "Videos", "video"], ["news", "News", "news"],
    ["shopping", "Shopping", "cart"], ["maps", "Maps", "map"], ["books", "Books", "book"], ["flights", "Flights", "plane"], ["finance", "Finance", "trend"]];
  const money = (n, cur) => (n == null ? "—" : Number(n).toLocaleString(undefined, { style: cur ? "currency" : "decimal", currency: cur || undefined, maximumFractionDigits: n < 2 ? 4 : 2 }));

  function crumbs(url) {
    try {
      const u = new URL(url);
      const parts = u.pathname.split("/").filter(Boolean).slice(0, 3).map((x) => decodeURIComponent(x).replace(/[-_]/g, " ").slice(0, 28));
      return [u.hostname.replace(/^www\./, ""), ...parts].map(esc).join(" › ");
    } catch { return esc(url); }
  }

  /** A small slippy map drawn from Esri's public basemap tiles (no key, works from a file). Drag to pan, buttons to zoom. */
  function tileMap(el, lat, lon, zoom = 15) {
    const dark = document.documentElement.dataset.mode !== "light";
    const style = dark ? "Canvas/World_Dark_Gray_Base" : "World_Street_Map"; // Esri's public basemaps
    let z = zoom, cx, cy; // center in world pixels at zoom z
    const toPx = (la, lo, zz) => {
      const n = 256 * 2 ** zz, r = (la * Math.PI) / 180;
      return [((lo + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
    };
    [cx, cy] = toPx(lat, lon, z);
    el.innerHTML = `<div class="tm-tiles"></div><div class="tm-pin">${icon("map")}</div>
      <div class="tm-zoom"><button data-z="1">+</button><button data-z="-1">−</button></div><div class="tm-attr">Map tiles © Esri</div>`;
    const layer = $(".tm-tiles", el), pin = $(".tm-pin", el);
    const draw = () => {
      const W = el.clientWidth, H = el.clientHeight, n = 2 ** z;
      const x0 = cx - W / 2, y0 = cy - H / 2;
      let out = "";
      for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++)
        for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) {
          if (ty < 0 || ty >= n) continue;
          const wx = ((tx % n) + n) % n;
          out += `<img src="https://server.arcgisonline.com/ArcGIS/rest/services/${style}/MapServer/tile/${z}/${ty}/${wx}" style="left:${tx * 256 - x0}px;top:${ty * 256 - y0}px" alt="" draggable="false">`;
        }
      layer.innerHTML = out;
      const [px, py] = toPx(lat, lon, z);
      pin.style.left = px - x0 + "px";
      pin.style.top = py - y0 + "px";
    };
    el.onclick = (ev) => {
      const b = ev.target.closest("[data-z]");
      if (!b) return;
      const nz = Math.max(2, Math.min(dark ? 16 : 19, z + +b.dataset.z));
      const f = 2 ** (nz - z);
      cx *= f; cy *= f; z = nz;
      draw();
    };
    let drag = null;
    el.onpointerdown = (ev) => { if (ev.target.closest("button")) return; drag = [ev.clientX, ev.clientY]; el.setPointerCapture(ev.pointerId); el.classList.add("dragging"); };
    el.onpointermove = (ev) => { if (!drag) return; cx -= ev.clientX - drag[0]; cy -= ev.clientY - drag[1]; drag = [ev.clientX, ev.clientY]; draw(); };
    el.onpointerup = el.onpointercancel = () => { drag = null; el.classList.remove("dragging"); };
    el.onwheel = (ev) => { ev.preventDefault(); $(`[data-z="${ev.deltaY < 0 ? 1 : -1}"]`, el).click(); };
    requestAnimationFrame(draw);
    return { recenter(la, lo, zz = z) { lat = la; lon = lo; z = zz; [cx, cy] = toPx(la, lo, z); draw(); } };
  }

  function renderResults(root, t, e) {
    let engine = D.engineKey(e.engine);
    const vt = e.vt || "all";
    let page = 0;
    const s = D.settings();
    const view = html(`<div class="results-view view" data-vt="${vt}">
      <div class="results-head">
        <div class="searchbox-wrap">
          <div class="searchbox">
            <button class="engine-chip" title="Drift Search, powered by Bing">${D.engineChipHtml(engine)}</button><span class="sep"></span>
            <input value="${esc(e.q)}" autocomplete="off" spellcheck="false"><button class="go" title="Search">${icon("search")}</button>
          </div>
        </div>
        <div class="vtabs">
          ${VTABS.map(([k, n, ic]) => `<button class="${k === vt ? "on" : ""}" data-vt="${k}">${icon(ic)} ${n}</button>`).join("")}
          <span class="grow"></span>
        </div>
      </div>
      <div class="results-body">
        <main>
          ${vt === "all" && s.aiOverview ? `<section class="ov-card"><h4>${icon("sparkles")} AI overview</h4><div class="md" data-ov><div class="thinking"><i></i><i></i><i></i></div></div>
            <div class="actions"><button class="chip-btn" data-ask>${icon("chat")} Ask Drift AI</button></div></section>` : ""}
          <div class="results-meta" data-meta></div><div data-list>${skeletons(vt)}</div></main>
        ${vt === "all" ? `<aside>
          <div class="aside-card ia-card" data-ia hidden></div>
        </aside>` : ""}
      </div></div>`);
    root.appendChild(view);
    const wrap = $(".searchbox-wrap", view);
    wireSearchBox(wrap, { engine: () => engine, onEngine: (k) => (engine = k), vt: () => vt });
    $$("[data-vt]", $(".vtabs", view)).forEach((b) => (b.onclick = () => b.dataset.vt !== vt && nav({ type: "home", view: "results", q: e.q, engine, vt: b.dataset.vt })));
    const ask = $("[data-ask]", view);
    if (ask) ask.onclick = () => { nav({ type: "home", view: "ai" }); setTimeout(() => D.ai.ask(e.q), 30); };

    const list = $("[data-list]", view);
    const meta = $("[data-meta]", view);

    const cards = {
      all: (r) => `<article class="result" data-url="${esc(r.url)}">
          <div class="site"><span class="fav"><img src="${esc(D.favicon(r.url))}" alt="" onerror="this.style.visibility='hidden'"></span>
            <div class="site-text"><b>${esc(r.site)}</b><span class="u">${crumbs(r.url)}</span></div>
            <button class="more" data-r="menu" title="More">${icon("chev")}</button></div>
          <h3>${esc(r.title)}</h3>
          <p>${r.date ? `<span class="date">${esc(r.date)}</span>` : ""}${esc(r.snippet)}</p>
          ${r.links?.length ? `<div class="sitelinks">${r.links.map((l) => `<a href="${esc(l.u)}" data-link>${esc(l.t)}</a>`).join("")}</div>` : ""}
        </article>`,
      images: (r, i) => `<button class="img-card" data-i="${i}" title="${esc(r.title)}"><img src="${esc(r.thumb)}" alt="${esc(r.title)}" loading="lazy" onerror="this.closest('.img-card').remove()"><span class="img-meta"><b>${esc(r.title)}</b><small>${esc(r.site)}</small></span></button>`,
      videos: (r) => `<article class="video-card" data-url="${esc(r.url)}"><div class="thumb"><img src="${esc(r.thumb)}" alt="" loading="lazy">${r.duration ? `<span class="dur">${esc(r.duration)}</span>` : ""}<span class="play">${icon("video")}</span></div>
          <h3>${esc(r.title)}</h3><small><img src="${esc(D.favicon(r.url))}" alt="">${esc(r.site)}${r.meta ? " · " + esc(r.meta) : ""}</small></article>`,
      shopping: (r) => `<article class="shop-card" data-url="${esc(r.url)}"><div class="sc-img"><img src="${esc(r.thumb)}" alt="" loading="lazy" onerror="this.closest('.shop-card').remove()"></div>
          <div class="sc-body"><h3>${esc(r.title)}</h3><small><img src="${esc(D.favicon(r.url))}" alt="">${esc(r.site)}</small></div></article>`,
      books: (r) => `<article class="book-card" data-url="${esc(r.url)}"><div class="bk-cover">${r.cover ? `<img src="${esc(r.cover)}" alt="" loading="lazy">` : `<span>${esc(r.title.slice(0, 40))}</span>`}</div>
          <h3>${esc(r.title)}</h3><small>${esc(r.authors || "Unknown author")}${r.year ? " · " + r.year : ""}</small>
          ${r.rating ? `<small class="bk-rate">★ ${r.rating}</small>` : ""}</article>`,
      news: (r) => `<article class="news-card" data-url="${esc(r.url)}"><div class="nc-text">
          <div class="site"><span class="fav"><img src="${esc(D.favicon(r.url))}" alt=""></span><b>${esc(r.source)}</b>${r.time ? `<span class="u">· ${esc(r.time)}</span>` : ""}</div>
          <h3>${esc(r.title)}</h3><p>${esc(r.snippet)}</p></div>${r.thumb ? `<img class="nc-img" src="${esc(r.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</article>`,
    };
    let images = [];

    list.onclick = (ev) => {
      const link = ev.target.closest("[data-link]");
      if (link) { ev.preventDefault(); return D.openUrl(link.href); }
      const img = ev.target.closest(".img-card");
      if (img) return lightbox(images, +img.dataset.i);
      const card = ev.target.closest("[data-url]");
      if (!card) return;
      const url = card.dataset.url;
      if (ev.target.closest("[data-r=menu]")) {
        ev.stopPropagation();
        return D.dropdown(ev.target.closest("[data-r]"), [
          { label: "Open in new Drift tab", icon: "plus", onClick: () => newTab({ type: "web", url }) },
          { label: "Open in browser tab", icon: "ext", onClick: () => window.open(url, "_blank", "noopener") },
          { label: "Open in about:blank", icon: "shield", onClick: () => D.openCloaked("blank", url) || D.toast("Pop-up blocked — allow pop-ups for this page.", "shield") },
          { label: "Copy link", icon: "copy", onClick: () => { navigator.clipboard.writeText(url); D.toast("Link copied", "copy", 1200); } },
          { label: `Ask AI about ${D.host(url)}`, icon: "sparkles", onClick: () => { nav({ type: "home", view: "ai" }); setTimeout(() => D.ai.ask(`Tell me about ${url} in the context of "${e.q}".`), 30); } },
        ], { align: "right" });
      }
      D.openUrl(url);
    };

    const special = {
      flights() {
        const [from, to] = e.q.split(/\s+to\s+/i);
        list.innerHTML = `<div class="flight-box"><h3>${icon("plane")} Find flights</h3>
          <div class="fl-grid">
            <label>From<input class="input" data-f="from" value="${esc(to ? from.replace(/^flights?\s+(from\s+)?/i, "") : "")}" placeholder="City or airport"></label>
            <label>To<input class="input" data-f="to" value="${esc(to || (from || "").replace(/^flights?\s+(to\s+)?/i, ""))}" placeholder="City or airport"></label>
            <label>Depart<input class="input" type="date" data-f="d1"></label>
            <label>Return<input class="input" type="date" data-f="d2"></label>
          </div>
          <div class="fl-actions"><button class="btn-primary" data-fl="google">${icon("search")} Search flights</button><button class="btn-ghost" data-fl="kayak">Compare on Kayak</button></div>
          <p class="fl-note">Live fares need an airline-data account, so Drift fills in your trip and shows the fares on the flight site.</p></div>`;
        meta.innerHTML = `${icon("plane")} Flights`;
        list.onclick = (ev) => {
          const b = ev.target.closest("[data-fl]");
          if (!b) return;
          const v = (k) => $(`[data-f=${k}]`, list).value.trim();
          if (!v("to")) return D.toast("Where are you flying to?", "plane");
          const url = b.dataset.fl === "kayak"
            ? `https://www.kayak.com/flights/${encodeURIComponent(v("from") || "anywhere")}-${encodeURIComponent(v("to"))}/${v("d1") || ""}${v("d2") ? "/" + v("d2") : ""}`
            : `https://www.google.com/travel/flights?q=${encodeURIComponent(`flights ${v("from") ? "from " + v("from") + " " : ""}to ${v("to")}${v("d1") ? " on " + v("d1") : ""}${v("d2") ? " returning " + v("d2") : ""}`)}`;
          window.open(url, "_blank", "noopener");
        };
      },
      maps(res) {
        const ps = res.results;
        if (!ps.length) return false;
        // Pick a zoom that fits the place's bounding box.
        const fitZoom = (p) => {
          const [s1, n1, w1, e1] = p.bbox, span = Math.max(Math.abs(n1 - s1), Math.abs(e1 - w1), 0.002);
          return Math.max(3, Math.min(16, Math.round(Math.log2(360 / span)) - 1));
        };
        list.innerHTML = `<div class="map-wrap"><div class="map-list">${ps.map((p, i) => `<button class="place ${i ? "" : "on"}" data-p="${i}">${icon("map")}<span><b>${esc(p.name)}</b><small>${esc(p.kind)}</small><em>${esc(p.address)}</em></span></button>`).join("")}</div>
          <div class="map-view"><div class="tile-map"></div>
          <div class="map-actions"><button class="chip-btn" data-mo="osm">${icon("ext")} OpenStreetMap</button><button class="chip-btn" data-mo="gmaps">${icon("map")} Directions</button></div></div></div>`;
        let curP = ps[0];
        const tm = tileMap($(".tile-map", list), curP.lat, curP.lon, fitZoom(curP));
        list.onclick = (ev) => {
          const b = ev.target.closest("[data-p]");
          if (b) {
            curP = ps[+b.dataset.p];
            $$(".place", list).forEach((x) => x.classList.toggle("on", x === b));
            tm.recenter(curP.lat, curP.lon, fitZoom(curP));
            return;
          }
          const o = ev.target.closest("[data-mo]");
          if (o) window.open(o.dataset.mo === "osm" ? curP.url : `https://www.google.com/maps/dir/?api=1&destination=${curP.lat},${curP.lon}`, "_blank", "noopener");
        };
        return true;
      },
      finance(res) {
        const f = res.results[0];
        if (!f) return false;
        const up = f.price >= f.prev, diff = f.price - f.prev, pct = f.prev ? (diff / f.prev) * 100 : 0;
        const c = f.closes, lo = Math.min(...c), hi = Math.max(...c), W = 640, H = 180;
        const pts = c.map((v, i) => `${((i / Math.max(1, c.length - 1)) * W).toFixed(1)},${(H - ((v - lo) / (hi - lo || 1)) * (H - 16) - 8).toFixed(1)}`).join(" ");
        list.innerHTML = `<div class="fin-card ${up ? "up" : "down"}">
          <div class="fin-head"><div><small>${esc(f.exchange)} · ${esc(f.symbol)}</small><h2>${esc(f.name)}</h2></div>
            <div class="fin-price"><b>${money(f.price, f.currency)}</b><span>${up ? "▲" : "▼"} ${money(Math.abs(diff))} (${Math.abs(pct).toFixed(2)}%) · 1 month</span></div></div>
          ${c.length > 1 ? `<svg class="fin-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="0,${H} ${pts} ${W},${H}" class="area"/><polyline points="${pts}" class="line"/></svg>` : ""}
          <div class="fin-stats">
            <div><small>Day range</small><b>${money(f.dayLow)} – ${money(f.dayHigh)}</b></div>
            <div><small>52-week range</small><b>${money(f.low52)} – ${money(f.high52)}</b></div>
            <div><small>Previous close</small><b>${money(f.close, f.currency)}</b></div>
            <div><small>Volume</small><b>${f.volume ? Number(f.volume).toLocaleString() : "—"}</b></div></div>
          <button class="chip-btn" data-url="${esc(f.url)}">${icon("ext")} More on Yahoo Finance</button></div>
          ${res.others?.length ? `<div class="fin-others"><h4>Other matches</h4>${res.others.map((o) => `<button data-sym="${esc(o.symbol)}"><b>${esc(o.symbol)}</b><span>${esc(o.name)}</span><small>${esc(o.type)} · ${esc(o.exchange)}</small></button>`).join("")}</div>` : ""}`;
        $$("[data-sym]", list).forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); nav({ type: "home", view: "results", q: b.dataset.sym, engine, vt: "finance" }); }));
        return true;
      },
    };

    const load = async () => {
      try {
        if (vt === "flights") return special.flights();
        const res = await D.searchResults(e.q, engine, page, vt);
        if (!view.isConnected) return;
        if (special[vt] && page === 0) {
          if (special[vt](res)) { meta.innerHTML = `${icon(VTABS.find((x) => x[0] === vt)[2])} ${VTABS.find((x) => x[0] === vt)[1]} from ${esc(res.source)}`; return; }
          res.results = [];
        }
        if (page === 0) list.innerHTML = vt === "images" ? `<div class="img-grid"></div>` : vt === "videos" ? `<div class="video-grid"></div>` : vt === "shopping" ? `<div class="shop-grid"></div>` : vt === "books" ? `<div class="book-grid"></div>` : "";
        $(".more-btn", view)?.remove();
        const target = $(".img-grid, .video-grid, .shop-grid, .book-grid", list) || list;
        if (!res.results.length && page === 0) {
          list.innerHTML = `<div class="empty">${icon("search")}<div>No ${vt === "all" ? "results" : vt} for “${esc(e.q)}”. Try different words or another engine.</div></div>`;
          $("[data-ov]", view)?.closest(".ov-card").remove();
          return;
        }
        meta.innerHTML = `${icon("globe")} ${vt === "all" ? "Results" : VTABS.find((x) => x[0] === vt)[1]} from ${esc(res.source)}`;
        const start = vt === "images" ? images.length : 0;
        if (vt === "images") images = images.concat(res.results);
        target.insertAdjacentHTML("beforeend", res.results.map((r, i) => cards[vt](r, start + i)).join(""));
        if ((vt === "all" && res.results.length >= 8) || vt === "images" || vt === "shopping" || (vt === "books" && res.results.length >= 24)) {
          const more = html(`<button class="btn-ghost more-btn">${icon("chev")} More ${vt === "all" ? "results" : vt === "shopping" ? "products" : vt}</button>`);
          more.onclick = () => { page++; more.innerHTML = "Loading…"; load(); };
          list.after(more);
        }
        if (page === 0 && vt === "all") {
          const ov = $("[data-ov]", view);
          if (ov) {
            D.ai.overview(e.q, res.results, ov); // automatic; turn off in Settings → Search
          }
          related(res.related);
        }
      } catch (err) {
        if (!view.isConnected) return;
        if (page > 0) { $(".more-btn", view)?.remove(); return D.toast("Couldn't load more right now.", "info"); }
        list.innerHTML = `<div class="empty">${icon("info")}<div>${err && err.busy ? esc(err.message) : "Search couldn't connect. Check your internet, then try again."}</div><br><button class="btn-ghost" data-retry>Try again</button></div>`;
        $("[data-retry]", list).onclick = () => { list.innerHTML = skeletons(vt); load(); };
      }
    };

    async function related(rel) {
      let items = rel && rel.length ? rel : (await D.suggest(e.q)).filter((x) => x.toLowerCase() !== e.q.toLowerCase());
      if (!items.length || !view.isConnected) return;
      const box = html(`<section class="related"><h4>${icon("search")} People also search for</h4><div>${items.slice(0, 8).map((x) => `<button data-rq="${esc(x)}">${icon("search")}<span>${esc(x)}</span></button>`).join("")}</div></section>`);
      box.onclick = (ev) => { const b = ev.target.closest("[data-rq]"); if (b) doSearch(b.dataset.rq, engine); };
      $("main", view).appendChild(box);
    }

    if (vt === "all") {
      D.instantAnswer(e.q).then((ia) => {
        const card = $("[data-ia]", view);
        if (!ia || !card) return;
        card.hidden = false;
        card.innerHTML = `${ia.img ? `<div class="ia-img" style="background-image:url('${esc(ia.img)}')"></div>` : ""}
          <div class="ia-body"><h2>${esc(ia.title)}</h2>${ia.desc ? `<div class="ia-desc">${esc(ia.desc)}</div>` : ""}
          <p>${esc(ia.extract.length > 420 ? ia.extract.slice(0, 420).replace(/\s\S*$/, "") + "…" : ia.extract)}</p>
          <a href="${esc(ia.url)}" data-wiki class="ia-src"><img src="https://www.google.com/s2/favicons?sz=64&domain=wikipedia.org" alt="" style="width:16px;height:16px;border-radius:4px"> Wikipedia ${icon("ext")}</a></div>`;
        $("[data-wiki]", card).onclick = (ev) => { ev.preventDefault(); D.openUrl(ia.url); };
      });
    }
    load();
  }

  function skeletons(vt) {
    if (vt === "images") return `<div class="img-grid">${'<div class="skeleton img"></div>'.repeat(12)}</div>`;
    if (vt === "videos" || vt === "shopping") return `<div class="video-grid">${'<div class="skeleton vid"></div>'.repeat(8)}</div>`;
    if (vt === "books") return `<div class="book-grid">${'<div class="skeleton book"></div>'.repeat(10)}</div>`;
    if (vt === "maps" || vt === "finance") return '<div class="skeleton" style="height:360px"></div>';
    return '<div class="skeleton"></div>'.repeat(5);
  }

  function lightbox(list, i) {
    const m = D.modal({ wide: true, html: `<div class="lightbox"></div>`, actions: [] });
    const box = $(".lightbox", m.el);
    const paint = () => {
      const r = list[i];
      box.innerHTML = `<div class="lb-stage"><button class="lb-nav" data-d="-1">${icon("left")}</button>
          <img src="${esc(r.img)}" alt="${esc(r.title)}" onerror="this.src='${esc(r.thumb)}'"><button class="lb-nav" data-d="1">${icon("right")}</button></div>
        <div class="lb-info"><div><b>${esc(r.title)}</b><small>${esc(r.site)}</small></div>
          <div class="lb-actions"><button class="chip-btn" data-a="page">${icon("ext")} Visit page</button><button class="chip-btn" data-a="img">${icon("image")} Open image</button><button class="chip-btn" data-a="close">${icon("x")}</button></div></div>`;
    };
    paint();
    box.onclick = (ev) => {
      const d = ev.target.closest("[data-d]");
      if (d) { i = (i + +d.dataset.d + list.length) % list.length; return paint(); }
      const a = ev.target.closest("[data-a]")?.dataset.a;
      if (a === "page") { m.close(); D.openUrl(list[i].page); }
      if (a === "img") window.open(list[i].img, "_blank", "noopener");
      if (a === "close") m.close();
    };
    const onKey = (ev) => {
      if (!m.el.isConnected) return document.removeEventListener("keydown", onKey);
      if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { i = (i + (ev.key === "ArrowRight" ? 1 : -1) + list.length) % list.length; paint(); }
    };
    document.addEventListener("keydown", onKey);
  }

  /* ---------------- Chrome wiring ---------------- */
  function wireChrome() {
    $("#new-tab").innerHTML = icon("plus");
    $("#back").innerHTML = icon("left");
    $("#fwd").innerHTML = icon("right");
    $("#reload").innerHTML = icon("reload");
    $("#home-btn").innerHTML = icon("home");
    $("#cloak-btn").innerHTML = icon("shield");
    $("#omni-ext").innerHTML = icon("ext");
    $("#omni-star").innerHTML = icon("star");
    $("#menu-btn").innerHTML = icon("dots");
    $("#omni-star").onclick = toggleBookmark;
    wireBookmarks();
    $("#menu-btn").onclick = (e) => D.dropdown(e.currentTarget, [
      { label: "New tab", icon: "plus", sub: "Alt+T", onClick: () => newTab() },
      { label: "Open Drift cloaked", icon: "shield", onClick: () => D.openCloaked("blank") || D.toast("Pop-up blocked — allow pop-ups for this page.", "shield") },
      { sep: true },
      { label: "Bookmark this page", icon: "star", sub: "Alt+D", onClick: toggleBookmark },
      { label: D.settings().showBookmarks !== false ? "Hide bookmarks bar" : "Show bookmarks bar", icon: "folder", onClick: () => { D.set({ showBookmarks: D.settings().showBookmarks === false }); renderBookmarks(); } },
      { sep: true },
      { label: "Drift AI", icon: "sparkles", onClick: () => D.openUrl("drift://ai") },
      { label: "Settings", icon: "sliders", onClick: () => D.openUrl("drift://settings") },
      { label: "What's new", icon: "gift", onClick: D.showWhatsNew },
    ], { align: "right", width: 240 });

    $("#new-tab").onclick = () => newTab();
    $("#tabs").addEventListener("click", (e) => {
      const c = e.target.closest("[data-close]");
      if (c) return closeTab(c.dataset.close);
      const t = e.target.closest("[data-tab]");
      if (t && t.dataset.tab !== activeId) { activeId = t.dataset.tab; renderAll(); }
    });
    $("#tabs").addEventListener("auxclick", (e) => {
      const t = e.target.closest("[data-tab]");
      if (t && e.button === 1) closeTab(t.dataset.tab);
    });
    $("#tabs").addEventListener("dblclick", (e) => { if (e.target.id === "tabs") newTab(); });
    $("#back").onclick = goBack;
    $("#fwd").onclick = () => { const t = active(); if (t.hi < t.hist.length - 1) { t.hi++; renderAll(); } };
    $("#reload").onclick = () => {
      const t = active();
      const e = cur(t);
      if (e.type === "web") {
        const f = $("iframe", webviews.get(t.id));
        t.loading = true;
        renderTabs();
        f.src = e.url;
      } else renderViewport();
    };
    $("#home-btn").onclick = () => nav({ type: "home", view: "search" });
    $("#cloak-btn").onclick = () => D.openCloaked("blank") || D.toast("Pop-up blocked — allow pop-ups for this page.", "shield");
    $("#omni-ext").onclick = () => { const e = cur(active()); if (e.type === "web") window.open(e.url, "_blank", "noopener"); };
    $("#omnibox").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#omni").value.trim();
      if (!v) return;
      $("#omni").blur();
      if (/^drift:\/\//.test(v)) return D.openUrl(v, { inPlace: true });
      if (D.looksLikeUrl(v)) return D.openUrl(D.normalizeUrl(v), { inPlace: true });
      doSearch(v);
    });
    $("#omni").addEventListener("focus", (e) => e.target.select());
    $("#omni").addEventListener("blur", renderToolbar);

    $("#profile-btn").onclick = (e) => {
      const p = D.profile();
      D.dropdown(e.currentTarget, [
        { heading: p.name },
        { label: "Switch profile", icon: "users", onClick: () => D.onboarding.pickProfile() },
        { label: "New profile", icon: "plus", onClick: () => D.onboarding.start({ newProfile: true }) },
        { sep: true },
        { label: "Settings", icon: "sliders", onClick: () => D.openUrl("drift://settings") },
        { label: "Drift AI", icon: "sparkles", onClick: () => D.openUrl("drift://ai") },
        { label: "What's new", icon: "gift", onClick: D.showWhatsNew },
        { label: "Orbix Studio", icon: "ext", onClick: () => window.open(D.ORBIX_URL, "_blank", "noopener") },
      ], { align: "right", width: 220 });
    };

    document.addEventListener("keydown", (e) => {
      if (!e.altKey || $("#browser").hidden) return;
      const k = e.key.toLowerCase();
      if (k === "t") { e.preventDefault(); newTab(); }
      else if (k === "w") { e.preventDefault(); closeTab(activeId); }
      else if (k === "l") { e.preventDefault(); $("#omni").focus(); }
      else if (k === "d") { e.preventDefault(); toggleBookmark(); }
      else if (/^[1-9]$/.test(k) && tabs[+k - 1]) { e.preventDefault(); activeId = tabs[+k - 1].id; renderAll(); }
    });

    D.on("profile", () => { renderProfileBtn(); renderBookmarks(); renderToolbar(); });
    D.on("settings", () => {
      const e = cur(active());
      if (e.type === "home") renderTabs();
      renderProfileBtn();
      renderBookmarks();
    });
  }

  /* ---------------- Boot ---------------- */
  let wired = false;
  D.boot = () => {
    const p = D.profile();
    if (!p) {
      if (D.store.profiles.length) return D.onboarding.pickProfile();
      return D.onboarding.start();
    }
    // Fill in any settings added in newer versions.
    p.settings = Object.assign(D.defaultSettings(), p.settings);
    p.settings.engine = D.engineKey(p.settings.engine); // older versions had drift/wikipedia/youtube
    p.shortcuts = p.shortcuts || D.defaultShortcuts();
    if (p.shortcuts.map((x) => x.url).join("|") === D.OLD_SHORTCUT_URLS) { p.shortcuts = D.defaultShortcuts(); D.save(); }
    p.chats = p.chats || [];
    D.save();
    D.applyAppearance();
    $("#onboarding").hidden = true;
    $("#browser").hidden = false;
    if (!wired) { wireChrome(); wired = true; }
    renderProfileBtn();
    renderBookmarks();
    $(".brand-mini .brand-logo").innerHTML = D.logo(18);
    if (!tabs.length) {
      // Deep links: index.html#q=search+terms&vt=images  or  #view=ai / #view=settings
      const h = new URLSearchParams(location.hash.slice(1));
      const restored = restoreSession();
      if (h.get("q")) newTab({ type: "home", view: "results", q: h.get("q"), engine: D.engineKey(p.settings.engine), vt: h.get("vt") || "all" });
      else if (/^https?:\/\//.test(h.get("url") || "")) newTab({ type: "web", url: h.get("url") });
      else if (["ai", "settings"].includes(h.get("view"))) newTab({ type: "home", view: h.get("view") });
      else if (restored) renderAll();
      else newTab();
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    } else renderAll();
    addEventListener("pagehide", saveSession);
    D.autoCloak();
    if (p.settings.seenVersion !== D.VERSION) {
      D.set({ seenVersion: D.VERSION });
      D.showWhatsNew();
    }
  };

  D.boot();
})(window.Drift);
