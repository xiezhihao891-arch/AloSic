const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("alosicNative", {
  platform: "desktop",
  fetch: (url, init = {}) =>
    ipcRenderer.invoke("alosic:fetch", {
      url,
      method: init.method,
      headers: init.headers,
      body: init.body,
      timeoutMs: init.timeoutMs,
    }),
});
