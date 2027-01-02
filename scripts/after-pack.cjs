// electron-builder ignore les node_modules des extraResources : on recopie ceux du serveur Next à la main
// (Mac : Forever Compagnon.app/Contents/Resources ; Windows : resources à côté de l'exécutable)
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack({ appOutDir, packager, electronPlatformName }) {
  const resources = electronPlatformName === "darwin"
    ? path.join(appOutDir, `${packager.appInfo.productFilename}.app`, "Contents", "Resources")
    : path.join(appOutDir, "resources");
  const target = path.join(resources, "server", "node_modules");
  fs.cpSync(path.join(__dirname, "..", ".next", "standalone", "node_modules"), target, { recursive: true, verbatimSymlinks: true });
  console.log(`  • node_modules du serveur copiés  target=${target}`);
};
