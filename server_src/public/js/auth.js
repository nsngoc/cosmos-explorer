(() => {
  const modal = document.getElementById("auth-modal");
  if (!modal) return;

  const KEY = "cosmos.token";
  const KEY_USER = "cosmos.user";
  const $ = (id) => document.getElementById(id);
  const form = $("auth-box");
  const tabs = [...document.querySelectorAll("#auth-tabs button")];
  const userIn = $("auth-user");
  const passIn = $("auth-pass");
  const againIn = $("auth-again");
  const againRow = $("auth-again-row");
  const hint = $("auth-hint");
  const errorBox = $("auth-error");
  const submit = $("auth-submit");
  const reasonBox = $("auth-reason");

  let mode = "login";
  let waiting = [];
  const listeners = [];

  function load(k) {
    try {
      return localStorage.getItem(k);
    } catch (_) {
      return null;
    }
  }
  function save(k, v) {
    try {
      v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    } catch (_) {}
  }

  let token = load(KEY);
  let user = null;
  try {
    user = JSON.parse(load(KEY_USER) || "null");
  } catch (_) {
    user = null;
  }
  if (!token) user = null;

  function changed() {
    listeners.forEach((fn) => {
      try {
        fn(user);
      } catch (e) {
        console.warn(e);
      }
    });
  }

  async function call(path, body) {
    const res = await fetch("/api/auth/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok)
      throw new Error(
        (data && data.error) ||
          "Something went wrong (HTTP " + res.status + ")",
      );
    return data;
  }

  function setSession(data) {
    token = data.token;
    user = data.user;
    save(KEY, token);
    save(KEY_USER, JSON.stringify(user));
    changed();
  }

  async function logout() {
    const t = token;
    token = null;
    user = null;
    save(KEY, null);
    save(KEY_USER, null);
    changed();
    if (t) {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: { Authorization: "Bearer " + t },
        });
      } catch (_) {}
    }
  }

  async function verify() {
    if (!token) return;
    try {
      const res = await fetch("/api/auth/me", {
        headers: { Authorization: "Bearer " + token },
      });
      if (res.status === 401) {
        token = null;
        user = null;
        save(KEY, null);
        save(KEY_USER, null);
      } else if (res.ok) {
        const d = await res.json();
        user = d.user || d;
        save(KEY_USER, JSON.stringify(user));
      }
    } catch (_) {
      /* không có mạng thì giữ nguyên */
    }
    changed();
  }

  function setMode(m) {
    mode = m;
    tabs.forEach((t) =>
      t.setAttribute("aria-selected", String(t.dataset.mode === m)),
    );
    const reg = m === "register";
    againRow.hidden = !reg;
    againIn.required = reg;
    passIn.autocomplete = reg ? "new-password" : "current-password";
    submit.textContent = reg ? "Create account" : "Sign in";
    hint.textContent = reg
      ? "Username: 3–20 letters, digits or _ · Password: 8 or more characters"
      : "";
    errorBox.textContent = "";
  }

  function showReason(text) {
    reasonBox.textContent = text || "";
    reasonBox.hidden = !text;
  }

  function open(reason) {
    modal.hidden = false;
    setMode("login");
    form.reset();
    showReason(reason);
    setTimeout(() => userIn.focus(), 60);
  }
  function close(ok) {
    modal.hidden = true;
    const list = waiting;
    waiting = [];
    list.forEach((w) =>
      ok ? w.resolve(user) : w.reject(new Error("cancelled")),
    );
  }

  tabs.forEach((t) =>
    t.addEventListener("click", () => setMode(t.dataset.mode)),
  );
  $("auth-close").addEventListener("click", () => close(false));
  $("auth-backdrop").addEventListener("click", () => close(false));
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) close(false);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = userIn.value.trim();
    const password = passIn.value;
    errorBox.textContent = "";

    if (!username || !password) {
      errorBox.textContent = "Please fill in both fields.";
      return;
    }
    if (mode === "register") {
      if (!/^\w{3,20}$/.test(username)) {
        errorBox.textContent = "Username must be 3–20 letters, digits or _.";
        return;
      }
      if (password.length < 8) {
        errorBox.textContent = "Password must have at least 8 characters.";
        return;
      }
      if (password !== againIn.value) {
        errorBox.textContent = "The two passwords do not match.";
        return;
      }
    }

    submit.disabled = true;
    try {
      setSession(await call(mode, { username, password }));
      form.reset();
      close(true);
    } catch (err) {
      errorBox.textContent = err.message;
    } finally {
      submit.disabled = false;
    }
  });

  window.Auth = {
    token: () => token,
    user: () => user,
    headers: () => (token ? { Authorization: "Bearer " + token } : {}),
    logout,
    onChange: (fn) => listeners.push(fn),
    require(reason) {
      if (token && user) return Promise.resolve(user);
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        if (modal.hidden) open(reason);
        else if (reason) showReason(reason);
      });
    },
  };

  verify();
})();
