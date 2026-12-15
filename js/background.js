/* Drift — animated backgrounds.
   "waves": vertical lines bent by Perlin noise that spring away from the cursor
   (technique after the MIT-licensed React Bits "Waves" background).
   "topo": flowing topographic contour lines (marching squares over animated simplex noise) that
   bend around the cursor, glow near it, and ripple when you click. Also particles, stars, aurora,
   and custom image / video wallpapers stored in IndexedDB. */
(function (D) {
  "use strict";
  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, t = Math.random() * 100, last = 0, paused = false;
  let mode = "waves", speed = 1, density = 1, rgb = "183,148,255", interactive = true;
  let particles = [], stars = [];

  /* ---------------- Simplex noise (3D, Gustavson) ---------------- */
  const perm = new Uint8Array(512);
  (() => {
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  const G3 = [1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1];
  function noise3(x, y, z) {
    const F3 = 1 / 3, G = 1 / 6;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
    const tt = (i + j + k) * G;
    const x0 = x - i + tt, y0 = y - j + tt, z0 = z - k + tt;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G, y1 = y0 - j1 + G, z1 = z0 - k1 + G;
    const x2 = x0 - i2 + 2 * G, y2 = y0 - j2 + 2 * G, z2 = z0 - k2 + 2 * G;
    const x3 = x0 - 1 + 3 * G, y3 = y0 - 1 + 3 * G, z3 = z0 - 1 + 3 * G;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let n = 0;
    const c = (tx, ty, tz, g) => {
      let q = 0.6 - tx * tx - ty * ty - tz * tz;
      if (q < 0) return 0;
      q *= q;
      g = (g % 12) * 3;
      return q * q * (G3[g] * tx + G3[g + 1] * ty + G3[g + 2] * tz);
    };
    n += c(x0, y0, z0, perm[ii + perm[jj + perm[kk]]]);
    n += c(x1, y1, z1, perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]]);
    n += c(x2, y2, z2, perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]]);
    n += c(x3, y3, z3, perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]]);
    return 32 * n;
  }

  /* 2D Perlin noise for the waves */
  const GR2 = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const fade = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  function perlin2(x, y) {
    let X = Math.floor(x), Y = Math.floor(y);
    x -= X; y -= Y; X &= 255; Y &= 255;
    const g = (i, j, dx, dy) => { const v = GR2[perm[i + perm[j]] & 7]; return v[0] * dx + v[1] * dy; };
    const n00 = g(X, Y, x, y), n01 = g(X, Y + 1, x, y - 1), n10 = g(X + 1, Y, x - 1, y), n11 = g(X + 1, Y + 1, x - 1, y - 1);
    const u = fade(x);
    const a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u;
    return a + (b - a) * fade(y);
  }

  /* ---------------- Pointer ---------------- */
  const mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999, power: 0, target: 0 };
  const ripples = [];
  const wm = { x: -10, y: 0, lx: 0, ly: 0, sx: 0, sy: 0, vs: 0, a: 0, set: false };
  addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.target = 1;
    if (mouse.sx < -999) { mouse.sx = mouse.x; mouse.sy = mouse.y; }
    wm.x = e.clientX; wm.y = e.clientY;
    if (!wm.set) { wm.sx = wm.lx = wm.x; wm.sy = wm.ly = wm.y; wm.set = true; }
  }, { passive: true });
  document.addEventListener("pointerleave", () => (mouse.target = 0));
  addEventListener("blur", () => (mouse.target = 0));
  addEventListener("pointerdown", (e) => {
    if (!interactive) return;
    ripples.push({ x: e.clientX, y: e.clientY, born: performance.now() });
    if (ripples.length > 6) ripples.shift();
  }, { passive: true });

  /* ---------------- Setup ---------------- */
  let cell = 12, cols = 0, rows = 0, vals = new Float32Array(0);
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.max(8, Math.round(13 / density));
    cols = Math.ceil(W / cell) + 2;
    rows = Math.ceil(H / cell) + 2;
    vals = new Float32Array(cols * rows);
    buildWaves();
    seed();
  }

  /* ---------------- Waves ---------------- */
  const WV = { speedX: 0.0125, speedY: 0.01, ampX: 40, ampY: 20, friction: 0.9, tension: 0.01, maxMove: 120, yGap: 36 };
  let lines = [];
  function buildWaves() {
    const xGap = Math.max(7, 12 / density), yGap = WV.yGap;
    const nx = Math.ceil((W + 200) / xGap), ny = Math.ceil((H + 30) / yGap);
    const ox = (W - xGap * nx) / 2, oy = (H - yGap * ny) / 2;
    lines = [];
    for (let i = 0; i <= nx; i++) {
      const line = [];
      for (let j = 0; j <= ny; j++) line.push({ x: ox + xGap * i, y: oy + yGap * j, wx: 0, wy: 0, cx: 0, cy: 0, vx: 0, vy: 0 });
      lines.push(line);
    }
  }
  let waveClock = 0;
  function drawWaves(dtMs) {
    waveClock += dtMs * speed;
    // smoothed cursor, speed and direction
    wm.sx += (wm.x - wm.sx) * 0.1; wm.sy += (wm.y - wm.sy) * 0.1;
    const dx = wm.x - wm.lx, dy = wm.y - wm.ly, v = Math.hypot(dx, dy);
    wm.vs = Math.min(100, wm.vs + (v - wm.vs) * 0.1);
    wm.lx = wm.x; wm.ly = wm.y;
    wm.a = Math.atan2(dy, dx);
    const push = interactive && wm.set;
    const cosA = Math.cos(wm.a), sinA = Math.sin(wm.a), reach = Math.max(175, wm.vs);
    for (const line of lines) {
      for (const p of line) {
        const n = 12 * perlin2((p.x + waveClock * WV.speedX) * 0.002, (p.y + waveClock * WV.speedY) * 0.0015);
        p.wx = Math.cos(n) * WV.ampX; p.wy = Math.sin(n) * WV.ampY;
        if (push) {
          const d = Math.hypot(p.x - wm.sx, p.y - wm.sy);
          if (d < reach) {
            const f = Math.cos(0.001 * d) * (1 - d / reach) * reach * wm.vs * 0.00065;
            p.vx += cosA * f; p.vy += sinA * f;
          }
        }
        p.vx += -p.cx * WV.tension; p.vy += -p.cy * WV.tension;
        p.vx *= WV.friction; p.vy *= WV.friction;
        p.cx = Math.max(-WV.maxMove, Math.min(WV.maxMove, p.cx + 2 * p.vx));
        p.cy = Math.max(-WV.maxMove, Math.min(WV.maxMove, p.cy + 2 * p.vy));
      }
    }
    ctx.beginPath();
    for (const line of lines) {
      const f = line[0];
      ctx.moveTo(f.x + f.wx, f.y + f.wy);
      for (let i = 1; i < line.length; i++) {
        const p = line[i], last = i === line.length - 1;
        ctx.lineTo(p.x + p.wx + (last ? 0 : p.cx), p.y + p.wy + (last ? 0 : p.cy));
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${rgb},${lineAlpha})`;
    ctx.stroke();
  }
  let lineAlpha = 0.33;
  function seed() {
    const n = Math.round((W * H) / 20000 * density);
    particles = Array.from({ length: Math.min(n, 150) }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, r: Math.random() * 1.6 + 0.6,
    }));
    stars = Array.from({ length: Math.round(280 * density) }, () => ({
      x: Math.random() * W, y: Math.random() * H, z: Math.random() * 0.9 + 0.1, p: Math.random() * 6.28,
    }));
  }

  /* ---------------- Topographic contours ---------------- */
  const LEVELS = 24;
  function drawTopo(now) {
    const sc = 0.0021, z = t * 0.09;
    const R = 150, R2 = 2 * R * R;
    const mp = mouse.power * (interactive ? 0.75 : 0);
    // live ripples
    const rip = [];
    for (let k = ripples.length - 1; k >= 0; k--) {
      const age = (now - ripples[k].born) / 1000;
      if (age > 2.4) { ripples.splice(k, 1); continue; }
      rip.push({ x: ripples[k].x, y: ripples[k].y, r: age * 420, a: 0.45 * Math.exp(-age * 1.4) });
    }
    // sample the field
    for (let j = 0; j < rows; j++) {
      const y = (j - 1) * cell;
      for (let i = 0; i < cols; i++) {
        const x = (i - 1) * cell;
        let v = noise3(x * sc, y * sc, z) * 0.82 + noise3(x * sc * 2.3, y * sc * 2.3, z * 1.4 + 9) * 0.18;
        if (mp > 0.001) {
          const dx = x - mouse.sx, dy = y - mouse.sy;
          v += mp * Math.exp(-(dx * dx + dy * dy) / R2);
        }
        for (const r of rip) {
          const d = Math.hypot(x - r.x, y - r.y) - r.r;
          v += r.a * Math.exp(-(d * d) / 1800);
        }
        vals[j * cols + i] = v;
      }
    }
    // stroke style: glows brighter near the cursor
    const grad = (alphaIn, alphaOut) => {
      if (mouse.power < 0.02 || !interactive) return `rgba(${rgb},${alphaOut})`;
      const g = ctx.createRadialGradient(mouse.sx, mouse.sy, 0, mouse.sx, mouse.sy, 380);
      g.addColorStop(0, `rgba(${rgb},${alphaOut + (alphaIn - alphaOut) * mouse.power})`);
      g.addColorStop(1, `rgba(${rgb},${alphaOut})`);
      return g;
    };
    const minor = new Path2D(), major = new Path2D();
    const step = 2 / LEVELS;
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = vals[j * cols + i], b = vals[j * cols + i + 1];
        const c = vals[(j + 1) * cols + i + 1], d = vals[(j + 1) * cols + i];
        const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
        let k0 = Math.ceil((lo + 1) / step - 0.5), k1 = Math.floor((hi + 1) / step - 0.5);
        if (k1 < k0) continue;
        const x = (i - 1) * cell, y = (j - 1) * cell;
        for (let k = k0; k <= k1; k++) {
          const L = -1 + (k + 0.5) * step;
          const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          // edge interpolation points
          const top = () => [x + cell * ((L - a) / (b - a)), y];
          const right = () => [x + cell, y + cell * ((L - b) / (c - b))];
          const bottom = () => [x + cell * ((L - d) / (c - d)), y + cell];
          const left = () => [x, y + cell * ((L - a) / (d - a))];
          const p = k % 5 === 0 ? major : minor;
          const seg = (e1, e2) => { const p1 = e1(), p2 = e2(); p.moveTo(p1[0], p1[1]); p.lineTo(p2[0], p2[1]); };
          switch (idx) {
            case 1: case 14: seg(left, bottom); break;
            case 2: case 13: seg(bottom, right); break;
            case 3: case 12: seg(left, right); break;
            case 4: case 11: seg(top, right); break;
            case 5: seg(left, top); seg(bottom, right); break;
            case 6: case 9: seg(top, bottom); break;
            case 7: case 8: seg(left, top); break;
            case 10: seg(left, bottom); seg(top, right); break;
          }
        }
      }
    }
    ctx.lineCap = "round";
    ctx.lineWidth = 1;
    ctx.strokeStyle = grad(0.55, 0.13);
    ctx.stroke(minor);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = grad(0.85, 0.26);
    ctx.stroke(major);
  }

  /* ---------------- Particles & stars ---------------- */
  function drawParticles(dt) {
    const max = 140;
    for (const p of particles) {
      if (interactive && mouse.power > 0.05) {
        const dx = mouse.sx - p.x, dy = mouse.sy - p.y, d = Math.hypot(dx, dy);
        if (d < 200 && d > 1) { p.vx -= (dx / d) * 0.02 * mouse.power; p.vy -= (dy / d) * 0.02 * mouse.power; }
      }
      p.vx *= 0.995; p.vy *= 0.995;
      if (Math.hypot(p.vx, p.vy) < 0.12) { p.vx += (Math.random() - 0.5) * 0.05; p.vy += (Math.random() - 0.5) * 0.05; }
      p.x += p.vx * dt * speed; p.y += p.vy * dt * speed;
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
    }
    ctx.lineWidth = 1;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < max) {
          ctx.strokeStyle = `rgba(${rgb},${(1 - d / max) * 0.25})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      ctx.fillStyle = `rgba(${rgb},0.75)`;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.283); ctx.fill();
    }
  }
  function drawStars(dt) {
    const px = interactive ? (mouse.sx - W / 2) * 0.02 * mouse.power : 0;
    const py = interactive ? (mouse.sy - H / 2) * 0.02 * mouse.power : 0;
    for (const s of stars) {
      s.x -= s.z * 0.25 * dt * speed;
      if (s.x < -20) { s.x = W + 20; s.y = Math.random() * H; }
      const tw = 0.45 + Math.sin(t * 2 + s.p) * 0.35;
      ctx.fillStyle = `rgba(${s.z > 0.75 ? rgb : "255,255,255"},${tw * s.z})`;
      ctx.beginPath(); ctx.arc(s.x - px * s.z, s.y - py * s.z, s.z * 1.4, 0, 6.283); ctx.fill();
    }
  }

  /* ---------------- Loop ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    if (paused || document.hidden || mode === "none" || mode === "aurora") return;
    const elapsed = now - last;
    if (mode !== "waves" && elapsed < 1000 / 40) return;
    const dt = Math.min(elapsed / 16.7, 3);
    last = now;
    t += 0.016 * dt * speed;
    // ease the cursor so the field flows instead of snapping
    mouse.power += (mouse.target - mouse.power) * 0.05 * dt;
    mouse.sx += (mouse.x - mouse.sx) * 0.12 * dt;
    mouse.sy += (mouse.y - mouse.sy) * 0.12 * dt;
    ctx.clearRect(0, 0, W, H);
    if (mode === "waves") drawWaves(Math.min(elapsed, 50));
    else if (mode === "topo") drawTopo(now);
    else if (mode === "particles") drawParticles(dt);
    else if (mode === "stars") drawStars(dt);
  }

  const readAccent = () => getComputedStyle(document.documentElement).getPropertyValue("--accent-rgb").trim().replace(/\s/g, "") || rgb;
  let objUrl = null;

  D.bg = {
    apply(s) {
      mode = s.anim;
      lineAlpha = document.documentElement.dataset.mode === "light" ? 0.2 : 0.2;
      speed = s.animSpeed;
      interactive = s.cursorFx !== false;
      const nd = s.density || 1;
      if (nd !== density) { density = nd; resize(); }
      if (!lines.length) buildWaves();
      rgb = readAccent();
      document.getElementById("bg-aurora").classList.toggle("on", mode === "aurora");
      const drawn = ["waves", "topo", "particles", "stars"].includes(mode);
      canvas.style.display = drawn ? "" : "none";
      if (!drawn) ctx.clearRect(0, 0, W, H);
      const blur = s.bgBlur ? `blur(${s.bgBlur}px)` : "";
      document.getElementById("bg-image").style.filter = blur;
      document.getElementById("bg-video").style.filter = blur;
      document.getElementById("bg-dim").style.opacity = s.hasBg ? s.bgDim / 100 : 0;
      this.loadWallpaper(s.hasBg);
    },
    /** Wallpaper record in IndexedDB: Blob (image/video), data URL, or {kind, url}. */
    async loadWallpaper(has) {
      const img = document.getElementById("bg-image");
      const vid = document.getElementById("bg-video");
      const p = D.profile();
      const clear = () => { img.style.backgroundImage = ""; vid.hidden = true; vid.removeAttribute("src"); vid.load?.(); };
      if (!has || !p) return clear();
      const rec = await D.files.get("bg:" + p.id);
      if (!rec) return clear();
      let kind = "image", url = "";
      if (rec instanceof Blob) {
        if (objUrl) URL.revokeObjectURL(objUrl);
        objUrl = url = URL.createObjectURL(rec);
        kind = rec.type.startsWith("video/") ? "video" : "image";
      } else if (typeof rec === "string") url = rec;
      else { kind = rec.kind; url = rec.url; }
      if (kind === "video") {
        img.style.backgroundImage = "";
        if (vid.getAttribute("src") !== url) vid.src = url;
        vid.hidden = false;
        vid.play().catch(() => {});
      } else {
        vid.hidden = true;
        vid.removeAttribute("src");
        img.style.backgroundImage = `url("${url}")`;
      }
    },
    pause(v) {
      paused = v;
      const vid = document.getElementById("bg-video");
      if (!vid.hidden) v ? vid.pause() : vid.play().catch(() => {});
    },
  };

  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
})(window.Drift);
