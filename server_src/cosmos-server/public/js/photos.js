(() => {
  const rail = document.getElementById("photo-rail");
  const topicsBox = document.getElementById("photo-topics");
  const list = document.getElementById("photo-list");
  const scroller = document.getElementById("photo-list-wrap");
  const status = document.getElementById("photo-status");
  const sentinel = document.getElementById("photo-sentinel");
  if (!rail || !topicsBox || !list || !scroller || !status || !sentinel) return;

  const TOPICS = [
    "Nebula",
    "Galaxy",
    "Mars",
    "Jupiter",
    "Saturn",
    "Moon",
    "Black hole",
    "Aurora",
  ];
  const PAGE_SIZE = 8;

  let topic = TOPICS[0];
  let page = 1;
  let loading = false;
  let done = false;
  let run = 0;

  function makeCard(p) {
    const a = document.createElement("a");
    a.className = "photo-card";
    a.href = p.source_url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";

    const img = document.createElement("img");
    img.alt = p.title;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("load", () => a.classList.add("ready"));
    img.addEventListener("error", () => a.remove());
    img.src = p.thumbnail_url;

    const cap = document.createElement("div");
    cap.className = "photo-cap";
    const title = document.createElement("p");
    title.className = "photo-title";
    title.textContent = p.title;
    const meta = document.createElement("p");
    meta.className = "photo-meta";
    meta.textContent = [p.photographer, p.center || "NASA"]
      .filter(Boolean)
      .join(" · ");
    cap.append(title, meta);

    a.append(img, cap);
    return a;
  }

  function say(msg, retry) {
    status.replaceChildren();
    if (!msg) {
      status.hidden = true;
      return;
    }
    status.hidden = false;
    const t = document.createElement("span");
    t.textContent = msg;
    status.append(t);
    if (retry) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Try again";
      b.addEventListener("click", loadMore);
      status.append(b);
    }
  }

  async function loadMore() {
    if (loading || done) return;
    loading = true;
    const mine = run;
    say("Loading photos…");
    try {
      const url =
        "/api/nasa/images?q=" +
        encodeURIComponent(topic) +
        "&page=" +
        page +
        "&limit=" +
        PAGE_SIZE;
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const body = await res.json();
      if (mine !== run) return;

      const photos = body.data.filter((p) => p.thumbnail_url);
      photos.forEach((p) => list.append(makeCard(p)));
      page += 1;
      if (body.data.length < PAGE_SIZE) done = true;
      say(
        done
          ? list.children.length
            ? "That is all for now."
            : "No photos found."
          : "",
      );
    } catch (err) {
      if (mine !== run) return;
      console.warn("Không tải được ảnh NASA:", err);
      say("Could not reach NASA right now.", true);
    } finally {
      if (mine === run) loading = false;
    }
  }

  function setTopic(next) {
    topic = next;
    page = 1;
    done = false;
    loading = false;
    run += 1;
    list.replaceChildren();
    scroller.scrollTo({ top: 0, behavior: "auto" });
    [...topicsBox.children].forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.topic === next)),
    );
    loadMore();
  }

  TOPICS.forEach((t) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "photo-topic";
    b.dataset.topic = t;
    b.textContent = t;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => setTopic(t));
    topicsBox.append(b);
  });

  new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) loadMore();
    },
    { root: scroller, rootMargin: "0px 0px 300px 0px" },
  ).observe(sentinel);

  setTopic(TOPICS[0]);
})();
