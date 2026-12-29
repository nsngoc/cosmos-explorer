(() => {
  const tabs = [...document.querySelectorAll(".zone-tab[data-zone]")];
  const community = document.getElementById("tab-community");
  const toast = document.getElementById("zone-toast");
  if (tabs.length === 0) return;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  let current = null;

  function show(name) {
    if (!tabs.some((t) => t.dataset.zone === name)) name = "explore";
    if (name === current) return;
    current = name;

    tabs.forEach((t) => {
      const on = t.dataset.zone === name;
      t.setAttribute("aria-selected", String(on));
      const panel = document.getElementById("zone-" + t.dataset.zone);
      if (panel) panel.hidden = !on;
    });

    window.dispatchEvent(new Event("resize"));
    history.replaceState(null, "", "#" + name);
  }

  tabs.forEach((t) =>
    t.addEventListener("click", () => {
      show(t.dataset.zone);
      const tabBar = document.getElementById("zone-tabs");
      if (tabBar && window.scrollY > tabBar.offsetTop) {
        tabBar.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start",
        });
      }
    }),
  );

  let toastTimer = 0;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  if (community) {
    community.addEventListener("click", () => {
      if (typeof window.openCommunity === "function") window.openCommunity();
      else say("Community is coming in the next step.");
    });
  }

  const bar = document.getElementById("zone-tabs");
  let ticking = false;
  function checkStuck() {
    ticking = false;
    if (bar)
      bar.classList.toggle("stuck", bar.getBoundingClientRect().top <= 1);
  }
  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(checkStuck);
      }
    },
    { passive: true },
  );
  checkStuck();

  show(location.hash.slice(1) || "explore");
})();
