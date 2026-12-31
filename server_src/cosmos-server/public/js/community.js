(() => {
  const layer = document.getElementById("cm-layer");
  const win = document.getElementById("cm-window");
  const fab = document.getElementById("cm-fab");
  if (!layer || !win || !fab) return;

  const $ = (id) => document.getElementById(id);
  const scroller = $("cm-scroll");
  const list = $("cm-list");
  const note = $("cm-note");
  const sentinel = $("cm-sentinel");
  const compose = $("cm-compose");
  const tabs = [...document.querySelectorAll("#cm-tabs button")];

  const PAGE = 6;
  let view = "feed";
  let pager = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  const BUST = Date.now();
  function fresh(url) {
    return url + (url.includes("?") ? "&" : "?") + "v=" + BUST;
  }

  async function api(path, opts = {}) {
    const headers = { ...(window.Auth ? window.Auth.headers() : {}) };
    if (opts.body) headers["Content-Type"] = "application/json";
    const res = await fetch(path, {
      method: opts.method || "GET",
      headers,
      body: opts.body,
      cache: "no-store",
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (res.status === 401 && window.Auth && window.Auth.token()) {
      window.Auth.logout();
    }
    if (!res.ok)
      throw new Error(
        (data && data.error) ||
          "Something went wrong (HTTP " + res.status + ")",
      );
    return data;
  }

  const confirmBox = $("cm-confirm");
  let answerNow = null;

  function answer(value) {
    confirmBox.hidden = true;
    if (answerNow) answerNow(value);
    answerNow = null;
  }

  function ask(question, yesLabel) {
    return new Promise((resolve) => {
      $("cm-confirm-text").textContent = question;
      $("cm-confirm-yes").textContent = yesLabel;
      answerNow = resolve;
      confirmBox.hidden = false;
      $("cm-confirm-no").focus();
    });
  }

  $("cm-confirm-yes").addEventListener("click", () => answer(true));
  $("cm-confirm-no").addEventListener("click", () => answer(false));
  confirmBox.addEventListener("mousedown", (e) => {
    if (e.target === confirmBox) answer(false);
  });

  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 86400 * 30) return Math.floor(s / 86400) + " d ago";
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function makePager(fetchPage, render, emptyText) {
    let page = 1;
    let loading = false;
    let done = false;
    let alive = true;
    let seen = 0;

    async function more() {
      if (loading || done || !alive) return;
      loading = true;
      note.textContent = page === 1 ? "Loading…" : "";
      try {
        const r = await fetchPage(page);
        if (!alive) return;
        r.data.forEach((item) => list.append(render(item)));
        seen += r.data.length;
        page += 1;
        done = r.data.length === 0 || seen >= r.total;
        note.textContent =
          seen === 0 ? emptyText : done ? "You have reached the end." : "";
      } catch (err) {
        if (!alive) return;
        note.textContent = "";
        const retry = el("button", "cm-btn", "Try again");
        retry.type = "button";
        retry.addEventListener("click", () => {
          retry.remove();
          more();
        });
        note.append(el("span", null, err.message + " "), retry);
      } finally {
        loading = false;
      }
      if (
        alive &&
        !done &&
        sentinel.getBoundingClientRect().top <
          scroller.getBoundingClientRect().bottom + 200
      )
        more();
    }

    const io =
      "IntersectionObserver" in window
        ? new IntersectionObserver(
            (es) => {
              if (es.some((e) => e.isIntersecting)) more();
            },
            { root: scroller, rootMargin: "300px" },
          )
        : null;
    if (io) io.observe(sentinel);
    more();

    return {
      stop() {
        alive = false;
        if (io) io.disconnect();
      },
      prepend(node) {
        list.prepend(node);
        seen += 1;
        note.textContent = "";
      },
    };
  }

  function renderPost(p) {
    const card = el("article", "cm-post");
    const head = el("div", "cm-post-head");
    head.append(
      el("span", "cm-user", p.username),
      el("span", "cm-time", ago(p.createdAt)),
    );

    const wrap = el("div", "cm-img-wrap");
    const img = new Image();
    img.src = fresh(p.image_url);
    img.alt = p.caption ? p.caption.slice(0, 80) : "Post by " + p.username;
    img.loading = "lazy";
    wrap.append(img);

    const bar = el("div", "cm-bar");
    const like = el("button", "cm-btn cm-like");
    like.type = "button";
    let liked = p.likedByMe;
    let count = p.likeCount;
    const paintLike = () => {
      like.textContent = (liked ? "♥ " : "♡ ") + count;
      like.setAttribute("aria-pressed", String(liked));
      like.setAttribute("aria-label", liked ? "Remove like" : "Like");
    };
    paintLike();
    like.addEventListener("click", async () => {
      try {
        await window.Auth.require("Please sign in to like this post.");
      } catch (_) {
        return;
      }
      like.disabled = true;
      const was = liked;
      liked = !liked;
      count += liked ? 1 : -1;
      paintLike();
      const now = await window.Favs.set("post", p.id, liked);
      if (now !== liked) {
        liked = was;
        count += liked ? 1 : -1;
        paintLike();
      }
      like.disabled = false;
    });

    const dl = el("a", "cm-btn", "↓ Download");
    dl.href = p.download_url;
    dl.setAttribute("download", "");

    bar.append(like, dl);

    if (p.mine) {
      const del = el("button", "cm-btn cm-del", "Delete");
      del.type = "button";
      del.addEventListener("click", async () => {
        if (!(await ask("Delete this post?", "Delete"))) return;
        del.disabled = true;
        try {
          await api("/api/posts/" + p.id, { method: "DELETE" });
          card.remove();
        } catch (err) {
          del.disabled = false;
          alert(err.message);
        }
      });
      bar.append(del);
    }

    card.append(head, wrap);
    if (p.caption) card.append(el("p", "cm-caption", p.caption));
    card.append(bar);
    return card;
  }

  const TYPE_LABEL = {
    planets: "Planet",
    stars: "Star",
    galaxies: "Galaxy",
    gallery: "Photo",
    instruments: "Instrument",
    missions: "Mission",
    films: "Film",
    media: "Media",
    post: "Shared post",
  };

  function renderFavorite(f) {
    const row = el("div", "cm-fav");
    if (f.image_url) {
      const img = new Image();
      img.src = fresh(f.image_url);
      img.alt = "";
      row.append(img);
    } else {
      row.append(el("div", "cm-fav-ph", (f.title || "?")[0].toUpperCase()));
    }
    const text = el("div", "cm-fav-text");
    text.append(
      el("p", "cm-fav-title", f.title),
      el("p", "cm-fav-type", TYPE_LABEL[f.type] || f.type),
    );
    const rm = el("button", "cm-btn", "♥ Remove");
    rm.type = "button";
    rm.addEventListener("click", async () => {
      rm.disabled = true;
      const stillOn = await window.Favs.set(f.type, f.id, false);
      if (stillOn) rm.disabled = false;
      else row.remove();
    });
    row.append(text, rm);
    return row;
  }

  function show(name) {
    view = name;
    if (pager) pager.stop();
    list.replaceChildren();
    note.textContent = "";
    compose.hidden = true;
    scroller.scrollTop = 0;
    tabs.forEach((t) =>
      t.setAttribute("aria-selected", String(t.dataset.view === name)),
    );
    $("cm-foot").hidden = name !== "favorites";
    if (name === "feed") {
      pager = makePager(
        (p) => api("/api/posts?page=" + p + "&limit=" + PAGE),
        renderPost,
        "No posts yet. Be the first to share something!",
      );
    } else {
      pager = makePager(
        (p) => api("/api/favorites?page=" + p + "&limit=12"),
        renderFavorite,
        "Nothing here yet. Tap ♡ on a post to save it.",
      );
    }
  }
  tabs.forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));

  const fileIn = $("cm-file");
  const preview = $("cm-preview");
  const drop = $("cm-drop");
  const caption = $("cm-caption");
  const left = $("cm-left");
  const errorBox = $("cm-error");
  const send = $("cm-send");
  let picked = null;

  function resetCompose() {
    picked = null;
    fileIn.value = "";
    caption.value = "";
    preview.hidden = true;
    preview.removeAttribute("src");
    drop.hidden = false;
    errorBox.textContent = "";
    left.textContent = "280";
    left.parentElement.classList.remove("warn");
  }

  caption.addEventListener("input", () => {
    const n = 280 - caption.value.length;
    left.textContent = String(n);
    left.parentElement.classList.toggle("warn", n < 20);
  });

  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(
          1,
          1400 / Math.max(img.naturalWidth, img.naturalHeight),
        );
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read this picture."));
      };
      img.src = url;
    });
  }

  fileIn.addEventListener("change", async () => {
    errorBox.textContent = "";
    const f = fileIn.files[0];
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
      errorBox.textContent = "Please choose a JPEG, PNG or WebP picture.";
      fileIn.value = "";
      return;
    }
    try {
      picked = await shrink(f);
      preview.src = picked;
      preview.hidden = false;
      drop.hidden = true;
    } catch (err) {
      errorBox.textContent = err.message;
      picked = null;
    }
  });

  $("cm-new").addEventListener("click", async () => {
    try {
      await window.Auth.require("Please sign in to share a post.");
    } catch (_) {
      return;
    }
    if (view !== "feed") show("feed");
    resetCompose();
    compose.hidden = false;
    scroller.scrollTop = 0;
  });
  $("cm-cancel").addEventListener("click", () => {
    compose.hidden = true;
    resetCompose();
  });

  send.addEventListener("click", async () => {
    errorBox.textContent = "";
    if (!picked) {
      errorBox.textContent = "Please choose a picture first.";
      return;
    }
    send.disabled = true;
    try {
      const post = await api("/api/posts", {
        method: "POST",
        body: JSON.stringify({ caption: caption.value.trim(), image: picked }),
      });
      compose.hidden = true;
      resetCompose();
      if (post && post.id && pager) pager.prepend(renderPost(post));
      else show("feed");
    } catch (err) {
      errorBox.textContent = err.message;
    } finally {
      send.disabled = false;
    }
  });

  function paintName() {
    const user = window.Auth && window.Auth.user();
    $("cm-name").textContent = user ? user.username : "";
  }

  function openWindow() {
    paintName();
    layer.hidden = false;
    fab.hidden = true;
    show("feed");
  }
  function closeWindow() {
    if (!confirmBox.hidden) answer(false);
    layer.hidden = true;
    fab.hidden = false;
    if (pager) {
      pager.stop();
      pager = null;
    }
  }

  window.openCommunity = openWindow;

  fab.addEventListener("click", async () => {
    if (!window.Auth) {
      console.error(
        'Community needs /js/auth.js, but it was not loaded. Check that public/js/auth.js exists and index.html has <script src="/js/auth.js">.',
      );
      alert(
        "Cannot open Community: auth.js was not loaded. Please check public/js/auth.js.",
      );
      return;
    }
    try {
      await window.Auth.require();
    } catch (_) {
      return;
    }
    openWindow();
  });
  $("cm-close").addEventListener("click", closeWindow);
  $("cm-out").addEventListener("click", () => window.Auth.logout());
  $("cm-clear").addEventListener("click", async () => {
    if (!(await ask("Remove everything from your favorites?", "Clear all")))
      return;
    const btn = $("cm-clear");
    btn.disabled = true;
    const ok = await window.Favs.clear();
    btn.disabled = false;
    if (ok) show("favorites");
    else alert("Could not clear your favorites. Please try again.");
  });
  layer.addEventListener("mousedown", (e) => {
    if (e.target === layer) closeWindow();
  });
  addEventListener("keydown", (e) => {
    if (
      e.key !== "Escape" ||
      layer.hidden ||
      !document.getElementById("auth-modal").hidden
    )
      return;
    if (!confirmBox.hidden) answer(false);
    else closeWindow();
  });

  function sync() {
    paintName();
    if (!(window.Auth && window.Auth.user()) && !layer.hidden) closeWindow();
  }
  if (window.Auth) window.Auth.onChange(sync);
})();
