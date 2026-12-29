(() => {
  const section = document.getElementById("universe");
  const stage = document.getElementById("uni-stage");
  const canvas = document.getElementById("uni-canvas");
  const ctx = canvas.getContext("2d");
  const caption = document.getElementById("uni-caption");
  const levelBox = document.getElementById("uni-levels");

  const TAU = Math.PI * 2;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  const LOG_MIN = -6.1,
    LOG_MAX = 1.8;

  const LEVELS = [
    [-9.0, "The Local Universe"],
    [-4.3, "The Local Group"],
    [-3.0, "The Milky Way"],
    [-1.0, "The Solar Neighbourhood"],
  ];

  const MW_X = -26000;
  const RAIL = [
    [-6.1, 0, 0],
    [-4.6, 0, 0],
    [-3.2, MW_X, 0],
    [-2.0, MW_X, 0],
    [-0.6, 0, 0],
    [1.8, 0, 0],
  ];

  const PALETTE = {
    // không dùng vàng
    blue: "#8fb0ff",
    white: "#dbe6ff",
    peach: "#ffd6c2",
    pink: "#ff8fc0",
    violet: "#b3a2ff",
    red: "#ff6f7d",
    orange: "#ff9d6b",
  };
  const STAR_COLORS = {
    O: "#8fb0ff",
    B: "#9dbcff",
    A: "#dbe6ff",
    F: "#efeaff",
    G: "#ffd6c2",
    K: "#ff9d6b",
    M: "#ff6f7d",
  };

  const STATS = [
    ["Class", "spectral_class"],
    ["Distance", "distance"],
    ["Diameter", "diameter"],
    ["Mass", "mass"],
    ["Stars (est.)", "stars_count"],
    ["Temperature", "temperature"],
    ["Constellation", "constellation"],
    ["Moons", "moons"],
    ["Magnitude", "magnitude"],
  ];

  let W = 0,
    H = 0,
    dpr = 1;
  let logz = -5.4,
    target = -5.4;
  let focus = null,
    focusAmt = 0,
    focusWant = 0;
  let galaxies = [],
    stars = [],
    sunItem = null;
  let bgStars = [];
  const SOLAR_LINK = { kind: "link", name: "Solar System" };
  let hovered = null,
    selected = null,
    hitList = [];
  let panX = 0,
    panY = 0,
    panTX = 0,
    panTY = 0;
  let drag = null,
    dragging = false,
    suppressClick = false;
  let visible = false,
    loaded = false,
    touched = false;
  let lastT = 0,
    startT = 0;
  const sprites = new Map();

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smooth = (x) => x * x * (3 - 2 * x);
  const lerp = (a, b, t) => a + (b - a) * t;

  function rng(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function railCenter(lz) {
    for (let i = 0; i < RAIL.length - 1; i++) {
      const a = RAIL[i],
        b = RAIL[i + 1];
      if (lz <= b[0]) {
        const t = smooth(clamp((lz - a[0]) / (b[0] - a[0]), 0, 1));
        return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
      }
    }
    return [0, 0];
  }

  function camera() {
    const z = Math.pow(10, logz);
    let [cx, cy] = railCenter(logz);
    if (focus && focusAmt > 0) {
      const f = smooth(focusAmt);
      cx = lerp(cx, focus.x, f);
      cy = lerp(cy, focus.y, f);
    }
    return { z, cx: cx + panX, cy: cy + panY };
  }

  const toScreen = (c, x, y) => [
    W / 2 + (x - c.cx) * c.z,
    H / 2 + (y - c.cy) * c.z,
  ];

  function fitLog(g) {
    return Math.log10((0.7 * Math.min(W, H)) / g.size);
  }

  function makeSprite(g) {
    const key =
      g.shape + "|" + (g.tint || "") + "|" + (g.bar ? 1 : 0) + "|" + g.id;
    if (sprites.has(key)) return sprites.get(key);

    const S = g.id === 1 ? 1024 : 384;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const x = c.getContext("2d");
    const R = S / 2,
      rnd = rng(g.id * 977);
    x.translate(R, R);
    x.globalCompositeOperation = "lighter";

    const glow = (r, col, a0, a1 = 0) => {
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, col.replace("A", a0));
      gr.addColorStop(1, col.replace("A", a1));
      x.fillStyle = gr;
      x.beginPath();
      x.arc(0, 0, r, 0, TAU);
      x.fill();
    };
    const dot = (px, py, r, col, a) => {
      x.globalAlpha = a;
      x.fillStyle = col;
      x.beginPath();
      x.arc(px, py, r, 0, TAU);
      x.fill();
    };
    const cloud = (n, rx, ry, col, spread = 2.2, big = 1.3) => {
      for (let i = 0; i < n; i++) {
        const r = Math.pow(rnd(), spread) * R,
          th = rnd() * TAU;
        const c = typeof col === "function" ? col(r / R) : col;
        dot(
          Math.cos(th) * r * rx,
          Math.sin(th) * r * ry,
          0.45 + rnd() * big,
          c,
          0.25 + rnd() * 0.65,
        );
      }
      x.globalAlpha = 1;
    };
    const tintMain =
      { pink: PALETTE.pink, violet: PALETTE.violet, blue: PALETTE.blue }[
        g.tint
      ] || PALETTE.blue;

    if (g.shape === "spiral") {
      glow(R * 0.95, "rgba(120,100,255,A)", 0.05);
      glow(R * 0.3, "rgba(255,170,170,A)", 0.16);
      const arms = g.id === 1 ? 4 : 2,
        n = g.id === 1 ? 11000 : 4200;
      const pitch = 0.23; // góc xoắn (rad)
      for (let i = 0; i < n; i++) {
        const k = Math.floor(rnd() * arms);
        const t = Math.pow(rnd(), 0.8);
        const r = R * 0.08 + t * R * 0.88;
        const th =
          (k * TAU) / arms +
          Math.log(r / (R * 0.08)) / pitch +
          (rnd() - 0.5) * (0.5 + t * 0.6);
        const rr = r + (rnd() - 0.5) * R * 0.05;
        const col =
          t < 0.3 ? PALETTE.peach : t < 0.65 ? PALETTE.violet : PALETTE.blue;
        dot(
          Math.cos(th) * rr,
          Math.sin(th) * rr,
          0.6 + rnd() * (S > 500 ? 1.7 : 1.1),
          col,
          0.25 + rnd() * 0.6,
        );
      }
      x.globalAlpha = 1;
      if (g.bar) {
        // thanh sáng ở tâm
        x.save();
        x.rotate(0.45);
        x.scale(1, 0.26);
        glow(R * 0.3, "rgba(255,214,194,A)", 0.3);
        x.restore();
      }
      cloud(
        g.id === 1 ? 1800 : 700,
        1,
        1,
        (t) => (t < 0.4 ? PALETTE.peach : PALETTE.white),
        3,
        1.1,
      );
      glow(R * 0.06, "rgba(255,240,235,A)", 0.85);
    } else if (g.shape === "elliptical") {
      glow(R * 0.9, "rgba(255,190,190,A)", 0.06);
      cloud(
        4500,
        1,
        1,
        (t) =>
          t < 0.3 ? PALETTE.white : t < 0.6 ? PALETTE.peach : PALETTE.orange,
        2.4,
        1.2,
      );
      glow(R * 0.07, "rgba(255,255,255,A)", 0.9);
    } else if (g.shape === "irregular") {
      for (let i = 0; i < 9; i++) {
        x.save();
        x.translate((rnd() - 0.5) * R, (rnd() - 0.5) * R * 0.8);
        glow(
          R * (0.25 + rnd() * 0.35),
          rnd() < 0.5 ? "rgba(180,170,255,A)" : "rgba(255,150,200,A)",
          0.07,
        );
        x.restore();
      }
      for (let i = 0; i < 2200; i++)
        dot(
          (rnd() - 0.5) * R * 1.6,
          (rnd() - 0.5) * R * 1.2,
          0.45 + rnd() * 1.1,
          rnd() < 0.5 ? PALETTE.white : PALETTE.violet,
          0.3 + rnd() * 0.6,
        );
      x.globalAlpha = 1;
    } else if (g.shape === "ring") {
      const gr = x.createRadialGradient(0, 0, R * 0.45, 0, 0, R * 0.92);
      gr.addColorStop(0, "rgba(143,176,255,0)");
      gr.addColorStop(0.55, "rgba(143,176,255,0.14)");
      gr.addColorStop(0.8, "rgba(255,143,192,0.10)");
      gr.addColorStop(1, "rgba(179,162,255,0)");
      x.fillStyle = gr;
      x.beginPath();
      x.arc(0, 0, R * 0.95, 0, TAU);
      x.fill();
      glow(R * 0.12, "rgba(255,214,194,A)", 0.5);
      cloud(500, 1, 1, PALETTE.peach, 3, 1);
      for (let i = 0; i < 2600; i++) {
        const th = rnd() * TAU,
          r = R * (0.55 + rnd() * 0.3);
        dot(
          Math.cos(th) * r,
          Math.sin(th) * r,
          0.5 + rnd() * 1.2,
          PALETTE.white,
          0.3 + rnd() * 0.6,
        );
      }
      x.globalAlpha = 1;
    } else {
      x.save();
      x.scale(1, 0.55);
      glow(
        R * 0.98,
        tintMain === PALETTE.pink
          ? "rgba(255,143,192,A)"
          : tintMain === PALETTE.violet
            ? "rgba(179,162,255,A)"
            : "rgba(170,190,255,A)",
        0.06,
      );
      x.restore();
      x.save();
      x.scale(1, 0.4);
      cloud(5200, 1, 1, (t) => (t < 0.3 ? PALETTE.peach : tintMain), 1.8, 1.2);
      x.restore();
      glow(R * 0.06, "rgba(255,255,255,A)", 0.8);
      x.globalCompositeOperation = "source-over";
      x.fillStyle = "rgba(8,6,20,0.6)";
      x.beginPath();
      x.ellipse(0, R * 0.03, R * 0.85, R * 0.045, 0, 0, TAU);
      x.fill();
    }
    sprites.set(key, c);
    return c;
  }

  function drawGalaxy(g, sx, sy, Rpx, alpha, isSel) {
    if (alpha <= 0.01) return;
    const col =
      g.shape === "irregular"
        ? PALETTE.violet
        : g.shape === "elliptical"
          ? PALETTE.peach
          : g.tint
            ? PALETTE[g.tint]
            : PALETTE.blue;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (Rpx < 3) {
      const r = 2;
      const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.25, col + "cc");
      gr.addColorStop(1, col + "00");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 3, 0, TAU);
      ctx.fill();
    } else {
      ctx.translate(sx, sy);
      ctx.rotate(g.rot || 0);
      ctx.scale(1, g.tilt || 1);
      ctx.drawImage(makeSprite(g), -Rpx, -Rpx, Rpx * 2, Rpx * 2);
    }
    ctx.restore();
  }

  function buildWorld(gData, sData) {
    galaxies = gData.map((d) => {
      const a = (d.angle * Math.PI) / 180;
      return {
        kind: "galaxy",
        data: d,
        id: d.id,
        name: d.name,
        shape: d.shape,
        tint: d.tint,
        bar: d.bar,
        tilt: d.tilt || 1,
        rot: d.rot || 0,
        size: d.diameter_ly,
        x: Math.cos(a) * d.distance_ly,
        y: Math.sin(a) * d.distance_ly,
      };
    });

    const r = rng(404);
    stars = [];
    sData.forEach((d) => {
      if (d.name === "Sun") {
        sunItem = {
          kind: "star",
          data: d,
          name: "Sun",
          x: 0,
          y: 0,
          color: STAR_COLORS.G,
          isSun: true,
        };
        return;
      }
      const a = r() * TAU;
      stars.push({
        kind: "star",
        data: d,
        name: d.name,
        x: Math.cos(a) * d.distance_ly,
        y: Math.sin(a) * d.distance_ly,
        color: STAR_COLORS[(d.spectral_class || "A")[0]] || PALETTE.white,
      });
    });
  }

  function layout() {
    W = Math.max(stage.clientWidth, 300);
    H = Math.round(clamp(W * 0.68, 400, 540));
    dpr = window.devicePixelRatio || 1;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const r = rng(31);
    bgStars = Array.from({ length: Math.round((W * H) / 2800) }, () => ({
      x: r() * W,
      y: r() * H,
      r: 0.3 + r() * 0.9,
      ph: r() * TAU,
      sp: 0.4 + r() * 1.2,
    }));
  }

  const FONT = '600 11px ui-monospace, "Cascadia Mono", Consolas, monospace';
  function text(str, x, y, color, align = "left", spacing = "2px") {
    ctx.font = FONT;
    ctx.textAlign = align;
    if ("letterSpacing" in ctx) ctx.letterSpacing = spacing;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  }

  function glowDot(x, y, r, color, alpha) {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    gr.addColorStop(0, color);
    gr.addColorStop(0.25, color + "cc");
    gr.addColorStop(1, color + "00");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r * 3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.5, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function niceBar(maxLy) {
    const p = Math.pow(10, Math.floor(Math.log10(maxLy)));
    const m = maxLy / p;
    const v = (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
    return v;
  }

  function lengthLabel(ly) {
    if (ly >= 2e6)
      return (
        (ly / 1e6).toLocaleString("en", { maximumFractionDigits: 0 }) +
        " million light-years"
      );
    if (ly >= 1e3) return Math.round(ly).toLocaleString("en") + " light-years";
    if (ly >= 1) return (ly >= 10 ? Math.round(ly) : ly) + " light-years";
    return ly.toFixed(2) + " light-years";
  }

  function density(x, y) {
    const r = Math.hypot(x - MW_X, y);
    return Math.exp(-r / 9000) + 0.7 * Math.exp(-r / 2500);
  }

  function drawFieldStars(cam, oct, alpha) {
    if (alpha < 0.01) return;
    const T = Math.pow(10, oct);
    const z = cam.z;
    const x0 = Math.floor((cam.cx - W / 2 / z) / T),
      x1 = Math.floor((cam.cx + W / 2 / z) / T);
    const y0 = Math.floor((cam.cy - H / 2 / z) / T),
      y1 = Math.floor((cam.cy + H / 2 / z) / T);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
    for (let ix = x0; ix <= x1; ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        const r = rng((ix * 73856093) ^ (iy * 19349663) ^ (oct * 83492791));
        for (let n = 0; n < 90; n++) {
          const wx = (ix + r()) * T,
            wy = (iy + r()) * T;
          const keep = r(),
            size = r(),
            c = r();
          if (keep > Math.min(density(wx, wy) * 4, 1)) continue;
          const sx = W / 2 + (wx - cam.cx) * z,
            sy = H / 2 + (wy - cam.cy) * z;
          ctx.globalAlpha = alpha * (0.25 + size * 0.65);
          ctx.fillStyle =
            c < 0.3
              ? PALETTE.blue
              : c < 0.6
                ? PALETTE.white
                : c < 0.8
                  ? PALETTE.peach
                  : c < 0.92
                    ? PALETTE.orange
                    : PALETTE.red;
          const s = 0.8 + size * size * 1.8;
          ctx.fillRect(sx, sy, s, s);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  const bars = new Map();
  function drawScaleBar(z, dt) {
    const want = niceBar(150 / z);
    if (!bars.has(want)) bars.set(want, reduceMotion ? 1 : 0);
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 6);
    const bx = 20,
      by = H - 30;
    for (const [ly, a0] of bars) {
      const a = a0 + ((ly === want ? 1 : 0) - a0) * k;
      bars.set(ly, a);
      if (a < 0.02 && ly !== want) {
        bars.delete(ly);
        continue;
      }
      const px = ly * z;
      if (px > 260) continue;
      ctx.globalAlpha = a;
      ctx.strokeStyle = "rgba(242,243,250,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + px, by);
      ctx.moveTo(bx, by - 7);
      ctx.lineTo(bx, by + 7);
      ctx.moveTo(bx + px, by - 7);
      ctx.lineTo(bx + px, by + 7);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx + px / 2, by - 4);
      ctx.lineTo(bx + px / 2, by + 4);
      ctx.stroke();
      ctx.font = '600 12px ui-monospace, "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = "left";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "1.5px";
      ctx.fillStyle = "#f2f3fa";
      ctx.fillText(lengthLabel(ly).toUpperCase(), bx, by - 14);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    }
    ctx.globalAlpha = 1;
  }

  function easeRings(dt) {
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 5);
    const step = (it) => {
      it.hv = (it.hv || 0) + ((it === hovered ? 1 : 0) - (it.hv || 0)) * k;
      it.sl = (it.sl || 0) + ((it === selected ? 1 : 0) - (it.sl || 0)) * k;
    };
    galaxies.forEach(step);
    stars.forEach(step);
    if (sunItem) step(sunItem);
  }

  function drawRing(it, sx, sy, baseR, t) {
    const hv = it.hv || 0,
      sl = it.sl || 0;
    if (hv < 0.01 && sl < 0.01) return;
    const amt = Math.max(hv, sl);
    const R = baseR + 12 * (1 - amt);
    ctx.lineWidth = 1.2 + 0.4 * amt;
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, TAU);
    ctx.setLineDash([]);
    ctx.strokeStyle =
      "rgba(179,162,255," + (0.9 * hv * (1 - sl * 0.6)).toFixed(3) + ")";
    ctx.stroke();
    if (sl > 0.01) {
      ctx.beginPath();
      ctx.arc(sx, sy, R, 0, TAU);
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = reduceMotion ? 0 : -t * 0.004;
      ctx.strokeStyle = "rgba(179,162,255," + (0.95 * sl).toFixed(3) + ")";
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
  }

  function draw(t) {
    if (!startT) startT = t;
    const dt = Math.min((t - lastT) / 1000 || 0.016, 0.1);
    lastT = t;

    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2);
    logz += (target - logz) * k;
    if (Math.abs(target - logz) < 0.0005) logz = target;
    focusAmt +=
      (focusWant - focusAmt) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 2.4));
    if (focusWant === 0 && focusAmt < 0.002) {
      focusAmt = 0;
      focus = null;
    }

    const zNow = Math.pow(10, logz),
      lim = (0.6 * Math.min(W, H)) / zNow;
    panTX = clamp(panTX, -lim, lim);
    panTY = clamp(panTY, -lim, lim);
    const kp = reduceMotion ? 1 : 1 - Math.exp(-dt * (dragging ? 18 : 6));
    panX += (panTX - panX) * kp;
    panY += (panTY - panY) * kp;
    if (
      Math.abs(panTX - panX) < 1e-9 * lim &&
      Math.abs(panTY - panY) < 1e-9 * lim
    ) {
      panX = panTX;
      panY = panTY;
    }
    easeRings(dt);
    const cam = camera();
    const z = cam.z;
    hitList = [];
    ctx.clearRect(0, 0, W, H);

    for (const s of bgStars) {
      const a = 0.12 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.ph));
      ctx.fillStyle = "rgba(226,230,255," + a.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }

    const mwAlpha = (g) => {
      const R = (g.size / 2) * z;
      return g.id === 1
        ? clamp(1 - (R - 300) / 500, 0, 1)
        : clamp(1 - (R - 2500) / 2500, 0, 1);
    };
    const gLabels = [];
    galaxies.forEach((g) => {
      const [sx, sy] = toScreen(cam, g.x, g.y);
      const Rpx = (g.size / 2) * z;
      if (
        sx < -Rpx - 40 ||
        sx > W + Rpx + 40 ||
        sy < -Rpx - 40 ||
        sy > H + Rpx + 40
      )
        return;
      const al = mwAlpha(g) * (g === selected || g === hovered ? 1 : 0.92);
      drawGalaxy(g, sx, sy, Rpx, al, g === selected);
      const rHit = Math.max(Rpx, 9);
      if (al > 0.05)
        hitList.push({ item: g, x: sx, y: sy, r: Math.min(rHit, 400), pri: 3 });
      drawRing(g, sx, sy, Math.max(Math.min(Rpx, 400), 10) + 6, t);
      if (al > 0.15 && Rpx < 700) gLabels.push({ g, sx, sy, Rpx });
    });

    const fieldA =
      clamp((logz + 3.6) / 0.8, 0, 1) * clamp((2.4 - logz) / 1.2, 0, 1);
    if (fieldA > 0.01) {
      const u = -logz + 2.0;
      const oct = Math.floor(u),
        fr = u - oct;
      drawFieldStars(cam, oct, (1 - fr) * fieldA);
      drawFieldStars(cam, oct + 1, fr * fieldA);
    }

    const starA = clamp((logz + 3.2) / 0.8, 0, 1);
    const labels = [];
    if (starA > 0.01) {
      const all = sunItem ? [sunItem, ...stars] : stars;
      all.forEach((s) => {
        const [sx, sy] = toScreen(cam, s.x, s.y);
        if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) return;
        const r = s.isSun ? 4.6 : 3.6;
        const act = s === selected || s === hovered;
        glowDot(sx, sy, r, s.color, starA);
        hitList.push({
          item: s,
          x: sx,
          y: sy,
          r: Math.max(r * 2.2, 10),
          pri: 2,
        });
        drawRing(s, sx, sy, r * 2.6 + 4, t);
        labels.push({
          txt: s.isSun ? "SUN · YOU ARE HERE" : s.name.toUpperCase(),
          x: sx + r * 2 + 8,
          y: sy + 4,
          act,
          a: starA,
        });
      });
    }

    const linkA = clamp((logz + 0.2) / 0.8, 0, 1);
    if (linkA > 0.02) {
      const [lx, ly] = toScreen(cam, 0, 0);
      if (lx > 60 && lx < W - 60 && ly > 80 && ly < H - 30) {
        const on = hovered === SOLAR_LINK;
        const label = "SOLAR SYSTEM  \u2193";
        ctx.font = FONT;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
        const tw = ctx.measureText(label).width + 28;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        const bx0 = lx - tw / 2,
          by0 = ly - 58;
        ctx.globalAlpha = linkA;
        ctx.fillStyle = on ? "rgba(106,76,255,0.55)" : "rgba(20,16,48,0.7)";
        ctx.strokeStyle = on ? "rgba(179,162,255,1)" : "rgba(179,162,255,0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx0, by0, tw, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = 1;
        text(
          label,
          lx,
          by0 + 17,
          on ? "#ffffff" : "rgba(226,230,255," + (0.9 * linkA).toFixed(2) + ")",
          "center",
        );
        if (linkA > 0.5)
          hitList.push({
            item: SOLAR_LINK,
            x: lx,
            y: by0 + 13,
            r: tw / 2 + 4,
            pri: 5,
          });
      }
    }

    const placed = [];
    const put = (txt, x, y, color, a, align = "left") => {
      ctx.font = FONT;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
      const w = ctx.measureText(txt).width;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      const b = {
        x0: align === "left" ? x : x - w,
        x1: align === "left" ? x + w : x,
        y0: y - 12,
        y1: y + 4,
      };
      if (
        placed.some(
          (p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0,
        )
      )
        return;
      placed.push(b);
      ctx.globalAlpha = a;
      text(txt, x, y, color, align);
      ctx.globalAlpha = 1;
    };
    labels
      .sort((a, b) => (b.act ? 1 : 0) - (a.act ? 1 : 0))
      .forEach((l) =>
        put(l.txt, l.x, l.y, l.act ? "#f2f3fa" : "rgba(160,165,189,0.95)", l.a),
      );
    gLabels
      .sort(
        (a, b) =>
          (b.g === selected || b.g === hovered ? 1 : 0) -
            (a.g === selected || a.g === hovered ? 1 : 0) || b.Rpx - a.Rpx,
      )
      .forEach(({ g, sx, sy, Rpx }) => {
        const act = g === selected || g === hovered;
        const off = Math.min(Rpx, 400) * (g.tilt || 1) + 14;
        put(
          g.name.toUpperCase(),
          sx,
          sy + off,
          act ? "#f2f3fa" : "rgba(160,165,189,0.95)",
          1,
          "center",
        );
      });

    let li = 0;
    LEVELS.forEach(([lz], i) => {
      if (logz >= lz) li = i;
    });
    text(LEVELS[li][1].toUpperCase(), 18, 28, "rgba(242,243,250,0.92)");
    markLevelButtons();

    drawScaleBar(z, dt);

    if (!touched) {
      const pulse = reduceMotion
        ? 1
        : 0.6 + 0.4 * Math.sin((t - startT) * 0.003);
      ctx.globalAlpha = pulse;
      text(
        W > 560 ? "SCROLL TO ZOOM  ·  DRAG TO MOVE" : "PINCH TO ZOOM",
        W / 2,
        H - 22,
        "#f2f3fa",
        "center",
        "3px",
      );
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    draw(now);
    if (visible && !reduceMotion) requestAnimationFrame(frame);
  }
  function redraw() {
    if (reduceMotion) draw(performance.now());
  }

  function setTarget(v) {
    target = clamp(
      v,
      LOG_MIN,
      focus ? Math.min(LOG_MAX, fitLog(focus) + 1.3) : LOG_MAX,
    );
    redraw();
  }

  function flyTo(lz, release = true) {
    if (release) {
      focusWant = 0;
    }
    panTX = panTY = 0;
    touched = true;
    target = clamp(lz, LOG_MIN, LOG_MAX);
    redraw();
  }

  canvas.addEventListener(
    "wheel",
    (ev) => {
      const dz = -ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0016);
      const next = clamp(
        target + dz,
        LOG_MIN,
        focus ? Math.min(LOG_MAX, fitLog(focus) + 1.3) : LOG_MAX,
      );
      if (next === target && Math.abs(dz) > 0) return;
      ev.preventDefault();
      touched = true;
      target = next;
      redraw();
    },
    { passive: false },
  );

  const pointers = new Map();
  let pinchStart = null;
  canvas.addEventListener("pointerdown", (ev) => {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), t: target };
      drag = null;
    } else if (
      pointers.size === 1 &&
      (ev.pointerType !== "mouse" || ev.button === 0)
    ) {
      drag = {
        id: ev.pointerId,
        x0: ev.clientX,
        y0: ev.clientY,
        x: ev.clientX,
        y: ev.clientY,
        t: performance.now(),
        vx: 0,
        vy: 0,
      };
    }
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (pointers.has(ev.pointerId))
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      touched = true;
      setTarget(pinchStart.t + Math.log10(d / pinchStart.d) * 2.2);
      return;
    }
    // Giữ chuột trái và kéo: dời bản đồ theo tay
    if (drag && drag.id === ev.pointerId) {
      if (
        !dragging &&
        Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 5
      ) {
        dragging = true;
        touched = true;
        hovered = null;
        canvas.style.cursor = "grabbing";
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch (e) {}
      }
      if (dragging) {
        const z = Math.pow(10, logz),
          now = performance.now();
        const dx = (ev.clientX - drag.x) / z,
          dy = (ev.clientY - drag.y) / z;
        panTX -= dx;
        panTY -= dy;
        const dts = Math.max((now - drag.t) / 1000, 0.008);
        drag.vx = drag.vx * 0.6 + (-dx / dts) * 0.4;
        drag.vy = drag.vy * 0.6 + (-dy / dts) * 0.4;
        drag.x = ev.clientX;
        drag.y = ev.clientY;
        drag.t = now;
        redraw();
        return;
      }
    }
    hovered = hit(ev);
    canvas.style.cursor = hovered ? "pointer" : "grab";
    redraw();
  });
  const dropPointer = (ev) => {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (drag && drag.id === ev.pointerId) {
      if (dragging) {
        const idle = performance.now() - drag.t;
        if (idle < 90) {
          panTX += drag.vx * 0.28;
          panTY += drag.vy * 0.28;
        }
        suppressClick = true;
        setTimeout(() => {
          suppressClick = false;
        }, 0);
        canvas.style.cursor = "grab";
      }
      dragging = false;
      drag = null;
      redraw();
    }
  };
  canvas.addEventListener("pointerup", dropPointer);
  canvas.addEventListener("pointercancel", dropPointer);
  canvas.addEventListener("pointerleave", () => {
    if (!dragging) {
      hovered = null;
      redraw();
    }
  });

  canvas.addEventListener("dblclick", (ev) => {
    if (hit(ev)) return;
    panTX = panTY = 0;
    redraw();
  });

  function hit(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left,
      my = ev.clientY - rect.top;
    let best = null,
      bestScore = Infinity;
    hitList.forEach((h) => {
      const d = Math.hypot(mx - h.x, my - h.y);
      if (d > h.r) return;
      const score = d / h.r - h.pri * 0.3;
      if (score < bestScore) {
        best = h.item;
        bestScore = score;
      }
    });
    return best;
  }

  canvas.addEventListener("click", (ev) => {
    if (pinchStart || suppressClick) return;
    const it = hit(ev);
    if (it === SOLAR_LINK) {
      goToSolarSystem();
      return;
    }
    if (it) select(it);
  });

  function goToSolarSystem() {
    const el = document.getElementById("planets");
    if (el)
      el.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
  }

  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", (ev) => {
    const step = ev.shiftKey ? 1 : 0.4;
    if (ev.key === "+" || ev.key === "=" || ev.key === "ArrowUp") {
      ev.preventDefault();
      touched = true;
      setTarget(target + step);
    } else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      ev.preventDefault();
      touched = true;
      panTX +=
        ((ev.key === "ArrowRight" ? 1 : -1) * 0.15 * W) / Math.pow(10, logz);
      redraw();
    } else if (ev.key === "-" || ev.key === "_" || ev.key === "ArrowDown") {
      ev.preventDefault();
      touched = true;
      setTarget(target - step);
    }
  });

  let markedBtn = null;
  function markLevelButtons() {
    const btns = levelBox.querySelectorAll("button[data-log]");
    let best = null,
      bd = Infinity;
    btns.forEach((b) => {
      const d = Math.abs(Number(b.dataset.log) - logz);
      if (d < bd) {
        best = b;
        bd = d;
      }
    });
    if (best === markedBtn) return;
    markedBtn = best;
    btns.forEach((b) => b.setAttribute("aria-pressed", String(b === best)));
  }
  levelBox.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.goto) {
      goToSolarSystem();
    } else if (b.dataset.log) {
      flyTo(Number(b.dataset.log));
    } else if (b.dataset.step) {
      touched = true;
      setTarget(target + Number(b.dataset.step));
    }
  });

  function select(it) {
    selected = it;
    touched = true;
    const d = it.data;

    if (it.kind === "galaxy") {
      panTX = panTY = 0;
    }
    if (it.kind === "galaxy" && it.id !== 1) {
      focus = it;
      focusWant = 1;
      target = clamp(fitLog(it), LOG_MIN, LOG_MAX);
    } else if (it.kind === "galaxy") {
      focusWant = 0;
      target = clamp(fitLog(it) + 0.05, LOG_MIN, LOG_MAX);
    }

    document.getElementById("uni-intro").hidden = true;
    document.getElementById("uni-detail").hidden = false;
    document.getElementById("uni-type").textContent = d.type || "Star";
    document.getElementById("uni-name").textContent = d.name;
    document.getElementById("uni-desc").textContent = d.description || "";
    showPhoto(it);

    const stats = document.getElementById("uni-stats");
    stats.replaceChildren();
    STATS.forEach(([label, key]) => {
      if (d[key] === undefined) return;
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = String(d[key]);
      row.append(dt, dd);
      stats.append(row);
    });

    caption.classList.remove("swap");
    void caption.offsetWidth;
    caption.classList.add("swap");
    redraw();
  }

  function showPhoto(it) {
    const wrap = document.getElementById("uni-photo-wrap");
    const img = document.getElementById("uni-photo");
    wrap.hidden = false;
    wrap.classList.add("loading");
    let url;
    if (it.kind === "galaxy") {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 256;
      const x = c.getContext("2d");
      x.fillStyle = "#04050c";
      x.fillRect(0, 0, 640, 256);
      const r = rng(it.id * 13);
      for (let i = 0; i < 160; i++) {
        x.fillStyle = "rgba(226,230,255," + (0.15 + r() * 0.6).toFixed(2) + ")";
        x.beginPath();
        x.arc(r() * 640, r() * 256, 0.4 + r() * 0.9, 0, TAU);
        x.fill();
      }
      const R = 112;
      x.save();
      x.translate(320, 128);
      x.rotate(it.rot || 0);
      x.scale(1, it.tilt || 1);
      x.drawImage(makeSprite(it), -R, -R, R * 2, R * 2);
      x.restore();
      url = c.toDataURL("image/jpeg", 0.85);
    } else if (it.kind === "star") {
      url = it.data.image_url || it.data.thumbnail;
    } else {
      url = it.data.image_url || it.data.thumbnail;
    }
    const next = new Image();
    next.onload = () => {
      if (selected !== it) return;
      img.src = url;
      img.alt = it.name;
      img.style.animation = "none";
      void img.offsetWidth;
      img.style.animation = "";
      wrap.classList.remove("loading");
    };
    next.onerror = () => {
      wrap.hidden = true;
    };
    next.src = url;
  }

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  async function load() {
    try {
      const [gl, sl] = await Promise.all([
        fetchJson("/api/galaxies?limit=50"),
        fetchJson("/api/stars?limit=50"),
      ]);
      const [g, s] = await Promise.all([
        Promise.all(gl.data.map((x) => fetchJson("/api/galaxies/" + x.id))),
        Promise.all(sl.data.map((x) => fetchJson("/api/stars/" + x.id))),
      ]);
      buildWorld(
        g.filter((x) => typeof x.distance_ly === "number"),
        s,
      );
      if (galaxies.length === 0) throw new Error("empty");
      loaded = true;
    } catch (err) {
      console.warn("Không tải được dữ liệu vũ trụ:", err);
      section.hidden = true;
    }
  }

  async function init() {
    layout();
    new ResizeObserver(() => {
      layout();
      redraw();
    }).observe(stage);
    markLevelButtons();

    new IntersectionObserver(
      async ([entry]) => {
        const was = visible;
        visible = entry.isIntersecting;
        if (visible && !loaded) {
          await load();
          if (!loaded) return;
          redraw();
        }
        if (visible && !was && loaded) {
          startT = 0;
          requestAnimationFrame(frame);
        }
      },
      { rootMargin: "200px 0px" },
    ).observe(stage);
  }

  init();
})();
