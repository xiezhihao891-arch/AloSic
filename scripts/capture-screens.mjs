import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "web/dist");
const outDir = path.join(root, "docs");
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

function contentType(file) {
  if (file.endsWith(".js")) return "text/javascript";
  if (file.endsWith(".css")) return "text/css";
  if (file.endsWith(".svg")) return "image/svg+xml";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".ico")) return "image/x-icon";
  if (file.endsWith(".webmanifest")) return "application/manifest+json";
  if (file.endsWith(".mjs")) return "text/javascript";
  return "text/html";
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  const file = path.normalize(path.join(dist, rel));
  if (!file.startsWith(dist)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentType(file) }).end(data);
  });
});

await new Promise((resolve) => server.listen(4177, "127.0.0.1", resolve));
const base = "http://127.0.0.1:4177";

const demo = {
  hub: {
    id: "hub_demo_photosynthesis",
    topic: "光合作用",
    title: "光合作用入门",
    summary: "从光、水和二氧化碳出发，一步一步看清植物如何把光能变成化学能。精通是应用内练习评估，不是证书。",
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-01T12:30:00.000Z",
    status: "ready",
    retrievalNote: undefined,
    sources: [
      {
        title: "光合作用",
        url: "https://zh.wikipedia.org/wiki/光合作用",
        snippet: "光合作用是植物、藻类等把光能转化为化学能的过程。",
        lang: "zh",
        provider: "wikipedia",
      },
    ],
    modules: [
      {
        id: "mod_1",
        order: 0,
        title: "什么是光合作用",
        goal: "能用一句话说出光合作用在做什么",
        body: "光合作用是绿色植物等生物利用光能，把二氧化碳和水转化为有机物，并释放氧气的过程。它不只是「植物在晒太阳」，而是一套把光能存进化学键里的能量转换。\n\n对初学者来说，先抓住三件事：要有光，要有原料，最后得到糖类和氧气。后面的步骤会分别展开场所、色素和两个阶段。",
        check: { type: "short", prompt: "你能说说光合作用主要在做什么吗？", answer: "把光能转化为化学能，合成有机物并放出氧气" },
        sources: [
          {
            title: "光合作用",
            url: "https://zh.wikipedia.org/wiki/光合作用",
            snippet: "光合作用是植物、藻类等把光能转化为化学能的过程。",
            lang: "zh",
            provider: "wikipedia",
          },
        ],
      },
      {
        id: "mod_2",
        order: 1,
        title: "需要哪些原料",
        goal: "记住水和二氧化碳是主要原料",
        body: "原料主要是二氧化碳和水。叶子上的气孔让二氧化碳进出，根则吸收水分并运输到叶片。没有这些原料，即使有光，反应也无法持续进行。",
        check: {
          type: "single",
          prompt: "下列哪一组是光合作用的主要原料？",
          options: ["氮气和氧气", "二氧化碳和水", "蛋白质和脂肪", "只需要阳光"],
          answer: "二氧化碳和水",
        },
        sources: [],
      },
      {
        id: "mod_3",
        order: 2,
        title: "发生在哪里",
        goal: "知道主要场所是叶绿体",
        body: "光合作用主要发生在叶绿体中。叶绿体里的色素能吸收光，其中最广为人知的是叶绿素。下一层我们会看到光反应和碳反应怎样配合。",
        check: { type: "fill", prompt: "光合作用的主要场所是？", answer: "叶绿体" },
        sources: [],
      },
      {
        id: "mod_4",
        order: 3,
        title: "产物是什么",
        goal: "说出有机物和氧气两类产物",
        body: "常见的产物是糖类等有机物，以及释放到空气中的氧气。有机物为植物自身提供能量和物质基础，氧气则影响整个生态系统。",
        check: { type: "short", prompt: "你能说说光合作用的主要产物吗？", answer: "有机物（糖类）和氧气" },
        sources: [],
      },
    ],
    progress: {
      currentIndex: 1,
      unlockedIndex: 1,
      completed: ["mod_1"],
      weakPoints: [],
      checks: [{ moduleId: "mod_1", passed: true, userAnswer: "把光能变成化学能，还能放出氧气", at: "2026-12-01T12:20:00.000Z" }],
      mastery: 28,
    },
  },
  notes: [
    {
      id: "note_demo_1",
      hubId: "hub_demo_photosynthesis",
      text: "光合作用是把光能存进化学键里的能量转换，不只是植物在晒太阳。",
      createdAt: "2026-12-01T12:22:00.000Z",
      updatedAt: "2026-12-01T12:22:00.000Z",
      source: "lesson",
      moduleId: "mod_1",
    },
  ],
  exam: {
    id: "exam_demo_1",
    hubId: "hub_demo_photosynthesis",
    createdAt: "2026-12-01T12:25:00.000Z",
    questions: [
      {
        id: "eq1",
        type: "single",
        stem: "光合作用的主要原料是？",
        options: ["氮气和氧气", "二氧化碳和水", "蛋白质和淀粉", "只要阳光"],
        answer: "二氧化碳和水",
        moduleTitle: "需要哪些原料",
      },
      {
        id: "eq2",
        type: "short",
        stem: "你能说说光合作用在能量上做了什么吗？",
        answer: "把光能转化为化学能",
        moduleTitle: "什么是光合作用",
      },
    ],
    answers: {},
  },
  thread: {
    id: "ask_demo_1",
    hubId: "hub_demo_photosynthesis",
    updatedAt: "2026-12-01T12:28:00.000Z",
    messages: [
      { id: "m1", role: "user", content: "为什么说光合作用不只是植物在晒太阳？", createdAt: "2026-12-01T12:27:00.000Z" },
      {
        id: "m2",
        role: "assistant",
        content: "因为关键不在「晒到了光」，而在于光能被转化并储存在有机物的化学键里。你在第一步已经学过这一点：要有光、有原料，最后得到糖类和氧气。若只停留在晒太阳，就还没有抓住能量转换这个核心。",
        createdAt: "2026-12-01T12:28:00.000Z",
      },
    ],
  },
};

