import { app, BrowserWindow, ipcMain, Menu, net, protocol, shell } from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { nativeRequest } from "./doh.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "../web/dist");
const ICON = path.resolve(__dirname, "../docs/brand/alosic.ico");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "alosic",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function resolveDistPath(requestUrl) {
  const url = new URL(requestUrl);
  let pathname = decodeURIComponent(url.pathname || "/");
  if (!pathname || pathname === "/") pathname = "/index.html";
  const relative = pathname.replace(/^\/+/, "");
  const resolved = path.normalize(path.join(DIST_DIR, relative));
  const root = DIST_DIR.endsWith(path.sep) ? DIST_DIR : DIST_DIR + path.sep;
  if (resolved !== DIST_DIR && !resolved.startsWith(root)) {
    return path.join(DIST_DIR, "index.html");
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return path.join(DIST_DIR, "index.html");
  }
  return resolved;
}

async function handleAppProtocol(request) {
  try {
    const filePath = resolveDistPath(request.url);
    return net.fetch(pathToFileURL(filePath).toString());
  } catch (error) {
    return new Response("Not found", { status: 404 });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 420,
    minHeight: 560,
    title: "AloSic",
    backgroundColor: "#ffffff",
    autoHideMenuBar: true,
    icon: fs.existsSync(ICON) ? ICON : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  const devUrl = process.env.ALOSIC_DEV_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadURL("alosic://app/");
  }
  return win;
}

ipcMain.handle("alosic:fetch", async (_event, payload) => {
  if (!payload || typeof payload.url !== "string") {
    throw new Error("invalid request");
  }
  const parsed = new URL(payload.url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("only http(s) is allowed");
  }
  const headers = payload.headers && typeof payload.headers === "object" ? payload.headers : {};
  const controller = new AbortController();
  const timeoutMs = Number(payload.timeoutMs) > 0 ? Number(payload.timeoutMs) : 120_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await Promise.race([
      nativeRequest(parsed.toString(), {
        method: typeof payload.method === "string" ? payload.method : "GET",
        headers,
        body: typeof payload.body === "string" ? payload.body : undefined,
        timeoutMs,
      }),
      new Promise((_, reject) => {
        controller.signal.addEventListener("abort", () => {
          const error = new Error("请求超时，请稍后重试。");
          error.name = "AbortError";
          reject(error);
        });
      }),
    ]);
    return result;
  } catch (error) {
    if (error?.name === "AbortError") {
      return { ok: false, status: 504, body: "模型请求超时，请稍后重试。", aborted: true };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 502, body: message, network: true };
  } finally {
    clearTimeout(timer);
  }
});

app.setName("AloSic");
app.setAppUserModelId("app.alosic");

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    protocol.handle("alosic", handleAppProtocol);
    Menu.setApplicationMenu(null);
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
