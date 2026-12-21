const SLASH = "(?:\\\\|/|\\||¥|＼|⧵)";

const SYMBOLS: [string, string][] = [
  ["times", "×"],
  ["cdot", "·"],
  ["div", "÷"],
  ["pm", "±"],
  ["mp", "∓"],
  ["leq", "≤"],
  ["geq", "≥"],
  ["neq", "≠"],
  ["approx", "≈"],
  ["infty", "∞"],
  ["ldots", "…"],
  ["cdots", "⋯"],
  ["alpha", "α"],
  ["beta", "β"],
  ["gamma", "γ"],
  ["theta", "θ"],
  ["pi", "π"],
  ["degree", "°"],
  ["circ", "°"],
  ["minus", "−"],
  ["quad", " "],
  ["qquad", "  "],
  ["le", "≤"],
  ["ge", "≥"],
  ["ne", "≠"],
  ["to", "→"],
];

/** Turn the LaTeX around a fraction into readable text. Fractions themselves stay for the renderer. */
export function normalizeLatex(text: string): string {
  let out = text.replace(/\$\$([\s\S]+?)\$\$/g, "$1").replace(/\$([^$\n]+)\$/g, "$1");
  const cmd = (name: string) => new RegExp(`${SLASH}(?:${name})(?![A-Za-z])`, "g");
  out = out.replace(cmd("(?:left|right|bigl|bigr|Bigl|Bigr|biggl|biggr|Biggl|Biggr)\\."), "");
  out = out.replace(cmd("left|right|bigl|bigr|Bigl|Bigr|biggl|biggr|Biggl|Biggr|big|Big|bigg|Bigg"), "");
  for (const [name, glyph] of SYMBOLS) out = out.replace(cmd(name), glyph);
  // LaTeX spacing only. A real "/" or "|" in a question, such as "ഗ്ലോബിലെ / ഭൂപടത്തിലെ", must stay.
  const back = "(?:\\\\|¥|＼|⧵)";
  out = out.replace(new RegExp(`${back}[,;:!]|${back} `, "g"), " ");
  out = out.replace(new RegExp(`${back}%`, "g"), "%");
  return out;
}
