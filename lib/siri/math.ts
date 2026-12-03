// Arithmetic for Siri: "what is 12 times 7", "15% of 240", "(3 + 4) * 2", "2 to the power of 10",
// "square root of 81". A tiny parser, never eval(), so typed text can't run as code.

const WORDS: [RegExp, string][] = [
  [/\bsquare root of\b|\bsqrt( of)?\b/g, " √ "],
  [/\b(\d+(?:\.\d+)?) squared\b/g, "$1 ^ 2"],
  [/\b(\d+(?:\.\d+)?) cubed\b/g, "$1 ^ 3"],
  [/\bto the power of\b|\braised to\b|\bpower\b/g, " ^ "],
  [/\b(multiplied by|times|into)\b|\bx\b|×/g, " * "],
  [/\b(divided by|over)\b|÷/g, " / "],
  [/\b(plus|added to|and)\b/g, " + "],
  [/\b(minus|less|take away)\b/g, " - "],
  [/\bpercent of\b|% of\b/g, " %of "],
  [/\bpercent\b/g, " % "],
  [/\bmod(ulo)?\b/g, " mod "],
];

type Token = number | string;

function tokenize(expression: string): Token[] | null {
  const tokens: Token[] = [];
  const pattern = /\s*(\d+(?:\.\d+)?|%of|mod|[-+*/^()√%])/y;
  let index = 0;
  while (index < expression.length) {
    if (/\s/.test(expression[index])) { index++; continue; }
    pattern.lastIndex = index;
    const match = pattern.exec(expression);
    if (!match) return null;
    tokens.push(/^\d/.test(match[1]) ? Number(match[1]) : match[1]);
    index = pattern.lastIndex;
  }
  return tokens;
}

/** Recursive-descent parser: + − below × ÷ mod below ^ below unary −, √ and postfix %. */
function parse(tokens: Token[]): number | null {
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function primary(): number {
    const token = take();
    if (typeof token === "number") return token;
    if (token === "(") { const value = sum(); if (take() !== ")") throw new Error("missing )"); return value; }
    if (token === "-") return -power();
    if (token === "√") return Math.sqrt(power());
    throw new Error("unexpected token");
  }
  function postfix(): number {
    let value = primary();
    while (peek() === "%") { take(); value /= 100; }
    return value;
  }
  function power(): number {
    const base = postfix();
    if (peek() === "^") { take(); return base ** power(); }
    return base;
  }
  function product(): number {
    let value = power();
    for (;;) {
      const op = peek();
      if (op === "*") { take(); value *= power(); }
      else if (op === "/") { take(); value /= power(); }
      else if (op === "mod") { take(); value %= power(); }
      else if (op === "%of") { take(); value = (value / 100) * power(); }
      else return value;
    }
  }
  function sum(): number {
    let value = product();
    for (;;) {
      const op = peek();
      if (op === "+") { take(); value += product(); }
      else if (op === "-") { take(); value -= product(); }
      else return value;
    }
  }

  try {
    const value = sum();
    return position === tokens.length && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** The sum in the text and its answer, or null when the text isn't arithmetic. */
export function calculate(text: string): { expression: string; value: number } | null {
  let expression = text
    .replace(/^(what is|what are|whats|calculate|compute|solve|how much is|tell me|evaluate)\s+/, "")
    .replace(/\s*(equal|equals|=)\s*$/, "");
  for (const [pattern, replacement] of WORDS) expression = expression.replace(pattern, replacement);
  expression = expression.replace(/\s+/g, " ").trim();
  // It has to look like a sum: at least one number and one operator, and nothing else.
  if (!/\d/.test(expression) || !/[-+*/^√%]|mod/.test(expression)) return null;
  const tokens = tokenize(expression);
  if (!tokens || tokens.length < 2) return null;
  const value = parse(tokens);
  return value === null ? null : { expression, value };
}

/** 0.30000000000000004 → "0.3", 1234567 → "1,234,567" */
export const formatNumber = (value: number) =>
  Math.abs(value) >= 1e15 || (Math.abs(value) < 1e-6 && value !== 0)
    ? value.toExponential(4)
    : Number(value.toPrecision(12)).toLocaleString("en-US", { maximumFractionDigits: 8 });
