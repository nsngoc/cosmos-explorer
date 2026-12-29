const { app, BrowserWindow, shell, session } = require("electron");

const URL = process.env.COSMOS_URL || "http://127.0.0.1:3000";

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

const offlinePage = `data:text/html;charset=utf-8,${encodeURIComponent(`
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0618;color:#e6defa;font-family:Segoe UI,sans-serif;text-align:center">
  <div>
    <h1 style="font-weight:400">Cannot reach the server</h1>
    <p>Start it first: <code>node server.js</code> in <code>server_src</code>.</p>
    <p style="opacity:.7">Retrying every 3 seconds...</p>
  </div>
</body>`)}`;

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0b0618",
    title: "Cosmos Explorer",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  let retry = null;

  win.webContents.on(
    "did-fail-load",
    (_e, code, _d, failedUrl, isMainFrame) => {
      if (!isMainFrame || code === -3) return;
      if (failedUrl.startsWith("data:")) return;
      win.loadURL(offlinePage);
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (!win.isDestroyed()) win.loadURL(URL);
      }, 3000);
    },
  );

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(URL)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.loadURL(URL);
}

app.whenReady().then(async () => {
  await session.defaultSession.clearCache();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
