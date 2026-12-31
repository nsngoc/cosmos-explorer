(() => {
  const lists = {};

  function loadList(type) {
    if (!lists[type]) {
      lists[type] = fetch("/api/" + type + "?limit=100")
        .then((res) =>
          res.ok ? res.json() : Promise.reject(new Error("HTTP " + res.status)),
        )
        .then((r) => r.data)
        .catch((err) => {
          console.warn("Could not load " + type + ":", err);
          delete lists[type];
          return [];
        });
    }
    return lists[type];
  }

  async function find(name, types) {
    for (const type of types) {
      const hit = (await loadList(type)).find((x) => x.name === name);
      if (hit) return { type, id: hit.id, name };
    }
    return null;
  }

  function attach(nameId, heartId, types) {
    const nameEl = document.getElementById(nameId);
    const btn = document.getElementById(heartId);
    if (!nameEl || !btn) return;

    let current = null;
    let run = 0;

    function paint() {
      const on = Boolean(
        current && window.Favs && window.Favs.has(current.type, current.id),
      );
      btn.textContent = on ? "♥" : "♡";
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute(
        "aria-label",
        (on ? "Remove from favorites: " : "Add to favorites: ") +
          (current ? current.name : ""),
      );
      btn.title = on ? "Remove from favorites" : "Add to favorites";
    }

    async function refresh() {
      const name = nameEl.textContent.trim();
      const mine = ++run;
      current = null;
      btn.hidden = true;
      if (!name) return;
      const found = await find(name, types);
      if (mine !== run) return;
      current = found;
      btn.hidden = !found;
      paint();
    }

    btn.addEventListener("click", async () => {
      if (!current || !window.Favs) return;
      btn.disabled = true;
      try {
        await window.Favs.toggle(current.type, current.id);
      } finally {
        btn.disabled = false;
      }
    });

    window.addEventListener("favs:change", paint);
    new MutationObserver(refresh).observe(nameEl, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    refresh();
  }

  attach("planet-name", "planet-heart", ["planets", "stars"]);
  attach("uni-name", "uni-heart", ["galaxies", "stars"]);
})();
