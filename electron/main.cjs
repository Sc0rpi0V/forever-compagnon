// App Mac et Windows : démarre le serveur Next embarqué puis l'affiche dans une fenêtre.
// Elle peut tourner en arrière-plan (icône dans la barre des menus / la zone de notification) et se lancer avec la session :
// c'est ce qui permet à l'addon de l'ouvrir (/fc app), puisqu'un addon WoW ne peut lancer aucun programme.
const { app, BrowserWindow, Menu, Tray, nativeImage, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const APP_NAME = "Forever Compagnon";
const IS_MAC = process.platform === "darwin";
const IS_WIN = process.platform === "win32";
app.setName(APP_NAME);
app.setAboutPanelOptions({
  applicationName: APP_NAME,
  applicationVersion: app.getVersion(),
  credits: "Progression, conseils, métiers et farm de ton personnage WoW Forever.\nDonnées : armurerie WoW Forever, addon en jeu, Wowhead, wago.tools, MetaForge.",
});
if (IS_WIN) app.setAppUserModelId("fr.elsker.forever-compagnon");

// Une seule instance : relancer l'app (raccourci, /fc app…) réaffiche la fenêtre existante.
// Si une ancienne instance est en train de se fermer (mise à jour), on réessaie quelques secondes avant d'abandonner.
async function singleInstance() {
  for (let i = 0; i < 10; i++) {
    if (app.requestSingleInstanceLock()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

const ROOT = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..");
const SERVER_DIR = app.isPackaged ? path.join(ROOT, "server") : path.join(ROOT, ".next", "standalone");
const ADDON_DIR = path.join(ROOT, "addon");
const ICON = path.join(ROOT, app.isPackaged ? "icon.png" : "build/icon.png");
// Dossier du jeu par défaut (modifiable dans Réglages)
const DEFAULT_WOW = IS_WIN ? "C:\\Program Files (x86)\\World of Warcraft\\_forever_" : "/Applications/World of Warcraft/_forever_";
// Pages qu'on peut demander depuis le jeu : /fc app equipement, /fc app metiers…
const PAGES = ["direct", "equipement", "metiers", "farm", "progression", "rentabilite", "heritage", "guides", "actus", "reglages"];

let dataDir, serverUrl, win = null, tray = null, quitting = false;

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
const config = () => readJson(path.join(dataDir, "config.json"), {});
const wowDir = () => config().wowDir || DEFAULT_WOW;
const prefsFile = () => path.join(dataDir, "app.json");
const prefs = () => readJson(prefsFile(), {});
const savePrefs = (p) => fs.writeFileSync(prefsFile(), JSON.stringify({ ...prefs(), ...p }, null, 2));

function updateInstalledAddon() {
  const target = path.join(wowDir(), "Interface", "AddOns", "ForeverCompagnon");
  if (!fs.existsSync(target)) return;
  fs.cpSync(path.join(ADDON_DIR, "ForeverCompagnon"), target, { recursive: true });
  // Signale à l'addon que l'app est installée sur cet ordinateur (lu par WoW au chargement de l'interface) :
  // /fc app propose alors le lien forevercompagnon:// au lieu du lien de téléchargement
  fs.writeFileSync(path.join(target, "App.lua"),
    "-- Réécrit par l'app Forever Compagnon à chaque démarrage (ne pas modifier à la main).\n"
    + `ForeverCompagnonApp = { installed = true, version = "${app.getVersion()}", os = "${process.platform}", seen = ${Math.floor(Date.now() / 1000)} }\n`);
}

// ---------- Liens forevercompagnon://open/<page> (copiés depuis le jeu, lancent l'app même fermée) ----------
const PROTOCOL = "forevercompagnon";
function pageFromUrl(url) {
  const m = /^forevercompagnon:\/\/open\/?([a-z]*)/i.exec(url || "");
  return m ? m[1].toLowerCase() : null;
}
const urlInArgs = (argv) => argv.find((a) => a.startsWith(`${PROTOCOL}://`));
let pendingUrl = urlInArgs(process.argv) || null;
if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
else app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1] || ".")]);
// Mac : le lien arrive par cet événement (avant ou après le démarrage)
app.on("open-url", (e, url) => { e.preventDefault(); if (serverUrl) show(pageFromUrl(url) || undefined); else pendingUrl = url; });

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer().once("error", reject);
    srv.listen(0, "127.0.0.1", () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}

