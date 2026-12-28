# Cosmos Explorer: Specifications

*An Interactive Encyclopedia of the Universe.*

This document describes the functional requirements and the server API of Cosmos Explorer. Section 6 (API reference) was written from the server source code and tested against it.

| Item | Value |
|---|---|
| Server | Node.js (v24 in the grading environment), Express |
| Server address (browser, Electron) | `http://127.0.0.1:3000` |
| Server address (Android emulator) | `http://10.0.2.2:3000` (cleartext HTTP) |
| Data storage | JSON files in `server_src/data/` (no database, no native dependencies) |
| Number of APIs | 32 |

---

## 1. Purpose

Cosmos Explorer lets people explore the universe in one place: planets, stars, a glossary, a photo gallery, telescopes and instruments, space missions, and films and documentaries. The home page tells the story of the origin of the universe one step at a time, starting from a random picture and a question that invites curiosity. Registered users can save favourites and share their own sky photographs with everyone.

## 2. Functional requirements

| ID | Requirement | API group |
|---|---|---|
| F1 | Browse planets and stars with paging and name search; open a detail page for each | Planets, Stars |
| F2 | Browse a glossary, filter by first letter, search by text | Glossary |
| F3 | Browse gallery, instruments, missions, and films/documentaries, with search and filters | Collections |
| F4 | Search all seven data sets at once, or one category | Search |
| F5 | Home page: random image and question, and a story of the origin of the universe in chapters and steps | Hero |
| F6 | Register, log in, log out, and check who is logged in | Auth |
| F7 | Logged-in users post one image with a short caption (maximum 280 characters) | Posts |
| F8 | Everyone, logged in or not, can view posts and download post images | Posts |
| F9 | Logged-in users can like a post; only the owner can delete a post; nobody can edit or comment | Posts, Favorites |
| F10 | Logged-in users keep a private list of favourite items (planets, stars, gallery photos, instruments, missions, films, posts) | Favorites |
| F11 | Show NASA's Astronomy Picture of the Day and search NASA's image library | NASA |
| F12 | Background music (web and Electron clients only), with credit shown for the track | Music |

## 3. Non-functional requirements

- **Synchronisation.** All data lives on the server. A change made in one client (for example a new post or a like) is visible in the browser, Electron and Android clients on their next request.
- **Portability.** The server runs on Node.js v24 with `npm install` only. No database server and no native add-ons (no SQLite, no bcrypt).
- **Security.** Passwords are stored only as scrypt hashes. Session tokens are random and only their SHA-256 hash is stored. Uploaded images are validated by their content, not their name. See section 8.
- **Robustness.** Bad input returns a clear error, never a server crash. Data files are written atomically and writes are serialised, so concurrent requests do not corrupt them.
- **Availability of external data.** If NASA's services are down, only the two NASA APIs report an error. All other APIs keep working.

## 4. Architecture

```
 Browser (127.0.0.1)    Electron (127.0.0.1)    Android emulator (10.0.2.2)
          \                     |                     /
           +-----------  HTTP + JSON  ---------------+
                                |
                     Express server (port 3000)
                  /api/*  +  static files in public/
                      |                    |
          server_src/data/*.json     NASA public APIs
          server_src/uploads/        (APOD, image library)
```

- The server serves the web pages itself (`server_src/public/`), so there is no separate `web_src/` project.
- The Electron client is a Chromium window that loads the server's pages.
- The Android client (Kotlin, Jetpack Compose) calls the same JSON APIs.

## 5. Conventions used by every API

**Format.** Requests and responses are JSON (`Content-Type: application/json`) unless stated. Request bodies are limited to 100 KB, except `POST /api/posts` (8 MB).

**Authentication.** APIs marked *login required* need the header `Authorization: Bearer <token>`. A token comes from register or login, is valid for 7 days, and stops working after logout.

**Paging.** List APIs accept `page` (default 1) and `limit` (default 10), both positive integers, and return `{ "total": <all matches>, "data": [ ... ] }`.

