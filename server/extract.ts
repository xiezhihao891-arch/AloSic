import fs from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { createWorker, type Worker } from "tesseract.js";
import { chatCompletions, type ChatMessage } from "./ai.ts";
import { visionOcrPrompt } from "../shared/prompts.ts";
import { dataDir } from "./paths.ts";

export type ExtractKind = "pdf" | "docx" | "image" | "text";

export interface ExtractResult {
  text: string;
  kind: ExtractKind;
  notes: string[];
  pageImages?: { name: string; dataPng: Buffer }[];
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]);

export function kindFromName(filename: string, mime?: string): ExtractKind | "unknown" {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf" || mime === "application/pdf") return "pdf";
  if (ext === ".docx" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "docx";
  }
  if (IMAGE_EXTS.has(ext) || (mime ?? "").startsWith("image/")) return "image";
  if (ext === ".txt" || mime === "text/plain") return "text";
  return "unknown";
}

export async function extractFile(
  filePath: string,
  originalName: string,
  mime?: string,
  options: { useAiVision?: boolean } = {},
): Promise<ExtractResult> {
  const kind = kindFromName(originalName, mime);
  if (kind === "unknown") {
    throw new Error("仅支持 PDF、Word（.docx）、图片或纯文本。旧版 .doc 请先另存为 .docx。");
  }
  if (kind === "text") {
    const text = await fs.readFile(filePath, "utf8");
    return { text, kind, notes: [] };
  }
  if (kind === "docx") return extractDocx(filePath);
  if (kind === "image") return extractImage(filePath, originalName, options.useAiVision);
  return extractPdf(filePath, options.useAiVision);
}

async function extractDocx(filePath: string): Promise<ExtractResult> {
  const result = await mammoth.extractRawText({ path: filePath });
  const notes = (result.messages ?? [])
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 8);
  const text = (result.value ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) notes.unshift("这份 Word 文档没有提取到文字。若题目印在图里，请再上传页面截图。");
  return { text, kind: "docx", notes };
}

let tesseractWorker: Worker | null = null;
let tesseractLoading: Promise<Worker> | null = null;

async function getTesseract(): Promise<Worker> {
  if (tesseractWorker) return tesseractWorker;
  if (!tesseractLoading) {
    tesseractLoading = (async () => {
      const cachePath = path.join(dataDir, "tessdata");
      await fs.mkdir(cachePath, { recursive: true });
      const worker = await createWorker("chi_sim+eng", 1, {
        cachePath,
        cacheMethod: "write",
        // Keep language packs out of the project root / git repo.
      });
      tesseractWorker = worker;
      return worker;
    })();
  }
  return tesseractLoading;
}

export async function ocrBuffer(buffer: Buffer): Promise<string> {
  const worker = await getTesseract();
  const { data } = await worker.recognize(buffer);
  return (data.text ?? "").trim();
}

async function extractImage(
  filePath: string,
  originalName: string,
  useAiVision?: boolean,
): Promise<ExtractResult> {
  const buffer = await fs.readFile(filePath);
  const notes: string[] = [];
  if (useAiVision) {
    try {
      const text = await visionOcr(buffer, mimeFromName(originalName));
      if (text) return { text, kind: "image", notes: ["已使用已连接模型的识图能力转写。"] };
    } catch (error) {
      notes.push(`模型识图未成功（${(error as Error).message}），已改用本机 OCR。`);
    }
  }
  const text = await ocrBuffer(buffer);
  if (!text) {
    notes.push("本机 OCR 没有识别出文字。可在设置中配置支持识图的模型后，勾选「使用 AI 识图」再试。");
  } else {
    notes.push("本机 OCR（tesseract.js）结果，请务必校对后再入库。扫描件、手写或模糊照片错误会比较多。");
  }
  return { text, kind: "image", notes };
}

async function extractPdf(filePath: string, useAiVision?: boolean): Promise<ExtractResult> {
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;

  const notes: string[] = [];
  const textParts: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/[ \t]+/g, " ")
      .trim();
    if (pageText) textParts.push(pageText);
  }

  const joined = textParts.join("\n\n").trim();
  const charsPerPage = joined.length / Math.max(doc.numPages, 1);
  if (joined && charsPerPage >= 40) {
    return { text: joined, kind: "pdf", notes };
  }

  notes.push("这份 PDF 几乎没有可选中的文字，按扫描件处理，正在进行页面识别。");
  const pageImages: { name: string; dataPng: Buffer }[] = [];
  const ocrParts: string[] = [];

  let canvasMod: typeof import("@napi-rs/canvas") | null = null;
  try {
    canvasMod = await import("@napi-rs/canvas");
  } catch {
    notes.push("当前环境未能加载画布组件，无法把 PDF 页面渲染成图片。请将页面导出为图片后再上传，或使用带文字层的 PDF。");
    return { text: joined, kind: "pdf", notes };
  }

  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = canvasMod.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx as never, viewport }).promise;
    const png = canvas.toBuffer("image/png");
    pageImages.push({ name: `page-${i}.png`, dataPng: png });
    if (useAiVision) {
      try {
        const text = await visionOcr(png, "image/png");
        if (text) {
          ocrParts.push(text);
          continue;
        }
      } catch (error) {
        notes.push(`第 ${i} 页模型识图失败：${(error as Error).message}`);
      }
    }
    try {
      ocrParts.push(await ocrBuffer(png));
    } catch (error) {
      notes.push(`第 ${i} 页 OCR 失败：${(error as Error).message}`);
    }
  }

  const text = ocrParts.filter(Boolean).join("\n\n").trim() || joined;
  if (text && !joined) {
    notes.push("本机 OCR 结果，扫描件请仔细校对。");
  }
  return { text, kind: "pdf", notes, pageImages };
}

function mimeFromName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

async function visionOcr(buffer: Buffer, mime: string): Promise<string> {
  const prompt = visionOcrPrompt();
  const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  const messages: ChatMessage[] = [
    { role: "system", content: prompt.system },
    {
      role: "user",
      content: [
        { type: "text", text: prompt.userText },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    },
  ];
  return chatCompletions(messages, { temperature: 0, timeoutMs: 180_000 });
}
