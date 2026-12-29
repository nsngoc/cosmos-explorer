(() => {
  const section = document.getElementById("planets");
  const stage = document.getElementById("solar-stage");
  const canvas = document.getElementById("solar-canvas");
  const ctx = canvas.getContext("2d");
  const chipsBox = document.getElementById("solar-chips");
  const caption = document.getElementById("planet-caption");

  const TAU = Math.PI * 2;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  const LOOK = {
    mercury: { at: 0.095, size: 0.034 },
    venus: { at: 0.16, size: 0.046 },
    earth: { at: 0.225, size: 0.05 },
    mars: { at: 0.29, size: 0.04 },
    jupiter: { at: 0.395, size: 0.105 },
    saturn: { at: 0.515, size: 0.078 },
    uranus: { at: 0.63, size: 0.06 },
    neptune: { at: 0.735, size: 0.059 },
    pluto: { at: 0.835, size: 0.032 },
  };
  const SPRITE_BODY_R = 128;
  const MIN_WIDTH = 700;
  const STATS = [
    ["Diameter", "diameter"],
    ["Mass", "mass"],
    ["Distance", "distance"],
    ["Temperature", "temperature"],
    ["Moons", "moons"],
    ["Age", "age"],
    ["Class", "spectral_class"],
    ["Planets", "planets"],
  ];

  const sun = { key: "sun", name: "Sun", kind: "star", id: null };
  let bodies = [];
  let entries = [];
  let stars = [];
  let K = 1,
    W = 0,
    H = 0,
    cy = 0,
    sunX = 0,
    sunR = 0,
    dpr = 1;
  let hovered = null;
  let selected = null;
  let visible = true;
  let lastT = 0;
  const details = new Map();

  function layout() {
    W = Math.max(stage.clientWidth, MIN_WIDTH);
    H = Math.round(Math.min(Math.max(W * 0.62, 360), 540));
    K = Math.min(1, W / 1000);
    dpr = window.devicePixelRatio || 1;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cy = H / 2;
    sunR = H * 0.62;
    sunX = -sunR * 0.8;

    bodies.forEach((b) => {
      b.baseX = W * b.at;
      b.a = b.baseX - sunX;
      b.b = Math.min(b.a * 0.26, H * 0.48);
      b.frame = Math.max(b.size * H * K, 9) + 8;
    });

    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    stars = Array.from({ length: Math.round((W * H) / 2600) }, () => ({
      x: rnd() * W,
      y: rnd() * H,
      r: 0.3 + rnd() * 1.1,
      ph: rnd() * TAU,
      sp: 0.4 + rnd() * 1.2,
    }));
  }

  function place(b, t) {
    const th = reduceMotion ? 0 : b.amp * Math.sin(b.tt * b.w + b.ph);
    b.x = sunX + b.a * Math.cos(th);
    b.y = cy + b.b * Math.sin(th);
    b.r = Math.max(b.size * H * K, 9) * (1 + 0.07 * b.act);
  }

  function drawStars(t) {
    for (const s of stars) {
      const a = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.ph));
      ctx.fillStyle = "rgba(226, 230, 255," + a.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawSun(t) {
    const pulse = 1 + 0.015 * Math.sin(t * 0.0012);
    const R = sunR * pulse;

    // vầng sáng ngoài: cam chuyển sang hồng tím
    let g = ctx.createRadialGradient(sunX, cy, R * 0.9, sunX, cy, R * 1.9);
    g.addColorStop(0, "rgba(255, 140, 70, 0.45)");
    g.addColorStop(0.35, "rgba(255, 100, 140, 0.16)");
    g.addColorStop(1, "rgba(106, 76, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, cy, R * 1.9, 0, TAU);
    ctx.fill();

    g = ctx.createRadialGradient(sunX, cy, R * 0.55, sunX, cy, R);
    g.addColorStop(0, "#b3321a");
    g.addColorStop(0.7, "#ff7a35");
    g.addColorStop(0.93, "#ffc58a");
    g.addColorStop(1, "#fff1de");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, cy, R, 0, TAU);
    ctx.fill();

    // Vòng sáng và tên khi rê chuột hoặc chọn Mặt Trời
    const active = sun.act > 0.02;
    if (active) {
      ctx.beginPath();
      ctx.arc(sunX, cy, R + 4 + 3 * sun.act, 0, TAU);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle =
        "rgba(179, 162, 255," + (0.95 * sun.act).toFixed(3) + ")";
      if (sun === selected) ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.font = '600 11px ui-monospace, "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = "center";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
    ctx.fillStyle =
      "rgba(242, 243, 250," + (0.7 + 0.3 * sun.act).toFixed(3) + ")";
    ctx.fillText("SUN", sunX + R + 30, cy - 26);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  }

  function drawOrbits() {
    bodies.forEach((b) => {
      ctx.beginPath();
      ctx.ellipse(sunX, cy, b.a, b.b, 0, 0, TAU);
      ctx.lineWidth = 1;
      const o = 0.13 + 0.25 * b.hv + 0.22 * b.sl; // quỹ đạo sáng dần khi rê chuột, sáng hơn khi chọn
      ctx.strokeStyle =
        "rgba(" +
        (226 - 47 * b.act).toFixed(0) +
        "," +
        (230 - 68 * b.act).toFixed(0) +
        ",255," +
        o.toFixed(3) +
        ")";
      ctx.stroke();
    });

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(179, 162, 255, 0.10)";
    [
      ["jupiter", 1.9],
      ["saturn", 1.8],
    ].forEach(([key, f]) => {
      const b = bodies.find((p) => p.key === key);
      if (!b) return;
      ctx.beginPath();
      ctx.ellipse(b.baseX, cy, b.r * f, H * 0.42, 0, 0, TAU);
      ctx.stroke();
    });
    const first = bodies[2],
      lastB = bodies[bodies.length - 1];
    if (first && lastB) {
      ctx.beginPath();
      ctx.ellipse(
        (first.baseX + lastB.baseX) / 2,
        cy,
        ((lastB.baseX - first.baseX) / 2) * 1.12,
        H * 0.2,
        0,
        0,
        TAU,
      );
      ctx.stroke();
    }
  }

  function drawDots(t) {
    if (!bodies.length) return;
    const endX = bodies[bodies.length - 1].baseX + 50;
    ctx.save();
    ctx.setLineDash([1, 11]);
    ctx.lineDashOffset = reduceMotion ? 0 : -t * 0.012;
    ctx.lineCap = "round";
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(226, 230, 255, 0.35)";
    ctx.beginPath();
    ctx.moveTo(sunX + sunR, cy);
    ctx.lineTo(endX, cy);
    ctx.stroke();
    ctx.restore();
  }

  function drawBody(b, t) {
    const img = b.img;
    if (img.complete && img.naturalWidth) {
      const s = b.r / SPRITE_BODY_R;
      ctx.drawImage(
        img,
        b.x - (img.naturalWidth * s) / 2,
        b.y - (img.naturalHeight * s) / 2,
        img.naturalWidth * s,
        img.naturalHeight * s,
      );
    } else {
      ctx.fillStyle = "#6b7089";
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
    }

    const dx = sunX - b.x,
      dy = cy - b.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len,
      uy = dy / len;
    const g = ctx.createLinearGradient(
      b.x + ux * b.r * 0.4,
      b.y + uy * b.r * 0.4,
      b.x - ux * b.r * 1.05,
      b.y - uy * b.r * 1.05,
    );
    g.addColorStop(0, "rgba(3, 4, 12, 0)");
    g.addColorStop(1, "rgba(3, 4, 12, 0.72)");
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    ctx.restore();

    const active = b.act > 0.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.frame + 2 * b.act, 0, TAU);
    ctx.lineWidth = 1 + 0.6 * b.act;
    ctx.strokeStyle =
      "rgba(" +
      (226 - 47 * b.act).toFixed(0) +
      "," +
      (230 - 68 * b.act).toFixed(0) +
      ",255," +
      (0.28 + 0.67 * b.act).toFixed(3) +
      ")";
    if (b === selected) {
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = reduceMotion ? 0 : -t * 0.01;
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '600 10px ui-monospace, "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = "center";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
    ctx.fillStyle =
      "rgba(" +
      (160 + 82 * b.act).toFixed(0) +
      "," +
      (165 + 78 * b.act).toFixed(0) +
      "," +
      (189 + 61 * b.act).toFixed(0) +
      ",0.95)";
    const stagger = K < 0.85 && b.n % 2 ? 16 : 0; // dải hẹp: tên so le lên xuống cho khỏi đè nhau
    ctx.fillText(b.name.toUpperCase(), b.x, b.y + b.frame + 18 + stagger);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  }

  function ease(item, dt) {
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 6);
    item.hv =
      (item.hv || 0) + ((item === hovered ? 1 : 0) - (item.hv || 0)) * k;
    item.sl =
      (item.sl || 0) + ((item === selected ? 1 : 0) - (item.sl || 0)) * k;
    item.act = Math.max(item.hv, item.sl);
  }

  function draw(t) {
    const dt = Math.min((t - lastT) / 1000 || 0.016, 0.1);
    lastT = t;
    ease(sun, dt);
    bodies.forEach((b) => {
      ease(b, dt);
      b.tt += dt * 1000 * (1 - 0.88 * b.act); // rê chuột vào thì hành tinh chậm lại và dừng êm
    });
    ctx.clearRect(0, 0, W, H);
    drawStars(t);
    drawSun(t);
    drawOrbits();
    drawDots(t);
    bodies.forEach((b) => place(b, t));
    bodies.forEach((b) => drawBody(b, t));
  }

  function frame(now) {
    draw(now);
    if (visible && !reduceMotion) requestAnimationFrame(frame);
  }

  function redraw() {
    if (reduceMotion) draw(performance.now());
  }

  function hit(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    let best = null,
      bestD = Infinity;
    bodies.forEach((b) => {
      const d = Math.hypot(mx - b.x, my - b.y);
      if (d <= Math.max(b.frame, 18) && d < bestD) {
        best = b;
        bestD = d;
      }
    });
    if (!best && Math.hypot(mx - sunX, my - cy) <= sunR + 10) best = sun;
    return best;
  }

  canvas.addEventListener("pointermove", (ev) => {
    hovered = hit(ev);
    canvas.style.cursor = hovered ? "pointer" : "default";
    redraw();
  });

  canvas.addEventListener("pointerleave", () => {
    hovered = null;
    redraw();
  });

  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    const at = entries.indexOf(selected);
    const next =
      ev.key === "ArrowRight"
        ? Math.min(at + 1, entries.length - 1)
        : Math.max(at - 1, 0);
    select(entries[at < 0 ? 0 : next]);
  });

  canvas.addEventListener("click", (ev) => {
    const item = hit(ev);
    if (item) select(item);
  });

  function select(item) {
    selected = item;
    if (chipsBox) {
      [...chipsBox.children].forEach((c, n) =>
        c.setAttribute("aria-pressed", String(entries[n] === item)),
      );
    }

    if (stage.scrollWidth > stage.clientWidth) {
      const x = item === sun ? 0 : item.baseX - stage.clientWidth / 2;
      stage.scrollTo({ left: x, behavior: reduceMotion ? "auto" : "smooth" });
    }
    showDetail(item);
    redraw();
  }

  async function showDetail(b) {
    let d = details.get(b.key);
    if (!d) {
      try {
        const url =
          (b.kind === "star" ? "/api/stars/" : "/api/planets/") + b.id;
        const res = await fetch(url);
        if (!res.ok) throw new Error("HTTP " + res.status);
        d = await res.json();
        details.set(b.key, d);
      } catch (err) {
        console.warn("Không tải được " + b.name + ":", err);
        return;
      }
    }
    if (selected !== b) return;

    document.getElementById("planet-intro").hidden = true;
    document.getElementById("planet-detail").hidden = false;

    const img = document.getElementById("planet-img");
    img.src = "/images/solar/" + b.key + ".png";
    img.alt = d.name;
    document.getElementById("planet-type").textContent = d.type || "";
    document.getElementById("planet-name").textContent = d.name;
    document.getElementById("planet-desc").textContent = d.description;

    const stats = document.getElementById("planet-stats");
    stats.replaceChildren();
    STATS.forEach(([label, key]) => {
      if (d[key] === undefined) return;
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = String(d[key]);
      const cell = document.createElement("div");
      cell.append(dt, dd);
      stats.append(cell);
    });

    caption.classList.remove("swap");
    void caption.offsetWidth;
    caption.classList.add("swap");
  }

  function buildChips() {
    if (!chipsBox) return;
    entries.forEach((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.setAttribute("aria-pressed", "false");

      const im = document.createElement("img");
      im.src = "/images/solar/" + b.key + ".png";
      im.alt = "";

      btn.append(im, b.name);
      btn.addEventListener("click", () => select(b));
      chipsBox.append(btn);
    });
  }

  async function init() {
    try {
      const res = await fetch("/api/planets?limit=20");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const list = (await res.json()).data;

      bodies = list
        .filter((p) => LOOK[p.name.toLowerCase()])
        .map((p, i) => {
          const key = p.name.toLowerCase();
          const img = new Image();
          img.src = "/images/solar/" + key + ".png";
          img.onload = redraw;
          return {
            id: p.id,
            name: p.name,
            key,
            img,
            n: i,
            at: LOOK[key].at,
            size: LOOK[key].size,
            amp: 0.045 + (i % 3) * 0.01,
            w: 0.00028 + i * 0.00003,
            ph: i * 1.7,
            tt: 0,
            x: 0,
            y: 0,
            r: 10,
            frame: 20,
            baseX: 0,
            a: 1,
            b: 1,
          };
        });
      if (bodies.length === 0) throw new Error("empty");
    } catch (err) {
      console.warn("Không tải được danh sách hành tinh:", err);
      section.hidden = true;
      return;
    }

    entries = bodies.slice();
    try {
      const res = await fetch("/api/stars?limit=50&q=sun");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const found = (await res.json()).data.find((x) => x.name === "Sun");
      if (found) {
        sun.id = found.id;
        entries.unshift(sun);
      }
    } catch (err) {
      console.warn("Không tải được Mặt Trời:", err);
    }

    buildChips();
    layout();
    new ResizeObserver(() => {
      layout();
      redraw();
    }).observe(stage);

    new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was) requestAnimationFrame(frame);
    }).observe(stage);

    requestAnimationFrame(frame);
  }

  init();
})();
