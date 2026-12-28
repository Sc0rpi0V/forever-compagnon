// App Mac : démarre le serveur Next embarqué puis l'affiche dans une fenêtre
const { app, BrowserWindow, Menu, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

// Nom affiché dans la barre de menus, le Dock et « À propos » (sinon Electron peut retomber sur "Electron")
const APP_NAME = "Forever Compagnon";
app.setName(APP_NAME);
app.setAboutPanelOptions({
  applicationName: APP_NAME,
  applicationVersion: app.getVersion(),
  credits: "Progression, conseils, métiers et farm de ton personnage WoW Forever.\nDonnées : armurerie WoW Forever, addon en jeu, Wowhead, Timesaver, foreverwow.gg.",
});

const ROOT = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..");
const SERVER_DIR = app.isPackaged ? path.join(ROOT, "server") : path.join(ROOT, ".next", "standalone");
// Addon WoW embarqué : copié dans Interface/AddOns depuis la page Réglages (ou mis à jour au lancement s'il y est déjà)
const ADDON_DIR = path.join(ROOT, "addon");
const WOW_ADDONS = "/Applications/World of Warcraft/_forever_/Interface/AddOns";

function updateInstalledAddon(dataDir) {
  let wowDir;
  try { wowDir = JSON.parse(fs.readFileSync(path.join(dataDir, "config.json"), "utf8")).wowDir; } catch {}
  const target = path.join(wowDir ? path.join(wowDir, "Interface", "AddOns") : WOW_ADDONS, "ForeverCompagnon");
  if (fs.existsSync(target)) fs.cpSync(path.join(ADDON_DIR, "ForeverCompagnon"), target, { recursive: true });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer().once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () =>
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on("error", () => {
          if (Date.now() - start > timeoutMs) reject(new Error("Le serveur interne ne répond pas"));
          else setTimeout(attempt, 200);
        });
    attempt();
  });
}

async function startServer() {
  // Cache, historique et réglages vivent dans ~/Library/Application Support/Forever Compagnon
  const dataDir = app.getPath("userData");
  fs.mkdirSync(dataDir, { recursive: true });
  try { updateInstalledAddon(dataDir); } catch (e) { console.error("addon :", e); }

  const port = await freePort();
  Object.assign(process.env, { PORT: String(port), HOSTNAME: "127.0.0.1", DATA_DIR: dataDir, ADDON_DIR, NODE_ENV: "production" });
  require(path.join(SERVER_DIR, "server.js"));

  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url);
  // Next renomme le processus en "next-server (vX)", nom que macOS affiche dans la barre de menus
  process.title = APP_NAME;
  return url;
}

// Menu explicite : le premier menu porte le nom de l'app quel que soit le titre du processus
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: APP_NAME,
      submenu: [
        { role: "about", label: `À propos d'${APP_NAME}` },
        { type: "separator" },
        { role: "hide", label: `Masquer ${APP_NAME}` },
        { role: "hideOthers", label: "Masquer les autres" },
        { role: "unhide", label: "Tout afficher" },
        { type: "separator" },
        { role: "quit", label: `Quitter ${APP_NAME}` },
      ],
    },
    { role: "editMenu", label: "Édition" },
    { role: "viewMenu", label: "Présentation" },
    { role: "windowMenu", label: "Fenêtre" },
  ]));
}

app.whenReady().then(async () => {
  buildMenu();
  const url = await startServer();
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 760,
    minHeight: 560,
    title: APP_NAME,
    backgroundColor: "#0d0e10",
    titleBarStyle: "hiddenInset", // barre de titre fondue dans le header de l'app
    trafficLightPosition: { x: 18, y: 20 },
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  // ⌘[ / ⌘] : précédent / suivant, comme dans un navigateur
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || !input.meta) return;
    const history = win.webContents.navigationHistory;
    if (input.key === "[" && history.canGoBack()) (history.goBack(), event.preventDefault());
    if (input.key === "]" && history.canGoForward()) (history.goForward(), event.preventDefault());
  });
  // Balayage trackpad (si activé dans Préférences Système > Trackpad)
  win.on("swipe", (_event, direction) => {
    const history = win.webContents.navigationHistory;
    if (direction === "right" && history.canGoBack()) history.goBack();
    if (direction === "left" && history.canGoForward()) history.goForward();
  });
  // Les liens externes s'ouvrent dans le navigateur par défaut
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    shell.openExternal(target);
    return { action: "deny" };
  });
  win.loadURL(url);
});

// La collecte tourne dans ce process : quitter quand la fenêtre est fermée
app.on("window-all-closed", () => app.quit());
