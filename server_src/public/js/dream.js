(() => {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const TAU = Math.PI * 2;

  const canvas = document.createElement("canvas");
  canvas.id = "dream-stars";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const LAYERS = [
    { n: 150, r: [0.3, 0.9], speed: 3, scroll: 0.04, a: 0.5 },
    { n: 90, r: [0.6, 1.4], speed: 7, scroll: 0.09, a: 0.7 },
    { n: 40, r: [1.0, 2.0], speed: 13, scroll: 0.16, a: 0.95 },
  ];
  const COLORS = ["226,230,255", "179,162,255", "255,200,225", "170,205,255"]; // không có vàng

  let W = 0,
    H = 0,
    dpr = 1;
  let stars = [];
  let mouseX = 0,
    mouseY = 0,
    px = 0,
    py = 0;

  function seedStars() {
    let seed = 99;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    stars = [];
    LAYERS.forEach((L, li) => {
      for (let i = 0; i < L.n; i++) {
        stars.push({
          li,
          x: rnd() * W,
          y: rnd() * H,
          r: L.r[0] + rnd() * (L.r[1] - L.r[0]),
          ph: rnd() * TAU,
          sp: 0.5 + rnd() * 1.6,
          c: COLORS[Math.floor(rnd() * COLORS.length)],
        });
      }
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedStars();
    if (reduceMotion) draw(0, 0);
  }

  let last = 0;
  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    const scrollY = window.scrollY || 0;
    px += (mouseX - px) * Math.min(1, dt * 2.2);
    py += (mouseY - py) * Math.min(1, dt * 2.2);

    for (const s of stars) {
      const L = LAYERS[s.li];
      if (!reduceMotion) s.x -= L.speed * dt;
      if (s.x < -4) s.x += W + 8;

      let y = s.y - scrollY * L.scroll + py * 10 * (s.li + 1);
      y = ((y % H) + H) % H;
      const x = s.x + px * 14 * (s.li + 1);
      const tw = reduceMotion
        ? 1
        : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.ph));
      ctx.fillStyle = "rgba(" + s.c + "," + (L.a * tw).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function loop(now) {
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1);
    last = now;
    draw(now, dt);
    updateGlow(dt);
    requestAnimationFrame(loop);
  }

  const hasMouse = window.matchMedia(
    "(hover: hover) and (pointer: fine)",
  ).matches;
  let glow = null,
    gx = 0,
    gy = 0,
    tx = 0,
    ty = 0;
  const CURSOR_GLOW = false;
  if (CURSOR_GLOW && hasMouse && !reduceMotion) {
    glow = document.createElement("div");
    glow.id = "dream-glow";
    glow.setAttribute("aria-hidden", "true");
    document.body.append(glow);
  }
  window.addEventListener(
    "pointermove",
    (ev) => {
      mouseX = (ev.clientX / window.innerWidth) * 2 - 1;
      mouseY = (ev.clientY / window.innerHeight) * 2 - 1;
      tx = ev.clientX;
      ty = ev.clientY;
      if (glow) glow.classList.add("on");
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerleave",
    () => glow && glow.classList.remove("on"),
  );

  function updateGlow(dt) {
    if (!glow) return;
    const k = Math.min(1, dt * 3);
    gx += (tx - gx) * k;
    gy += (ty - gy) * k;
    glow.style.transform =
      "translate3d(" + gx.toFixed(1) + "px," + gy.toFixed(1) + "px,0)";
  }

  const REVEAL = [
    ".solar-head",
    "#uni-stage",
    "#uni-caption",
    "#solar-stage",
    "#planet-caption",
    "#photo-rail",
  ];
  function setupReveal() {
    const items = [...document.querySelectorAll(REVEAL.join(","))];
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("shown");
          io.unobserve(e.target);
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );
    items.forEach((el, i) => {
      el.classList.add("dream-in");
      el.style.setProperty("--dream-delay", (i % 3) * 0.12 + "s");
      io.observe(el);
    });
  }

  window.addEventListener("resize", resize);
  resize();
  setupReveal();
  if (!reduceMotion) requestAnimationFrame(loop);
})();
