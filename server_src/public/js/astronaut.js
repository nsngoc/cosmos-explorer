(() => {
  const zone = document.getElementById("zone-learn");
  if (!zone || document.getElementById("astro")) return;

  const box = document.createElement("div");
  box.id = "astro";
  box.setAttribute("aria-hidden", "true");
  const img = document.createElement("img");
  img.src = "/img/astronaut.png";
  img.alt = "";
  img.draggable = false;
  box.appendChild(img);
  document.body.appendChild(box);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let running = false;
  let t = Math.random() * 100;
  let last = 0;

  let x = 0,
    y = 0,
    px = 0;
  let dir = 1;
  let tiltNow = 0;

  let ox = 0,
    oy = 0,
    vox = 0,
    voy = 0;

  let dragging = false;
  let grabX = 0,
    grabY = 0;
  let pointerX = 0,
    pointerY = 0;
  let lastPX = 0,
    lastPY = 0,
    lastPT = 0;

  function route(time) {
    const cx = (innerWidth - box.offsetWidth) / 2;
    const cy = (innerHeight - box.offsetHeight) / 2;
    return {
      x: cx + Math.sin(time * 0.09) * cx * 0.95 + Math.sin(time * 0.31) * 18,
      y:
        cy +
        Math.sin(time * 0.13 + 1.2) * cy * 0.8 +
        Math.cos(time * 0.41) * 14,
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function paint(tilt) {
    box.style.transform =
      "translate3d(" +
      x.toFixed(1) +
      "px," +
      y.toFixed(1) +
      "px,0) " +
      "rotate(" +
      tilt.toFixed(1) +
      "deg) scaleX(" +
      dir +
      ")";
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;

    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const r = route(t);

    if (dragging) {
      x = clamp(pointerX - grabX, -w * 0.4, innerWidth - w * 0.6);
      y = clamp(pointerY - grabY, -h * 0.4, innerHeight - h * 0.6);
      ox = x - r.x;
      oy = y - r.y;
    } else {
      ox += vox * dt;
      oy += voy * dt;
      const slow = Math.exp(-2.2 * dt);
      vox *= slow;
      voy *= slow;
      const back = Math.exp(-0.18 * dt);
      ox *= back;
      oy *= back;
      x = clamp(r.x + ox, -w * 0.4, innerWidth - w * 0.6);
      y = clamp(r.y + oy, -h * 0.4, innerHeight - h * 0.6);
    }

    const vx = x - px;
    px = x;
    if (!dragging && Math.abs(vx) > 0.2) dir = vx < 0 ? -1 : 1;
    const want = dragging
      ? clamp(vx * 1.5, -10, 10)
      : clamp(vx * 6, -16, 16) + Math.sin(t * 0.7) * 6;
    tiltNow += (want - tiltNow) * Math.min(1, dt * 6);
    paint(tiltNow);
    requestAnimationFrame(frame);
  }

  box.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = box.getBoundingClientRect();
    grabX = e.clientX - rect.left;
    grabY = e.clientY - rect.top;
    pointerX = lastPX = e.clientX;
    pointerY = lastPY = e.clientY;
    lastPT = performance.now();
    vox = voy = 0;
    dragging = true;
    box.classList.add("grab");
    try {
      box.setPointerCapture(e.pointerId);
    } catch (_) {}
    e.preventDefault();
  });

  box.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    pointerX = e.clientX;
    pointerY = e.clientY;
    const now = performance.now();
    const dt = (now - lastPT) / 1000;
    if (dt > 0.016) {
      vox = vox * 0.5 + ((pointerX - lastPX) / dt) * 0.5;
      voy = voy * 0.5 + ((pointerY - lastPY) / dt) * 0.5;
      lastPX = pointerX;
      lastPY = pointerY;
      lastPT = now;
    }
    if (still) {
      x = pointerX - grabX;
      y = pointerY - grabY;
      paint(0);
    }
  });

  function release(e) {
    if (!dragging) return;
    dragging = false;
    box.classList.remove("grab");
    if (performance.now() - lastPT > 120) vox = voy = 0;
    const sp = Math.hypot(vox, voy);
    if (sp > 700) {
      vox *= 700 / sp;
      voy *= 700 / sp;
    }
    try {
      box.releasePointerCapture(e.pointerId);
    } catch (_) {}
  }
  box.addEventListener("pointerup", release);
  box.addEventListener("pointercancel", release);

  function start() {
    box.classList.add("on");
    if (still) {
      x = innerWidth - box.offsetWidth - 24;
      y = 120;
      paint(0);
      return;
    }
    if (running) return;
    running = true;
    last = performance.now();
    px = x;
    requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    dragging = false;
    box.classList.remove("on", "grab");
  }

  function sync() {
    if (zone.hidden) stop();
    else start();
  }

  new MutationObserver(sync).observe(zone, {
    attributes: true,
    attributeFilter: ["hidden"],
  });
  sync();
})();