async function seed(page) {
  await page.evaluate(async (payload) => {
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase("alosic");
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("alosic", 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of ["kv", "files"]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        for (const name of ["papers", "attempts", "wrongbook", "hubs", "notes", "exams", "threads"]) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
        }
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["hubs", "notes", "exams", "threads"], "readwrite");
        tx.objectStore("hubs").put(payload.hub);
        tx.objectStore("notes").put(payload.notes[0]);
        tx.objectStore("exams").put(payload.exam);
        tx.objectStore("threads").put(payload.thread);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, demo);
}

const shots = [
  { name: "hubs", hash: "/", clip: null },
  { name: "hubs-mobile", hash: "/", mobile: true },
  { name: "lesson", hash: "/#/hubs/hub_demo_photosynthesis/learn/mod_1" },
  { name: "lesson-mobile", hash: "/#/hubs/hub_demo_photosynthesis/learn/mod_1", mobile: true },
  { name: "exam", hash: "/#/exams/exam_demo_1" },
  { name: "notes", hash: "/#/notes" },
  { name: "ask", hash: "/#/ask?hub=hub_demo_photosynthesis" },
  { name: "ask-mobile", hash: "/#/ask?hub=hub_demo_photosynthesis", mobile: true },
  { name: "settings", hash: "/#/settings" },
];

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"],
});

try {
  for (const shot of shots) {
    const page = await browser.newPage();
    const width = shot.mobile ? 390 : 1280;
    const height = shot.mobile ? 844 : 860;
    await page.setViewport({ width, height, deviceScaleFactor: 2 });
    await page.goto(base + "/", { waitUntil: "networkidle0" });
    await seed(page);
    const url = shot.hash.startsWith("/#/") ? base + shot.hash : `${base}/#${shot.hash === "/" ? "/" : shot.hash}`;
    await page.goto(url, { waitUntil: "networkidle0" });
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForSelector(".page-head h1");
    if (shot.name.startsWith("lesson")) {
      await page.click(".note-fab");
      await page.waitForSelector(".note-dock");
    }
    const dest = path.join(outDir, `${shot.name}.png`);
    await page.screenshot({ path: dest, type: "png" });
    console.log("wrote", dest);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
