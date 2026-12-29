(() => {
  const body = document.getElementById("learn-body");
  const tabs = [...document.querySelectorAll(".learn-tab")];
  if (!body || tabs.length === 0) return;

  const cache = {};
  let current = null;
  let run = 0;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  async function getJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  const IMAGE_QUERY = {
    "Apollo 11": "Apollo 11 lunar surface",
    "Viking 1": "Viking 1 lander Mars",
    "Cassini-Huygens": "Cassini spacecraft Saturn",
    "Voyager 1": "Voyager spacecraft",
    "Voyager 2": "Voyager 2 spacecraft",
    "New Horizons": "New Horizons Pluto",
    Curiosity: "Curiosity rover Mars",
    Juno: "Juno spacecraft Jupiter",
    "Parker Solar Probe": "Parker Solar Probe",
    Rosetta: "Rosetta comet",
    "Artemis I": "Artemis I Orion",
    "Hubble Space Telescope": "Hubble Space Telescope",
    "James Webb Space Telescope": "James Webb Space Telescope",
    Perseverance: "Perseverance rover",
    "Chandra X-ray Observatory": "Chandra X-ray Observatory",
    "Spitzer Space Telescope": "Spitzer Space Telescope",
    "Kepler Space Telescope": "Kepler Space Telescope",
    TESS: "TESS satellite exoplanet",
    ALMA: "ALMA telescope array",
    LIGO: "LIGO gravitational waves",
    "Event Horizon Telescope": "black hole Event Horizon Telescope",
  };
  const imageCache = {};
  let busyCount = 0;
  const waiting = [];
  function limited(job) {
    return new Promise((resolve, reject) => {
      waiting.push(() =>
        job()
          .then(resolve, reject)
          .finally(() => {
            busyCount--;
            next();
          }),
      );
      next();
    });
  }
  function next() {
    while (busyCount < 3 && waiting.length) {
      busyCount++;
      waiting.shift()();
    }
  }

  async function searchOnce(query) {
    const r = await getJson(
      "/api/nasa/images?limit=8&q=" + encodeURIComponent(query),
    );
    const hit = (r.data || []).find((x) => x.thumbnail_url);
    return hit
      ? {
          url: hit.thumbnail_url,
          credit: hit.center ? "NASA / " + hit.center : "NASA",
        }
      : null;
  }

  async function findImage(query, name) {
    if (imageCache[query]) return imageCache[query];
    for (const q of [...new Set([query, name])]) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const found = await limited(() => searchOnce(q));
          if (found) {
            imageCache[query] = found;
            return found;
          }
          break;
        } catch (err) {
          console.warn('Không lấy được ảnh cho "' + q + '":', err);
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }
    return null;
  }

  const seen =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((en) => {
              if (!en.isIntersecting) return;
              seen.unobserve(en.target);
              fillPicture(en.target);
            });
          },
          { rootMargin: "200px" },
        )
      : null;

  async function fillPicture(pic) {
    const found = await findImage(pic.dataset.query, pic.dataset.alt);
    if (!found || !pic.isConnected) return;
    const img = new Image();
    img.alt = pic.dataset.alt;
    img.decoding = "async";
    img.onload = () => {
      pic.replaceChildren(img);
      pic.title = "Image: " + found.credit;
      pic.classList.add("has-img");
    };
    img.onerror = () => console.warn("Không tải được ảnh:", found.url);
    img.src = found.url;
  }

  function makePicture(name, query) {
    const pic = el("div", "card-pic");
    pic.dataset.query = query || IMAGE_QUERY[name] || name;
    pic.dataset.alt = name;
    pic.append(el("span", "pic-initial", name[0].toUpperCase()));
    if (seen) seen.observe(pic);
    else fillPicture(pic);
    return pic;
  }

  function makeHeart(type, id, name) {
    const b = el("button", "card-heart");
    b.type = "button";
    const paint = () => {
      const on = window.Favs ? window.Favs.has(type, id) : false;
      b.textContent = on ? "♥" : "♡";
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute(
        "aria-label",
        (on ? "Remove from favorites: " : "Add to favorites: ") + name,
      );
      b.title = on ? "Remove from favorites" : "Add to favorites";
    };
    paint();
    b.addEventListener("click", async () => {
      if (!window.Favs) return;
      b.disabled = true;
      try {
        await window.Favs.toggle(type, id);
      } finally {
        b.disabled = false;
      }
    });
    const onChange = () => {
      if (b.isConnected) paint();
      else window.removeEventListener("favs:change", onChange);
    };
    window.addEventListener("favs:change", onChange);
    return b;
  }

  function renderGlossary(terms) {
    const wrap = el("div");
    const letters = [...new Set(terms.map((t) => t.term[0].toUpperCase()))];
    let chosen = null;

    const bar = el("div");
    bar.id = "az-bar";
    const list = el("dl");
    list.id = "az-list";

    const all = el("button", "az-btn az-all", "All");
    all.type = "button";
    bar.append(all);
    const buttons = new Map();
    for (let c = 65; c <= 90; c++) {
      const L = String.fromCharCode(c);
      const b = el("button", "az-btn", L);
      b.type = "button";
      b.disabled = !letters.includes(L);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => pick(chosen === L ? null : L));
      buttons.set(L, b);
      bar.append(b);
    }
    all.addEventListener("click", () => pick(null));

    function pick(L) {
      chosen = L;
      all.setAttribute("aria-pressed", String(L === null));
      buttons.forEach((b, k) =>
        b.setAttribute("aria-pressed", String(k === L)),
      );
      list.replaceChildren();
      let last = "";
      terms
        .filter((t) => !L || t.term[0].toUpperCase() === L)
        .forEach((t) => {
          const first = t.term[0].toUpperCase();
          if (first !== last) {
            last = first;
            const h = el("div", "az-letter", first);
            h.setAttribute("role", "presentation");
            list.append(h);
          }
          const row = el("div", "az-term");
          row.append(el("dt", null, t.term), el("dd", null, t.definition));
          list.append(row);
        });
    }

    wrap.append(bar, list);
    pick(null);
    return wrap;
  }

  // ---------- Thẻ sứ mệnh ----------
  function years(m) {
    if (m.end_year === null || m.end_year === undefined)
      return m.start_year + " – now";
    return m.start_year === m.end_year
      ? String(m.start_year)
      : m.start_year + " – " + m.end_year;
  }

  function renderMissions(items) {
    return renderCards(items, {
      filterBy: "status",
      favType: "missions",
      kind: "Mission",
      badge: (m) => m.status,
      isLive: (m) => m.status === "Ongoing",
      title: (m) => m.name,
      meta: (m) => [m.agency, years(m), m.target].filter(Boolean).join(" · "),
      text: (m) => m.summary,
    });
  }

  function renderInstruments(items) {
    return renderCards(items, {
      filterBy: "type",
      favType: "instruments",
      kind: "Instrument",
      badge: (i) => i.type,
      isLive: () => false,
      title: (i) => i.name,
      meta: (i) =>
        [i.agency, "since " + i.launched].filter(Boolean).join(" · "),
      text: (i) => i.description,
    });
  }

  function renderFilms(items) {
    return renderCards(items, {
      filterBy: "type",
      favType: "films",
      badge: (f) => f.type,
      isLive: () => false,
      title: (f) => f.title,
      meta: (f) => [f.director, f.year, f.topic].filter(Boolean).join(" · "),
      text: (f) => f.summary,
      note: (f) => f.science_note,
    });
  }

  function renderCards(items, cfg) {
    const wrap = el("div");
    const values = [
      ...new Set(items.map((x) => x[cfg.filterBy]).filter(Boolean)),
    ];
    const filters = el("div", "learn-filters");
    const grid = el("div", "learn-grid");

    const make = (label, value) => {
      const b = el("button", "learn-filter", label);
      b.type = "button";
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => show(value, b));
      filters.append(b);
      return b;
    };
    const allBtn = make("All", null);

    function show(value, btn) {
      [...filters.children].forEach((c) =>
        c.setAttribute("aria-pressed", String(c === btn)),
      );
      grid.replaceChildren();
      items
        .filter((x) => !value || x[cfg.filterBy] === value)
        .forEach((x) => {
          const card = el("article", "learn-card");
          const info = el("div", "card-info");
          const badge = el(
            "span",
            "card-badge" + (cfg.isLive(x) ? " live" : ""),
            cfg.badge(x),
          );
          const text = el("p", "card-text", cfg.text(x));
          info.append(
            el("h3", null, cfg.title(x)),
            el("p", "card-meta", cfg.meta(x)),
            text,
          );

          const noteText = cfg.note ? cfg.note(x) : "";
          if (noteText) {
            const note = el("p", "card-note");
            note.append(
              el("strong", null, "The science: "),
              document.createTextNode(noteText),
            );
            info.append(note);
          }

          const more = el("button", "card-more", "Read more");
          more.type = "button";
          more.setAttribute("aria-expanded", "false");
          more.addEventListener("click", () => {
            const open = card.classList.toggle("open");
            more.setAttribute("aria-expanded", String(open));
            more.textContent = open ? "Show less" : "Read more";
          });
          info.append(more);
          card._more = { btn: more, text, hasNote: Boolean(noteText) };

          card.append(
            makePicture(cfg.title(x), x.image_query),
            badge,
            makeHeart(cfg.favType, x.id, cfg.title(x)),
            info,
          );
          grid.append(card);
        });
      requestAnimationFrame(() => {
        [...grid.children].forEach((c) => {
          const m = c._more;
          if (m && !m.hasNote && m.text.scrollHeight <= m.text.clientHeight + 1)
            m.btn.hidden = true;
        });
      });
    }

    if (values.length > 1) values.forEach((v) => make(v, v));
    else filters.hidden = true;
    wrap.append(filters, grid);
    show(null, allBtn);
    return wrap;
  }

  const TOPICS = {
    glossary: {
      load: () => getJson("/api/glossary"),
      render: renderGlossary,
    },
    missions: {
      load: () => loadCollection("/api/missions"),
      render: renderMissions,
    },
    instruments: {
      load: () => loadCollection("/api/instruments"),
      render: renderInstruments,
    },
    films: {
      load: () => loadCollection("/api/films"),
      render: renderFilms,
    },
  };

  async function loadCollection(url) {
    const list = await getJson(url + "?limit=100");
    return Promise.all(list.data.map((x) => getJson(url + "/" + x.id)));
  }

  async function open(name) {
    if (name === current) return;
    current = name;
    const mine = ++run;
    tabs.forEach((t) =>
      t.setAttribute("aria-selected", String(t.dataset.topic === name)),
    );

    const topic = TOPICS[name];
    if (!cache[name]) {
      body.replaceChildren(el("p", "learn-note", "Loading…"));
      try {
        cache[name] = await topic.load();
      } catch (err) {
        console.warn("Không tải được " + name + ":", err);
        if (mine === run) {
          const retry = el("button", null, "Try again");
          retry.type = "button";
          retry.addEventListener("click", () => {
            current = null;
            open(name);
          });
          body.replaceChildren(
            el("p", "learn-note", "Could not load this section."),
            retry,
          );
        }
        return;
      }
    }
    if (mine !== run) return;
    body.replaceChildren(topic.render(cache[name]));
  }

  tabs.forEach((t) => t.addEventListener("click", () => open(t.dataset.topic)));

  const zone = document.getElementById("zone-learn");
  function first() {
    if (!current) open("glossary");
  }
  if (zone && !zone.hidden) first();
  else if (zone) {
    new MutationObserver(() => {
      if (!zone.hidden) {
        first();
      }
    }).observe(zone, { attributes: true, attributeFilter: ["hidden"] });
  }
})();
