# Cosmos Explorer

**An Interactive Encyclopedia of the Universe**
Course: Network-Based Application Design
Author: 阮彩玉, student ID: 412415019

Cosmos Explorer is a small encyclopedia of space with three clients that share one server: a **web browser** page, an **Electron** desktop app and an **Android** app. Everything you do in one client (a favourite, a post, a like) is stored on the server and shows up in the others.

## Presentation video

[![Cosmos Explorer presentation video](docs/video-thumbnail.jpg)](https://youtu.be/9pDfC8DdvfE)

## Project overview

**Goal.** Give curious people one calm place to explore the universe: how it began, the planets, galaxies and stars, the words astronomers use, the missions and instruments that gather our knowledge, and the films that tell its story.

**Motivation.** Space information is scattered across many websites, and most of it is written for specialists. Cosmos Explorer collects it in one dark, quiet, easy-to-read interface, and lets visitors share their own sky photographs.

**Problem addressed.** Learning about the universe usually means jumping between tabs, losing your place and having nothing to keep. Here the visitor can read, save favourites, and come back later on any of the three clients with the same account.

### Main features

- **Wander**: a zoomable map of the universe (galaxies, the Milky Way, nearby stars), a Solar System viewer with a detail panel for each planet, and a live photo stream from NASA's image library.
- **Archive**: a glossary (A to Z), space missions, telescopes and instruments, and films about space, with pictures and short explanations.
- **Home banner**: a story of the origin of the universe, told step by step.
- **Accounts and favourites**: register, sign in, and keep a private list of favourite items (heart button).
- **Community window** ("Somewhere Only We Know"): signed-in users share one picture with a caption (280 characters at most). Everyone can view, like and download.
- **Background music** (web and Electron only): *Relax Piano* by PulseBox, with credit shown in the page.

### Completion status

| Part | Status |
|---|---|
| Server (37 APIs, JSON storage, scrypt passwords) | Done |
| Browser client | Done |
| Electron client (Chromium window on the server) | Done |
| Android client: sign in, planets with favourites, community feed and likes, favourites list | Done |
| Android client: posting a picture from the phone | Not implemented (posting is done from the browser or Electron) |

## Repository layout

```
README.md
docs/                      specification, slides, image credits
server_src/cosmos-server/  Express server and the browser client pages (public/)
electron_src/cosmos-desktop/  Electron client
android_src/CosmosAndroid/    Android Studio project
```

The server serves the web pages itself, so there is no separate `web_src/` folder.

## Prerequisites and build tools

- **Node.js v24** (also used by the Electron client's `npm` scripts).
- **Android Studio** with an emulator (a recent Pixel-type device image works; the project was tested on "Medium Phone", API 37).
- **Internet access** is needed once for `npm install` and for the first Gradle sync. NASA pictures and the Astronomy Picture of the Day also need internet while running. The site still works offline, using placeholder tiles instead of NASA pictures.
- **No other tools are required.** There is no database server and no native add-on: data is kept in JSON files, and passwords are hashed with Node's built-in `scrypt`.
- **No API key is required.** The NASA image library needs no key. Optionally set the environment variable `NASA_API_KEY` to avoid the shared demo rate limit of the Astronomy Picture of the Day.

## How to build and run

Start the server first. All three clients talk to it.

### 1. Server and browser client

```
cd server_src/cosmos-server
npm install
node server.js
```

Open **http://127.0.0.1:3000** in a browser. The server creates its data files (users, posts, favourites, uploads) the first time they are needed.

Optional, to avoid NASA's shared demo limit (PowerShell):

```
$env:NASA_API_KEY = "your-key"
node server.js
```

### 2. Electron client

With the server running, open a second terminal:

```
cd electron_src/cosmos-desktop
npm install
npm start
```

A desktop window opens on `http://127.0.0.1:3000`. If the server is not running it shows a "Cannot reach the server" page and retries every 3 seconds.

### 3. Android client

1. Start the server as in step 1.
2. In Android Studio choose **Open** and select the folder `android_src/CosmosAndroid`. Wait for the first Gradle sync to finish.
3. Create or choose an emulator in the Device Manager and press **Run** (the green triangle).
4. The app connects to the server at **http://10.0.2.2:3000** using cleartext HTTP (`usesCleartextTraffic` is enabled in `AndroidManifest.xml`).

The app declares `targetSdk 36`. On Android 17 (API 37) apps that target 37 need a special local-network permission to reach `10.0.2.2`; targeting 36 avoids that, and the app still runs on an API 37 emulator.

### Checking synchronisation

1. In the browser, register an account, press the heart on Mars and post a picture in the Community window.
2. In the Electron app, sign in with the same account: the heart and the post are there.
3. In the Android app, sign in with the same account: Mars is under **Favorites**, the post is under **Community**. Like the post on Android, then reopen the Community window in the browser to see the new like.

## Documentation

- [docs/SPECIFICATIONS.md](docs/SPECIFICATIONS.md): requirements and the full API reference.
- [docs/Cosmos-Explorer.pdf](docs/Cosmos-Explorer.pdf): presentation slides.
- [docs/IMAGE-CREDITS.md](docs/IMAGE-CREDITS.md): image credits.

## Credits

- Background music: *Relax Piano* by PulseBox, from the Free Music Archive, licensed CC BY-ND 4.0 (the file is used unmodified). Source: https://freemusicarchive.org/music/pulsebox/single/relax-piano-1/
- Pictures from NASA's image library are loaded at run time; see the credit shown with each picture.
- Other image credits: see [docs/IMAGE-CREDITS.md](docs/IMAGE-CREDITS.md).
- Written text is original and based on public information from NASA and ESA.
