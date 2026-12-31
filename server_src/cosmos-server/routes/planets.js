const express = require("express");
const { readJson, getPaging, getText } = require("../utils");

const router = express.Router();

// GET /api/planets?page=1&limit=5&q=ar
router.get("/", async (req, res, next) => {
  try {
    const paging = getPaging(req);
    if (!paging) {
      return res
        .status(400)
        .json({ error: "page and limit must be positive integers", code: 400 });
    }
    const q = getText(req.query.q);

    let planets = await readJson("planets.json");
    if (q) {
      planets = planets.filter((p) => p.name.toLowerCase().includes(q));
    }

    const total = planets.length;
    const start = (paging.page - 1) * paging.limit;
    const data = planets
      .slice(start, start + paging.limit)
      .map(({ id, name, type, thumbnail }) => ({ id, name, type, thumbnail }));

    res.json({ total, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/planets/3
router.get("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res
        .status(400)
        .json({ error: "id must be an integer", code: 400 });
    }
    const planets = await readJson("planets.json");
    const planet = planets.find((p) => p.id === id);
    if (!planet) {
      return res.status(404).json({ error: "Planet not found", code: 404 });
    }
    res.json(planet);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
