"use client";

import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";

type Operator = "+" | "−" | "×" | "÷";

type State = {
  display: string;
  previous: number | null;
  operator: Operator | null;
  /** True right after an operator or "=": the next digit starts a new number. */
  fresh: boolean;
};

const INITIAL: State = { display: "0", previous: null, operator: null, fresh: false };
const MAX_DIGITS = 9;

function calculate(a: number, b: number, operator: Operator) {
  switch (operator) {
    case "+": return a + b;
    case "−": return a - b;
    case "×": return a * b;
    case "÷": return b === 0 ? NaN : a / b;
  }
}

function format(value: number) {
  if (!Number.isFinite(value)) return "Error";
  const text = String(parseFloat(value.toPrecision(MAX_DIGITS)));
  return text.replace("-", "").replace(".", "").length > MAX_DIGITS ? value.toExponential(4) : text;
}

/** Thousands separators on the integer part, like macOS. */
function pretty(display: string) {
  if (display === "Error" || display.includes("e")) return display;
  const [whole, fraction] = display.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

export default function Calculator() {
  const { focused } = useWindow();
  const [state, setState] = useState<State>(INITIAL);
  const focusedRef = useRef(focused);
  useEffect(() => { focusedRef.current = focused; }, [focused]);

  const digit = (key: string) => setState((s) => {
    if (s.display === "Error" || s.fresh) return { ...s, display: key === "." ? "0." : key, fresh: false };
    if (key === "." && s.display.includes(".")) return s;
    if (s.display.replace(/[-.]/g, "").length >= MAX_DIGITS) return s;
    return { ...s, display: s.display === "0" && key !== "." ? key : s.display + key };
  });

  const operate = (operator: Operator) => setState((s) => {
    if (s.display === "Error") return s;
    const value = parseFloat(s.display);
    if (s.operator && s.previous !== null && !s.fresh) {
      const result = format(calculate(s.previous, value, s.operator));
      return { display: result, previous: result === "Error" ? null : parseFloat(result), operator, fresh: true };
    }
    return { ...s, previous: value, operator, fresh: true };
  });

  const equals = () => setState((s) => {
    if (!s.operator || s.previous === null) return s;
    return { display: format(calculate(s.previous, parseFloat(s.display), s.operator)), previous: null, operator: null, fresh: true };
  });

  // "C" clears the current entry, "AC" clears everything, like macOS.
  const clear = () => setState((s) => (s.display !== "0" && !s.fresh ? { ...s, display: "0" } : INITIAL));
  const negate = () => setState((s) => (s.display === "0" || s.display === "Error" ? s : { ...s, display: s.display.startsWith("-") ? s.display.slice(1) : `-${s.display}` }));
  const percent = () => setState((s) => (s.display === "Error" ? s : { ...s, display: format(parseFloat(s.display) / 100) }));
  const backspace = () => setState((s) => {
    if (s.fresh || s.display === "Error") return s;
    const next = s.display.slice(0, -1);
    return { ...s, display: next === "" || next === "-" ? "0" : next };
  });

  // Keyboard input while the window is focused.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!focusedRef.current || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const key = event.key;
      if (/^[0-9.]$/.test(key)) digit(key);
      else if (key === "+") operate("+");
      else if (key === "-") operate("−");
      else if (key === "*" || key === "x") operate("×");
      else if (key === "/") { event.preventDefault(); operate("÷"); }
      else if (key === "%") percent();
      else if (key === "Enter" || key === "=") { event.preventDefault(); equals(); }
      else if (key === "Escape") clear();
      else if (key === "Backspace") backspace();
      else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showsEntry = state.display !== "0" && !state.fresh;
  const text = pretty(state.display);
  const size = text.length > 9 ? "is-small" : text.length > 7 ? "is-medium" : "";

  const key = (label: React.ReactNode, onClick: () => void, kind: "number" | "function" | "operator" = "number", extra = "", aria?: string) => (
    <button type="button" className={`calc-key is-${kind}${extra}`} onClick={onClick} aria-label={aria}>{label}</button>
  );
  const op = (operator: Operator) =>
    key(operator, () => operate(operator), "operator", state.operator === operator && state.fresh ? " is-active" : "");

  return (
    <>
      <WindowTitlebar className="calculator-titlebar"><span /></WindowTitlebar>
      <div className="calc-body">
        <output className={`calc-display ${size}`} aria-live="polite">{text}</output>
        <div className="calc-keys">
          {showsEntry
            ? key(<Delete size={20} strokeWidth={1.8} />, backspace, "function", "", "Delete")
            : key("AC", clear, "function", "", "All clear")}
          {key("+/−", negate, "function", "", "Change sign")}
          {key("%", percent, "function")}
          {op("÷")}
          {key("7", () => digit("7"))}{key("8", () => digit("8"))}{key("9", () => digit("9"))}{op("×")}
          {key("4", () => digit("4"))}{key("5", () => digit("5"))}{key("6", () => digit("6"))}{op("−")}
          {key("1", () => digit("1"))}{key("2", () => digit("2"))}{key("3", () => digit("3"))}{op("+")}
          {key("0", () => digit("0"), "number", " is-wide")}
          {key(".", () => digit("."))}
          {key("=", equals, "operator")}
        </div>
      </div>
    </>
  );
}
