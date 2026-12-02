import type { ReactNode } from "react";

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
    const frac = text.startsWith("\\dfrac{", i) ? 6 : text.startsWith("\\frac{", i) ? 5 : 0;
    if (frac) {
      const num = readBrace(text, i + frac);
      const den = num && text[num.end] === "{" ? readBrace(text, num.end) : null;
      if (num && den) {
        flush();
        out.push(
          <span key={`${key}-f${i}`} className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.82em] leading-none">
            <span className="border-b border-current px-0.5 pb-px">{pieces(num.inner, `${key}-n${i}`)}</span>
            <span className="px-0.5 pt-px">{pieces(den.inner, `${key}-d${i}`)}</span>
          </span>,
        );
        i = den.end;
        continue;
      }
    }
    if (text[i] === "^") {
      const grouped = text[i + 1] === "{" ? readBrace(text, i + 1) : null;
      const plain = !grouped && text[i + 1] && /\d|[a-z]/i.test(text[i + 1]) ? text[i + 1] : "";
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
  return <>{pieces(text, "m")}</>;
}
