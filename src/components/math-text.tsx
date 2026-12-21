import type { ReactNode } from "react";
import { normalizeLatex } from "@/lib/uss/math";

function readBrace(text: string, open: number): { inner: string; end: number } | null {
  if (text[open] !== "{") return null;
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) return { inner: text.slice(open + 1, i), end: i + 1 };
    }
  }
  return null;
}

function slashLike(ch: string) {
  return ch === "\\" || ch === "/" || ch === "|" || ch === "¥" || ch === "＼" || ch === "⧵";
}

function pieces(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let buf = "";
  let i = 0;
  const flush = () => {
    if (!buf) return;
    out.push(buf);
    buf = "";
  };
  while (i < text.length) {
    let j = i;
    while (slashLike(text[j] ?? "")) j += 1;
    const head = text.slice(j);
    const frac = /^(?:dfrac|tfrac|frac)\s*\{/.exec(head);
    if (frac && j > i) {
      const braceAt = j + frac[0].length - 1;
      const num = readBrace(text, braceAt);
      const den = num && text[num.end] === "{" ? readBrace(text, num.end) : null;
      if (num && den) {
        flush();
        out.push(
          <span key={`${key}-f${i}`} className="mx-0.5 inline-block align-middle text-center leading-none">
            <span className="block border-b border-current px-1 pb-0.5">{pieces(num.inner, `${key}-n${i}`)}</span>
            <span className="block px-1 pt-0.5">{pieces(den.inner, `${key}-d${i}`)}</span>
          </span>,
        );
        i = den.end;
        continue;
      }
    }
    const sqrt = /^sqrt\s*\{/.exec(head);
    if (sqrt && j > i) {
      const body = readBrace(text, j + sqrt[0].length - 1);
      if (body) {
        flush();
        out.push(
          <span key={`${key}-r${i}`} className="mx-0.5 inline-flex items-center align-middle">
            <span className="mr-px text-[1.05em] leading-none">√</span>
            <span className="border-t border-current px-0.5">{pieces(body.inner, `${key}-q${i}`)}</span>
          </span>,
        );
        i = body.end;
        continue;
      }
    }
    if (text[i] === "^") {
      const grouped = text[i + 1] === "{" ? readBrace(text, i + 1) : null;
      const plain = !grouped && text[i + 1] && /[\d]/.test(text[i + 1]) ? text[i + 1] : "";
      if (grouped || plain) {
        flush();
        const inner = grouped ? grouped.inner : plain;
        out.push(
          <sup key={`${key}-p${i}`} className="text-[0.75em]">
            {pieces(inner, `${key}-s${i}`)}
          </sup>,
        );
        i = grouped ? grouped.end : i + 2;
        continue;
      }
    }
    buf += text[i];
    i += 1;
  }
  flush();
  return out;
}

export function MathText({ text }: { text: string }) {
  const source = typeof text === "string" ? text : "";
  try {
    return <>{pieces(normalizeLatex(source), "m")}</>;
  } catch {
    return <>{source}</>;
  }
}
