// electron-builder ignore les node_modules des extraResources : on recopie ceux du serveur Next à la main
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack({ appOutDir, packager }) {
  const app = `${packager.appInfo.productFilename}.app`;
  const target = path.join(appOutDir, app, "Contents", "Resources", "server", "node_modules");
  fs.cpSync(path.join(__dirname, "..", ".next", "standalone", "node_modules"), target, { recursive: true, verbatimSymlinks: true });
  console.log(`  • node_modules du serveur copiés  target=${target}`);
};
