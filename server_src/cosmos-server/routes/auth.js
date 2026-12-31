const express = require("express");
const { readJson, writeJson, withLock } = require("../utils");
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  requireAuth,
} = require("../security");

const router = express.Router();

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

const failures = new Map();
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

function isBlocked(key) {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key) {
  const entry = failures.get(key);
  if (!entry || entry.resetAt < Date.now()) {
    failures.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

router.post("/register", async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || !USERNAME_RE.test(username)) {
      return res
        .status(400)
        .json({
          error:
            "username must be 3-20 characters: letters, digits or underscore",
          code: 400,
        });
    }
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return res
        .status(400)
        .json({ error: "password must be 8-128 characters", code: 400 });
    }

    const passwordHash = await hashPassword(password);

    const user = await withLock(async () => {
      const users = await readJson("users.json", []);
      if (
        users.some((u) => u.username.toLowerCase() === username.toLowerCase())
      ) {
        return null;
      }
      const newUser = {
        id: users.reduce((max, u) => Math.max(max, u.id), 0) + 1,
        username,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      users.push(newUser);
      await writeJson("users.json", users);
      return newUser;
    });

    if (!user) {
      return res
        .status(409)
        .json({ error: "username is already taken", code: 409 });
    }

    const token = await createSession(user.id);
    res
      .status(201)
      .json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "username and password are required", code: 400 });
    }

    const key = req.ip + ":" + username.toLowerCase();
    if (isBlocked(key)) {
      return res
        .status(429)
        .json({
          error: "too many failed attempts, try again later",
          code: 429,
        });
    }

    const users = await readJson("users.json", []);
    const user = users.find(
      (u) => u.username.toLowerCase() === username.toLowerCase(),
    );
    const ok = user ? await verifyPassword(password, user.passwordHash) : false;

    if (!ok) {
      recordFailure(key);
      return res
        .status(401)
        .json({ error: "invalid username or password", code: 401 });
    }

    failures.delete(key);
    const token = await createSession(user.id);
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json(req.user);
});

router.post("/logout", requireAuth, async (req, res, next) => {
  try {
    await deleteSession(req.token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
