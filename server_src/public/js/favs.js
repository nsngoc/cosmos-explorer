(() => {
  const mine = new Set();
  const key = (type, id) => type + ":" + id;
  const changed = () => window.dispatchEvent(new Event("favs:change"));
  let loadRun = 0;

  async function request(path, method, body) {
    const headers = { ...(window.Auth ? window.Auth.headers() : {}) };
    if (body) headers["Content-Type"] = "application/json";
    const res = await fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (res.status === 401 && window.Auth) window.Auth.logout();
    return { ok: res.ok, status: res.status, data };
  }

  async function load() {
    const run = ++loadRun;
    mine.clear();
    if (!(window.Auth && window.Auth.user())) {
      changed();
      return;
    }
    try {
      for (let page = 1; page < 50; page++) {
        const r = await request(
          "/api/favorites?page=" + page + "&limit=100",
          "GET",
        );
        if (!r.ok || run !== loadRun) return;
        r.data.data.forEach((f) => mine.add(key(f.type, f.id)));
        if (page * 100 >= r.data.total) break;
      }
    } catch (err) {
      console.warn("Could not load favorites:", err);
    }
    if (run === loadRun) changed();
  }

  async function set(type, id, on) {
    if (!window.Auth) return false;
    try {
      await window.Auth.require("Please sign in to save your favorites.");
    } catch (_) {
      return has(type, id);
    }
    const r = on
      ? await request("/api/favorites", "POST", { type, id })
      : await request("/api/favorites/" + type + "/" + id, "DELETE");
    if (r.ok || r.status === 409 || r.status === 404) {
      on ? mine.add(key(type, id)) : mine.delete(key(type, id));
      changed();
    } else {
      console.warn("Favorite failed:", r.data && r.data.error);
    }
    return has(type, id);
  }

  async function clear() {
    if (!window.Auth || !window.Auth.user()) return false;
    const r = await request("/api/favorites", "DELETE");
    if (r.ok) {
      mine.clear();
      changed();
    }
    return r.ok;
  }

  function has(type, id) {
    return mine.has(key(type, id));
  }

  window.Favs = {
    has,
    set,
    clear,
    toggle: (type, id) => set(type, id, !has(type, id)),
    reload: load,
  };

  if (window.Auth) window.Auth.onChange(load);
  load();
})();
