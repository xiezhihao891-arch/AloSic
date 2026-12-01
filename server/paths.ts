import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function defaultDataDir(): string {
  if (process.env.ALOSIC_DATA_DIR) return path.resolve(process.env.ALOSIC_DATA_DIR);
  const home = os.homedir();
  switch (process.platform) {
    case "win32":
      return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "AloSic");
    case "darwin":
      return path.join(home, "Library", "Application Support", "AloSic");
    default:
      return path.join(process.env.XDG_DATA_HOME || path.join(home, ".local", "share"), "alosic");
  }
}

export const dataDir = defaultDataDir();
export const filesDir = path.join(dataDir, "files");
export const tmpDir = path.join(dataDir, "tmp");

export function ensureDataDirs(): void {
  fs.mkdirSync(filesDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });
}

export function paperFileDir(paperId: string): string {
  const dir = path.join(filesDir, paperId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function safeJoin(rootDir: string, filename: string): string {
  const base = path.basename(filename);
  const resolved = path.resolve(rootDir, base);
  if (!resolved.startsWith(path.resolve(rootDir) + path.sep) && resolved !== path.resolve(rootDir)) {
    throw new Error("Invalid path");
  }
  return resolved;
}