function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => http.get(url, (res) => { res.resume(); resolve(); })
      .on("error", () => { if (Date.now() - start > timeoutMs) reject(new Error("Le serveur interne ne répond pas")); else setTimeout(attempt, 200); });
    attempt();
  });
}

async function startServer() {
  // Cache, historique et réglages : ~/Library/Application Support/Forever Compagnon (Mac), %APPDATA%\Forever Compagnon (Windows)
  fs.mkdirSync(dataDir, { recursive: true });
  try { updateInstalledAddon(); } catch (e) { console.error("addon :", e); }
  const port = await freePort();
  Object.assign(process.env, { PORT: String(port), HOSTNAME: "127.0.0.1", DATA_DIR: dataDir, ADDON_DIR, NODE_ENV: "production" });
  require(path.join(SERVER_DIR, "server.js"));
  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url);
  process.title = APP_NAME; // Next renomme le processus en "next-server (vX)"
  return url;
}

function buildMenu() {
  if (!IS_MAC) { Menu.setApplicationMenu(null); return; } // Windows : pas de barre de menus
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
        { label: `Quitter ${APP_NAME}`, accelerator: "Cmd+Q", click: quit },
      ],
    },
    { role: "editMenu", label: "Édition" },
    { role: "viewMenu", label: "Présentation" },
    { role: "windowMenu", label: "Fenêtre" },
  ]));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 760, minHeight: 560,
    title: APP_NAME, backgroundColor: "#0d0e10", show: false, icon: IS_WIN ? ICON : undefined,
    ...(IS_MAC ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 20 } } : { autoHideMenuBar: true }),
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  // ⌘[ / ⌘] (Ctrl+[ / Ctrl+] sur Windows, ou Alt+← / Alt+→) : précédent / suivant
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const history = win.webContents.navigationHistory;
    const mod = IS_MAC ? input.meta : input.control;
    const back = (mod && input.key === "[") || (input.alt && input.key === "ArrowLeft");
    const fwd = (mod && input.key === "]") || (input.alt && input.key === "ArrowRight");
    if (back && history.canGoBack()) (history.goBack(), event.preventDefault());
    if (fwd && history.canGoForward()) (history.goForward(), event.preventDefault());
  });
  win.on("swipe", (_event, direction) => {
    const history = win.webContents.navigationHistory;
    if (direction === "right" && history.canGoBack()) history.goBack();
    if (direction === "left" && history.canGoForward()) history.goForward();
  });
  win.webContents.setWindowOpenHandler(({ url: target }) => { shell.openExternal(target); return { action: "deny" }; });
  // Fermer la fenêtre = l'app reste en arrière-plan (suivi en direct et ouverture depuis le jeu), sauf si on quitte
  win.on("close", (e) => {
    if (quitting || prefs().background === false) return;
    e.preventDefault();
    win.hide();
    if (IS_MAC) app.dock?.hide();
  });
  win.on("closed", () => { win = null; });
  win.loadURL(serverUrl);
}

function show(page) {
  if (!win) createWindow();
  if (IS_MAC) app.dock?.show();
  if (page && PAGES.includes(page)) win.loadURL(`${serverUrl}/${page}`);
  // Affichage immédiat (fond sombre pendant le chargement) : « ready-to-show » ne se déclenche qu'une fois par fenêtre,
  // l'attendre après un changement de page laissait la fenêtre cachée pour toujours
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (IS_MAC) app.focus({ steal: true });
}

function quit() { quitting = true; app.quit(); }

// ---------- Lancement avec la session ----------
function loginItem() { return app.getLoginItemSettings(IS_WIN ? { args: ["--hidden"] } : undefined).openAtLogin; }
function setLoginItem(on) {
  app.setLoginItemSettings({ openAtLogin: on, ...(IS_WIN ? { args: ["--hidden"] } : {}) });
  savePrefs({ loginItem: on });
  refreshTray();
}
function startedHidden() {
  if (process.argv.includes("--hidden")) return true;
  if (IS_MAC) { const s = app.getLoginItemSettings(); return !!(s.wasOpenedAtLogin || s.wasOpenedAsHidden); }
  return false;
}

