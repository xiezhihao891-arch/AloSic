#!/usr/bin/env node
/**
 * Stage a minimal Electron app (no production node_modules) and package
 * a Windows x64 zip plus an NSIS installer.
 *
 * electron-builder's default rcedit-ia32.exe needs 32-bit Wine, which this
 * Linux box does not provide. After packaging we stamp the icon and version
 * with the 64-bit rcedit under wine64, then build the installer with the
 * host `makensis` so we never have to run a 32-bit NSIS post-step.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import os from "node:os";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stage = path.join(root, "desktop-stage");
const outDir = path.join(root, "dist-app");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const icon = path.join(root, "docs/brand/alosic.ico");

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", cwd: root, ...opts });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with code ${result.status ?? "null"}`);
  }
  return result;
}

function copyDir(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}

function isPe(file) {
  const bytes = readFileSync(file);
  return bytes[0] === 0x4d && bytes[1] === 0x5a;
}

function findRcedit() {
  const cache =
    process.env.ELECTRON_BUILDER_CACHE || path.join(os.homedir(), ".cache/electron-builder");
  const direct = path.join(cache, "winCodeSign/winCodeSign-2.6.0/rcedit-x64.exe");
  if (existsSync(direct)) return direct;
  // Search a little in case the version folder changes.
  const rootCache = path.join(cache, "winCodeSign");
  if (!existsSync(rootCache)) return null;
  const stack = [rootCache];
  while (stack.length) {
    const dir = stack.pop();
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) stack.push(full);
      else if (name === "rcedit-x64.exe") return full;
    }
  }
  return null;
}

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
copyDir(path.join(root, "electron"), path.join(stage, "electron"));
copyDir(path.join(root, "web/dist"), path.join(stage, "web/dist"));
copyDir(icon, path.join(stage, "docs/brand/alosic.ico"));
writeFileSync(
  path.join(stage, "package.json"),
  `${JSON.stringify(
    {
      name: "alosic",
      productName: "AloSic",
      version,
      description: "AloSic 本地题库",
      author: "AloSic",
      license: "MIT",
      main: "electron/main.mjs",
      type: "module",
    },
    null,
    2,
  )}\n`,
);

if (!existsSync(path.join(stage, "web/dist/index.html"))) {
  throw new Error("web/dist is missing; run npm run build first");
}

rmSync(outDir, { recursive: true, force: true });
run("npx", ["electron-builder", "--win", "dir", "--x64", "--config", "electron-builder.yml"], {
  env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
});

const unpackedDir = path.join(outDir, "win-unpacked");
const unpackedExe = path.join(unpackedDir, "AloSic.exe");
if (!existsSync(unpackedExe) || !isPe(unpackedExe)) {
  throw new Error("AloSic.exe is missing or is not a Windows PE executable");
}

const rcedit = findRcedit();
if (!rcedit) {
  throw new Error("rcedit-x64.exe not found; cannot stamp the Windows icon");
}
run(
  "wine",
  [
    rcedit,
    unpackedExe,
    "--set-version-string",
    "FileDescription",
    "AloSic",
    "--set-version-string",
    "ProductName",
    "AloSic",
    "--set-version-string",
    "LegalCopyright",
    "MIT",
    "--set-file-version",
    version,
    "--set-product-version",
    `${version}.0`,
    "--set-version-string",
    "InternalName",
    "AloSic",
    "--set-version-string",
    "OriginalFilename",
    "AloSic.exe",
    "--set-version-string",
    "CompanyName",
    "AloSic",
    "--set-icon",
    icon,
  ],
  { env: { ...process.env, WINEDEBUG: "-all", WINEARCH: "win64" } },
);
if (!isPe(unpackedExe)) {
  throw new Error("AloSic.exe was corrupted while stamping the icon");
}

const zip = path.join(outDir, `AloSic-${version}-windows-x64.zip`);
rmSync(zip, { force: true });
run("npx", [
  "electron-builder",
  "--win",
  "zip",
  "--x64",
  "--prepackaged",
  unpackedDir,
  "--config",
  "electron-builder.yml",
]);
if (!existsSync(zip)) {
  throw new Error("Windows zip was not produced");
}

const setup = path.join(outDir, `AloSic-Setup-${version}-windows-x64.exe`);
rmSync(setup, { force: true });
if (!existsSync("/usr/bin/makensis")) {
  throw new Error("makensis is not installed; cannot build the installer");
}
run("makensis", [
  "-V2",
  `-DAPPVERSION=${version}`,
  `-DSRCDIR=${unpackedDir}`,
  `-DOUTFILE=${setup}`,
  `-DICONFILE=${icon}`,
  path.join(root, "scripts/alosic-fallback.nsi"),
]);
if (!existsSync(setup) || !isPe(setup)) {
  throw new Error("Installer was not produced as a Windows PE executable");
}
const setupSize = statSync(setup).size;
if (setupSize < 5_000_000) {
  throw new Error(`Installer is suspiciously small (${setupSize} bytes)`);
}

console.log("Windows artifacts:");
for (const file of [unpackedExe, zip, setup]) {
  console.log(`  ${file}  ${statSync(file).size} bytes  PE=${isPe(file)}`);
}
