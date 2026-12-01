import mammoth from "mammoth";
import { createWorker, type Worker } from "tesseract.js";
import { chatCompletions, type ChatMessage } from "./ai";
import { visionOcrPrompt } from "@shared/prompts";

export type ExtractKind = "pdf" | "docx" | "image" | "text";

export interface ExtractResult {
  text: string;
  kind: ExtractKind;
  notes: string[];
  filename: string;
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]);

export function kindFromName(filename: string, mime?: string): ExtractKind | "unknown" {
  const ext = extname(filename);
  if (ext === ".pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === ".docx" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (IMAGE_EXTS.has(ext) || (mime ?? "").startsWith("image/")) return "image";
  if (ext === ".txt" || mime === "text/plain") return "text";
  return "unknown";
}

function extname(filename: string): string {
  const i = filename.lastIndexOf(".");
  return i >= 0 ? filename.slice(i).toLowerCase() : "";
}

export async function extractFile(file: File, options: { useAiVision?: boolean } = {}): Promise<ExtractResult> {
  const kind = kindFromName(file.name, file.type);
  if (kind === "unknown") {
    throw new Error("仅支持 PDF、Word（.docx）、图片或纯文本。旧版 .doc 请先另存为 .docx。");
  }
  if (kind === "text") {
    return { text: await file.text(), kind, notes: [], filename: file.name };
  }
  if (kind === "docx") return extractDocx(file);
  if (kind === "image") return extractImage(file, options.useAiVision);
  return extractPdf(file, options.useAiVision);
}

async function extractDocx(file: File): Promise<ExtractResult> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const notes = (result.messages ?? [])
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 8);
  const text = (result.value ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) notes.unshift("这份 Word 文档没有提取到文字。若题目印在图里，请再上传页面截图。");
  return { text, kind: "docx", notes, filename: file.name };
}

let tesseractWorker: Worker | null = null;
let tesseractLoading: Promise<Worker> | null = null;

async function getTesseract(): Promise<Worker> {
  if (tesseractWorker) return tesseractWorker;
  if (!tesseractLoading) {
    tesseractLoading = (async () => {
      const worker = await createWorker("chi_sim+eng", 1, {
        // Language packs are downloaded on first use and cached by the browser / WebView.
        // They are not bundled in the git repo.
      });
      tesseractWorker = worker;
      return worker;
    })();
  }
  return tesseractLoading;
}

export async function ocrBlob(blob: Blob): Promise<string> {
  const worker = await getTesseract();
  const { data } = await worker.recognize(blob);
  return (data.text ?? "").trim();
}

async function extractImage(file: File, useAiVision?: boolean): Promise<ExtractResult> {
  const notes: string[] = [];
  if (useAiVision) {
    try {
      const text = await visionOcr(file, file.type || mimeFromName(file.name));
      if (text) return { text, kind: "image", notes: ["已使用已连接模型的识图能力转写。"], filename: file.name };
    } catch (error) {
      notes.push(`模型识图未成功（${(error as Error).message}），已改用本机 OCR。`);
    }
  }
  const text = await ocrBlob(file);
  if (!text) {
    notes.push("本机 OCR 没有识别出文字。可在设置中配置支持识图的模型后，勾选「使用 AI 识图」再试。");
  } else {
    notes.push("本机 OCR 结果，请务必校对后再入库。扫描件、手写或模糊照片错误会比较多。第一次识别需要联网下载中英文语言包。");
  }
  return { text, kind: "image", notes, filename: file.name };
}

async function extractPdf(file: File, useAiVision?: boolean): Promise<ExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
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
    return { text: joined, kind: "pdf", notes, filename: file.name };
  }

  notes.push("这份 PDF 几乎没有可选中的文字，按扫描件处理，正在进行页面识别。");
  const ocrParts: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      notes.push(`第 ${i} 页无法绘制。`);
      continue;
    }
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) continue;
    if (useAiVision) {
      try {
        const text = await visionOcr(blob, "image/png");
        if (text) {
          ocrParts.push(text);
          continue;
        }
      } catch (error) {
        notes.push(`第 ${i} 页模型识图失败：${(error as Error).message}`);
      }
    }
    try {
      ocrParts.push(await ocrBlob(blob));
    } catch (error) {
      notes.push(`第 ${i} 页 OCR 失败：${(error as Error).message}`);
    }
  }

  const text = ocrParts.filter(Boolean).join("\n\n").trim() || joined;
  if (text && !joined) notes.push("本机 OCR 结果，扫描件请仔细校对。");
  return { text, kind: "pdf", notes, filename: file.name };
}

function mimeFromName(name: string): string {
  const ext = extname(name);
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

async function visionOcr(blob: Blob, mime: string): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const b64 = arrayBufferToBase64(buffer);
  const prompt = visionOcrPrompt();
  const dataUrl = `data:${mime};base64,${b64}`;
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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
