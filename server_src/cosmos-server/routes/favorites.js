const express = require("express");
const { readJson, writeJson, withLock, getPaging } = require("../utils");
const { requireAuth } = require("../security");

const router = express.Router();

const SOURCES = {
  planets: { file: "planets.json", titleField: "name", path: "/api/planets" },
  stars: { file: "stars.json", titleField: "name", path: "/api/stars" },
  galaxies: {
    file: "galaxies.json",
    titleField: "name",
    path: "/api/galaxies",
  },
  gallery: { file: "gallery.json", titleField: "title", path: "/api/gallery" },
  instruments: {
    file: "instruments.json",
    titleField: "name",
    path: "/api/instruments",
  },
  missions: {
    file: "missions.json",
    titleField: "name",
    path: "/api/missions",
  },
  films: { file: "films.json", titleField: "title", path: "/api/films" },
  media: { file: "media.json", titleField: "title", path: "/api/media" },
  post: { file: "posts.json", titleField: "caption", path: "/api/posts" },
};

function parseTarget(type, rawId, res) {
  if (typeof type !== "string" || !Object.hasOwn(SOURCES, type)) {
    res
      .status(400)
      .json({
        error: "type must be one of: " + Object.keys(SOURCES).join(", "),
        code: 400,
      });
    return null;
  }
  const isDigits = typeof rawId === "string" && /^[0-9]+$/.test(rawId);
  const id = typeof rawId === "number" || isDigits ? Number(rawId) : NaN;
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "id must be a positive integer", code: 400 });
    return null;
  }
  return { type, id };
}

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const target = parseTarget(req.body?.type, req.body?.id, res);
    if (!target) return;

    const result = await withLock(async () => {
      const items = await readJson(SOURCES[target.type].file, []);
      if (!items.some((item) => item.id === target.id)) return "missing";

      const favorites = await readJson("favorites.json", []);
      const exists = favorites.some(
        (f) =>
          f.userId === req.user.id &&
          f.type === target.type &&
          f.id === target.id,
      );
      if (exists) return "duplicate";

      const entry = {
        userId: req.user.id,
        type: target.type,
        id: target.id,
        createdAt: new Date().toISOString(),
      };
      favorites.push(entry);
      await writeJson("favorites.json", favorites);
      return entry;
    });

    if (result === "missing") {
      return res.status(404).json({ error: "Item not found", code: 404 });
    }
    if (result === "duplicate") {
      return res.status(409).json({ error: "Already in favorites", code: 409 });
    }
    res
      .status(201)
      .json({ type: result.type, id: result.id, createdAt: result.createdAt });
  } catch (err) {
    next(err);
  }
});

router.delete("/", requireAuth, async (req, res, next) => {
  try {
    const removed = await withLock(async () => {
      const favorites = await readJson("favorites.json", []);
      const kept = favorites.filter((f) => f.userId !== req.user.id);
      if (kept.length !== favorites.length)
        await writeJson("favorites.json", kept);
      return favorites.length - kept.length;
    });
    res.json({ ok: true, removed });
  } catch (err) {
    next(err);
  }
});

router.delete("/:type/:id", requireAuth, async (req, res, next) => {
  try {
    const target = parseTarget(req.params.type, req.params.id, res);
    if (!target) return;

    const removed = await withLock(async () => {
      const favorites = await readJson("favorites.json", []);
      const kept = favorites.filter(
        (f) =>
          !(
            f.userId === req.user.id &&
            f.type === target.type &&
            f.id === target.id
          ),
      );
      if (kept.length === favorites.length) return false;
      await writeJson("favorites.json", kept);
      return true;
    });

    if (!removed) {
      return res.status(404).json({ error: "Not in favorites", code: 404 });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const paging = getPaging(req);
    if (!paging) {
      return res
        .status(400)
        .json({ error: "page and limit must be positive integers", code: 400 });
    }

    const favorites = (await readJson("favorites.json", []))
      .filter((f) => f.userId === req.user.id)
      .reverse();

    const cache = {};
    for (const type of new Set(favorites.map((f) => f.type))) {
      if (Object.hasOwn(SOURCES, type))
        cache[type] = await readJson(SOURCES[type].file, []);
    }

    const rows = [];
    for (const f of favorites) {
      const source = SOURCES[f.type];
      const item = source && cache[f.type].find((i) => i.id === f.id);
      if (!item) continue;
      const row = {
        type: f.type,
        id: f.id,
        title: item[source.titleField] || f.type + " #" + f.id,
        detail_url: source.path + "/" + f.id,
        createdAt: f.createdAt,
      };
      if (f.type === "post") row.image_url = "/api/posts/" + f.id + "/image";
      rows.push(row);
    }

    const start = (paging.page - 1) * paging.limit;
    res.json({
      total: rows.length,
      data: rows.slice(start, start + paging.limit),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
