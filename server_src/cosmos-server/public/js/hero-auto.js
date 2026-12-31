(() => {
  const hero = document.getElementById("hero");
  if (!hero) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const WORDS_PER_SECOND = 2.4;
  const MIN_MS = 9000;
  const MAX_MS = 32000;
  const INTRO_MS = 8000;

  const question = document.getElementById("hero-question");
  const TYPE_MS = 70;
  let typed = false;

  function typewrite() {
    if (typed || !question) return;
    typed = true;
    const full = question.textContent;
    if (!full) return;
    question.setAttribute("aria-label", full);
    question.style.minHeight = question.offsetHeight + "px";
    question.textContent = "";
    question.classList.add("typing");
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      question.textContent = full.slice(0, n);
      if (n >= full.length) {
        clearInterval(id);
        setTimeout(() => {
          question.classList.remove("typing");
          question.style.minHeight = "";
          question.removeAttribute("aria-label");
        }, 1200);
      }
    }, TYPE_MS);
  }

  if (question) {
    const first = question.textContent;
    const watcher = new MutationObserver(() => {
      if (question.textContent !== first) {
        watcher.disconnect();
        typewrite();
      }
    });
    watcher.observe(question, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    setTimeout(() => {
      watcher.disconnect();
      typewrite();
    }, 2500);
  }

  const timer = document.createElement("div");
  timer.id = "hero-timer";
  timer.setAttribute("aria-hidden", "true");
  hero.append(timer);

  const hint = document.createElement("p");
  hint.id = "hero-hint";
  hint.setAttribute("aria-hidden", "true");
  hero.append(hint);

  let held = false;
  let inView = true;
  let elapsed = 0;
  let seenIndex = null;
  let last = 0;
  let hintTimeout = 0;

  function words(s) {
    return [s.description, s.idea, s.fact].join(" ").split(/\s+/).length;
  }

  function duration() {
    if (index === -1) return INTRO_MS;
    return Math.min(
      MAX_MS,
      Math.max(MIN_MS, (words(steps[index]) / WORDS_PER_SECOND) * 1000),
    );
  }

  function setHint(text) {
    hint.textContent = text;
    hint.classList.toggle("show", Boolean(text));
  }

  hero.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || ev.target.closest("button, a, input")) return;
    held = true;
    hero.classList.add("holding");
    clearTimeout(hintTimeout);
    setHint("Paused · release to continue");
  });
  function release() {
    if (!held) return;
    held = false;
    hero.classList.remove("holding");
    setHint("");
  }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);

  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
  }).observe(hero);

  function tick(now) {
    const dt = Math.min(now - last || 16, 100);
    last = now;

    if (steps.length > 0) {
      if (seenIndex !== index) {
        seenIndex = index;
        elapsed = 0;
        if (index === -1 && !held) {
          setHint("Hold to pause");
          clearTimeout(hintTimeout);
          hintTimeout = setTimeout(() => {
            if (!held) setHint("");
          }, 5000);
        }
      }
      if (!held && inView && !document.hidden && !busy) elapsed += dt;

      const dur = duration();
      timer.style.transform =
        "scaleX(" + Math.min(elapsed / dur, 1).toFixed(4) + ")";

      if (elapsed >= dur && !busy) {
        elapsed = 0;
        const next = index + 1;
        go(next >= steps.length ? -1 : next, 1);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
