/* Drift — AI: free streaming chat (Kilo's free models, no key; Pollinations as backup, CORS-enabled; optional key unlocks all models), image generation, chat sidebar, Markdown. */
(function (D) {
  "use strict";
  const { $, $$, esc, icon, html } = D;

  /* ---------------- Models (real names, loaded live) ---------------- */
  const PUBLISHER_DOMAINS = {
    OpenAI: "openai.com", Anthropic: "anthropic.com", Google: "google.com", xAI: "x.ai", DeepSeek: "deepseek.com",
    Meta: "meta.com", Mistral: "mistral.ai", "Moonshot AI": "moonshot.ai", Qwen: "qwen.ai", "Z.ai": "z.ai",
    NVIDIA: "nvidia.com", MiniMax: "minimax.io", Tencent: "tencent.com", Microsoft: "microsoft.com",
    Pollinations: "pollinations.ai", Amazon: "amazon.com", StepFun: "stepfun.com", Upstage: "upstage.ai",
  };
  const ORDER = ["OpenAI", "Anthropic", "Google", "xAI", "DeepSeek", "Meta", "Mistral", "Moonshot AI", "Qwen", "Z.ai", "NVIDIA", "MiniMax"];
  // Without a key, only GPT-6 Luna generates (1 reply / ~45s per network). Everything else needs a free Pollinations key.
  const FREE = { id: "openai", title: "GPT-6 Luna", publisher: "OpenAI", desc: "Free backup · about 1 reply every 45s", reasoning: true, free: true };
  /* Kilo's gateway serves several real models free with no key (~200 replies an hour per network, CORS open).
     The list is loaded live; this is the fallback if that fails. */
  const KILO_URL = "https://api.kilo.ai/api/gateway";
  const KILO_DEFAULT = "nvidia/nemotron-3-ultra-550b-a55b:free";
  let KILO = [
    { id: KILO_DEFAULT, title: "Nemotron 3 Ultra", publisher: "NVIDIA", desc: "Free · no key · fast", reasoning: true, free: true, kilo: true },
    { id: "z-ai/glm-5.3:free", title: "GLM 5.3", publisher: "Z.ai", desc: "Free · no key", reasoning: true, free: true, kilo: true },
  ];
  let MODELS = [...KILO, FREE];
  const isKilo = (id) => KILO.some((m) => m.id === id);
  async function loadKilo() {
    try {
      const cached = JSON.parse(localStorage.getItem("drift.kilo") || "null");
      let list = cached && Date.now() - cached.at < 6 * 3600e3 ? cached.list : null;
      if (!list) {
        const all = (await (await fetch(KILO_URL + "/models")).json()).data || [];
        list = all
          .filter((m) => m.isFree && /:free$|-free$/.test(m.id) && !/router|toolcall|auto/i.test(m.id))
          .map((m) => {
            const [pub, rest] = String(m.name || m.id).replace(/\s*\(free\)\s*$/i, "").split(/:\s*/, 2);
            const ins = (m.architecture || {}).input_modalities || [];
            return { id: m.id, title: rest || pub, publisher: rest ? pub : "Other", desc: "Free · no key", reasoning: (m.supported_parameters || []).includes("reasoning"), vision: ins.includes("image"), free: true, kilo: true };
          });
        list.sort((a, b) => (b.id === KILO_DEFAULT) - (a.id === KILO_DEFAULT));
        if (list.length) localStorage.setItem("drift.kilo", JSON.stringify({ at: Date.now(), list }));
      }
      if (list.length) KILO = list;
    } catch { /* keep the built-in pair */ }
  }
  const hasKey = () => !!(D.settings().aiKey || "").trim();
  const locked = (m) => !m.free && !hasKey();
  D.pubLogo = (pub, size = 18) => {
    const dom = PUBLISHER_DOMAINS[pub];
    return `<span class="elogo" style="width:${size}px;height:${size}px">${dom ? `<img src="https://icons.duckduckgo.com/ip3/${dom}.ico" alt="" onerror="this.parentNode.textContent='${esc((pub || "?")[0])}'">` : esc((pub || "?")[0])}</span>`;
  };
  async function loadModels() {
    try {
      const cached = JSON.parse(localStorage.getItem("drift.models2") || "null");
      await loadKilo();
      let list = cached && Date.now() - cached.at < 6 * 3600e3 ? cached.list : null;
      if (!list) {
        const all = await (await fetch("https://gen.pollinations.ai/text/models")).json();
        list = all
          .filter((m) => m.category === "text" && !String(m.name).startsWith("community/"))
          .filter((m) => (m.output_modalities || []).includes("text") && !/audio|midi|guard|decision|router/i.test(m.name + " " + m.title))
          .filter((m) => !m.health || (m.health.listed !== false && m.health.status !== "down"))
          .map((m) => ({ id: m.name, title: m.title || m.name, publisher: m.publisher || "Other", desc: m.description || "", reasoning: !!m.reasoning, vision: (m.input_modalities || []).includes("image"), paid: !!m.paid_only }));
        list.sort((a, b) => {
          const ia = ORDER.indexOf(a.publisher), ib = ORDER.indexOf(b.publisher);
          return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.paid - b.paid;
        });
        localStorage.setItem("drift.models2", JSON.stringify({ at: Date.now(), list }));
      }
      MODELS = [...KILO, FREE, ...list];
    } catch { MODELS = [...KILO, FREE]; }
    render();
  }
  const currentModel = () => {
    const m = MODELS.find((x) => x.id === state.model);
    return m && !locked(m) ? m : KILO[0];
  };

  function needKey(m) {
    D.modal({
      title: `${m.title} needs a free key`,
      body: `Without a key, Drift AI uses the free models at the top of this list. Get a free Pollinations key, paste it into Settings → Drift AI, and you can use ${m.title} and every other model here — with live streaming and no waiting.`,
      actions: [
        { label: "Not now" },
        { label: "Get a free key", onClick: () => { window.open("https://enter.pollinations.ai", "_blank", "noopener"); } },
        { label: "Open Settings", primary: true, onClick: () => D.openUrl("drift://settings") },
      ],
    });
  }

  function modelPicker(anchor) {
    D.closeDropdown();
    const dd = html(`<div class="dropdown model-picker"><input class="mp-search" placeholder="Search ${MODELS.length} models"><div class="mp-list"></div>
      ${hasKey() ? "" : `<div class="mp-foot">${icon("key")} <span>Add a free key in Settings to unlock all models</span></div>`}</div>`);
    const list = $(".mp-list", dd);
    const cur = currentModel().id;
    const paint = (q = "") => {
      q = q.toLowerCase();
      const groups = {};
      MODELS.filter((m) => !q || (m.title + m.publisher + m.desc).toLowerCase().includes(q)).forEach((m) => {
        const g = m.free ? "Free" : m.publisher;
        (groups[g] = groups[g] || []).push(m);
      });
      list.innerHTML = Object.entries(groups).map(([g, ms]) => `<div class="dd-label">${g === "Free" ? icon("zap") : D.pubLogo(g, 14)} ${esc(g === "Free" ? "Free — no key" : g)}</div>` +
        ms.map((m) => `<button class="mp-item ${m.id === cur ? "on" : ""} ${locked(m) ? "locked" : ""}" data-mid="${esc(m.id)}">
          ${D.pubLogo(m.publisher, 26)}<span class="mp-text"><b>${esc(m.title)}</b><small>${esc(m.desc)}</small></span>
          <span class="mp-tags">${m.reasoning ? `<i title="Can reason">${icon("brain")}</i>` : ""}${m.vision ? `<i title="Sees images">${icon("image")}</i>` : ""}${
            m.paid ? `<em class="tag paid">Paid</em>` : locked(m) ? `<em class="tag">${icon("lock")} Key</em>` : ""}</span></button>`).join("")).join("")
        || `<div style="padding:16px;color:var(--faint)">No models match.</div>`;
    };
    paint();
    $(".mp-search", dd).addEventListener("input", (e) => paint(e.target.value));
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mid]");
      if (!b) return;
      const m = MODELS.find((x) => x.id === b.dataset.mid);
      D.closeDropdown();
      if (locked(m)) return needKey(m);
      state.model = m.id;
      localStorage.setItem("drift.model", state.model);
      render();
    });
    D.dropdown.place(anchor, dd);
    setTimeout(() => $(".mp-search", dd).focus(), 20);
  }
  const EFFORTS = { low: "Low", medium: "Medium", high: "High" };
  const state = {
    model: (localStorage.getItem("drift.model") || "").replace(/^openai$/, "") || KILO_DEFAULT,
    effort: "medium",
    think: false,
    research: false,
    web: false,
    image: false,
    attachments: [],
    streaming: null, // AbortController
    sideCollapsed: false,
    filter: "",
  };
  let root = null; // mounted AI view element

  /* ---------------- Markdown ---------------- */
  function inline(s) {
    s = esc(s);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    s = s
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:;])/g, "$1<em>$2</em>")
      .replace(/~~([^~]+)~~/g, "<del>$1</del>")
      .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)(?:\s+&quot;[^)]*&quot;)?\)/g, '<img src="$2" alt="$1" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)(?:\s+&quot;[^)]*&quot;)?\)/g, '<a href="$2" data-open>$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" data-open>$2</a>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  }
  D.markdown = (src) => {
    const lines = String(src || "").replace(/\r/g, "").split("\n");
    let out = "", i = 0;
    while (i < lines.length) {
      const l = lines[i];
      const fence = /^```(\w*)/.exec(l);
      if (fence) {
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out += `<pre><button class="copy" data-copy>Copy</button><code>${esc(buf.join("\n"))}</code></pre>`;
        continue;
      }
      if (/^#{1,4}\s/.test(l)) {
        const n = l.match(/^#+/)[0].length;
        out += `<h${n}>${inline(l.slice(n).trim())}</h${n}>`;
        i++;
        continue;
      }
      if (/^(\*\*\*|---|___)\s*$/.test(l)) { out += "<hr>"; i++; continue; }
      if (/^>\s?/.test(l)) {
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
        out += `<blockquote>${inline(buf.join(" "))}</blockquote>`;
        continue;
      }
      if (/^\|.*\|\s*$/.test(l) && /^\|?\s*:?-+/.test(lines[i + 1] || "")) {
        const row = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        const head = row(l);
        i += 2;
        let body = "";
        while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) body += `<tr>${row(lines[i++]).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`;
        out += `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>`;
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
        const ordered = /^\s*\d/.test(l);
        const buf = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          buf.push(`<li>${inline(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ""))}</li>`);
          i++;
        }
        out += ordered ? `<ol>${buf.join("")}</ol>` : `<ul>${buf.join("")}</ul>`;
        continue;
      }
      if (!l.trim()) { i++; continue; }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|>|\s*([-*+]|\d+[.)])\s+|\|)/.test(lines[i])) buf.push(lines[i++]);
      if (!buf.length) buf.push(lines[i++]);
      out += `<p>${inline(buf.join("\n")).replace(/\n/g, "<br>")}</p>`;
    }
    return out;
  };
  // Copy buttons + links inside rendered markdown
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]");
    if (c) {
      navigator.clipboard.writeText(c.nextElementSibling.textContent);
      c.textContent = "Copied";
      setTimeout(() => (c.textContent = "Copy"), 1200);
      return;
    }
    const a = e.target.closest("a[data-open]");
    if (a) {
      e.preventDefault();
      D.openUrl(a.href);
    }
  });

  /* ---------------- API ---------------- */
  function systemPrompt(opts) {
    const name = D.profile()?.name;
    return [
      "You are Drift AI, a friendly, sharp assistant built into the Drift browser.",
      name ? `The user's name is ${name}.` : "",
      "Format answers with Markdown (headings, lists, code blocks) when it helps. Be accurate; say when you're unsure.",
      { low: "Keep answers short and direct.", medium: "", high: "Be thorough and careful; cover edge cases." }[opts.effort] || "",
      opts.think ? "Think through the problem step by step before giving the final answer, and show your reasoning briefly." : "",
      opts.research ? "This is a deep-research request: produce a well-organized report with sections, key findings, trade-offs, and a summary. Cite provided sources as [1], [2] when you use them." : "",
    ].filter(Boolean).join(" ");
  }

  /** Streams a completion; onToken(fullTextSoFar). No key: GPT-6 Luna on the free endpoint.
      With a key: any model on gen.pollinations.ai. Throws {rateLimit: seconds} when the free tier asks us to wait. */
  /* The free tier answers one request at a time per network, about one every 45s. Every keyless request
     (chat and search overviews) goes through this queue so they take turns instead of failing. */
  let freeChain = Promise.resolve(), freeReadyAt = 0;
  const GAP = 46e3;
  const abortErr = () => Object.assign(new Error("stopped"), { name: "AbortError" });
  async function freeTurn(opts) {
    for (let attempt = 0; attempt < 4; attempt++) {
      while (Date.now() < freeReadyAt) {
        if (opts.signal?.aborted) throw abortErr();
        opts.onWait && opts.onWait(Math.ceil((freeReadyAt - Date.now()) / 1000));
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (opts.signal?.aborted) throw abortErr();
      opts.onWait && opts.onWait(0);
      try {
        const out = await rawStream(opts);
        freeReadyAt = Date.now() + GAP;
        return out;
      } catch (e) {
        if (!e.rateLimit) { freeReadyAt = Date.now() + 3000; throw e; }
        freeReadyAt = Date.now() + e.rateLimit * 1000 + 1000;
      }
    }
    throw new Error("The free AI is busy. Try again in a minute, or add a free key in Settings → Drift AI.");
  }
  D.aiStream = async (opts) => {
    const id = opts.model || currentModel().id;
    if (isKilo(id) || !opts.model) {
      // Free models first; if this one is busy try Kilo's auto-pick, and only then the slow backup.
      for (const m of [isKilo(id) ? id : KILO_DEFAULT, "kilo-auto/free"]) {
        try { return await kiloStream({ ...opts, model: m }); }
        catch (e) { if (e.name === "AbortError") throw e; }
      }
    }
    if ((D.settings().aiKey || "").trim()) return rawStream(opts);
    const run = freeChain.catch(() => {}).then(() => freeTurn(opts));
    freeChain = run;
    return run;
  };

  async function kiloStream({ messages, model, signal, onToken }) {
    const r = await fetch(KILO_URL + "/chat/completions", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, messages, stream: true }) });
    if (!r.ok || !r.body) throw new Error("kilo " + r.status);
    const text = await readSSE(r, onToken);
    if (!text.trim()) throw new Error("kilo empty");
    return text;
  }
  async function readSSE(r, onToken) {
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n");
      buf = parts.pop();
      for (const line of parts) {
        const m = /^data:\s*(.*)$/.exec(line.trim());
        if (!m || m[1] === "[DONE]") continue;
        try {
          const d = JSON.parse(m[1]).choices?.[0]?.delta?.content;
          if (d) { text += d; onToken && onToken(text); }
        } catch { /* partial line */ }
      }
    }
    return text;
  }

  async function rawStream({ messages, model, signal, onToken }) {
    const key = (D.settings().aiKey || "").trim();
    const headers = { "Content-Type": "application/json" };
    let url = "https://text.pollinations.ai/openai", body = { model: "openai", messages, stream: true };
    if (key) {
      headers.Authorization = "Bearer " + key;
      url = "https://gen.pollinations.ai/v1/chat/completions";
      body = { model: model || currentModel().id, messages, stream: true };
    }
    const r = await fetch(url, { method: "POST", headers, signal, body: JSON.stringify(body) });
    if (!r.ok || !r.body) {
      let msg = "";
      try { const j = await r.json(); msg = j.error?.message || j.message || (typeof j.error === "string" ? j.error : ""); } catch {}
      if (r.status === 402 || r.status === 429 || /free limit|rate/i.test(msg)) {
        const secs = +(/after\s+(\d+)\s*s/i.exec(msg)?.[1] || /(\d+)\s*s(?:ec|\b)/.exec(msg)?.[1] || 45);
        throw Object.assign(new Error(msg || "Free limit reached"), { rateLimit: Math.min(secs, 90) });
      }
      if (!key && r.status === 400) throw Object.assign(new Error(msg), { rateLimit: 5 }); // free endpoint hiccup: try again shortly
      if (r.status === 401) throw new Error(key ? "That Pollinations key didn't work — check it in Settings → Drift AI." : "This model needs a key.");
      throw new Error(msg || "The AI service didn't answer (" + r.status + ").");
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n");
      buf = parts.pop();
      for (const line of parts) {
        const m = /^data:\s*(.*)$/.exec(line.trim());
        if (!m || m[1] === "[DONE]") continue;
        try {
          const d = JSON.parse(m[1]).choices?.[0]?.delta?.content;
          if (d) { text += d; onToken && onToken(text); }
        } catch { /* partial line */ }
      }
    }
    return text;
  }
  D.aiHasKey = hasKey;

  /* ---------------- Chats ---------------- */
  const chats = () => D.profile().chats;
  const activeChat = () => chats().find((c) => c.id === D.profile().activeChat) || null;
  function newChat() {
    D.profile().activeChat = null;
    D.save();
    render();
    setTimeout(() => $("textarea", root)?.focus(), 30);
  }
  function ensureChat(firstText) {
    let c = activeChat();
    if (!c) {
      c = { id: D.uid(), title: firstText.slice(0, 48) || "New chat", messages: [], updated: Date.now() };
      chats().unshift(c);
      D.profile().activeChat = c.id;
    }
    return c;
  }

  /* ---------------- Sending ---------------- */
  async function send(textArg) {
    const ta = root && $("textarea", root);
    let text = (textArg ?? ta?.value ?? "").trim();
    let imageMode = state.image;
    if (/^\/image\s+/i.test(text)) { imageMode = true; text = text.replace(/^\/image\s+/i, ""); }
    if (!text && !state.attachments.length) return;
    if (state.streaming) return;
    const chat = ensureChat(text);
    const atts = state.attachments.splice(0);
    const userMsg = { id: D.uid(), role: "user", content: text, files: atts.map((a) => ({ name: a.name, size: a.size })) };
    chat.messages.push(userMsg);
    chat.updated = Date.now();
    if (ta) ta.value = "";
    const bot = { id: D.uid(), role: "assistant", content: "", pending: true };
    chat.messages.push(bot);
    D.save();
    render();

    // Image generation mode
    if (imageMode) {
      const seed = Math.floor(Math.random() * 1e9);
      bot.image = `https://image.pollinations.ai/prompt/${encodeURIComponent(text)}?width=1024&height=1024&nologo=true&seed=${seed}`;
      bot.content = `Here's an image of **${text}**.`;
      bot.pending = false;
      D.save();
      render();
      return;
    }

    // Build the request
    const ctrl = new AbortController();
    state.streaming = ctrl;
    updateSendBtn();
    let extra = "";
    if (atts.length) extra += atts.map((a) => `\n\n[Attached file: ${a.name}]\n\`\`\`\n${a.text}\n\`\`\``).join("");
    if (state.web || state.research) {
      try {
        setPendingLabel(bot.id, "Searching the web…");
        const { results } = await D.searchResults(text, "bing");
        bot.sources = results.slice(0, state.research ? 8 : 5).map((r) => ({ title: r.title, url: r.url }));
        extra += "\n\nWeb results:\n" + results.slice(0, state.research ? 8 : 5).map((r, i) => `[${i + 1}] ${r.title} — ${r.url}\n${r.snippet}`).join("\n");
      } catch { /* answer without */ }
    }
    const history = chat.messages
      .filter((m) => m !== bot && m !== userMsg && !m.error)
      .slice(-16)
      .map((m) => ({ role: m.role, content: m.image ? `[Generated an image: ${m.content}]` : m.content }));
    const messages = [
      { role: "system", content: systemPrompt(state) },
      ...history,
      { role: "user", content: (text || "Look at the attached file.") + extra },
    ];
    let started = Date.now(), waiting = 0;
    const waitTick = setInterval(() => {
      if (!bot.pending) return clearInterval(waitTick);
      if (waiting > 0) { started = Date.now(); return setPendingLabel(bot.id, `Waiting for a free AI — ${waiting}s`); }
      const sec = Math.round((Date.now() - started) / 1000);
      setPendingLabel(bot.id, `${currentModel().title} is thinking… ${sec}s`);
    }, 500);
    setPendingLabel(bot.id, `${currentModel().title} is thinking…`);
    try {
      await D.aiStream({
        messages,
        model: state.model,
        signal: ctrl.signal,
        onWait: (sec) => { waiting = sec; },
        onToken: (full) => { bot.content = full; bot.pending = false; paintMessage(bot); },
      });
      if (!bot.content) bot.content = "_No answer came back. Try again._";
    } catch (e) {
      if (e.name !== "AbortError") {
        bot.content = bot.content || "⚠️ " + (e.message || "Something went wrong.");
        bot.error = !bot.content;
      }
    } finally {
      clearInterval(waitTick);
      bot.pending = false;
      delete bot.label;
      state.streaming = null;
      chat.updated = Date.now();
      D.save();
      render();
    }
  }

  function setPendingLabel(id, label) {
    const m = activeChat()?.messages.find((x) => x.id === id);
    if (m) m.label = label;
    const el = root && $(`[data-mid="${id}"] .pending-label`, root);
    if (el) el.textContent = label;
  }

  function paintMessage(m) {
    const el = root && $(`[data-mid="${m.id}"] .md`, root);
    if (!el) return;
    el.innerHTML = D.markdown(m.content);
    const sc = $(".ai-scroll", root);
    if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < 200) sc.scrollTop = sc.scrollHeight;
  }

  function regenerate() {
    const c = activeChat();
    if (!c || state.streaming) return;
    while (c.messages.length && c.messages[c.messages.length - 1].role === "assistant") c.messages.pop();
    const last = c.messages.pop();
    if (last) send(last.content);
  }

  /* ---------------- File cards ---------------- */
  const FILE_KINDS = {
    html: ["HTML", "#e8603c"], htm: ["HTML", "#e8603c"], css: ["CSS", "#3b82f6"], js: ["JavaScript", "#eab308"], ts: ["TypeScript", "#3178c6"],
    jsx: ["React", "#22b8cf"], tsx: ["React", "#22b8cf"], json: ["JSON", "#a3a3a3"], py: ["Python", "#3776ab"], md: ["Markdown", "#9a93b4"],
    txt: ["Text", "#9a93b4"], csv: ["Spreadsheet", "#16a34a"], java: ["Java", "#f97316"], c: ["C", "#64748b"], cpp: ["C++", "#64748b"],
    cs: ["C#", "#8b5cf6"], go: ["Go", "#06b6d4"], rs: ["Rust", "#ea580c"], sh: ["Shell", "#22c55e"], xml: ["XML", "#f59e0b"], svg: ["SVG", "#f59e0b"],
  };
  const fileInfo = (f) => {
    const name = typeof f === "string" ? f : f.name;
    const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, ""])[1].toLowerCase();
    const [kind, color] = FILE_KINDS[ext] || [ext ? ext.toUpperCase() : "File", "#8b5cf6"];
    const size = typeof f === "object" && f.size ? (f.size < 1024 ? f.size + " B" : f.size < 1048576 ? Math.round(f.size / 1024) + " KB" : (f.size / 1048576).toFixed(1) + " MB") : "";
    return { name, ext, kind, color, size };
  };
  /** A file card: colored type tile, file name, and "HTML · 12 KB". */
  const fileCard = (f, extra = "") => {
    const i = fileInfo(f);
    return `<div class="file-card" title="${esc(i.name)}"><span class="fc-ic" style="--fc:${i.color}">${icon("code")}<em>${esc((i.ext || "file").slice(0, 4))}</em></span>
      <span class="fc-text"><b>${esc(i.name)}</b><small>${esc(i.kind)}${i.size ? " · " + i.size : ""}</small></span>${extra}</div>`;
  };

  /* ---------------- Rendering ---------------- */
  function messageHtml(m, isLast) {
    if (m.role === "user")
      return `<div class="msg user" data-mid="${m.id}">${m.files?.length ? `<div class="msg-files">${m.files.map((f) => fileCard(f)).join("")}</div>` : ""}${
        m.content ? `<div class="bubble">${esc(m.content)}</div>` : ""}</div>`;
    const sources = m.sources?.length
      ? `<div class="sources">${m.sources.map((s, i) => `<a href="${esc(s.url)}" data-open title="${esc(s.title)}"><img src="${D.favicon(s.url)}" alt=""><span>${i + 1}. ${esc(D.host(s.url))}</span></a>`).join("")}</div>`
      : "";
    const body = m.pending ? `<div class="pending-row"><div class="thinking"><i></i><i></i><i></i></div><span class="pending-label">${esc(m.label || "")}</span></div>` : D.markdown(m.content);
    const img = m.image ? `<img class="gen" src="${esc(m.image)}" alt="${esc(m.content)}" loading="lazy">` : "";
    return `<div class="msg bot" data-mid="${m.id}"><div class="avatar">${icon("sparkles")}</div><div class="body">${sources}<div class="md">${body}</div>${img}
      <div class="meta"><button data-act="copy" title="Copy">${icon("copy")}</button>${
        isLast ? `<button data-act="regen" title="Regenerate">${icon("regen")}</button>` : ""
      }${m.image ? `<button data-act="openimg" title="Open image">${icon("ext")}</button>` : ""}</div></div></div>`;
  }

  function sideHtml() {
    const q = state.filter.toLowerCase();
    const list = chats().filter((c) => !q || c.title.toLowerCase().includes(q));
    const today = new Date().setHours(0, 0, 0, 0);
    const groups = { Today: [], Earlier: [] };
    list.forEach((c) => (c.updated >= today ? groups.Today : groups.Earlier).push(c));
    const act = D.profile().activeChat;
    let items = "";
    for (const [g, arr] of Object.entries(groups)) {
      if (!arr.length) continue;
      items += `<div class="chat-group">${g}</div>` + arr.map((c) =>
        `<div class="chat-item ${c.id === act ? "active" : ""}" data-chat="${c.id}" role="button" tabindex="0">${icon("chat")}<span class="t">${esc(c.title)}</span>
          <button class="del" data-ren="${c.id}" title="Rename">${icon("edit")}</button><button class="del" data-del="${c.id}" title="Delete">${icon("trash")}</button></div>`
      ).join("");
    }
    if (!items) items = `<div style="color:var(--faint);font-size:13px;padding:14px 10px">${q ? "No chats match." : "Your chats will show up here."}</div>`;
    return `<div class="ai-side-head"><span>CHATS</span><button class="icon-btn" data-act="collapse" title="Hide sidebar">${icon("x")}</button></div>
      <button class="btn-primary" data-act="new">${icon("plus")} New chat</button>
      <input class="chat-search" placeholder="Search chats" value="${esc(state.filter)}">
      <div class="chat-list">${items}</div>`;
  }

  function composerHtml() {
    const model = currentModel();
    const atts = state.attachments.map((a, i) => fileCard(a, `<button class="fc-rm" data-rm-att="${i}" title="Remove">${icon("x")}</button>`)).join("");
    return `<div class="composer">
      <div class="composer-row">
        <button class="pill" data-act="model">${D.pubLogo(model.publisher, 18)}${esc(model.title)}${icon("chev", "chev")}</button>
        <button class="pill" data-act="effort">${icon("zap")}Effort: <span class="v">${EFFORTS[state.effort]}</span>${icon("chev", "chev")}</button>
        ${state.image ? `<button class="pill on" data-act="image">${icon("image")}Image mode ${icon("x")}</button>` : ""}
        ${state.web ? `<button class="pill on" data-act="web">${icon("globe")}Web search ${icon("x")}</button>` : ""}
      </div>
      ${atts ? `<div class="attachments">${atts}</div>` : ""}
      <textarea rows="1" placeholder="${state.image ? "Describe an image to create…" : "Message Drift…"}"></textarea>
      <div class="composer-row">
        <button class="pill" data-act="tools">${icon("plus")}Tools</button>
        <button class="pill" data-act="attach">${icon("clip")}Attach</button>
        <button class="pill ${state.think ? "on" : ""}" data-act="think">${icon("brain")}Think</button>
        <button class="pill ${state.research ? "on" : ""}" data-act="research">${icon("search")}Deep research</button>
        <button class="pill" data-act="mic" title="Voice input">${icon("mic")}</button>
        <button class="send-btn" data-act="send" title="Send">${icon("send")}</button>
      </div>
      <input type="file" hidden multiple data-file accept=".txt,.md,.js,.ts,.py,.html,.css,.json,.csv,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sh,.xml,.yml,.yaml,.sql,.lua,.swift,.kt,text/*">
    </div>`;
  }

  function render() {
    if (!root || !root.isConnected) return;
    const p = D.profile();
    const chat = activeChat();
    const empty = !chat || !chat.messages.length;
    const first = (p.name || "there").split(" ")[0];
    const sc = $(".ai-scroll", root);
    const keepScroll = sc ? sc.scrollTop : 0;
    const draft = $("textarea", root)?.value || "";

    root.innerHTML = `<div class="ai-shell">
      <aside class="ai-side ${state.sideCollapsed ? "collapsed" : ""}">${sideHtml()}</aside>
      <section class="ai-main ${empty ? "empty-chat" : ""}">
        <div class="ai-main-top">
          <div class="left">${state.sideCollapsed ? `<button class="icon-btn" data-act="expand" title="Show chats">${icon("sidebar")}</button>` : ""}</div>
          <span class="ai-badge">${icon("sparkles")} Drift AI <span class="ai-badge-model">· ${esc(currentModel().title)}</span></span>
        </div>
        <div class="ai-scroll">
          ${empty
            ? `<div class="ai-hero"><h1>Hello <span class="name">${esc(first)}</span>,<span class="sub">what can I help you with?</span></h1>
                <p>Ask anything, think deeply, or run deep research — your Drift assistant.</p></div>
                <div class="composer-slot"></div>
                <div class="ai-suggestions">${["Explain how black holes form", "Help me study for a biology test", "Write a short story about a lighthouse", "Make a beginner workout plan"]
                  .map((s) => `<button data-suggest="${esc(s)}">${esc(s)}</button>`).join("")}</div>
                <div class="create-title">What do you want to create?</div>
                <div class="create-grid">
                  <button class="create-card" data-create="image"><div class="ic">${icon("image")}</div><b>Image</b><span>Generate pictures</span></button>
                  <button class="create-card" data-create="code"><div class="ic">${icon("code")}</div><b>Code</b><span>Build and debug</span></button>
                  <button class="create-card" data-create="write"><div class="ic">${icon("pen")}</div><b>Writing</b><span>Essays and stories</span></button>
                  <button class="create-card" data-create="learn"><div class="ic">${icon("book")}</div><b>Learn</b><span>Explain anything</span></button>
                </div>`
            : `<div class="messages">${chat.messages.map((m, i) => messageHtml(m, i === chat.messages.length - 1)).join("")}</div>`}
        </div>
        ${empty ? "" : `<div class="composer-wrap"></div>`}
      </section></div>`;

    const slot = $(empty ? ".composer-slot" : ".composer-wrap", root);
    slot.innerHTML = composerHtml();
    const ta = $("textarea", root);
    ta.value = draft;
    autosize(ta);
    updateSendBtn();
    const ns = $(".ai-scroll", root);
    ns.scrollTop = empty ? keepScroll : ns.scrollHeight;
  }

  function autosize(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 240) + "px";
  }

  function updateSendBtn() {
    const b = root && $(".send-btn", root);
    if (!b) return;
    b.innerHTML = state.streaming ? icon("stop") : icon("send");
    b.title = state.streaming ? "Stop" : "Send";
  }

  /* ---------------- Mic ---------------- */
  let rec = null;
  function toggleMic(btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return D.toast("Voice input isn't supported in this browser.", "mic");
    if (rec) { rec.stop(); return; }
    const ta = $("textarea", root);
    const base = ta.value ? ta.value + " " : "";
    rec = new SR();
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (e) => {
      ta.value = base + Array.from(e.results).map((r) => r[0].transcript).join("");
      autosize(ta);
    };
    rec.onend = () => { rec = null; btn.classList.remove("rec"); };
    rec.onerror = (e) => D.toast("Mic: " + (e.error || "error"), "mic");
    rec.start();
    btn.classList.add("rec");
  }

  /* ---------------- Events ---------------- */
  function bind(el) {
    el.addEventListener("click", (e) => {
      const t = e.target.closest("[data-act],[data-chat],[data-del],[data-ren],[data-suggest],[data-create],[data-rm-att]");
      if (!t) return;
      if (t.dataset.del) {
        e.stopPropagation();
        const p = D.profile();
        p.chats = p.chats.filter((c) => c.id !== t.dataset.del);
        if (p.activeChat === t.dataset.del) p.activeChat = null;
        D.save();
        return render();
      }
      if (t.dataset.ren) {
        e.stopPropagation();
        const c = chats().find((x) => x.id === t.dataset.ren);
        return D.prompt("Rename chat", [{ name: "title", label: "Title", value: c.title }], (v) => {
          c.title = v.title || c.title;
          D.save();
          render();
        });
      }
      if (t.dataset.chat) {
        D.profile().activeChat = t.dataset.chat;
        D.save();
        return render();
      }
      if (t.dataset.suggest) return send(t.dataset.suggest);
      if (t.dataset.rmAtt) {
        state.attachments.splice(+t.dataset.rmAtt, 1);
        return render();
      }
      if (t.dataset.create) {
        const kind = t.dataset.create;
        const ta = $("textarea", root);
        if (kind === "image") { state.image = true; render(); }
        else {
          ta.value = { code: "Help me write code that ", write: "Write a ", learn: "Explain like I'm new to it: " }[kind];
        }
        const nta = $("textarea", root);
        nta.focus();
        nta.setSelectionRange(nta.value.length, nta.value.length);
        return;
      }
      const a = t.dataset.act;
      const msgEl = t.closest("[data-mid]");
      switch (a) {
        case "new": return newChat();
        case "collapse": state.sideCollapsed = true; return render();
        case "expand": state.sideCollapsed = false; return render();
        case "send": return state.streaming ? state.streaming.abort() : send();
        case "think": state.think = !state.think; return t.classList.toggle("on", state.think);
        case "research": state.research = !state.research; return t.classList.toggle("on", state.research);
        case "web": state.web = false; return render();
        case "image": state.image = false; return render();
        case "attach": return $("[data-file]", root).click();
        case "mic": return toggleMic(t);
        case "model":
          return modelPicker(t);
        case "effort":
          return D.dropdown(t, Object.entries(EFFORTS).map(([k, v]) => ({ label: v, checked: k === state.effort, onClick: () => { state.effort = k; render(); } })));
        case "tools":
          return D.dropdown(t, [
            { label: "Web search", icon: "globe", checked: state.web, onClick: () => { state.web = !state.web; render(); } },
            { label: "Create image", icon: "image", checked: state.image, onClick: () => { state.image = !state.image; render(); } },
            { sep: true },
            { label: "Clear this chat", icon: "trash", onClick: () => { const c = activeChat(); if (c) { c.messages = []; D.save(); render(); } } },
          ]);
        case "copy": {
          const m = activeChat()?.messages.find((x) => x.id === msgEl.dataset.mid);
          navigator.clipboard.writeText(m?.content || "");
          return D.toast("Copied", "copy", 1200);
        }
        case "regen": return regenerate();
        case "openimg": {
          const m = activeChat()?.messages.find((x) => x.id === msgEl.dataset.mid);
          return m?.image && D.openUrl(m.image);
        }
      }
    });
    el.addEventListener("keydown", (e) => {
      if (e.target.matches("textarea") && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        state.streaming ? null : send();
      }
      if (e.target.matches(".chat-item") && e.key === "Enter") e.target.click();
    });
    el.addEventListener("input", (e) => {
      if (e.target.matches("textarea")) autosize(e.target);
      if (e.target.matches(".chat-search")) {
        state.filter = e.target.value;
        const pos = e.target.selectionStart;
        $(".ai-side", root).innerHTML = sideHtml();
        const s = $(".chat-search", root);
        s.focus();
        s.setSelectionRange(pos, pos);
      }
    });
    el.addEventListener("change", async (e) => {
      if (!e.target.matches("[data-file]")) return;
      for (const f of e.target.files) {
        if (f.type.startsWith("image/")) { D.toast("Images can't be read by this model yet — try a text or code file.", "image"); continue; }
        if (f.size > 400000) { D.toast(`${f.name} is too big (max 400 KB).`, "clip"); continue; }
        state.attachments.push({ name: f.name, size: f.size, text: (await f.text()).slice(0, 60000) });
      }
      render();
    });
  }

  /* ---------------- Public ---------------- */
  D.ai = {
    /** Make the next AI view open on a new chat (past chats stay in the sidebar). */
    startFresh() { if (!state.streaming) { D.profile().activeChat = null; D.save(); } },
    newChat() { if (!state.streaming) newChat(); },
    mount(container) {
      // A reply that was still loading when the page closed can never finish: mark it so it isn't stuck on "…".
      if (!state.streaming) chats().forEach((c) => c.messages.forEach((m) => {
        if (m.pending) { m.pending = false; delete m.label; }
      }));
      // Drop replies that never got any text (stuck or interrupted), and old notes about them.
      if (!state.streaming) chats().forEach((c) => (c.messages = c.messages.filter((m) => !(m.role !== "user" && (!m.content || /^_This reply was interrupted/.test(m.content))))));
      D.save();
      root = html(`<div class="ai-view view"></div>`);
      container.appendChild(root);
      bind(root);
      render();
      if (!loadModels.started) { loadModels.started = true; loadModels(); }
      setTimeout(() => $("textarea", root)?.focus(), 50);
    },
    /** Open a fresh chat and send a prompt (used by "Ask Drift AI"). */
    ask(text) {
      D.profile().activeChat = null;
      D.save();
      setTimeout(() => send(text), 0);
    },
    /** Stream a short overview of search results into el. */
    async overview(q, results, el) {
      const ctx = results.slice(0, 6).map((r, i) => `[${i + 1}] ${r.title}: ${r.snippet}`).join("\n");
      try {
        await D.aiStream({
          model: KILO_DEFAULT,
          messages: [
            { role: "system", content: "You write a concise, helpful overview (3-5 sentences or a few bullets) answering a search query using the provided results. Use Markdown. Cite like [1]." },
            { role: "user", content: `Query: ${q}\n\nResults:\n${ctx}` },
          ],
          onWait: (sec) => { if (sec > 0) el.innerHTML = `<div class="pending-row"><div class="thinking"><i></i><i></i><i></i></div><span class="pending-label">Waiting for the AI — ${sec}s</span></div>`; else el.innerHTML = `<div class="pending-row"><div class="thinking"><i></i><i></i><i></i></div><span class="pending-label">Writing an overview…</span></div>`; },
          onToken: (t) => (el.innerHTML = D.markdown(t)),
        });
      } catch (e) {
        console.warn("Drift: AI overview failed", e);
        el.innerHTML = `<span style="color:var(--muted)">${esc(e.message || "Overview isn't available right now.")}</span> <button class="chip-btn" data-retry style="margin-top:10px">${icon("regen")} Try again</button>`;
        $("[data-retry]", el).onclick = () => D.ai.overview(q, results, el);
      }
    },
  };
})(window.Drift);
