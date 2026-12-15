/* Drift — appearance, tab cloak, auto cloak, and the Settings page. */
(function (D) {
  "use strict";
  const { $, $$, esc, icon, html } = D;

  D.THEMES = {
    drift: { name: "Drift", sw: ["#b794ff", "#16101f", "#efe7ff"] },
    forest: { name: "Forest", sw: ["#6fdc9f", "#0f1a14", "#dcfbe9"] },
    indigo: { name: "Indigo", sw: ["#8b9bff", "#10121f", "#e7eaff"] },
    crimson: { name: "Crimson", sw: ["#ff8585", "#1c0f10", "#ffe4e4"] },
    ocean: { name: "Ocean", sw: ["#6fd0ff", "#0c1820", "#dff4ff"] },
    sunset: { name: "Sunset", sw: ["#ffb86b", "#1e140c", "#fff0de"] },
  };
  D.ANIMS = {
    waves: { name: "Waves", icon: "layers" },
    topo: { name: "Topography", icon: "compass" },
    particles: { name: "Particles", icon: "sparkles" },
    stars: { name: "Stars", icon: "star" },
    aurora: { name: "Aurora", icon: "sun" },
    none: { name: "None", icon: "x" },
  };

  const svgUri = (s) => "data:image/svg+xml," + encodeURIComponent(s);
  D.CLOAKS = {
    none: { name: "Drift", title: "Drift", icon: "favicon.svg" },
    classroom: {
      name: "Classroom", title: "Classes",
      icon: "https://www.gstatic.com/classroom/logo_square_rounded.svg",
    },
    canvas: {
      name: "Canvas", title: "Dashboard",
      icon: "https://www.google.com/s2/favicons?sz=64&domain=canvas.instructure.com",
    },
    docs: {
      name: "Docs", title: "Untitled document - Google Docs",
      icon: "https://www.gstatic.com/images/branding/product/2x/docs_2020q4_48dp.png",
    },
    drive: {
      name: "Drive", title: "My Drive - Google Drive",
      icon: "https://www.gstatic.com/images/branding/product/2x/drive_2020q4_48dp.png",
    },
    custom: { name: "Custom", title: "", icon: "" },
  };

  /* ---------------- Apply appearance ---------------- */
  const mq = matchMedia("(prefers-color-scheme: light)");
  D.applyAppearance = () => {
    const s = D.settings();
    const root = document.documentElement;
    root.dataset.theme = s.theme;
    root.dataset.mode = s.mode === "system" ? (mq.matches ? "light" : "dark") : s.mode;
    root.dataset.tabpos = s.tabPos || "top";
    root.dataset.tabstyle = s.tabStyle || "rounded";
    const hide = { back: !s.showBack, fwd: !s.showFwd, reload: !s.showReload, "home-btn": !s.showHome, "cloak-btn": !s.showCloakBtn };
    Object.entries(hide).forEach(([id, h]) => { const b = document.getElementById(id); if (b) b.hidden = h; });
    document.querySelector(".brand-mini")?.toggleAttribute("hidden", s.showBrand === false);
    D.bg.apply(s);
    D.applyCloak();
  };
  mq.addEventListener?.("change", () => D.profile() && D.applyAppearance());

  D.cloakInfo = () => {
    const s = D.settings();
    const c = D.CLOAKS[s.cloak] || D.CLOAKS.none;
    if (s.cloak === "custom") return { title: s.cloakTitle || "New Tab", icon: s.cloakIcon || "favicon.svg" };
    return { title: c.title, icon: c.icon };
  };

  D.applyCloak = () => {
    const { title, icon: ic } = D.cloakInfo();
    const set = (doc) => {
      doc.title = title;
      let l = doc.querySelector("link[rel~='icon']");
      if (!l) { l = doc.createElement("link"); l.rel = "icon"; doc.head.appendChild(l); }
      l.href = ic;
    };
    set(document);
    // If we're inside our own about:blank / blob wrapper, cloak that tab too.
    try { if (window.top !== window && window.top.document) set(window.top.document); } catch { /* cross-origin */ }
  };

  /* ---------------- Cloaked tab (about:blank / blob:) ---------------- */
  const absUrl = (u) => new URL(u, location.href).href;
  function wrapperHtml(url, title, ic) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="icon" href="${esc(absUrl(ic))}">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#0c0913}iframe{border:0;width:100%;height:100%;display:block}</style></head>
<body><iframe src="${esc(url)}" allow="fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; display-capture; encrypted-media; picture-in-picture; gamepad; screen-wake-lock" allowfullscreen></iframe></body></html>`;
  }
  /** Opens url (default: Drift itself) in a new about:blank or blob: tab. Returns true if the tab opened. */
  D.openCloaked = (kind = "blank", url) => {
    const target = url || location.href.split("#")[0].split("?")[0] + "?inner=1";
    const { title, icon: ic } = D.cloakInfo();
    const page = wrapperHtml(target, title, ic);
    let w;
    if (kind === "blob") {
      const b = URL.createObjectURL(new Blob([page], { type: "text/html" }));
      w = window.open(b, "_blank");
    } else {
      w = window.open("about:blank", "_blank");
      if (w) {
        w.document.open();
        w.document.write(page);
        w.document.close();
      }
    }
    return !!w;
  };

  const isWrapped = () => window.top !== window || /[?&]inner=1/.test(location.search);
  /** Auto cloak on startup. If the popup is blocked, cloak on the next click. */
  D.autoCloak = () => {
    const s = D.settings();
    if (s.autoCloak === "off" || isWrapped()) return;
    const go = () => {
      if (D.openCloaked(s.autoCloak)) {
        location.replace(D.normalizeUrl(s.panicUrl || "https://classroom.google.com"));
        return true;
      }
      return false;
    };
    if (!go()) {
      D.toast("Pop-ups are blocked. Click anywhere to open Drift cloaked.", "shield", 5000);
      const once = () => { document.removeEventListener("click", once, true); go(); };
      document.addEventListener("click", once, true);
    }
  };

  /* ---------------- Settings page ---------------- */
  let root = null;
  const opt = (attrs, inner, active) => `<button class="opt ${active ? "active" : ""}" ${attrs}>${inner}</button>`;
  const sw = (on, key) => `<button class="switch ${on ? "on" : ""}" data-toggle="${key}" role="switch" aria-checked="${on}"></button>`;

  function render() {
    if (!root || !root.isConnected) return;
    const p = D.profile();
    const s = p.settings;
    const scroller = root.closest("#home");
    const y = scroller ? scroller.scrollTop : 0;
    const cloakOpts = Object.entries(D.CLOAKS)
      .map(([k, c]) => {
        const ic = k === "custom" ? s.cloakIcon || "favicon.svg" : c.icon;
        const sub = k === "custom" ? "Your title & favicon" : c.title;
        return opt(`data-cloak="${k}" ${k === "custom" ? 'style="grid-column:1/-1"' : ""}`,
          `<span class="oico"><img src="${esc(ic)}" alt="" onerror="this.style.display='none'"></span><span class="otext">${esc(c.name)}<small>${esc(sub)}</small></span>`, s.cloak === k);
      }).join("");

    root.innerHTML = `
      <div class="settings-head"><span class="tag">${icon("settings")} Settings</span>
        <div class="settings-nav"><button class="chip-btn" data-act="whatsnew">${icon("gift")} What's new</button><a class="chip-btn" href="${D.ORBIX_URL}" target="_blank" rel="noopener">${icon("ext")} Orbix Studio</a></div></div>
      <div class="settings-grid">

        <div class="card">
          <h3>${icon("user")} Profile</h3>
          <div class="profile-row">
            <div class="avatar-lg xl" style="background:${p.color}">${D.avatar(p)}</div>
            <input class="input" style="flex:1" data-field="name" value="${esc(p.name)}" placeholder="Your name">
          </div>
          <div class="mini-label">Profile picture</div>
          <div class="av-grid">${D.AVATARS.map((u) => `<button class="av-pick ${p.photo === u ? "active" : ""}" data-photo="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join("")}
            <label class="av-pick upload ${p.photo && p.photo.startsWith("data:") ? "active" : ""}" title="Upload your own">${p.photo && p.photo.startsWith("data:") ? `<img src="${esc(p.photo)}" alt="">` : icon("upload")}<input type="file" accept="image/*" hidden data-avfile></label>
            <button class="av-pick letter ${p.photo ? "" : "active"}" data-photo="" title="Just my initial" style="background:${p.color}">${esc((p.name[0] || "?").toUpperCase())}</button></div>
          <div class="mini-label">Color</div>
          <div class="color-dots">${D.AVATAR_COLORS.map((c) => `<button class="color-dot ${c === p.color ? "active" : ""}" style="background:${c}" data-color="${c}"></button>`).join("")}</div>
          <div class="mini-label">Profiles</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-ghost" data-act="switch">${icon("users")} Switch profile</button>
            <button class="btn-ghost" data-act="addprofile">${icon("plus")} New profile</button>
            ${D.store.profiles.length > 1 ? `<button class="btn-ghost btn-danger" data-act="delprofile">${icon("trash")} Delete</button>` : ""}
          </div>
        </div>

        <div class="card">
          <h3>${icon("layers")} Tabs &amp; toolbar</h3>
          <div class="mini-label">Tab position</div>
          <div class="opt-grid">${[["top", "Top", "Classic tabs above the address bar"], ["left", "Left side", "Vertical tabs — see many more at once"]]
            .map(([k, n, d]) => opt(`data-tabpos="${k}"`, `<span class="otext">${n}<small>${d}</small></span>`, (s.tabPos || "top") === k)).join("")}</div>
          <div class="mini-label">Tab style</div>
          <div class="opt-grid three">${[["rounded", "Rounded"], ["pill", "Pill"], ["compact", "Compact"]]
            .map(([k, n]) => opt(`data-tabstyle="${k}"`, n, (s.tabStyle || "rounded") === k).replace('class="opt', 'class="opt center')).join("")}</div>
          <div class="mini-label">While a page loads</div>
          <div class="opt-grid">${[["both", "Spinner + bar"], ["spinner", "Spinning icon"], ["bar", "Progress bar"], ["none", "Nothing"]]
            .map(([k, n]) => opt(`data-loadstyle="${k}"`, n, (s.loadStyle || "both") === k).replace('class="opt', 'class="opt center')).join("")}</div>
          <div class="mini-label">Buttons</div>
          ${[["showBack", "Back"], ["showFwd", "Forward"], ["showReload", "Reload"], ["showHome", "Home"], ["showCloakBtn", "Cloak (shield)"], ["showBrand", "Drift name in the tab bar"], ["showBookmarks", "Bookmarks bar"]]
            .map(([k, n]) => `<div class="row"><div class="lbl"><b>${n}</b></div>${sw(s[k] !== false, k)}</div>`).join("")}
        </div>

        <div class="card">
          <h3>${icon("palette")} Theme</h3>
          <div class="opt-grid">${Object.entries(D.THEMES).map(([k, t]) =>
            opt(`data-theme="${k}"`, `${t.name}<span class="swatches">${t.sw.map((c) => `<i style="background:${c}"></i>`).join("")}</span>`, s.theme === k)).join("")}</div>
          <div class="mini-label">Mode</div>
          <div class="opt-grid three">${[["dark", "Dark", "moon"], ["light", "Light", "sun"], ["system", "System", "monitor"]]
            .map(([k, n, ic]) => opt(`data-mode="${k}"`, `${icon(ic)} ${n}`, s.mode === k).replace('class="opt', 'class="opt center')).join("")}</div>
        </div>

        <div class="card wide">
          <h3>${icon("image")} Background</h3>
          <p class="desc">Pick an animation, tune it, or upload your own wallpaper. Everything is saved to this profile.</p>
          <div class="opt-grid three">${Object.entries(D.ANIMS).map(([k, a]) =>
            opt(`data-anim="${k}"`, `${icon(a.icon)} ${a.name}`, s.anim === k).replace('class="opt', 'class="opt center')).join("")}</div>
          <div class="row"><div class="lbl"><b>Cursor effects</b><small>Lines move away from your cursor and ripple when you click</small></div>${sw(s.cursorFx !== false, "cursorFx")}</div>
          <div class="row"><div class="lbl"><b>Animation speed</b><small>How fast the background moves</small></div><input type="range" min="0.2" max="3" step="0.1" value="${s.animSpeed}" data-range="animSpeed"></div>
          <div class="row"><div class="lbl"><b>Density</b><small>Lines, particles or stars on screen</small></div><input type="range" min="0.5" max="2" step="0.1" value="${s.density}" data-range="density"></div>
          <div class="mini-label">Custom wallpaper</div>
          <div class="bg-preview" data-preview>${s.hasBg ? "" : "No wallpaper yet — upload an image (JPG, PNG, GIF, WebP) or a video (MP4, WebM)"}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-ghost" data-act="upload">${icon("upload")} Upload image or video</button>
            <button class="btn-ghost" data-act="bgurl">${icon("globe")} Use a link</button>
            ${s.hasBg ? `<button class="btn-ghost btn-danger" data-act="removebg">${icon("trash")} Remove</button>` : ""}
            <input type="file" accept="image/*,video/*" hidden data-bgfile>
          </div>
          ${s.hasBg ? `<div class="row" style="margin-top:8px"><div class="lbl"><b>Dim</b><small>Darken the image so text stays readable</small></div><input type="range" min="0" max="90" value="${s.bgDim}" data-range="bgDim"></div>
          <div class="row"><div class="lbl"><b>Blur</b></div><input type="range" min="0" max="20" value="${s.bgBlur}" data-range="bgBlur"></div>` : ""}
        </div>

        <div class="card">
          <h3>${icon("search")} Drift Search</h3>
          <div class="row"><div class="lbl" style="display:flex;align-items:center;gap:12px">${D.engineLogo("bing", 26)}<span><b>Bing</b><small>Web, images, videos and news shown in Drift. Bing is the only big engine that works without an API key.</small></span></div></div>
          <div class="mini-label">Open links in</div>
          <div class="opt-grid three">${[["drift", "Drift tab"], ["browser", "New tab"], ["blank", "about:blank"]]
            .map(([k, n]) => opt(`data-openin="${k}"`, n, s.openIn === k).replace('class="opt', 'class="opt center')).join("")}</div>
          <div class="row" style="margin-top:8px"><div class="lbl"><b>Search suggestions</b><small>Suggest as you type</small></div>${sw(s.suggestions, "suggestions")}</div>
          <div class="row"><div class="lbl"><b>AI overview</b><small>Summary next to results</small></div>${sw(s.aiOverview, "aiOverview")}</div>
          <div class="row"><div class="lbl"><b>Clock & greeting</b><small>On the new tab page</small></div>${sw(s.showClock, "showClock")}</div>
        </div>

        <div class="card">
          <h3>${icon("sparkles")} Drift AI</h3>
          <p class="desc">Free right away with GPT-6 Luna (about one reply every 45 seconds). Paste a free Pollinations key to unlock GPT-6, Grok, DeepSeek, Kimi, Mistral, Llama and more — with no waiting.</p>
          <label class="field-label">Pollinations API key (optional)</label>
          <input class="input full" type="password" data-field="aiKey" placeholder="sk_… — leave empty to use the free tier" value="${esc(s.aiKey || "")}" autocomplete="off">
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
            <a class="btn-ghost" href="https://enter.pollinations.ai" target="_blank" rel="noopener">${icon("key")} Get a key</a>
            <button class="btn-ghost" data-act="refreshmodels">${icon("regen")} Refresh model list</button>
          </div>
        </div>

        <div class="card">
          <h3>${icon("shield")} Tab cloak</h3>
          <div class="opt-grid">${cloakOpts}</div>
          ${s.cloak === "custom" ? `<div style="margin-top:12px;display:grid;gap:8px">
            <input class="input full" data-field="cloakTitle" placeholder="Tab title" value="${esc(s.cloakTitle)}">
            <input class="input full" data-field="cloakIcon" placeholder="Favicon URL (https://…/favicon.ico)" value="${esc(s.cloakIcon)}">
          </div>` : ""}
        </div>

        <div class="card wide">
          <h3>${icon("ext")} Auto cloak</h3>
          <p class="desc">Open Drift inside an about:blank or blob: tab automatically when it loads. The original tab goes to your redirect site.</p>
          <div class="opt-grid three">${[["off", "Off"], ["blank", "about:blank"], ["blob", "blob:"]]
            .map(([k, n]) => opt(`data-autocloak="${k}"`, n, s.autoCloak === k).replace('class="opt', 'class="opt center')).join("")}</div>
          <div class="status-row"><span data-cloakstatus>${isWrapped() ? "Running cloaked" : "Ready"}</span>
            <div style="display:flex;gap:8px"><button class="btn-ghost" data-act="openblob">${icon("ext")} Open in blob:</button><button class="btn-ghost" data-act="openblank">${icon("ext")} Open cloaked tab</button></div></div>
          <div class="row"><div class="lbl"><b>Original tab goes to</b><small>After auto cloak opens Drift in a new tab, the old tab turns into this site</small></div>
            <input class="input" style="width:320px" data-field="panicUrl" value="${esc(s.panicUrl)}"></div>
        </div>

        <div class="card wide">
          <h3>${icon("lock")} Data</h3>
          <p class="desc">Everything stays in this browser — nothing is sent to a Drift server, because there isn't one.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-ghost" data-act="replay">${icon("regen")} Replay setup</button>
            <button class="btn-ghost" data-act="export">${icon("upload")} Export profile</button>
            <button class="btn-ghost danger" data-act="wipe">${icon("trash")} Delete all Drift data</button>
            <button class="btn-ghost" data-act="import">${icon("upload")} Import profile</button>
            <button class="btn-ghost btn-danger" data-act="reset">${icon("trash")} Reset everything</button>
            <input type="file" accept=".json,application/json" hidden data-importfile>
          </div>
        </div>
      </div>`;
    if (scroller) scroller.scrollTop = y;
    if (s.hasBg) D.files.get("bg:" + p.id).then((rec) => {
      const pv = $("[data-preview]", root);
      if (!pv || !rec) return;
      const isVid = rec instanceof Blob ? rec.type.startsWith("video/") : rec.kind === "video";
      const url = rec instanceof Blob ? URL.createObjectURL(rec) : typeof rec === "string" ? rec : rec.url;
      if (isVid) pv.innerHTML = `<video src="${esc(url)}" muted autoplay loop playsinline></video>`;
      else pv.style.backgroundImage = `url("${url}")`;
    });
  }

  function update(patch, rerender = true) {
    D.set(patch);
    D.applyAppearance();
    if (rerender) render();
  }

  async function setWallpaper(rec) {
    await D.files.set("bg:" + D.profile().id, rec);
    update({ hasBg: true });
    D.toast("Wallpaper set", "image");
  }

  function bind(el) {
    el.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (!t || !el.contains(t)) return;
      const d = t.dataset;
      if (d.theme) return update({ theme: d.theme });
      if (d.mode) return update({ mode: d.mode });
      if (d.anim) return update({ anim: d.anim });
      if (d.engine) return update({ engine: d.engine });
      if (d.openin) return update({ openIn: d.openin });
      if (d.cloak) return update({ cloak: d.cloak });
      if (d.autocloak) {
        update({ autoCloak: d.autocloak });
        if (d.autocloak !== "off") D.toast("Auto cloak turns on next time Drift opens.", "shield");
        return;
      }
      if (d.toggle) return update({ [d.toggle]: !D.settings()[d.toggle] });
      if (d.color) { D.profile().color = d.color; D.save(); D.emit("profile"); return render(); }
      if (d.photo !== undefined) { D.profile().photo = d.photo; D.save(); D.emit("profile"); return render(); }
      if (d.tabpos) return update({ tabPos: d.tabpos });
      if (d.tabstyle) return update({ tabStyle: d.tabstyle });
      if (d.loadstyle) return update({ loadStyle: d.loadstyle });
      switch (d.act) {
        case "whatsnew": return D.showWhatsNew();
        case "switch": return D.onboarding.pickProfile();
        case "addprofile": return D.onboarding.start({ newProfile: true });
        case "delprofile":
          return D.modal({
            title: `Delete ${D.profile().name}?`, body: "This removes the profile's chats, shortcuts and settings from this browser.",
            actions: [{ label: "Cancel" }, { label: "Delete", primary: true, onClick: () => {
              const id = D.store.current;
              D.store.profiles = D.store.profiles.filter((x) => x.id !== id);
              D.files.set("bg:" + id, null);
              D.store.current = D.store.profiles[0]?.id || null;
              D.save();
              location.reload();
            } }],
          });
        case "upload": return $("[data-bgfile]", el).click();
        case "refreshmodels": localStorage.removeItem("drift.models2"); return D.toast("Model list will refresh next time you open AI.", "regen");
        case "bgurl":
          return D.prompt("Wallpaper from a link", [{ name: "url", label: "Image or video URL", placeholder: "https://…/wallpaper.jpg or .mp4" }], (v) => {
            if (!v.url) return false;
            const url = D.normalizeUrl(v.url);
            setWallpaper({ kind: /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) ? "video" : "image", url });
          }, "Use it");
        case "removebg":
          D.files.set("bg:" + D.profile().id, null);
          return update({ hasBg: false });
        case "openblank":
        case "openblob":
          if (!D.openCloaked(d.act === "openblob" ? "blob" : "blank")) D.toast("Pop-up blocked — allow pop-ups for this page.", "shield");
          return;
        case "replay": return D.onboarding.start({ replay: true });
        case "wipe":
          return D.modal({
            title: "Delete all Drift data?",
            body: "This deletes every profile, chat, bookmark, shortcut, open tab, setting and wallpaper Drift has saved in this browser. It can't be undone. Drift will restart at setup.",
            actions: [{ label: "Cancel" }, { label: "Delete everything", primary: true, onClick: D.wipeAll }],
          });
        case "export": {
          const blob = new Blob([JSON.stringify(D.profile(), null, 2)], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `drift-${D.profile().name.toLowerCase().replace(/\W+/g, "-")}.json`;
          a.click();
          return;
        }
        case "import": return $("[data-importfile]", el).click();
        case "reset":
          return D.modal({
            title: "Reset Drift?", body: "All profiles, chats, shortcuts and settings in this browser will be erased.",
            actions: [{ label: "Cancel" }, { label: "Reset", primary: true, onClick: () => {
              localStorage.removeItem("drift.v1");
              indexedDB.deleteDatabase("drift");
              location.reload();
            } }],
          });
      }
    });
    el.addEventListener("input", (e) => {
      const t = e.target;
      if (t.dataset.range) update({ [t.dataset.range]: +t.value }, false);
      if (t.dataset.field === "name") { D.profile().name = t.value || "Guest"; D.save(); D.emit("profile"); $(".avatar-lg", el).innerHTML = D.avatar(D.profile()); }
      else if (t.dataset.field) {
        update({ [t.dataset.field]: t.value }, false);
        if (t.dataset.field === "aiKey") localStorage.removeItem("drift.models2");
      }
    });
    el.addEventListener("change", async (e) => {
      const t = e.target;
      if (t.dataset.range) render();
      if (t.matches("[data-avfile]") && t.files[0]) {
        try { D.profile().photo = await D.squareImage(t.files[0]); D.save(); D.emit("profile"); render(); }
        catch { D.toast("Couldn't read that image.", "x"); }
        return;
      }
      if (t.matches("[data-bgfile]") && t.files[0]) {
        const f = t.files[0];
        if (f.size > 200e6) return D.toast("That file is over 200 MB.", "image");
        setWallpaper(f);
      }
      if (t.matches("[data-importfile]") && t.files[0]) {
        try {
          const prof = JSON.parse(await t.files[0].text());
          if (!prof.settings || !prof.name) throw new Error();
          prof.id = D.uid();
          prof.settings = Object.assign(D.defaultSettings(), prof.settings, { hasBg: false });
          D.store.profiles.push(prof);
          D.store.current = prof.id;
          D.save();
          location.reload();
        } catch {
          D.toast("That isn't a Drift profile file.", "info");
        }
      }
    });
  }

  D.settingsView = {
    mount(container) {
      root = html(`<div class="settings-view view"></div>`);
      container.appendChild(root);
      bind(root);
      render();
    },
  };
})(window.Drift);
