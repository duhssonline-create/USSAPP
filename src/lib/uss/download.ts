import { formatDay, formatWhen } from "@/lib/uss/school";
import type { AttemptResult, WrittenPaper } from "@/lib/uss/types";

async function readyFont() {
  await document.fonts.load('700 72px "Noto Sans Malayalam"');
  await document.fonts.load('600 36px "Source Sans 3"');
  await document.fonts.load('700 28px "Noto Naskh Arabic"');
  await document.fonts.load('400 24px "Noto Naskh Arabic"');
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

  const cards = result.reveal
    ? [
        ["Total marks", `${trimMark(result.marks)} / ${trimMark(result.maxMarks)}`],
        ["Percentage", `${trimMark(result.percentage)}%`],
        ["Correct", `${result.correct} of ${result.total}`],
      ]
    : [
        ["Total marks", `${trimMark(result.marks)} / ${trimMark(result.maxMarks)}`],
        ["Percentage", `${trimMark(result.percentage)}%`],
        ["Answer key", "Not published"],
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

  if (!result.reveal) {
    ctx.fillStyle = "#5c6d82";
    ctx.font = '400 22px "Source Sans 3", "Noto Sans Malayalam", sans-serif';
    ctx.fillText(
      result.answersAt
        ? `Answer key opens ${formatWhen(result.answersAt)} IST`
        : "Answer key is not published yet",
      900,
      1160,
    );
  }

  const bytes = await jpegOf(canvas);
  downloadBlob(new Blob([bytes as BlobPart], { type: "image/jpeg" }), `uss-certificate-${filePart(result.studentName)}.jpg`);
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
    const prompt = wrap(ctx, plainMath(`${question.number}. ${question.prompt || "Question"}`), 1080);
    ensure(prompt.length * 38 + 40);
    for (const line of prompt) {
      ctx.fillText(line, 72, y);
      y += 38;
    }
    ctx.font = '400 26px "Noto Sans Malayalam", "Source Sans 3", sans-serif';
    for (const option of question.options) {
      const lines = wrap(ctx, plainMath(`${option.key}. ${option.text}`), 1040);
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
  if (!result.reveal || result.questions.length === 0) {
    throw new Error("The answer key is not published yet.");
  }
  await readyFont();
  const pages = drawAnswers(result);
  const images = [];
  for (const page of pages) {
    images.push({ data: await jpegOf(page), w: page.width, h: page.height });
  }
  const pdf = pdfFromJpegs(images);
  downloadBlob(new Blob([pdf], { type: "application/pdf" }), `uss-answers-${filePart(result.studentName)}.pdf`);
}

function superOf(text: string) {
  const mark: Record<string, string> = {
    "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
    "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", a: "ᵃ", b: "ᵇ", x: "ˣ", y: "ʸ",
  };
  return [...text].map((ch) => mark[ch] ?? ch).join("");
}

function prettyFraction(num: string, den: string) {
  const key = `${num.trim()}/${den.trim()}`;
  const known: Record<string, string> = {
    "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾",
    "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘",
    "1/6": "⅙", "5/6": "⅚", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞",
  };
  return known[key] ?? key;
}

function plainMath(text: string) {
  let out = text.replace(/\$/g, "");
  const frac = /[\\/|¥＼⧵](?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g;
  for (let pass = 0; pass < 6; pass += 1) {
    const next = out.replace(frac, (_all, num, den) => prettyFraction(String(num), String(den)));
    if (next === out) break;
    out = next;
  }
  out = out.replace(/\^\{([^{}]+)\}/g, (_all, inner) => superOf(String(inner)));
  out = out.replace(/\^([0-9])/g, (_all, digit) => superOf(String(digit)));
  return out;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not draw a picture."));
    img.src = src;
  });
}

export async function downloadWrittenPaper(paper: WrittenPaper | WrittenPaper[]) {
  await readyFont();
  const papers = Array.isArray(paper) ? paper : [paper];
  const pictures = new Map<string, HTMLImageElement>();
  for (const item of papers) {
    for (const question of item.questions) {
      if (!question.image || pictures.has(question.id)) continue;
      try {
        pictures.set(question.id, await loadImage(question.image));
      } catch {
        pictures.delete(question.id);
      }
    }
  }
  const pages = papers.flatMap((item) => drawWritten(item, pictures));
  const images = [];
  for (const page of pages) images.push({ data: await jpegOf(page), w: page.width, h: page.height });
  const pdf = pdfFromJpegs(images);
  const both = papers.length > 1;
  const medium = both ? "both" : papers[0].medium === "ml" ? "malayalam" : "english";
  const stem = papers[0].checkCopy
    ? `uss-check-${medium}-${papers[0].examDate}`
    : `uss-paper-${medium}-${papers[0].examDate}`;
  downloadBlob(new Blob([pdf], { type: "application/pdf" }), `${stem}.pdf`);
}

function drawWritten(paper: WrittenPaper, pictures: Map<string, HTMLImageElement>) {
  const width = 1240;
  const height = 1754;
  const left = 64;
  const right = width - 64;
  const inner = right - left;
  const bottom = height - 78;
  const ml = paper.medium === "ml";
  const face = '"Noto Sans Malayalam", "Source Sans 3", sans-serif';
  const rtlFace = '"Noto Naskh Arabic", "Noto Sans Malayalam", sans-serif';
  const colGap = 32;
  const colW = Math.floor((inner - colGap) / 2);
  const pages: HTMLCanvasElement[] = [];
  let canvas = document.createElement("canvas");
  let ctx: CanvasRenderingContext2D | null = canvas.getContext("2d");
  let y = 0;
  let pageNo = 0;

  function pen() {
    if (!ctx) throw new Error("Could not make the question paper.");
    return ctx;
  }

  function fresh(first: boolean) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext("2d");
    const g = pen();
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, width, height);
    g.strokeStyle = "#0e2a4a";
    g.lineWidth = 3;
    g.strokeRect(28, 28, width - 56, height - 56);
    pageNo += 1;
    pages.push(canvas);
    y = first ? drawCover() : drawRunning();
  }

  function drawCover() {
    const g = pen();
    g.textAlign = "center";
    g.fillStyle = "#0e2a4a";
    g.font = `700 40px ${face}`;
    let lineY = 86;
    for (const line of wrap(g, paper.schoolName, inner)) {
      g.fillText(line, width / 2, lineY);
      lineY += 46;
    }
    g.font = `600 26px ${face}`;
    g.fillText("USS SCHOLARSHIP  ·  CLASS 7", width / 2, lineY);
    lineY += 42;
    g.font = `700 32px ${face}`;
    for (const line of wrap(g, paper.title, inner)) {
      g.fillText(line, width / 2, lineY);
      lineY += 40;
    }
    g.font = `400 24px ${face}`;
    g.fillStyle = "#122033";
    g.fillText(`${formatDay(paper.examDate)}   ·   ${ml ? "മലയാളം മീഡിയം" : "English medium"}`, width / 2, lineY);
    lineY += 18;
    g.beginPath();
    g.moveTo(left, lineY);
    g.lineTo(right, lineY);
    g.stroke();
    lineY += 36;
    if (paper.checkCopy) {
      g.textAlign = "left";
      g.font = `400 22px ${face}`;
      g.fillStyle = "#122033";
      const note = ml
        ? "അധ്യാപക പരിശോധന. ഓരോ ചോദ്യത്തിനും താഴെ ശരിയായ ഉത്തരം കൊടുത്തിട്ടുണ്ട്."
        : "Teacher check copy. The correct answer is shown under each question.";
      for (const line of wrap(g, note, inner)) {
        g.fillText(line, left, lineY);
        lineY += 30;
      }
      return lineY + 8;
    }
    g.textAlign = "left";
    g.font = `600 24px ${face}`;
    g.fillText(ml ? `സമയം: ${paper.durationMinutes} മിനിറ്റ്` : `Time: ${paper.durationMinutes} minutes`, left, lineY);
    g.textAlign = "right";
    g.fillText(ml ? `ആകെ മാർക്ക്: ${trimMark(paper.maxMarks)}` : `Maximum marks: ${trimMark(paper.maxMarks)}`, right, lineY);
    lineY += 40;
    g.textAlign = "left";
    g.font = `400 24px ${face}`;
    g.fillText(ml ? "പേര്: ____________________________________________" : "Name: ____________________________________________", left, lineY);
    lineY += 36;
    g.fillText(ml ? "ക്ലാസ് & ഡിവിഷൻ: ________________" : "Class & division: ________________", left, lineY);
    lineY += 36;
    g.font = `400 22px ${face}`;
    const note = ml
      ? "എല്ലാ ചോദ്യങ്ങൾക്കും ഉത്തരമെഴുതുക. ഓരോ ചോദ്യത്തിനും ഒരു മാർക്ക്. ശരിയായ ഉത്തരത്തിന്റെ അക്ഷരം എഴുതുക."
      : "Answer every question. Each question carries one mark. Write the letter of the correct option.";
    for (const line of wrap(g, note, inner)) {
      g.fillText(line, left, lineY);
      lineY += 30;
    }
    return lineY + 8;
  }

  function drawRunning() {
    const g = pen();
    g.textAlign = "left";
    g.fillStyle = "#0e2a4a";
    g.font = `700 22px ${face}`;
    g.fillText(paper.schoolName, left, 68);
    g.textAlign = "right";
    g.font = `400 22px ${face}`;
    g.fillText(ml ? "മലയാളം മീഡിയം" : "English medium", right, 68);
    g.beginPath();
    g.moveTo(left, 84);
    g.lineTo(right, 84);
    g.stroke();
    return 112;
  }

  function footer() {
    const g = pen();
    g.textAlign = "center";
    g.fillStyle = "#5c6d82";
    g.font = `400 20px ${face}`;
    g.fillText(String(pageNo), width / 2, height - 48);
  }

  function newPage() {
    footer();
    fresh(false);
  }

  function promptLines(question: WrittenPaper["questions"][number]) {
    const g = pen();
    if (!question.rtl) {
      g.direction = "ltr";
      g.font = `600 26px ${face}`;
      return { rtl: false, mark: "", markW: 0, lines: wrap(g, plainMath(`${question.number}.  ${question.prompt || "Question"}`), inner) };
    }
    g.direction = "ltr";
    g.font = `600 26px ${rtlFace}`;
    const mark = `${question.number}.`;
    const markW = g.measureText(mark).width + 16;
    g.direction = "rtl";
    g.font = `600 26px ${rtlFace}`;
    const lines = wrap(g, plainMath(question.prompt || "Question"), inner - markW);
    g.direction = "ltr";
    return { rtl: true, mark, markW, lines };
  }

  function optionPlan(question: WrittenPaper["questions"][number]) {
    const g = pen();
    if (!question.rtl) {
      g.direction = "ltr";
      g.font = `400 24px ${face}`;
      const rows: { kind: "pair" | "stack" | "rtl-pair" | "rtl"; lines: string[][]; cells: { mark: string; markW: number; line: string }[] }[] = [];
      for (let i = 0; i < question.options.length; i += 2) {
        const first = wrap(g, plainMath(`${question.options[i].key})  ${question.options[i].text}`), colW);
        const second = question.options[i + 1]
          ? wrap(g, plainMath(`${question.options[i + 1].key})  ${question.options[i + 1].text}`), colW)
          : null;
        if (first.length === 1 && (!second || second.length === 1)) rows.push({ kind: "pair", lines: second ? [first, second] : [first], cells: [] });
        else {
          rows.push({ kind: "stack", lines: [wrap(g, plainMath(`${question.options[i].key})  ${question.options[i].text}`), inner)], cells: [] });
          if (question.options[i + 1]) {
            rows.push({ kind: "stack", lines: [wrap(g, plainMath(`${question.options[i + 1].key})  ${question.options[i + 1].text}`), inner)], cells: [] });
          }
        }
      }
      return rows;
    }
    g.font = `400 24px ${rtlFace}`;
    const rows: { kind: "pair" | "stack" | "rtl-pair" | "rtl"; lines: string[][]; cells: { mark: string; markW: number; line: string }[] }[] = [];
    const cellOf = (option: { key: string; text: string }, width: number) => {
      g.direction = "ltr";
      const mark = `(${option.key}`;
      const markW = g.measureText(mark).width + 14;
      g.direction = "rtl";
      return { mark, markW, lines: wrap(g, plainMath(option.text), width - markW) };
    };
    for (let i = 0; i < question.options.length; i += 2) {
      const first = cellOf(question.options[i], colW);
      const second = question.options[i + 1] ? cellOf(question.options[i + 1], colW) : null;
      if (first.lines.length === 1 && (!second || second.lines.length === 1)) {
        rows.push({
          kind: "rtl-pair",
          lines: [],
          cells: second
            ? [
                { mark: first.mark, markW: first.markW, line: first.lines[0] },
                { mark: second.mark, markW: second.markW, line: second.lines[0] },
              ]
            : [{ mark: first.mark, markW: first.markW, line: first.lines[0] }],
        });
      } else {
        const wide = (option: { key: string; text: string }) => cellOf(option, inner);
        const a = wide(question.options[i]);
        rows.push({ kind: "rtl", lines: [a.lines], cells: [{ mark: a.mark, markW: a.markW, line: "" }] });
        if (question.options[i + 1]) {
          const b = wide(question.options[i + 1]);
          rows.push({ kind: "rtl", lines: [b.lines], cells: [{ mark: b.mark, markW: b.markW, line: "" }] });
        }
      }
    }
    g.direction = "ltr";
    return rows;
  }

  function optionHeight(rows: { kind: string; lines: string[][] }[]) {
    return rows.reduce((sum, row) => {
      if (row.kind === "pair" || row.kind === "rtl-pair") return sum + 32;
      return sum + row.lines[0].length * 32;
    }, 0);
  }

  function pictureSize(id: string) {
    const picture = pictures.get(id);
    if (!picture) return null;
    const scale = Math.min(1, Math.min(inner, 640) / picture.width, 240 / picture.height);
    return { picture, w: Math.round(picture.width * scale), h: Math.round(picture.height * scale) };
  }

  fresh(true);
  let subject = "";
  for (const question of paper.questions) {
    const showSubject = question.subject !== subject;
    const prompts = promptLines(question);
    const options = optionPlan(question);
    const picture = pictureSize(question.id);
    const block =
      (showSubject ? 30 : 0) +
      prompts.lines.length * 34 +
      (picture ? picture.h + 12 : 0) +
      optionHeight(options) +
      (question.correctOption ? 32 : 0) +
      16;
    if (y + block > bottom && y > 180) newPage();
    if (showSubject) {
      if (y + 30 > bottom) newPage();
      subject = question.subject;
      const head = pen();
      const rtlHead = question.rtl;
      head.direction = rtlHead ? "rtl" : "ltr";
      head.textAlign = rtlHead ? "right" : "left";
      head.fillStyle = "#0e2a4a";
      head.font = `700 22px ${rtlHead ? rtlFace : face}`;
      const heading = !rtlHead && /^[\u0000-\u007f\s&.,'-]+$/.test(question.subject) ? question.subject.toUpperCase() : question.subject;
      head.fillText(heading, rtlHead ? right : left, y + 22);
      head.direction = "ltr";
      y += 30;
    }
    const rtl = question.rtl;
    prompts.lines.forEach((line, index) => {
      if (y + 34 > bottom) newPage();
      const g = pen();
      g.fillStyle = "#122033";
      g.font = `600 26px ${rtl ? rtlFace : face}`;
      if (rtl) {
        if (index === 0) {
          g.direction = "ltr";
          g.textAlign = "right";
          g.fillText(prompts.mark, right, y + 26);
        }
        g.direction = "rtl";
        g.textAlign = "right";
        g.fillText(line, right - prompts.markW, y + 26);
        g.direction = "ltr";
      } else {
        g.direction = "ltr";
        g.textAlign = "left";
        g.fillText(line, left, y + 26);
      }
      y += 34;
    });
    if (picture) {
      if (y + picture.h + 12 > bottom) newPage();
      pen().drawImage(picture.picture, rtl ? right - picture.w : left, y, picture.w, picture.h);
      y += picture.h + 12;
    }
    for (const row of options) {
      if (row.kind === "pair") {
        if (y + 32 > bottom) newPage();
        const g = pen();
        g.direction = "ltr";
        g.font = `400 24px ${face}`;
        g.fillStyle = "#122033";
        g.textAlign = "left";
        g.fillText(row.lines[0][0], left, y + 24);
        if (row.lines[1]) g.fillText(row.lines[1][0], left + colW + colGap, y + 24);
        y += 32;
      } else if (row.kind === "rtl-pair") {
        if (y + 32 > bottom) newPage();
        const g = pen();
        g.font = `400 24px ${rtlFace}`;
        g.fillStyle = "#122033";
        const edges = [right, left + colW];
        row.cells.forEach((cell, index) => {
          const edge = edges[index];
          g.direction = "ltr";
          g.textAlign = "right";
          g.fillText(cell.mark, edge, y + 24);
          g.direction = "rtl";
          g.textAlign = "right";
          g.fillText(cell.line, edge - cell.markW, y + 24);
        });
        g.direction = "ltr";
        y += 32;
      } else if (row.kind === "rtl") {
        const cell = row.cells[0];
        row.lines[0].forEach((line, index) => {
          if (y + 32 > bottom) newPage();
          const g = pen();
          g.font = `400 24px ${rtlFace}`;
          g.fillStyle = "#122033";
          if (index === 0) {
            g.direction = "ltr";
            g.textAlign = "right";
            g.fillText(cell.mark, right, y + 24);
          }
          g.direction = "rtl";
          g.textAlign = "right";
          g.fillText(line, right - cell.markW, y + 24);
          g.direction = "ltr";
          y += 32;
        });
      } else {
        for (const line of row.lines[0]) {
          if (y + 32 > bottom) newPage();
          const g = pen();
          g.direction = "ltr";
          g.font = `400 24px ${face}`;
          g.fillStyle = "#122033";
          g.textAlign = "left";
          g.fillText(line, left, y + 24);
          y += 32;
        }
      }
    }
    if (question.correctOption) {
      if (y + 32 > bottom) newPage();
      const g = pen();
      g.direction = "ltr";
      g.textAlign = "left";
      g.fillStyle = "#1c6b45";
      g.font = `700 22px ${face}`;
      g.fillText(ml ? `ഉത്തരം: ${question.correctOption}` : `Answer: ${question.correctOption}`, left, y + 24);
      y += 32;
    }
    y += 12;
  }
  footer();
  return pages;
}
