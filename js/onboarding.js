/* Drift — first-run setup, profile picker, What's new, and the split-flap logo. */
(function (D) {
  "use strict";
  const { $, $$, esc, icon, html } = D;

  /* ---------------- Split-flap logo ---------------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  /** Renders tiles into el and flips each through random letters before landing. accentFrom = index where accent color starts. */
  D.flipLogo = (el, text = "DRIFT", accentFrom = 3, small = false) => {
    el.className = "flip-logo" + (small ? " small" : "");
    el.innerHTML = [...text].map((ch, i) => `<div class="tile ${i >= accentFrom ? "accent" : ""}">${ch === " " ? "&nbsp;" : ""}</div>`).join("");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    $$(".tile", el).forEach((tile, i) => {
      const target = text[i];
      if (reduce) return (tile.textContent = target);
      let n = 0;
      const total = 8 + i * 4;
      const step = () => {
        if (!tile.isConnected) return;
        n++;
        tile.classList.remove("flip");
        void tile.offsetWidth;
        tile.classList.add("flip");
        tile.textContent = n >= total ? target : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        if (n < total) setTimeout(step, 55 + n * 2);
      };
      setTimeout(step, 120 + i * 60);
    });
  };

  /* ---------------- What's new ---------------- */
  D.WHATS_NEW = [
    { icon: "search", t: "Drift Search", d: "Web, images, videos and news in Drift's own UI, with instant answers and an AI overview. No keys." },
    { icon: "sparkles", t: "Drift AI", d: "Free real models — NVIDIA Nemotron, Z.ai GLM, Meta Muse and more — with chats, file attachments, Think and Deep research." },
    { icon: "layers", t: "Real tabs", d: "Open sites in Drift tabs with back, forward and reload — or pop them out." },
    { icon: "palette", t: "Make it yours", d: "6 themes, light/dark, cursor-reactive Waves, and image or video wallpapers." },
    { icon: "users", t: "Profiles", d: "Everyone gets their own chats, shortcuts and settings." },
    { icon: "shield", t: "Privacy tools", d: "Tab cloak plus about:blank and blob: tabs." },
  ];
  const wnHtml = () => `<div class="whatsnew">${D.WHATS_NEW.map((w) => `<div class="wn-item"><div class="ic">${icon(w.icon)}</div><div><b>${esc(w.t)}</b><span>${esc(w.d)}</span></div></div>`).join("")}</div>`;
  D.showWhatsNew = () => D.modal({ title: `What's new in Drift ${D.VERSION}`, html: wnHtml(), wide: true, actions: [{ label: "Nice", primary: true }] });

  /* ---------------- Flow ---------------- */
  const ov = () => $("#onboarding");
  let st = null; // { step, draft, steps, dir }

  function preview() {
    const r = document.documentElement;
    r.dataset.theme = st.draft.theme;
    r.dataset.mode = "dark";
    D.bg.apply(Object.assign(D.defaultSettings(), { theme: st.draft.theme, anim: st.draft.anim }));
  }

  function show() {
    $("#browser").hidden = true;
    ov().hidden = false;
  }
  function hide() {
    ov().hidden = true;
    ov().innerHTML = "";
  }

  const STEPS = {
    welcome: () => `
      <div class="ob-welcome">
        <div data-logo></div>
        <div class="ob-kicker" style="justify-content:center;display:flex">${icon("sparkles")} Welcome</div>
        <h1 class="ob-title">Meet Drift</h1>
        <p class="ob-sub">A fast, good-looking browser that lives right in a tab. Let's set it up — it takes about 30 seconds.</p>
        <div class="not-bypass">${icon("info")}<span><b>Not a school bypass.</b> Drift is a normal browser — it doesn't get around school or network filters.</span></div>
      </div>`,
    profile: () => `
      <div class="ob-kicker">${icon("user")} Step 1 · Profile</div>
      <h1 class="ob-title">What should we call you?</h1>
      <p class="ob-sub">Your profile keeps your chats, shortcuts and settings separate from anyone else using this computer.</p>
      <label class="field-label">Name</label>
      <input class="big-input" data-name maxlength="32" placeholder="Your name" value="${esc(st.draft.name)}">
      <label class="field-label">Profile picture</label>
      <div class="profile-row">
        <div class="avatar-lg xl" data-av style="background:${st.draft.color}">${D.avatar(st.draft)}</div>
        <div class="av-grid">${D.AVATARS.map((u) => `<button class="av-pick ${st.draft.photo === u ? "active" : ""}" data-photo="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join("")}
          <label class="av-pick upload" title="Upload your own">${icon("upload")}<input type="file" accept="image/*" hidden data-obphoto></label>
          <button class="av-pick letter ${st.draft.photo ? "" : "active"}" data-photo="" title="Just my initial" style="background:${st.draft.color}">${esc((st.draft.name[0] || "?").toUpperCase())}</button></div>
      </div>
      <div class="color-dots" style="margin-top:12px">${D.AVATAR_COLORS.map((c) => `<button class="color-dot ${c === st.draft.color ? "active" : ""}" style="background:${c}" data-color="${c}"></button>`).join("")}</div>`,
    look: () => `
      <div class="ob-kicker">${icon("palette")} Step 2 · Look</div>
      <h1 class="ob-title">Pick your vibe</h1>
      <p class="ob-sub">You can change all of this later in Settings, including uploading your own wallpaper.</p>
      <label class="field-label">Theme</label>
      <div class="opt-grid three">${Object.entries(D.THEMES).map(([k, t]) => `<button class="opt ${st.draft.theme === k ? "active" : ""}" data-theme="${k}">${t.name}<span class="swatches">${t.sw.map((c) => `<i style="background:${c}"></i>`).join("")}</span></button>`).join("")}</div>
      <label class="field-label" style="margin-top:20px">Background</label>
      <div class="opt-grid three">${Object.entries(D.ANIMS).map(([k, a]) => `<button class="opt center ${st.draft.anim === k ? "active" : ""}" data-anim="${k}">${icon(a.icon)} ${a.name}</button>`).join("")}</div>`,
    search: () => `
      <div class="ob-kicker">${icon("search")} Step 3 · Search</div>
      <h1 class="ob-title">Power Drift Search</h1>
      <p class="ob-sub">Drift Search runs on a real search engine. Bing's results show right inside Drift; the others open their own results page. Switch any time from the search bar.</p>
      <div class="opt-grid">${Object.entries(D.ENGINES).map(([k, e]) => `<button class="opt ${st.draft.engine === k ? "active" : ""}" data-engine="${k}">
        <span class="oico">${D.engineLogo(k, 26)}</span>
        <span class="otext">${e.name}${k === "bing" ? " · Recommended" : ""}<small>${esc(e.desc)}</small></span></button>`).join("")}</div>`,
    news: () => `
      <div class="ob-kicker">${icon("gift")} Step 4 · What's new</div>
      <h1 class="ob-title">What's new in Drift ${D.VERSION}</h1>
      <p class="ob-sub">Here's what you can do.</p>
      ${wnHtml()}`,
    done: () => `
      <div class="ob-final">
        <div data-logo style="display:flex;justify-content:center;margin-bottom:28px"></div>
        <h1>The <em>web</em> is here.</h1>
        <p>You're all set${st.draft.name ? ", " + esc(st.draft.name.split(" ")[0]) : ""}. Start searching, chatting, or just drifting.</p>
        <button class="btn-primary" data-next>${icon("compass")} Start browsing</button>
      </div>`,
  };

  function renderStep() {
    const key = st.steps[st.step];
    const isLast = st.step === st.steps.length - 1;
    const dots = st.steps.map((_, i) => `<i class="${i === st.step ? "on" : ""}"></i>`).join("");
    ov().innerHTML = `<div class="ob-card"><div class="ob-step ${st.dir < 0 ? "back" : ""}">${STEPS[key]()}</div>
      ${isLast ? "" : `<div class="ob-foot"><div class="ob-dots">${dots}</div><div class="ob-actions">
        ${st.step > 0 ? `<button class="btn-ghost" data-back>${icon("left")} Back</button>` : ""}
        <button class="btn-primary" data-next>${key === "welcome" ? "Get started" : "Continue"} ${icon("right")}</button></div></div>`}</div>`;
    const logo = $("[data-logo]", ov());
    if (logo) D.flipLogo(logo, "DRIFT", 3, key === "done");
    const name = $("[data-name]", ov());
    if (name) setTimeout(() => name.focus(), 50);
  }

  function next() {
    const key = st.steps[st.step];
    if (key === "profile" && !st.draft.name.trim()) {
      const n = $("[data-name]", ov());
      n.focus();
      n.style.borderColor = "#ff7b8a";
      return;
    }
    if (st.step === st.steps.length - 1) return finish();
    st.dir = 1;
    st.step++;
    renderStep();
  }

  function finish() {
    const d = st.draft;
    let p = st.replay ? D.profile() : null;
    if (!p) {
      p = D.newProfile(d.name.trim(), d.color);
      D.store.profiles.push(p);
    } else {
      p.name = d.name.trim() || p.name;
      p.color = d.color;
    }
    p.photo = d.photo || "";
    Object.assign(p.settings, { theme: d.theme, anim: d.anim, engine: d.engine, seenVersion: D.VERSION });
    D.store.current = p.id;
    D.save();
    hide();
    D.boot();
  }

  function bindOnce() {
    if (ov().dataset.bound) return;
    ov().dataset.bound = "1";
    ov().addEventListener("click", (e) => {
      const t = e.target.closest("button, [data-pick]");
      if (!t || !st) return;
      if (t.dataset.pick) return choose(t.dataset.pick);
      if (t.hasAttribute("data-next")) return next();
      if (t.hasAttribute("data-back")) { st.dir = -1; st.step--; return renderStep(); }
      if (t.dataset.color) { st.draft.color = t.dataset.color; return renderStep(); }
      if (t.dataset.photo !== undefined) { st.draft.photo = t.dataset.photo; return renderStep(); }
      if (t.dataset.theme) { st.draft.theme = t.dataset.theme; preview(); return renderStep(); }
      if (t.dataset.anim) { st.draft.anim = t.dataset.anim; preview(); return renderStep(); }
      if (t.dataset.engine) { st.draft.engine = t.dataset.engine; return renderStep(); }
    });
    ov().addEventListener("change", async (e) => {
      if (!e.target.matches("[data-obphoto]") || !e.target.files[0]) return;
      try { st.draft.photo = await D.squareImage(e.target.files[0]); renderStep(); } catch { D.toast("Couldn't read that image.", "x"); }
    });
    ov().addEventListener("input", (e) => {
      if (!e.target.matches("[data-name]")) return;
      st.draft.name = e.target.value;
      e.target.style.borderColor = "";
      const av = $("[data-av]", ov());
      if (av) av.innerHTML = D.avatar(st.draft);
    });
    ov().addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches("[data-name]")) next();
    });
  }

  function choose(id) {
    if (id === "__new") return D.onboarding.start({ newProfile: true });
    D.store.current = id;
    D.save();
    location.reload();
  }

  D.onboarding = {
    /** opts: { newProfile, replay } */
    start(opts = {}) {
      bindOnce();
      const cur = opts.replay ? D.profile() : null;
      st = {
        step: 0,
        dir: 1,
        replay: !!opts.replay,
        steps: opts.newProfile ? ["profile", "look", "done"] : ["welcome", "profile", "look", "news", "done"],
        draft: {
          name: cur?.name || "",
          color: cur?.color || D.AVATAR_COLORS[D.store.profiles.length % D.AVATAR_COLORS.length],
          photo: cur?.photo || "",
          theme: cur?.settings.theme || "drift",
          anim: cur?.settings.anim || "waves",
          engine: D.engineKey(cur?.settings.engine),
        },
      };
      preview();
      show();
      renderStep();
    },
    pickProfile() {
      bindOnce();
      st = { step: 0, steps: [], draft: {} };
      show();
      ov().innerHTML = `<div class="ob-card"><div class="ob-step" style="text-align:center">
        <div class="ob-kicker" style="justify-content:center;display:flex">${icon("users")} Profiles</div>
        <h1 class="ob-title">Who's browsing?</h1>
        <p class="ob-sub">Pick a profile to continue.</p>
        <div class="profile-pick">${D.store.profiles.map((p) => `<button class="profile-card" data-pick="${p.id}"><div class="avatar-lg" style="background:${p.color}">${D.avatar(p)}</div>${esc(p.name)}</button>`).join("")}
          <button class="profile-card new" data-pick="__new"><div class="avatar-lg">${icon("plus")}</div>Add profile</button></div>
        ${D.profile() ? `<button class="btn-ghost" data-pick="${D.store.current}">Cancel</button>` : ""}
      </div></div>`;
    },
  };
})(window.Drift);
