/* Drift — search engines + keyless, client-side search.
   Drift Search: Bing's web / images / videos / news pages fetched through r.jina.ai (CORS, no key)
   and parsed into Drift's own UI. Instant answers: Wikipedia's public API. Suggestions: Google JSONP. */
(function (D) {
  "use strict";
  const { esc } = D;

  D.DRIFT_LOGO = D.logo(64).replace(/width="64" height="64"/, 'width="100%" height="100%"');

  // Drift Search is the UI; Bing is the engine underneath. It's the only major engine whose results can be
  // read from a web page without an API key (Google, DuckDuckGo, Brave, Startpage and Ecosia all block it).
  D.ENGINES = {
    bing: { name: "Bing", domain: "bing.com", inapp: true, url: "https://www.bing.com/search?q=%s", desc: "Web, images, videos and news, shown in Drift" },
  };
  D.engineKey = (k) => (D.ENGINES[k] ? k : "bing");

  /** The real engine's logo. */
  D.engineLogo = (key, size = 22) => {
    const e = D.ENGINES[D.engineKey(key)];
    return `<span class="elogo" style="width:${size}px;height:${size}px"><img src="https://www.google.com/s2/favicons?sz=64&domain=${e.domain}" alt="" onerror="this.parentNode.textContent='${esc(e.name[0])}'"></span>`;
  };
  /** "Drift Search · powered by <engine>" chip. */
  D.engineChipHtml = (key) => {
    const e = D.ENGINES[D.engineKey(key)];
    return `<span class="elogo" style="width:26px;height:26px">${D.logo(26)}</span><span class="chip-text"><b>Drift Search</b><small>powered by ${D.engineLogo(key, 12)} ${esc(e.name)}</small></span>`;
  };
  D.engineMenu = (anchor, current, onPick) => {
    const item = ([k, e]) => ({ label: e.name, iconHtml: D.engineLogo(k, 20), checked: k === D.engineKey(current), onClick: () => onPick(k) });
    return D.dropdown(anchor, [
      { heading: "Power Drift Search with" },
      ...Object.entries(D.ENGINES).filter(([, e]) => e.inapp).map(item),
      { sep: true },
      { heading: "Opens the engine's own page" },
      ...Object.entries(D.ENGINES).filter(([, e]) => !e.inapp).map(item),
    ], { width: 280 });
  };

  /* ---------- Suggestions (JSONP so it works from file:// too) ---------- */
  let jsonpN = 0;
  D.suggest = (q) =>
    new Promise((resolve) => {
      if (!q.trim()) return resolve([]);
      const cb = "__driftSug" + ++jsonpN;
      const s = document.createElement("script");
      const done = (v) => { delete window[cb]; s.remove(); resolve(v); };
      const timer = setTimeout(() => done([]), 2500);
      window[cb] = (data) => { clearTimeout(timer); done(Array.isArray(data?.[1]) ? data[1].slice(0, 7) : []); };
      s.onerror = () => { clearTimeout(timer); done([]); };
      s.src = `https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(q)}&callback=${cb}`;
      document.head.appendChild(s);
    });

  /* ---------- Fetch helpers ---------- */
  const cache = new Map();
  const inflight = new Map();
  const SKEY = "drift.searchcache";
  try { for (const [k, v] of JSON.parse(sessionStorage.getItem(SKEY) || "[]")) cache.set(k, v); } catch {}
  const persist = () => { try { sessionStorage.setItem(SKEY, JSON.stringify([...cache].filter(([k]) => k.includes("|")).slice(-30))); } catch {} };
  const timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  /* The reader service sometimes stalls on one request. Instead of waiting on it, send a backup
     request after 2.5s (and another after 6s) and use whichever answers first. */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function bingDoc(path) {
    const url = "https://r.jina.ai/https://www.bing.com" + path;
    const ctl = new AbortController();
    const once = async () => {
      const r = await fetch(url, { headers: { "X-Return-Format": "html" }, signal: ctl.signal });
      if (r.status === 429) { const e = new Error("busy"); e.busy = true; throw e; }
      if (!r.ok) throw new Error("search " + r.status);
      const t = await r.text();
      if (t.length < 2000) throw new Error("empty");
      return t;
    };
    const tries = [once(), sleep(2500).then(once), sleep(6000).then(once)];
    const stop = setTimeout(() => ctl.abort(), 20000);
    try {
      const text = await Promise.any(tries);
      return new DOMParser().parseFromString(text, "text/html");
    } catch (agg) {
      if ((agg.errors || []).some((e) => e.busy)) {
        const e = new Error("Too many searches in the last minute — wait a few seconds and try again.");
        e.busy = true;
        throw e;
      }
      throw new Error("search failed");
    } finally {
      clearTimeout(stop);
      ctl.abort(); // cancel the slower duplicates
    }
  }
  function unwrapBing(href) {
    const m = /[?&]u=a1([^&]+)/.exec(href);
    if (!m) return href;
    try {
      const b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
      return decodeURIComponent(escape(atob(b64 + "===".slice((b64.length + 3) % 4))));
    } catch { return href; }
  }
  const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
  const abs = (u) => (u && u.startsWith("//") ? "https:" + u : u);

  /* ---------- Verticals ---------- */
  async function web(q, page) {
    const doc = await bingDoc(`/search?q=${encodeURIComponent(q)}&form=QBLH&first=${page * 10 + 1}&setlang=en&cc=us&mkt=en-US`);
    const out = [];
    doc.querySelectorAll("li.b_algo").forEach((li) => {
      const a = li.querySelector("h2 a");
      if (!a) return;
      const url = unwrapBing(a.getAttribute("href") || "");
      if (!/^https?:\/\//.test(url)) return;
      const p = li.querySelector(".b_caption p, p");
      let snippet = p ? p.textContent.replace(/\s+/g, " ").trim() : "";
      snippet = snippet.replace(/\s*\.{0,3}\s*Read more\s*$/i, "…").replace(/…+$/, "…");
      let date = "";
      const dm = /^([A-Z][a-z]{2} \d{1,2}, \d{4}|\d+ (?:hours?|days?|weeks?|months?) ago)\s*·\s*/.exec(snippet);
      if (dm) { date = dm[1]; snippet = snippet.slice(dm[0].length); }
      const links = [...li.querySelectorAll(".b_vlist2col a, .b_deep a, .b_sitelinks a")].slice(0, 4)
        .map((x) => ({ t: x.textContent.trim(), u: unwrapBing(x.getAttribute("href") || "") }))
        .filter((x) => x.t && /^https?:/.test(x.u));
      out.push({ title: a.textContent.trim(), url, snippet, date, links, site: li.querySelector(".tptt")?.textContent.trim() || D.host(url) });
    });
    if (!out.length) throw new Error("no results parsed");
    const related = [...doc.querySelectorAll(".b_rs a, #brsv3 a")].map((a) => a.textContent.trim()).filter(Boolean).slice(0, 8);
    return { results: out, related };
  }

  async function images(q, page) {
    const doc = await bingDoc(`/images/search?q=${encodeURIComponent(q)}&form=HDRSC3&first=${page * 35 + 1}&setlang=en&cc=us&mkt=en-US`);
    const out = [];
    doc.querySelectorAll("a.iusc").forEach((a) => {
      const m = json(a.getAttribute("m") || "");
      if (!m || !m.murl) return;
      out.push({ title: m.t || m.desc || "", img: m.murl, thumb: m.turl || m.murl, page: m.purl, site: D.host(m.purl || m.murl) });
    });
    if (!out.length) throw new Error("no images");
    return { results: out };
  }

  async function videos(q) {
    const doc = await bingDoc(`/videos/search?q=${encodeURIComponent(q)}&form=HDRSC4&setlang=en&cc=us&mkt=en-US`);
    const out = [], seen = new Set();
    doc.querySelectorAll("[vrhm]").forEach((el) => {
      const m = json(el.getAttribute("vrhm") || "");
      if (!m || !m.murl || seen.has(m.murl)) return;
      seen.add(m.murl);
      const card = el.closest(".mc_vtvc, .dg_u") || el;
      const txt = (sel) => card.querySelector(sel)?.textContent.replace(/\s+/g, " ").trim() || "";
      const meta = [txt(".mc_vtvc_meta_row_channel"), txt(".meta_vc_content"), txt(".meta_pd_content")].filter(Boolean).join(" · ");
      // Real thumbnails: YouTube's own image for YouTube videos, else the still Bing shows on the card.
      const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(m.murl);
      const still = card.querySelector("img[data-src-hq], img[data-src], img[src^='http']");
      const thumb = yt ? `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` : abs(still?.getAttribute("data-src-hq") || still?.getAttribute("data-src") || still?.getAttribute("src") || m.smturl);
      out.push({ title: m.vt || "", url: m.murl, thumb, duration: m.du || "", site: D.host(m.murl), meta });
    });
    if (!out.length) throw new Error("no videos");
    return { results: out };
  }

  async function news(q) {
    const doc = await bingDoc(`/news/search?q=${encodeURIComponent(q)}&form=HDRSC6&setlang=en&cc=us&mkt=en-US`);
    const out = [];
    doc.querySelectorAll(".news-card").forEach((c) => {
      const url = c.getAttribute("url") || c.getAttribute("data-url");
      if (!url) return;
      const img = c.querySelector("img[data-src-hq], img[data-src]");
      const snip = c.querySelector(".snippet");
      const time = c.querySelector("[aria-label$='ago']");
      out.push({
        title: c.getAttribute("data-title") || c.querySelector("a.title")?.textContent.trim() || "",
        url,
        source: c.getAttribute("data-author") || D.host(url),
        snippet: snip ? snip.textContent.trim() : "",
        thumb: img ? abs(img.getAttribute("data-src-hq") || img.getAttribute("data-src")) : "",
        time: time ? time.getAttribute("aria-label") : "",
      });
    });
    if (!out.length) throw new Error("no news");
    return { results: out };
  }

  async function wiki(q, page) {
    const u = `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=10&sroffset=${page * 10}&srsearch=${encodeURIComponent(q)}`;
    const j = await (await fetch(u, { signal: timeout(12000) })).json();
    return {
      results: (j.query?.search || []).map((x) => ({
        title: x.title,
        url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(x.title.replace(/ /g, "_")),
        snippet: new DOMParser().parseFromString(x.snippet, "text/html").body.textContent,
        site: "Wikipedia", date: "", links: [],
      })),
      related: [],
    };
  }

  /* ---------- More verticals (all keyless, all shown in Drift's own UI) ---------- */
  async function jinaJson(url) {
    const r = await fetch("https://r.jina.ai/" + url, { signal: timeout(20000) });
    if (!r.ok) throw new Error("fetch " + r.status);
    const t = await r.text();
    return JSON.parse(t.slice(t.indexOf("{")));
  }
  async function shopping(q, page) {
    // Bing's shopping page loads with scripts, so use its image index tuned for products: every result links to the shop page.
    const doc = await bingDoc(`/images/search?q=${encodeURIComponent(q + " product")}&form=HDRSC3&first=${page * 35 + 1}&setlang=en&cc=us&mkt=en-US`);
    const out = [], seen = new Set();
    doc.querySelectorAll("a.iusc[m]").forEach((a) => {
      const m = json(a.getAttribute("m") || "");
      if (!m || !m.purl || seen.has(m.purl)) return;
      seen.add(m.purl);
      out.push({ title: m.t || D.host(m.purl), url: m.purl, thumb: abs(m.turl || m.murl), site: D.host(m.purl).replace(/^www\./, "") });
    });
    if (!out.length) throw new Error("no products");
    return { results: out };
  }
  async function books(q, page) {
    const j = await (await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=24&page=${page + 1}&fields=key,title,author_name,cover_i,first_publish_year,edition_count,ratings_average,subject`, { signal: timeout(15000) })).json();
    return {
      results: (j.docs || []).map((b) => ({
        title: b.title, url: "https://openlibrary.org" + b.key, authors: (b.author_name || []).slice(0, 2).join(", "),
        year: b.first_publish_year || "", editions: b.edition_count || 0, rating: b.ratings_average ? Math.round(b.ratings_average * 10) / 10 : "",
        cover: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : "",
      })),
      total: j.numFound || 0,
    };
  }
  async function maps(q) {
    const j = await (await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=10&addressdetails=1`, { signal: timeout(15000) })).json();
    return {
      results: j.map((p) => ({
        name: p.name || p.display_name.split(",")[0], address: p.display_name, lat: +p.lat, lon: +p.lon,
        kind: (p.type || p.category || "").replace(/_/g, " "), bbox: p.boundingbox.map(Number),
        url: `https://www.openstreetmap.org/${p.osm_type}/${p.osm_id}`,
      })),
    };
  }
  async function finance(q) {
    const s = await jinaJson(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
    const quotes = (s.quotes || []).filter((x) => x.symbol && /EQUITY|ETF|INDEX|CRYPTOCURRENCY|MUTUALFUND|CURRENCY/.test(x.quoteType || ""));
    if (!quotes.length) return { results: [] };
    const top = quotes[0];
    const c = await jinaJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(top.symbol)}?range=1mo&interval=1d`);
    const r = c.chart?.result?.[0];
    const m = r?.meta || {};
    const closes = (r?.indicators?.quote?.[0]?.close || []).filter((x) => x != null);
    return {
      results: [{
        symbol: m.symbol || top.symbol, name: m.longName || m.shortName || top.shortname || top.longname || top.symbol,
        price: m.regularMarketPrice, prev: closes.length ? closes[0] : m.chartPreviousClose, close: m.chartPreviousClose, currency: m.currency || "",
        exchange: m.fullExchangeName || top.exchDisp || "", dayHigh: m.regularMarketDayHigh, dayLow: m.regularMarketDayLow,
        high52: m.fiftyTwoWeekHigh, low52: m.fiftyTwoWeekLow, volume: m.regularMarketVolume, closes,
        url: `https://finance.yahoo.com/quote/${encodeURIComponent(m.symbol || top.symbol)}`,
      }],
      others: quotes.slice(1, 7).map((x) => ({ symbol: x.symbol, name: x.shortname || x.longname || x.symbol, exchange: x.exchDisp || "", type: x.typeDisp || x.quoteType })),
    };
  }

  /** type: all | images | videos | news | shopping | books | maps | finance. Returns { results, related?, source } */
  D.searchResults = (q, engine = "bing", page = 0, type = "all") => {
    const k = [engine, type, page, q].join("|");
    if (cache.has(k)) return Promise.resolve(cache.get(k));
    if (inflight.has(k)) return inflight.get(k);
    const pr = searchResults(q, engine, page, type).then((r) => { persist(); return r; }).finally(() => inflight.delete(k));
    inflight.set(k, pr);
    return pr;
  };
  async function searchResults(q, engine, page, type) {
    const k = [engine, type, page, q].join("|");
    let res;
    if (engine === "wikipedia") res = { ...(await wiki(q, page)), source: "Wikipedia" };
    else if (type === "images") res = { ...(await images(q, page)), source: "the web" };
    else if (type === "videos") res = { ...(await videos(q)), source: "the web" };
    else if (type === "news") res = { ...(await news(q)), source: "news sites" };
    else if (type === "shopping") res = { ...(await shopping(q, page)), source: "shops across the web" };
    else if (type === "books") res = { ...(await books(q, page)), source: "Open Library" };
    else if (type === "maps") res = { ...(await maps(q)), source: "OpenStreetMap" };
    else if (type === "finance") res = { ...(await finance(q)), source: "Yahoo Finance" };
    else if (type === "flights") res = { results: [], source: "" };
    else {
      try { res = { ...(await web(q, page)), source: "the web" }; }
      catch (e) {
        console.warn("Drift: web search failed, using Wikipedia", e);
        res = { ...(await wiki(q, page)), source: "Wikipedia (web search was busy)" };
      }
    }
    cache.set(k, res);
    return res;
  };

  /** Wikipedia instant answer for the knowledge panel (or null). */
  D.instantAnswer = async (q) => {
    const k = "ia|" + q;
    if (cache.has(k)) return cache.get(k);
    let out = null;
    try {
      const s = await (await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&origin=*&search=${encodeURIComponent(q)}`, { signal: timeout(8000) })).json();
      const title = s?.[1]?.[0];
      if (title) {
        const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { signal: timeout(8000) });
        const j = await r.json();
        if (j.type !== "disambiguation" && j.extract) {
          out = { title: j.title, desc: j.description || "", extract: j.extract, img: j.thumbnail?.source || "", url: j.content_urls?.desktop?.page || "" };
        }
      }
    } catch { /* no panel */ }
    cache.set(k, out);
    return out;
  };
})(window.Drift);