**Search and filters.** `q` is a case-insensitive substring match. Filters (for example `status=completed`) are case-insensitive exact matches and accept only the fields listed for that API. A repeated parameter such as `?q=a&q=b` is treated as empty.

**Errors.** Every error has the same shape:

```json
{ "error": "page and limit must be positive integers", "code": 400 }
```

| Code | Meaning |
|---|---|
| 400 | Bad input (wrong type, out of range, unknown category, malformed JSON) |
| 401 | Login required, token missing, expired or logged out; or wrong credentials |
| 403 | Logged in but not allowed (deleting another user's post, post limit reached) |
| 404 | Item does not exist, or the route does not exist |
| 409 | Conflict (username taken, already in favourites) |
| 413 | Body or image too large |
| 429 | Too many failed logins |
| 500 | Unexpected server error (details are only written to the server log) |
| 502, 503 | NASA service unavailable or rate-limited (NASA APIs only) |

## 6. API reference

### 6.1 Overview (32 APIs)

| # | Method and path | Login | Purpose |
|---|---|---|---|
| 1 | `GET /api/ping` | no | Server health check |
| 2 | `GET /api/planets` | no | List planets |
| 3 | `GET /api/planets/:id` | no | Planet detail |
| 4 | `GET /api/stars` | no | List stars |
| 5 | `GET /api/stars/:id` | no | Star detail |
| 6 | `GET /api/glossary` | no | Glossary terms |
| 7 | `GET /api/gallery` | no | List gallery photos |
| 8 | `GET /api/gallery/:id` | no | Gallery photo detail |
| 9 | `GET /api/instruments` | no | List instruments |
| 10 | `GET /api/instruments/:id` | no | Instrument detail |
| 11 | `GET /api/missions` | no | List missions |
| 12 | `GET /api/missions/:id` | no | Mission detail |
| 13 | `GET /api/media` | no | List films and documentaries |
| 14 | `GET /api/media/:id` | no | Film or documentary detail |
| 15 | `GET /api/search` | no | Search all data sets |
| 16 | `GET /api/music` | no | List music tracks |
| 17 | `GET /api/music/:id` | no | Music track detail and credit |
| 18 | `GET /api/hero` | no | Home page: random image, question, story |
| 19 | `POST /api/auth/register` | no | Create an account |
| 20 | `POST /api/auth/login` | no | Log in |
| 21 | `GET /api/auth/me` | yes | Current user |
| 22 | `POST /api/auth/logout` | yes | Log out (revoke this token) |
| 23 | `POST /api/posts` | yes | Create a post (image and caption) |
| 24 | `GET /api/posts` | optional | List posts, newest first |
| 25 | `GET /api/posts/:id` | optional | One post |
| 26 | `GET /api/posts/:id/image` | no | Post image (view, or download with `?download=1`) |
| 27 | `DELETE /api/posts/:id` | yes | Delete own post |
| 28 | `POST /api/favorites` | yes | Add a favourite or like a post |
| 29 | `DELETE /api/favorites/:type/:id` | yes | Remove a favourite or unlike a post |
| 30 | `GET /api/favorites` | yes | My favourites |
| 31 | `GET /api/nasa/apod` | no | NASA Astronomy Picture of the Day |
| 32 | `GET /api/nasa/images` | no | Search NASA's image library |

"Optional" means the API works without a token, and with a token it adds personal fields (`mine`, `likedByMe`).

### 6.2 System

**`GET /api/ping`**: `200 { "ok": true, "message": "Cosmos Explorer is alive" }`

### 6.3 Planets and stars

**`GET /api/planets`** and **`GET /api/stars`**: query `page`, `limit`, `q` (matches the name).

```json
{ "total": 8, "data": [ { "id": 1, "name": "Mercury", "type": "Terrestrial", "thumbnail": "/images/mercury.jpg" } ] }
```

Stars list items have `id, name, spectral_class, thumbnail`.

**`GET /api/planets/:id`**: `id, name, type, thumbnail, description, mass, diameter, distance, temperature, moons, image_url`.
**`GET /api/stars/:id`**: `id, name, spectral_class, thumbnail, magnitude, distance_ly, description, image_url`.
Errors: `400` if `id` is not an integer, `404` if it does not exist.

### 6.4 Glossary

**`GET /api/glossary`**: query `q` (matches term and definition) and `letter` (one letter A to Z, filters by first letter). Returns a plain array sorted by term, with no paging: `[ { "term": "Black hole", "definition": "..." } ]`. `400` if `letter` is not a single letter.

### 6.5 Collections: gallery, instruments, missions, media, music

Each collection has a list API and a detail API with the same behaviour as planets (paging, `q`, `400` for a bad `id`, `404` with the message `<Label> not found`). The list returns fewer fields than the detail.

| Path | List fields | `q` searches | Filters | Extra detail fields |
|---|---|---|---|---|
| `/api/gallery` | `id, title, subject, thumbnail` | title, caption, subject | `subject` | `caption, image_url, credit, source_url` |
| `/api/instruments` | `id, name, type, thumbnail` | name, description, agency | `type` | `agency, launched, description, image_url` |
| `/api/missions` | `id, name, agency, target, status, thumbnail` | name, summary, target, agency | `status`, `target` | `start_year, end_year, summary, image_url` |
| `/api/media` | `id, title, type, year, poster` | title, summary | `type` | `summary, link` |
| `/api/music` | `id, title, artist, audio_url` | title, artist | none | `license, source_url` |

Example: `GET /api/missions?status=completed&q=apollo`. An unknown filter name is ignored; a filter value that matches nothing returns `{ "total": 0, "data": [] }`.

Music audio files are served as static files from `/audio/<file>` with HTTP range support, so players can seek.

### 6.6 Search

**`GET /api/search?q=mars&category=missions`**: `q` is required; `category` is optional and must be one of `planets, stars, glossary, gallery, instruments, missions, media`.

```json
{ "query": "mars", "total": 5,
  "results": { "planets": [ { "id": 4, "name": "Mars" } ], "stars": [], "missions": [ { "id": 2, "name": "Viking 1" } ] } }
```

Glossary results have no `id` (glossary terms are identified by their text). Errors: `400` if `q` is missing or `category` is unknown.

### 6.7 Hero (home page)

**`GET /api/hero`**: a new random image and question on every call.

```json
{
  "image": { "url": "/images/hero/nebula-ember.jpg", "title": "...", "credit": "..." },
  "question": "Is most of the universe invisible?",
  "inspiration": "...",
  "chapters": [ { "number": 1, "title": "Seeing Is Believing", "theme": "..." } ],
  "steps": [ { "id": 1, "chapter": 1, "when": "...", "title": "...", "description": "...", "idea": "...", "fact": "...", "sources": [ { "name": "...", "url": "..." } ] } ]
}
```

There are 7 chapters and 24 steps. Chapters 1 to 6 follow the structure of the documentary series *Stephen Hawking's Universe* (1997). Chapter 7 covers later discoveries; its steps carry `sources` with links to the original announcements. The client reveals one step per click.

### 6.8 Auth

**`POST /api/auth/register`**: body `{ "username": "...", "password": "..." }`. Username: 3 to 20 characters, letters, digits and `_`. Password: 8 to 128 characters. Returns `201 { "token": "<64 hex characters>", "user": { "id": 1, "username": "..." } }`. Errors: `400`, `409` (name taken, compared without case).

**`POST /api/auth/login`**: same body. Returns `200 { "token": "...", "user": { ... } }`. Every login creates a new token; older tokens stay valid, so several devices can be logged in at once. Errors: `400`, `401 invalid username or password` (the same message for an unknown user and a wrong password), `429` after 5 failed attempts within 15 minutes for the same address and username.

**`GET /api/auth/me`** (login required): `200 { "id": 1, "username": "..." }`.

**`POST /api/auth/logout`** (login required): revokes only the token used in the request. `200 { "ok": true }`.

### 6.9 Posts

A post is one image with an optional caption (maximum 280 characters). Other users can view, like and download it. They cannot edit or comment.

**`POST /api/posts`** (login required): body `{ "caption": "optional text", "image": "<base64 or data URL>" }`. Images must be JPEG, PNG or WebP, at most 5 MB; the type is detected from the file content. Each user may have at most 20 posts. Returns `201` with the post (below). Errors: `400` (bad caption, not base64, not an allowed image type), `401`, `403` (limit of 20 reached), `413` (image over 5 MB, or request over 8 MB).

**`GET /api/posts`** (login optional): query `page`, `limit`. Newest first. Returns `{ "total": 12, "data": [ <post> ] }`.

**`GET /api/posts/:id`** (login optional): one post. `400` bad id, `404` not found.

A post looks like this:

```json
{ "id": 3, "caption": "Milky Way from my window", "username": "rachelle", "createdAt": "2026-12-28T08:00:00.000Z",
  "image_url": "/api/posts/3/image", "download_url": "/api/posts/3/image?download=1",
  "likeCount": 12, "likedByMe": false, "mine": false }
```

`likedByMe` and `mine` are `false` when no token is sent.

**`GET /api/posts/:id/image`**: the image itself, public, so it can be used directly in an `<img>` tag. With `?download=1` the response includes `Content-Disposition: attachment; filename=cosmos-post-<id>.<ext>` so clients save it as a file.

**`DELETE /api/posts/:id`** (login required): only the owner. Removes the post, its image file, and all likes of the post. `200 { "ok": true }`. Errors: `401`, `403 you can only delete your own posts`, `404`.

### 6.10 Favorites

A favourite is a record `(user, type, id)`. Liking a post is the same as adding a favourite of type `post`, so one system serves both. Allowed `type` values: `planets, stars, gallery, instruments, missions, media, post`.

**`POST /api/favorites`** (login required): body `{ "type": "planets", "id": 4 }`. `201 { "type": "planets", "id": 4, "createdAt": "..." }`. Errors: `400` (unknown type, or `id` not a positive integer), `404` (the item does not exist), `409` (already a favourite).

**`DELETE /api/favorites/:type/:id`** (login required): `200 { "ok": true }`. Errors: `400`, `404 Not in favorites`.

**`GET /api/favorites`** (login required): query `page`, `limit`. Only the caller's own favourites, newest first. Items that no longer exist are left out.

```json
{ "total": 1, "data": [ { "type": "planets", "id": 4, "title": "Mars", "detail_url": "/api/planets/4", "createdAt": "..." } ] }
```

Items of type `post` also include `image_url`. `detail_url` tells a client which API to call to open the item.

### 6.11 NASA

The server calls NASA on behalf of the client, so every client gets the same data, and no key reaches the client. Responses are cached in memory (the picture of the day for 1 hour, a dated picture and search results for 24 hours). If NASA fails and an older copy exists, the older copy is returned with `"stale": true`. Each call to NASA times out after 8 seconds. The server uses the key in the environment variable `NASA_API_KEY`, or NASA's shared `DEMO_KEY` (30 requests per hour per address) if it is not set.

**`GET /api/nasa/apod`**: query `date` (optional, `YYYY-MM-DD`, from 1995-06-16 to today).

```json
{ "date": "2026-12-28", "title": "...", "explanation": "...", "media_type": "image",
  "media_url": "https://...", "hd_url": "https://...", "copyright": null,
  "source_url": "https://apod.nasa.gov/apod/astropix.html", "stale": false }
```

`media_type` is `image` or `video`. `copyright` names the photographer when the picture is not NASA's own, and must be shown with the picture. Errors: `400` (invalid date), `404` (NASA has no picture for that date), `502` (NASA unreachable or invalid answer), `503` (NASA rate limit reached).

**`GET /api/nasa/images?q=nebula&page=1&limit=12`**: `q` is required (1 to 100 characters); `limit` is at most 24.

```json
{ "query": "nebula", "page": 1, "limit": 12, "total": 318, "stale": false,
  "data": [ { "nasa_id": "PIA14417", "title": "...", "description": "...", "date_created": "2011-08-10T21:00:09Z",
              "center": "JPL", "photographer": "...", "thumbnail_url": "https://...", "source_url": "https://images.nasa.gov/details/PIA14417" } ] }
```

Text from NASA is cleaned (HTML removed, descriptions shortened to 400 characters) and web addresses are accepted only if they start with `http` or `https`. Errors as above.

## 7. Data model (JSON files in `server_src/data/`)

| File | In Git | Content |
|---|---|---|
| `planets.json, stars.json, glossary.json, gallery.json, instruments.json, missions.json, media.json, music.json, hero.json` | yes | Encyclopedia content; edited directly, re-read on every request (no restart needed) |
| `users.json` | no | `{ id, username, passwordHash: "salt:hash", createdAt }` |
| `sessions.json` | no | `{ <sha256 of token>: { userId, expiresAt } }` |
| `posts.json` | no | `{ id, userId, username, caption, file, createdAt }` |
| `favorites.json` | no | `{ userId, type, id, createdAt }` |
| `uploads/` | no | Post images under random file names |

Files marked "no" are created at run time and listed in `.gitignore`, so a fresh clone starts with no users and no posts.

## 8. Security design

- **Passwords:** scrypt with a random salt per user; compared in constant time. No plain-text password is stored or logged.
- **Tokens:** 32 random bytes; the database keeps only the SHA-256 hash, so a leaked `sessions.json` cannot be used to log in. Tokens expire after 7 days and can be revoked by logout.
- **Brute force:** at most 5 failed logins per 15 minutes per address and username; the login error message is the same for an unknown user and a wrong password.
- **Input validation:** every query and body field is validated before use. Filters and categories use allow-lists, so inputs such as `constructor` cannot reach internal object properties.
- **Uploads:** the image type is detected from the first bytes of the file, the size is capped, and file names are generated by the server, so user input never becomes part of a file path. Images are served with `X-Content-Type-Options: nosniff`.
- **Concurrency:** all writes to data files go through one queue and are atomic (write a temporary file, then rename).
- **External data:** text and web addresses coming from NASA are cleaned and checked before being passed on. Clients should still display text with `textContent`, not as HTML.
- **Scope:** the server is intended to run locally for the project. It uses plain HTTP and has no HTTPS or password-reset feature.

## 9. Clients

| Client | Status | Notes |
|---|---|---|
| Web (browser) | planned | Single page: home story, search, floating detail panel, community window with posts, favourites |
| Electron | planned | Chromium window loading the same pages from `http://127.0.0.1:3000` |
| Android | planned | Kotlin and Jetpack Compose, `http://10.0.2.2:3000`, no background music |

*This section must be updated when the clients are finished.*

## 10. Content and credits

- Story structure: *Stephen Hawking's Universe* (1997) and later discoveries with linked sources.
- Images and data from NASA and ESA keep their credit lines in the data files and the API.
- Background music: **Relax Piano** by PulseBox, Free Music Archive, licensed CC BY-ND 4.0. The file is used unmodified; credit is stored in `music.json` and shown in the interface. The music is muted in the demonstration video.

## 11. Known limitations

- Data is stored in JSON files, which suits a classroom-sized project (dozens of users) but not thousands.
- The glossary has no numeric ids, so glossary terms cannot be marked as favourites.
- NASA's shared `DEMO_KEY` is rate limited; set `NASA_API_KEY` for heavier use.
