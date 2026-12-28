// Génère build/icon.png (1024x1024) depuis build/icon.html — à lancer avec : electron scripts/make-icon.cjs
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const BUILD = path.join(__dirname, "..", "build");

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1024, height: 1024, show: false, transparent: true, frame: false,
    webPreferences: { offscreen: true, zoomFactor: 1 },
  });
  await win.loadFile(path.join(BUILD, "icon.html"));
  await new Promise((r) => setTimeout(r, 500));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  fs.writeFileSync(path.join(BUILD, "icon.png"), img.resize({ width: 1024, height: 1024 }).toPNG());
  console.log("build/icon.png écrit");
  app.quit();
});
