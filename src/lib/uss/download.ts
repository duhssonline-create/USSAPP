import { formatDay } from "@/lib/uss/school";
import type { AttemptResult } from "@/lib/uss/types";

async function readyFont() {
  await document.fonts.load('700 72px "Noto Sans Malayalam"');
  await document.fonts.load('600 36px "Source Sans 3"');
  await document.fonts.ready;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.trim() ? para.split(/\s+/) : [""];
    let line = "";
    for (const word of words) {
      if (!word && !line) {
        lines.push("");
        continue;
      }
      const trial = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(trial).width > max) {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [""];
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function filePart(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "student";
}

function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("Could not make the image."));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/jpeg", 0.92);
  });
}

export async function downloadCertificate(result: AttemptResult) {
  await readyFont();
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1130;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not make the certificate.");
  ctx.fillStyle = "#f7f3ea";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#0e2a4a";
  ctx.lineWidth = 18;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, canvas.width - 112, canvas.height - 112);
  ctx.fillStyle = "#0e2a4a";
  ctx.textAlign = "center";
  ctx.font = '700 34px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
  ctx.fillText("D.U.H.S.S THOOTHA", 800, 180);
  ctx.font = '600 28px "Source Sans 3", sans-serif';
  ctx.fillStyle = "#2f6fad";
  ctx.fillText("USS DAILY PRACTICE TEST", 800, 240);
  ctx.fillStyle = "#0e2a4a";
  ctx.font = '700 72px "Source Sans 3", sans-serif';
  ctx.fillText("Certificate", 800, 360);
  ctx.font = '400 32px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
  ctx.fillStyle = "#5c6d82";
  ctx.fillText("This certifies that", 800, 450);
  ctx.fillStyle = "#0e2a4a";
  ctx.font = '700 64px "Noto Sans Malayalam", "Source Sans 3", sans-serif';
  const name = wrap(ctx, result.studentName, 1200);
  name.forEach((line, i) => ctx.fillText(line, 800, 540 + i * 74));
  const after = 540 + name.length * 74;
  ctx.font = '400 30px "Source Sans 3", sans-serif';
  ctx.fillStyle = "#122033";
  ctx.fillText(`${result.title}  ·  ${formatDay(result.examDate)}`, 800, after + 30);
  ctx.font = '700 48px "Source Sans 3", sans-serif';
  ctx.fillStyle = "#0e2a4a";
  ctx.fillText(`Mark ${result.marks}/${result.maxMarks}    ${result.percentage}%`, 800, after + 120);
  const bytes = await jpegOf(canvas);
  downloadBlob(new Blob([bytes], { type: "image/jpeg" }), `uss-certificate-${filePart(result.studentName)}.jpg`);
}

function drawAnswers(result: AttemptResult): HTMLCanvasElement[] {
  const width = 1240;
  const height = 1754;
  const pages: HTMLCanvasElement[] = [];
  let canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not make the answer key.");
  let y = 0;

  function fresh() {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const next = canvas.getContext("2d");
    if (!next) throw new Error("Could not make the answer key.");
    ctx = next;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#0e2a4a";
    ctx.textAlign = "left";
    ctx.font = '700 36px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
    ctx.fillText("Correct answers", 72, 90);
    ctx.font = '400 24px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
    ctx.fillStyle = "#5c6d82";
    ctx.fillText(`${result.studentName}  ·  ${result.title}  ·  ${formatDay(result.examDate)}`, 72, 132);
    y = 180;
    pages.push(canvas);
  }

  function ensure(need: number) {
    if (y + need > height - 72) fresh();
  }

  fresh();
  for (const question of result.questions) {
    ctx.fillStyle = "#122033";
    ctx.font = '600 28px "Noto Sans Malayalam", "Source Sans 3", sans-serif';
    const prompt = wrap(ctx, `${question.number}. ${question.prompt || "Question"}`, 1080);
    ensure(prompt.length * 38 + 40);
    for (const line of prompt) {
      ctx.fillText(line, 72, y);
      y += 38;
    }
    ctx.font = '400 26px "Noto Sans Malayalam", "Source Sans 3", sans-serif';
    for (const option of question.options) {
      const lines = wrap(ctx, `${option.key}. ${option.text}`, 1040);
      ensure(lines.length * 34 + 8);
      for (const line of lines) {
        ctx.fillText(line, 96, y);
        y += 34;
      }
    }
    ctx.fillStyle = "#1c6b45";
    ctx.font = '700 26px "Source Sans 3", sans-serif';
    ensure(48);
    ctx.fillText(`Correct answer: ${question.correctOption ?? "—"}`, 96, y);
    y += 56;
  }
  return pages;
}

function pdfFromJpegs(pages: { data: Uint8Array; w: number; h: number }[]) {
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [];
  const encoder = new TextEncoder();
  function add(part: string | Uint8Array) {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    chunks.push(bytes);
    offset += bytes.length;
  }
  add("%PDF-1.4\n");
  const ids: number[] = [];
  const pageIds: number[] = [];
  let next = 3;
  for (let i = 0; i < pages.length; i += 1) {
    pageIds.push(next);
    next += 3;
  }
  function obj(id: number, body: string | Uint8Array, extra?: Uint8Array) {
    offsets[id] = offset;
    ids.push(id);
    add(`${id} 0 obj\n`);
    if (typeof body === "string") add(body);
    else add(body);
    if (extra) add(extra);
    add("\nendobj\n");
  }
  offsets[1] = offset;
  add("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = offset;
  add(`2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>\nendobj\n`);
  pages.forEach((page, index) => {
    const pageId = pageIds[index];
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const content = "q 595 0 0 842 0 0 cm /Im0 Do Q";
    obj(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\n`);
    offsets[imageId] = offset;
    add(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.w} /Height ${page.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.data.length} >>\nstream\n`);
    add(page.data);
    add("\nendstream\nendobj\n");
    obj(contentId, `<< /Length ${content.length} >>\nstream\n${content}\nendstream\n`);
  });
  const xref = offset;
  const size = Math.max(...Object.keys(offsets).map(Number)) + 1;
  let table = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id += 1) {
    table += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  add(table);
  add(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export async function downloadAnswerPdf(result: AttemptResult) {
  await readyFont();
  const pages = drawAnswers(result);
  const images = [];
  for (const page of pages) {
    images.push({ data: await jpegOf(page), w: page.width, h: page.height });
  }
  const pdf = pdfFromJpegs(images);
  downloadBlob(new Blob([pdf], { type: "application/pdf" }), `uss-answers-${filePart(result.studentName)}.pdf`);
}
