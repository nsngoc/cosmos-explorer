const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

app.use("/api/posts", express.json({ limit: "8mb" }));
app.use(express.json());

app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.get("/api/ping", (req, res) => {
  res.json({ ok: true, message: "Cosmos Explorer is alive" });
});

app.use("/api/planets", require("./routes/planets"));
app.use("/api/stars", require("./routes/stars"));
app.use("/api/glossary", require("./routes/glossary"));

const createCollectionRouter = require("./routes/collection");

app.use(
  "/api/gallery",
  createCollectionRouter({
    file: "gallery.json",
    label: "Photo",
    listFields: ["id", "title", "subject", "thumbnail"],
    searchFields: ["title", "caption", "subject"],
    filterFields: ["subject"],
  }),
);

app.use(
  "/api/instruments",
  createCollectionRouter({
    file: "instruments.json",
    label: "Instrument",
    listFields: ["id", "name", "type", "thumbnail"],
    searchFields: ["name", "description", "agency"],
    filterFields: ["type"],
  }),
);

app.use(
  "/api/missions",
  createCollectionRouter({
    file: "missions.json",
    label: "Mission",
    listFields: ["id", "name", "agency", "target", "status", "thumbnail"],
    searchFields: ["name", "summary", "target", "agency"],
    filterFields: ["status", "target"],
  }),
);

app.use(
  "/api/films",
  createCollectionRouter({
    file: "films.json",
    label: "Film",
    listFields: ["id", "title", "year", "type", "thumbnail"],
    searchFields: ["title", "summary", "director", "topic"],
    filterFields: ["type"],
  }),
);

app.use(
  "/api/galaxies",
  createCollectionRouter({
    file: "galaxies.json",
    label: "Galaxy",
    listFields: ["id", "name", "type", "distance"],
    searchFields: ["name", "description", "type", "constellation"],
    filterFields: ["type"],
  }),
);

app.use(
  "/api/media",
  createCollectionRouter({
    file: "media.json",
    label: "Title",
    listFields: ["id", "title", "type", "year", "poster"],
    searchFields: ["title", "summary"],
    filterFields: ["type"],
  }),
);

app.use("/api/search", require("./routes/search"));
app.use("/api/hero", require("./routes/hero"));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/posts", require("./routes/posts"));
app.use("/api/favorites", require("./routes/favorites"));
app.use("/api/nasa", require("./routes/nasa"));

app.use(
  "/api/music",
  createCollectionRouter({
    file: "music.json",
    label: "Track",
    listFields: ["id", "title", "artist", "audio_url"],
    searchFields: ["title", "artist"],
    filterFields: [],
  }),
);

app.use(express.static(path.join(__dirname, "public")));

app.use((req, res) => {
  res.status(404).json({ error: "Route not found", code: 404 });
});

app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  const messages = {
    400: "Bad request",
    404: "Not found",
    413: "Payload too large",
  };
  res.status(status).json({
    error:
      status >= 500
        ? "Internal Server Error"
        : messages[status] || "Bad request",
    code: status,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server: http://127.0.0.1:${PORT}`);
});
