import { formatDay } from "@/lib/uss/school";
import type { AttemptResult, WrittenPaper } from "@/lib/uss/types";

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
  canvas.width = 1800;
  canvas.height = 1270;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not make the certificate.");
  const navy = "#0e2a4a";
  const gold = "#b8952c";
  const ink = "#1c2b42";

  ctx.fillStyle = "#fbf6ec";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = navy;
  ctx.lineWidth = 22;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.strokeRect(52, 52, canvas.width - 104, canvas.height - 104);
  ctx.strokeStyle = navy;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(68, 68, canvas.width - 136, canvas.height - 136);
  cornerMarks(ctx, gold);

  ctx.textAlign = "center";
  ctx.fillStyle = gold;
  ctx.font = '700 22px "Source Sans 3", sans-serif';
  ctx.fillText("D.U.H.S.S. THOOTHA", 900, 150);
  ctx.fillStyle = navy;
  ctx.font = '600 20px "Source Sans 3", sans-serif';
  ctx.fillText("CLASS  7", 900, 188);

  ctx.font = '700 78px "Source Sans 3", sans-serif';
  ctx.fillText("Certificate", 900, 290);
  rule(ctx, 900, 330, 280, gold);

  ctx.fillStyle = "#5c6d82";
  ctx.font = '400 28px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
  ctx.fillText("This is to certify that", 900, 400);

  ctx.fillStyle = navy;
  ctx.font = '700 68px "Noto Sans Malayalam", "Source Sans 3", sans-serif';
  const name = wrap(ctx, result.studentName, 1280).slice(0, 2);
  name.forEach((line, i) => ctx.fillText(line, 900, 490 + i * 78));
  const nameBottom = 500 + (name.length - 1) * 78;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(520, nameBottom + 16);
  ctx.lineTo(1280, nameBottom + 16);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = '400 30px "Source Sans 3", sans-serif';
  ctx.fillText("has completed the USS Daily Practice Test", 900, nameBottom + 80);
  ctx.fillStyle = navy;
  ctx.font = '600 32px "Source Sans 3", sans-serif';
  ctx.fillText(`${result.title}`, 900, nameBottom + 132);
  ctx.fillStyle = "#5c6d82";
  ctx.font = '400 26px "Source Sans 3", sans-serif';
  ctx.fillText(formatDay(result.examDate), 900, nameBottom + 176);

  const cards = [
    ["Marks", `${trimMark(result.marks)} / ${trimMark(result.maxMarks)}`],
    ["Percentage", `${trimMark(result.percentage)}%`],
    ["Correct", `${result.correct} of ${result.total}`],
  ];
  cards.forEach((card, i) => {
    const x = 390 + i * 360;
    const y = 980;
    ctx.fillStyle = "#f3ead6";
    ctx.fillRect(x, y, 300, 130);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 300, 130);
    ctx.fillStyle = "#5c6d82";
    ctx.font = '600 20px "Source Sans 3", sans-serif';
    ctx.fillText(card[0], x + 150, y + 46);
    ctx.fillStyle = navy;
    ctx.font = '700 36px "Source Sans 3", sans-serif';
    ctx.fillText(card[1], x + 150, y + 96);
  });

  const bytes = await jpegOf(canvas);
  downloadBlob(new Blob([bytes], { type: "image/jpeg" }), `uss-certificate-${filePart(result.studentName)}.jpg`);
}

function trimMark(value: number) {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

function rule(ctx: CanvasRenderingContext2D, x: number, y: number, half: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x - 16, y);
  ctx.moveTo(x + 16, y);
  ctx.lineTo(x + half, y);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 8);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x, y + 8);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fill();
}

function cornerMarks(ctx: CanvasRenderingContext2D, color: string) {
  const spots: [number, number, number, number][] = [
    [96, 96, 1, 1],
    [1704, 96, -1, 1],
    [96, 1174, 1, -1],
    [1704, 1174, -1, -1],
  ];
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  for (const [x, y, dx, dy] of spots) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * 36);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * 36, y);
    ctx.stroke();
  }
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

function plainMath(text: string) {
  return text
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\^\{([^{}]+)\}/g, "^$1")
    .replace(/\$/g, "");
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not draw a picture."));
    img.src = src;
  });
}

export async function downloadWrittenPaper(paper: WrittenPaper) {
  await readyFont();
  const pictures = new Map<string, HTMLImageElement>();
  for (const question of paper.questions) {
    if (!question.image) continue;
    try {
      pictures.set(question.id, await loadImage(question.image));
    } catch {
      pictures.delete(question.id);
    }
  }
  const pages = drawWritten(paper, pictures);
  const images = [];
  for (const page of pages) images.push({ data: await jpegOf(page), w: page.width, h: page.height });
  const pdf = pdfFromJpegs(images);
  const medium = paper.medium === "ml" ? "malayalam" : "english";
  downloadBlob(new Blob([pdf], { type: "application/pdf" }), `uss-paper-${medium}-${paper.examDate}.pdf`);
}

