/* Drift — core helpers, icons, storage, profiles, UI primitives.
   Plain scripts (no ES modules) so index.html works when double-clicked (file://). */
window.Drift = window.Drift || {};
(function (D) {
  "use strict";

  D.VERSION = "1.1";
  D.ORBIX_URL = "https://orbixstudio.dev";

  /* ---------------- DOM helpers ---------------- */
  D.$ = (s, r = document) => r.querySelector(s);
  D.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  D.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** Build an element from an HTML string. */
  D.html = (str) => {
    const t = document.createElement("template");
    t.innerHTML = str.trim();
    return t.content.firstElementChild;
  };
  D.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  D.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  /* ---------------- Icons (Lucide-style strokes) ---------------- */
  const P = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    sparkles: '<path d="M9.9 4.6 11 2l1.1 2.6a8 8 0 0 0 4.3 4.3L19 10l-2.6 1.1a8 8 0 0 0-4.3 4.3L11 18l-1.1-2.6a8 8 0 0 0-4.3-4.3L3 10l2.6-1.1a8 8 0 0 0 4.3-4.3Z"/><path d="M19 15v4M17 17h4M5 2v3M3.5 3.5h3"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    settings: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    reload: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
    clip: '<path d="m21.4 11-8.8 8.9a6 6 0 0 1-8.5-8.5l8.8-8.8a4 4 0 0 1 5.7 5.6l-8.8 8.9a2 2 0 0 1-2.8-2.9l8.1-8.1"/>',
    brain: '<path d="M12 5a3 3 0 1 0-6 .1 4 4 0 0 0-2.5 5.8 4 4 0 0 0 .6 6.6A4 4 0 1 0 12 18z"/><path d="M12 5a3 3 0 1 1 6 .1 4 4 0 0 1 2.5 5.8 4 4 0 0 1-.6 6.6A4 4 0 1 1 12 18z"/><path d="M12 5v13"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    key: '<path d="M2.6 18.4 2 22h4l.4-.6M11 13l-6.6 6.6M21 8.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0"/><circle cx="14.5" cy="8.5" r="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3-3a2 2 0 0 0-2.8 0L6 21"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
    dots: '<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    sidebar: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    pen: '<path d="M12 19 19 12l3 3-7 7zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18zM2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 7H6"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
        book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2 6.4-6.4 2 2-6.4z"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    wand: '<path d="m15 4-1 1M21 10l-1-1M17 3v2M21 7h-2M3 21l12-12M14 3l1 1"/><path d="m12 9 3 3"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    regen: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2m0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
    video: '<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  };
  D.icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;

  /* ---------------- Storage ---------------- */
  const KEY = "drift.v1";
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || null;
    } catch {
      return null;
    }
  };
  D.store = read() || { profiles: [], current: null };

  /** Delete everything Drift has stored in this browser, then start fresh. */
  D.wipeAll = () => {
    wiped = true;
    ["drift.v1", "drift.model", "drift.kilo", "drift.models2"].forEach((k) => localStorage.removeItem(k));
    Object.keys(localStorage).filter((k) => k.startsWith("drift.")).forEach((k) => localStorage.removeItem(k));
    try { sessionStorage.removeItem("drift.searchcache"); } catch {}
    const done = () => location.reload();
    try { const r = indexedDB.deleteDatabase("drift"); r.onsuccess = r.onerror = r.onblocked = done; setTimeout(done, 1500); } catch { done(); }
  };
  /* If Drift's data disappears while the page is open (cleared in DevTools or the browser's settings),
     stop saving: otherwise the copy still in memory would write everything straight back. */
  let saved = localStorage.getItem(KEY) !== null, wiped = false;
  D.save = () => {
    if (wiped) return;
    if (saved && localStorage.getItem(KEY) === null) { wiped = true; return; }
    try {
      localStorage.setItem(KEY, JSON.stringify(D.store));
      saved = true;
    } catch (e) {
      console.warn("Drift: couldn't save", e);
    }
  };

  /* Large blobs (custom backgrounds) go to IndexedDB, not localStorage. */
  const idb = () =>
    new Promise((res, rej) => {
      const r = indexedDB.open("drift", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  D.files = {
    async get(k) {
      const db = await idb();
      return new Promise((res) => {
        const q = db.transaction("files").objectStore("files").get(k);
        q.onsuccess = () => res(q.result || null);
        q.onerror = () => res(null);
      });
    },
    async set(k, v) {
      const db = await idb();
      return new Promise((res) => {
        const tx = db.transaction("files", "readwrite");
        v == null ? tx.objectStore("files").delete(k) : tx.objectStore("files").put(v, k);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    },
  };

  /* ---------------- Profiles ---------------- */
  /** Profile pictures: illustrated avatars (DiceBear, free, no key) — or the user's own upload. */
  const dice = (style, seed, bg) => `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}&backgroundColor=${bg}`;
  D.AVATARS = [
    dice("adventurer", "Nova", "b6a4ff"), dice("adventurer", "Milo", "ffd5dc"), dice("adventurer", "Kai", "c0aede"),
    dice("lorelei", "Luna", "d1d4f9"), dice("lorelei", "Zoe", "ffdfbf"), dice("notionists", "Rex", "c0aede"),
    dice("notionists", "Ivy", "b6e3f4"), dice("fun-emoji", "Sunny", "fcbc34"), dice("fun-emoji", "Cool", "8b5cf6"),
    dice("bottts", "Bolt", "b6e3f4"), dice("bottts", "Byte", "ffd5dc"), dice("thumbs", "Ace", "c0aede"),
  ];
  /** Inner HTML for an avatar circle: the picture, or the first letter. */
  D.avatar = (p) => (p.photo ? `<img class="av-img" src="${D.esc(p.photo)}" alt="">` : D.esc((p.name?.[0] || "?").toUpperCase()));
  /** Shrinks an image file to a square data URL (keeps storage small). */
  D.squareImage = (file, size = 160) =>
    new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const m = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
        URL.revokeObjectURL(img.src);
        res(c.toDataURL("image/jpeg", 0.88));
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  D.AVATAR_COLORS = ["#8b5cf6", "#ec4899", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#ef4444"];

  D.defaultSettings = () => ({
    theme: "drift",
    mode: "dark",
    anim: "waves",
    cursorFx: true,
    aiKey: "",
    animSpeed: 1,
    density: 1,
    bgDim: 35,
    bgBlur: 0,
    hasBg: false,
    engine: "bing",
    openIn: "drift", // drift | browser | blank
    suggestions: true,
    aiOverview: true,
    showClock: false,
    tabPos: "top", // top | left
    tabStyle: "rounded", // rounded | pill | compact
    loadStyle: "both", // spinner | bar | both | none
    showBack: true,
    showFwd: true,
    showReload: true,
    showHome: true,
    showCloakBtn: true,
    showBrand: true,
    showBookmarks: true,
    cloak: "none",
    cloakTitle: "",
    cloakIcon: "",
    autoCloak: "off", // off | blank | blob
    panicUrl: "https://classroom.google.com",
    seenVersion: D.VERSION,
  });

  D.defaultShortcuts = () => [
    { name: "TikTok", url: "https://www.tiktok.com" },
    { name: "YouTube", url: "https://www.youtube.com" },
    { name: "Twitch", url: "https://www.twitch.tv" },
    { name: "Spotify", url: "https://open.spotify.com" },
    { name: "Discord", url: "https://discord.com/app" },
    { name: "Drift AI", url: "drift://ai" },
    { name: "Orbix Studio", url: D.ORBIX_URL },
  ];
  // The list Drift used to ship; profiles still holding it unchanged get the new one.
  D.OLD_SHORTCUT_URLS = "https://www.youtube.com|https://www.wikipedia.org|https://github.com|https://www.reddit.com|https://open.spotify.com|https://discord.com/app|drift://ai|https://orbixstudio.dev";

  D.newProfile = (name, color) => ({
    id: D.uid(),
    name: name || "Guest",
    color: color || D.AVATAR_COLORS[0],
    created: Date.now(),
    settings: D.defaultSettings(),
    shortcuts: D.defaultShortcuts(),
    chats: [],
    activeChat: null,
    recent: [],
  });

  D.profile = () => D.store.profiles.find((p) => p.id === D.store.current) || null;
  D.settings = () => (D.profile() || { settings: D.defaultSettings() }).settings;
  D.set = (patch) => {
    const p = D.profile();
    if (!p) return;
    Object.assign(p.settings, patch);
    D.save();
    D.emit("settings", patch);
  };

  /* ---------------- Tiny event bus ---------------- */
  const subs = {};
  D.on = (ev, fn) => (subs[ev] = subs[ev] || []).push(fn);
  D.emit = (ev, data) => (subs[ev] || []).forEach((fn) => fn(data));

  /* ---------------- URL helpers ---------------- */
  D.looksLikeUrl = (s) => {
    s = s.trim();
    if (/\s/.test(s)) return false;
    if (/^(https?:|drift:|about:|file:)/i.test(s)) return true;
    if (/^localhost(:\d+)?(\/|$)/i.test(s)) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(s)) return true;
    return /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(s);
  };
  D.normalizeUrl = (s) => {
    s = s.trim();
    if (/^(https?:|drift:|about:|file:)/i.test(s)) return s;
    return (/^(localhost|\d)/.test(s) ? "http://" : "https://") + s;
  };
  D.host = (u) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch {
      return u;
    }
  };
  D.favicon = (u) => `https://www.google.com/s2/favicons?sz=64&domain=${D.host(u)}`;
  let logoN = 0;
  /** Drift's logo: a "D" whose bowl is a ripple. Uses the theme accent. */
  D.logo = (size = 28) => {
    const id = "dl" + ++logoN;
    return `<svg class="drift-logo" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent-2)"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#${id})"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="5.2"><path d="M19 14v36M19 14h6a18 18 0 0 1 0 36h-6"/><path d="M26 23.5a8.5 8.5 0 0 1 0 17" opacity=".9"/></g><circle cx="26.5" cy="32" r="3" fill="#fff"/></svg>`;
  };

  /* ---------------- Toast ---------------- */
  D.toast = (msg, icon = "info", ms = 2600) => {
    const t = D.html(`<div class="toast">${D.icon(icon)}<span>${D.esc(msg)}</span></div>`);
    D.$("#toasts").appendChild(t);
    setTimeout(() => {
      t.style.transition = "opacity .3s, transform .3s";
      t.style.opacity = "0";
      t.style.transform = "translateY(6px)";
      setTimeout(() => t.remove(), 300);
    }, ms);
  };

  /* ---------------- Modal ---------------- */
  D.modal = ({ title, body = "", html = "", wide = false, actions = [] }) => {
    const root = D.$("#modal-root");
    const back = D.html(`<div class="modal-back"><div class="modal ${wide ? "wide" : ""}">
      ${title ? `<h3>${D.esc(title)}</h3>` : ""}${body ? `<p>${D.esc(body)}</p>` : ""}<div class="mb"></div><div class="btns"></div></div></div>`);
    const mb = D.$(".mb", back);
    if (typeof html === "string") mb.innerHTML = html;
    else mb.appendChild(html);
    const close = () => {
      back.remove();
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    back.addEventListener("mousedown", (e) => e.target === back && close());
    actions.forEach((a) => {
      const b = D.html(`<button class="${a.primary ? "btn-primary" : "btn-ghost"} ${a.danger ? "btn-danger" : ""}">${D.esc(a.label)}</button>`);
      b.onclick = () => {
        if (a.onClick && a.onClick(back) === false) return;
        close();
      };
      D.$(".btns", back).appendChild(b);
    });
    root.appendChild(back);
    const first = D.$("input, textarea", back);
    if (first) setTimeout(() => first.focus(), 30);
    return { el: back, close };
  };

  D.prompt = (title, fields, onOk, okLabel = "Save") =>
    D.modal({
      title,
      html: fields
        .map((f) => `<label class="field-label">${D.esc(f.label)}</label><input class="input" name="${f.name}" placeholder="${D.esc(f.placeholder || "")}" value="${D.esc(f.value || "")}">`)
        .join(""),
      actions: [
        { label: "Cancel" },
        {
          label: okLabel,
          primary: true,
          onClick: (m) => {
            const out = {};
            D.$$("input", m).forEach((i) => (out[i.name] = i.value.trim()));
            return onOk(out);
          },
        },
      ],
    });

  /* ---------------- Dropdown ---------------- */
  let openDD = null;
  D.closeDropdown = () => {
    if (openDD) {
      openDD.remove();
      openDD = null;
    }
  };
  /** items: [{label, icon, sub, checked, onClick} | {sep:true} | {heading:"…"}] */
  D.dropdown = (anchor, items, { align = "left", width } = {}) => {
    D.closeDropdown();
    const dd = D.html(`<div class="dropdown"></div>`);
    if (width) dd.style.minWidth = width + "px";
    items.forEach((it) => {
      if (it.sep) return dd.appendChild(D.html(`<div class="dd-sep"></div>`));
      if (it.heading) return dd.appendChild(D.html(`<div class="dd-label">${D.esc(it.heading)}</div>`));
      const b = D.html(
        `<button class="dd-item">${it.iconHtml || (it.icon ? D.icon(it.icon) : "")}<span>${D.esc(it.label)}</span>${
          it.checked ? D.icon("check", "check") : it.sub ? `<span class="sub">${D.esc(it.sub)}</span>` : ""
        }</button>`
      );
      b.onclick = (e) => {
        e.stopPropagation();
        D.closeDropdown();
        it.onClick && it.onClick();
      };
      dd.appendChild(b);
    });
    return D.dropdown.place(anchor, dd, align);
  };
  /** Position any element as the open dropdown under (or above) anchor. */
  D.dropdown.place = (anchor, dd, align = "left") => {
    if (openDD && openDD !== dd) openDD.remove();
    document.body.appendChild(dd);
    const r = anchor.getBoundingClientRect();
    const w = dd.offsetWidth;
    let left = align === "right" ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    let top = r.bottom + 6;
    if (top + dd.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - dd.offsetHeight - 6);
    dd.style.left = left + "px";
    dd.style.top = top + "px";
    dd.style.position = "fixed";
    openDD = dd;
    return dd;
  };
  document.addEventListener("mousedown", (e) => {
    if (openDD && !openDD.contains(e.target)) D.closeDropdown();
  });
  addEventListener("blur", D.closeDropdown);
})(window.Drift);
