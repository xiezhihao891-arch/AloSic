const DB_NAME = "alosic";
const DB_VERSION = 2;

export type StoreName = "kv" | "papers" | "attempts" | "wrongbook" | "files" | "hubs" | "notes" | "exams" | "threads";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("papers")) db.createObjectStore("papers", { keyPath: "id" });
      if (!db.objectStoreNames.contains("attempts")) db.createObjectStore("attempts", { keyPath: "id" });
      if (!db.objectStoreNames.contains("wrongbook")) db.createObjectStore("wrongbook", { keyPath: "id" });
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      if (!db.objectStoreNames.contains("hubs")) db.createObjectStore("hubs", { keyPath: "id" });
      if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("exams")) db.createObjectStore("exams", { keyPath: "id" });
      if (!db.objectStoreNames.contains("threads")) db.createObjectStore("threads", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地数据库"));
  });
}

function req<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("本地数据库读写失败"));
  });
}

export async function idbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await req<T | undefined>(db.transaction(store, "readonly").objectStore(store).get(key));
  } finally {
    db.close();
  }
}

export async function idbSet<T>(store: StoreName, value: T, key?: IDBValidKey): Promise<void> {
  const db = await openDb();
  try {
    const objectStore = db.transaction(store, "readwrite").objectStore(store);
    await req(key !== undefined ? objectStore.put(value, key) : objectStore.put(value));
  } finally {
    db.close();
  }
}

export async function idbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  try {
    await req(db.transaction(store, "readwrite").objectStore(store).delete(key));
  } finally {
    db.close();
  }
}

export async function idbAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  try {
    const values = await req<T[]>(db.transaction(store, "readonly").objectStore(store).getAll());
    return values ?? [];
  } finally {
    db.close();
  }
}