function drawWritten(paper: WrittenPaper, pictures: Map<string, HTMLImageElement>) {
  const width = 1240;
  const height = 1754;
  const left = 72;
  const right = width - 72;
  const inner = right - left;
  const ml = paper.medium === "ml";
  const face = '"Noto Sans Malayalam", "Source Sans 3", sans-serif';
  const pages: HTMLCanvasElement[] = [];
  let canvas = document.createElement("canvas");
  let ctx = canvas.getContext("2d");
  let y = 0;
  let pageNo = 0;

  function fresh(first: boolean) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const next = canvas.getContext("2d");
    if (!next) throw new Error("Could not make the question paper.");
    ctx = next;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#0e2a4a";
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, width - 72, height - 72);
    pageNo += 1;
    pages.push(canvas);
    y = first ? drawCover() : drawRunning();
  }

  function drawCover() {
    if (!ctx) return 160;
    ctx.textAlign = "center";
    ctx.fillStyle = "#0e2a4a";
    ctx.font = `700 40px ${face}`;
    ctx.fillText(paper.schoolName, width / 2, 100);
    ctx.font = `600 26px ${face}`;
    ctx.fillText("USS SCHOLARSHIP  ·  CLASS 7", width / 2, 146);
    ctx.font = `700 32px ${face}`;
    ctx.fillText(paper.title, width / 2, 196);
    ctx.font = `400 24px ${face}`;
    ctx.fillStyle = "#122033";
    ctx.fillText(formatDay(paper.examDate), width / 2, 236);
    ctx.fillText(ml ? "മലയാളം മീഡിയം" : "English medium", width / 2, 272);
    ctx.beginPath();
    ctx.moveTo(left, 296);
    ctx.lineTo(right, 296);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.font = `600 24px ${face}`;
    const time = ml ? `സമയം: ${paper.durationMinutes} മിനിറ്റ്` : `Time: ${paper.durationMinutes} minutes`;
    const marks = ml ? `ആകെ മാർക്ക്: ${trimMark(paper.maxMarks)}` : `Maximum marks: ${trimMark(paper.maxMarks)}`;
    ctx.fillText(time, left, 340);
    ctx.textAlign = "right";
    ctx.fillText(marks, right, 340);
    ctx.textAlign = "left";
    ctx.font = `400 24px ${face}`;
    ctx.fillText(ml ? "പേര്: ______________________________" : "Name: ______________________________", left, 392);
    ctx.fillText(ml ? "ക്ലാസ് & ഡിവിഷൻ: __________" : "Class & division: __________", left + 620, 392);
    const note = ml
      ? "എല്ലാ ചോദ്യങ്ങൾക്കും ഉത്തരമെഴുതുക. ഓരോ ചോദ്യത്തിനും ഒരു മാർക്ക്. ശരിയായ ഉത്തരത്തിന്റെ അക്ഷരം എഴുതുക."
      : "Answer every question. Each question carries one mark. Write the letter of the correct option.";
    ctx.font = `400 22px ${face}`;
    const lines = wrap(ctx, note, inner);
    let noteY = 440;
    for (const line of lines) {
      ctx.fillText(line, left, noteY);
      noteY += 32;
    }
    return noteY + 16;
  }

  function drawRunning() {
    if (!ctx) return 120;
    ctx.textAlign = "left";
    ctx.fillStyle = "#0e2a4a";
    ctx.font = `700 22px ${face}`;
    ctx.fillText(paper.schoolName, left, 78);
    ctx.textAlign = "right";
    ctx.font = `400 22px ${face}`;
    ctx.fillText(paper.title, right, 78);
    ctx.beginPath();
    ctx.moveTo(left, 96);
    ctx.lineTo(right, 96);
    ctx.stroke();
    return 130;
  }

  function footer() {
    if (!ctx) return;
    ctx.textAlign = "center";
    ctx.fillStyle = "#5c6d82";
    ctx.font = `400 20px ${face}`;
    ctx.fillText(String(pageNo), width / 2, height - 58);
  }

  function ensure(need: number) {
    if (y + need > height - 88) {
      footer();
      fresh(false);
    }
  }

  fresh(true);
  let subject = "";
  for (const question of paper.questions) {
    if (question.subject !== subject) {
      subject = question.subject;
      ensure(56);
      ctx.fillStyle = "#e8eef6";
      ctx.fillRect(left, y, inner, 40);
      ctx.fillStyle = "#0e2a4a";
      ctx.textAlign = "left";
      ctx.font = `700 22px ${face}`;
      ctx.fillText(subject.toUpperCase(), left + 12, y + 27);
      y += 56;
    }
    const rtl = question.rtl;
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillStyle = "#122033";
    ctx.font = `600 26px ${face}`;
    const prompt = wrap(ctx, plainMath(`${question.number}.  ${question.prompt || "Question"}`), inner - 8);
    ensure(prompt.length * 36 + 24);
    const textX = rtl ? right : left;
    for (const line of prompt) {
      ctx.fillText(line, textX, y);
      y += 36;
    }
    const picture = pictures.get(question.id);
    if (picture) {
      const maxW = 520;
      const scale = Math.min(1, maxW / picture.width, 280 / picture.height);
      const w = Math.round(picture.width * scale);
      const h = Math.round(picture.height * scale);
      ensure(h + 16);
      ctx.drawImage(picture, rtl ? right - w : left + 36, y, w, h);
      y += h + 16;
    }
    ctx.font = `400 24px ${face}`;
    const optionLines = question.options.map((option) => wrap(ctx, plainMath(`${option.key})  ${option.text}`), rtl ? inner - 8 : inner / 2 - 16));
    const short = !rtl && optionLines.every((lines) => lines.length === 1);
    if (short) {
      for (let i = 0; i < question.options.length; i += 2) {
        ensure(36);
        ctx.textAlign = "left";
        ctx.fillText(optionLines[i][0], left + 28, y);
        if (optionLines[i + 1]) ctx.fillText(optionLines[i + 1][0], left + inner / 2 + 8, y);
        y += 36;
      }
    } else {
      for (const lines of optionLines) {
        ensure(lines.length * 34 + 6);
        for (const line of lines) {
          ctx.textAlign = rtl ? "right" : "left";
          ctx.fillText(line, rtl ? right : left + 28, y);
          y += 34;
        }
      }
    }
    y += 18;
  }
  footer();
  return pages;
}