// ---------- Icône dans la barre des menus (Mac) / zone de notification (Windows) ----------
function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Ouvrir ${APP_NAME}`, click: () => show() },
    { label: "En direct", click: () => show("direct") },
    { label: "Équipement", click: () => show("equipement") },
    { type: "separator" },
    { label: "Lancer à l'ouverture de session", type: "checkbox", checked: loginItem(), click: (m) => setLoginItem(m.checked) },
    { label: "Rester en arrière-plan quand la fenêtre est fermée", type: "checkbox", checked: prefs().background !== false, click: (m) => savePrefs({ background: m.checked }) },
    { type: "separator" },
    { label: `Quitter ${APP_NAME}`, click: quit },
  ]));
}
function createTray() {
  let img = nativeImage.createFromPath(ICON);
  if (img.isEmpty()) return;
  img = img.resize({ width: IS_MAC ? 18 : 16, height: IS_MAC ? 18 : 16 });
  tray = new Tray(img);
  tray.setToolTip(APP_NAME);
  if (IS_WIN) tray.on("click", () => show()); // Mac : un clic ouvre le menu
  refreshTray();
}

// ---------- Demande d'ouverture depuis le jeu (/fc app) ----------
// L'addon écrit ForeverCompagnonDB.openApp = { t = <heure du jeu>, page = "…" } puis recharge l'interface :
// WoW réécrit alors SavedVariables/ForeverCompagnon.lua, qu'on surveille ici.
function savedVariablesFiles() {
  const dir = path.join(wowDir(), "WTF", "Account");
  try {
    return fs.readdirSync(dir).map((a) => path.join(dir, a, "SavedVariables", "ForeverCompagnon.lua")).filter((f) => fs.existsSync(f));
  } catch { return []; }
}
const seen = new Map();
function checkOpenRequest() {
  for (const file of savedVariablesFiles()) {
    let mtime;
    try { mtime = fs.statSync(file).mtimeMs; } catch { continue; }
    if (seen.get(file) === mtime) continue;
    const first = !seen.has(file);
    seen.set(file, mtime);
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    const block = /\["openApp"\] = \{([\s\S]*?)\}/.exec(text);
    if (!block) continue;
    const t = +(/\["t"\] = (\d+)/.exec(block[1])?.[1] ?? 0);
    const page = /\["page"\] = "([^"]*)"/.exec(block[1])?.[1];
    const last = prefs().lastOpenRequest ?? 0;
    if (t <= last) continue;
    savePrefs({ lastOpenRequest: t });
    // Au démarrage, on ignore une vieille demande (plus de 2 min) déjà présente dans le fichier
    if (first && Date.now() / 1000 - t > 120) continue;
    show(page);
  }
}

// Windows : un lien forevercompagnon:// relance l'exécutable avec le lien en argument -> il arrive ici
app.on("second-instance", (_e, argv) => {
  const url = urlInArgs(argv);
  if (url) show(pageFromUrl(url) || undefined);
  else if (!argv.includes("--hidden")) show();
});
app.on("activate", () => show()); // Mac : clic sur l'icône du Dock
app.on("before-quit", () => { quitting = true; });
// L'app reste active en arrière-plan : on ne quitte pas quand la fenêtre est cachée
app.on("window-all-closed", () => { if (prefs().background === false) quit(); });

app.whenReady().then(async () => {
  if (!(await singleInstance())) { app.exit(0); return; }
  dataDir = app.getPath("userData");
  fs.mkdirSync(dataDir, { recursive: true });
  buildMenu();
  serverUrl = await startServer();
  createTray();
  // Première fois : on propose le lancement avec la session (indispensable pour que /fc app fonctionne), décochable dans le menu
  if (prefs().loginItem === undefined) setLoginItem(true);
  createWindow();
  if (pendingUrl) show(pageFromUrl(pendingUrl) || undefined); // lancée par un lien copié depuis le jeu
  else if (startedHidden()) { if (IS_MAC) app.dock?.hide(); }
  else win.once("ready-to-show", () => win.show());
  setInterval(checkOpenRequest, 2000);
  checkOpenRequest();
});
