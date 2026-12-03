"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { terminalFilesystem, type TerminalFile } from "@/constants/terminal";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";

const WELCOME_MESSAGE = `Last login: ${new Date().toLocaleString()} on ttys000
`;

const EMOJIS = ["\\(o_o)/", "(˚Δ˚)b", "(^-^*)", "(‵′)", "\\(°ˊДˋ°)/", "(‵′)"];
const CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const getEmoji = () => EMOJIS[Math.floor(Math.random() * EMOJIS.length)];

export default function TerminalWindow() {
  const { focused, maximized } = useWindow();
  const terminalRef = useRef<HTMLDivElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dropsRef = useRef<number[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  const [output, setOutput] = useState<string[]>([WELCOME_MESSAGE]);
  const [currentInput, setCurrentInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [cwd, setCwd] = useState<string[]>([]);
  const [showRain, setShowRain] = useState(false);
  const [rainEmoji, setRainEmoji] = useState("");
  const [inputId, setInputId] = useState(0);

  // Terminal filesystem state
  const [curChildren, setCurChildren] = useState<TerminalFile[]>(terminalFilesystem);
  const [curDirPath, setCurDirPath] = useState<string[]>([]);

  useEffect(() => {
    if (!focused) return;
    // Wait a frame: the window may still be hidden while it animates back from the Dock.
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focused, maximized, inputId]);

  // Auto-scroll to bottom when output changes
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // Matrix rain animation
  useEffect(() => {
    if (!showRain) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const container = canvas.parentElement;
    if (!container) return;

    const FONT_SIZE = 14;
    canvas.height = container.offsetHeight;
    canvas.width = container.offsetWidth;

    const columns = Math.floor(canvas.width / FONT_SIZE);
    dropsRef.current = Array(columns).fill(1);
    setRainEmoji(getEmoji());

    const rain = () => {
      if (!canvas || !showRain) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "rgba(0, 0, 0, 0.05)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#2e9244";
      ctx.font = `${FONT_SIZE}px monospace`;

      dropsRef.current.forEach((y, x) => {
        const text = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
        ctx.fillText(text, x * FONT_SIZE, y * FONT_SIZE);
      });

      dropsRef.current = dropsRef.current.map((y) => {
        if (y * FONT_SIZE > canvas.height && Math.random() > 0.975) return 1;
        return y + 1;
      });

      animationFrameRef.current = requestAnimationFrame(rain);
    };

    rain();

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [showRain]);

  // Terminal command functions
  const getCurDirName = () => {
    if (curDirPath.length === 0) return "~";
    return curDirPath[curDirPath.length - 1];
  };

  const getCurChildren = () => {
    let children = terminalFilesystem;
    for (const name of curDirPath) {
      const target = children.find((item) => item.title === name && item.type === "folder");
      if (!target || !target.children) return [];
      children = target.children;
    }
    return children;
  };

  const addOutput = (lines: string | string[]) => {
    const newLines = Array.isArray(lines) ? lines : [lines];
    setOutput((prev) => [...prev, ...newLines, ""]);
  };

  const executeCommand = (cmd: string) => {
    const trimmed = cmd.trim();
    if (!trimmed) {
      setInputId((prev) => prev + 1);
      return;
    }

    setHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);

    const [commandName, ...args] = trimmed.split(/\s+/);
    const arg = args[0];

    // Special case: rm -rf /
    if (trimmed.startsWith("rm -rf")) {
      setShowRain(true);
      addOutput([`${PROMPT}${trimmed}`, ""]);
      setCurrentInput("");
      setInputId((prev) => prev + 1);
      return;
    }

    switch (commandName) {
      case "help": {
        const helpText = `Available commands:
  help          Show this help message
  ls            List directory contents
  cd <dir>      Change directory
  cat <file>    Display file contents
  pwd           Print working directory
  clear         Clear terminal
  whoami        Display current user
  neofetch      System information
  rm -rf /      🤐 (easter egg)

Navigation:
  cd ..         Go up one directory
  cd ~          Return to home directory
  cd            Return to home directory`;
        addOutput([`${PROMPT}${trimmed}`, helpText]);
        break;
      }
      case "clear": {
        setOutput([WELCOME_MESSAGE]);
        break;
      }
      case "ls": {
        const children = getCurChildren();
        if (children.length === 0) {
          addOutput([`${PROMPT}${trimmed}`, "(empty)"]);
        } else {
          const items = children.map((item) => {
            const icon = item.type === "folder" ? "📁" : "📄";
            return `${icon}  ${item.title}`;
          });
          addOutput([`${PROMPT}${trimmed}`, ...items]);
        }
        break;
      }
      case "cd": {
        if (!arg || arg === "~" || arg === "/") {
          setCurChildren(terminalFilesystem);
          setCurDirPath([]);
          addOutput([`${PROMPT}${trimmed}`, ""]);
        } else if (arg === "..") {
          if (curDirPath.length > 0) {
            const newPath = [...curDirPath];
            newPath.pop();
            setCurDirPath(newPath);
            setCurChildren(getCurChildren());
          }
          addOutput([`${PROMPT}${trimmed}`, ""]);
        } else if (arg === ".") {
          addOutput([`${PROMPT}${trimmed}`, ""]);
        } else {
          const children = getCurChildren();
          const target = children.find((item) => item.title === arg && item.type === "folder");
          if (target && target.children) {
            setCurDirPath((prev) => [...prev, arg]);
            setCurChildren(target.children);
            addOutput([`${PROMPT}${trimmed}`, ""]);
          } else {
            addOutput([`${PROMPT}${trimmed}`, `cd: no such file or directory: ${arg}`]);
          }
        }
        break;
      }
      case "cat": {
        if (!arg) {
          addOutput([`${PROMPT}${trimmed}`, "cat: missing operand"]);
        } else {
          const children = getCurChildren();
          const file = children.find((item) => item.title === arg && item.type === "file");
          if (file) {
            addOutput([`${PROMPT}${trimmed}`, file.content || "(empty)"]);
          } else {
            addOutput([`${PROMPT}${trimmed}`, `cat: ${arg}: No such file or directory`]);
          }
        }
        break;
      }
      case "pwd": {
        const path = curDirPath.length === 0 ? "/home/adwaith" : `/home/adwaith/${curDirPath.join("/")}`;
        addOutput([`${PROMPT}${trimmed}`, path]);
        break;
      }
      case "whoami": {
        addOutput([`${PROMPT}${trimmed}`, "adwaith"]);
        break;
      }
      case "neofetch": {
        const uptime = getUptime();
        const neofetchOutput = `            .:-+o+/:\`            adwaith@macbook
         \`:+shdmNNNmy/\`         -----------------
       -/ymNMMMMMMMMMmy/-       OS: macOS Portfolio 1.0
     \`+ymNMMMMMMMMMMMMMmy+\`     Host: MacBook Pro (Simulated)
   \`/ymNMMMMMMMMMMMMMMMmy/\`   Kernel: Next.js 14 + React 18
  \`+ymNMMMMMMMMMMMMMMMMmy+\`  Uptime: ${uptime}
.symNMMMMMMMMMMMMMMMMMmys.   Shell: zsh (simulated)
/ymNMMMMMMMMMMMMMMMMMMMy/    Terminal: portfolio-terminal
+ymNMMMMMMMMMMMMMMMMMMMm+    CPU: Apple M2 (simulated)
/ymNMMMMMMMMMMMMMMMMMMMy/    Memory: 16GB (simulated)
.symNMMMMMMMMMMMMMMMMMmys.   GPU: Apple M2 (simulated)
  \`+ymNMMMMMMMMMMMMMMmy+\`   Resolution: 1920x1080
   \`/ymNMMMMMMMMMMMMMmy/\`    DE: Portfolio Desktop
     \`+ymNMMMMMMMMMmy+\`       WM: Custom React WM
       \`-/ymNMMMmy/-          Theme: macOS Tahoe
          \`/ymmy/\`            Icons: SF Symbols
            \`:/:\`             Font: SF Pro / Roboto Mono`;
        addOutput([`${PROMPT}${trimmed}`, neofetchOutput]);
        break;
      }
      case "date": {
        addOutput([`${PROMPT}${trimmed}`, new Date().toString()]);
        break;
      }
      case "echo": {
        addOutput([`${PROMPT}${trimmed}`, args.join(" ")]);
        break;
      }
      case "history": {
        const hist = history.map((h, i) => `  ${i + 1}  ${h}`).join("\n");
        addOutput([`${PROMPT}${trimmed}`, hist || "(empty)"]);
        break;
      }
      default: {
        addOutput([`${PROMPT}${trimmed}`, `zsh: command not found: ${commandName}`]);
      }
    }

    setCurrentInput("");
    setInputId((prev) => prev + 1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      executeCommand(currentInput);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (history.length > 0 && historyIndex < history.length - 1) {
        const newIndex = historyIndex + 1;
        setHistoryIndex(newIndex);
        setCurrentInput(history[history.length - 1 - newIndex]);
      }
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setCurrentInput(history[history.length - 1 - newIndex]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setCurrentInput("");
      }
    } else if (event.key === "Tab") {
      event.preventDefault();
      const input = currentInput.trim();
      if (input === "") return;

      const parts = input.split(" ");
      const cmd = parts[0];
      const arg = parts[1];

      let completed = input;

      if (!arg) {
        // Complete command
        const commands = ["help", "ls", "cd", "cat", "clear", "pwd", "whoami", "neofetch", "date", "echo", "history"];
        const match = commands.find((c) => c.startsWith(cmd));
        if (match) completed = match + " ";
      } else if (cmd === "cd" || cmd === "cat") {
        // Complete file/folder name
        const children = getCurChildren();
        const type = cmd === "cd" ? "folder" : "file";
        const match = children.find((item) => item.type === type && item.title.startsWith(arg));
        if (match) completed = `${cmd} ${match.title}`;
      }

      if (completed !== input) {
        setCurrentInput(completed);
      }
    } else if (event.key === "c" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      setCurrentInput("");
      addOutput([`${PROMPT}${currentInput}`, "^C"]);
      setInputId((prev) => prev + 1);
    }
  };

  const handleClick = () => {
    if (showRain) {
      setShowRain(false);
      return;
    }
    inputRef.current?.focus();
  };

  const getUptime = () => {
    const start = new Date("2025-01-01").getTime();
    const now = Date.now();
    const diff = now - start;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return `${days}d ${hours}h`;
  };

  const PROMPT = `adwaith@macbook ${getCurDirName()} % `;

  return (
    <>
      <WindowTitlebar title="Terminal" />
      <div className="terminal-window-body" ref={terminalRef} onClick={handleClick}>
        {showRain && (
          <div className="terminal-rain-overlay" onClick={() => setShowRain(false)}>
            <canvas ref={canvasRef} className="terminal-rain-canvas" />
            <div className="terminal-rain-message">
              <div className="terminal-rain-emoji">{rainEmoji}</div>
              <div className="terminal-rain-text">HOW DARE YOU!</div>
              <div className="terminal-rain-hint">Click to go back</div>
            </div>
          </div>
        )}
        <div className="terminal-output" ref={outputRef}>
          {output.map((line, index) => (
            <div key={index} className="terminal-line">
              <span className="terminal-text">{line}</span>
            </div>
          ))}
        </div>
        <div className="terminal-input-line">
          <span className="terminal-prompt">{PROMPT}</span>
          <input
            ref={inputRef}
            type="text"
            className="terminal-input"
            value={currentInput}
            onChange={(e) => setCurrentInput(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            spellCheck={false}
            aria-label="Terminal command input"
            id={`terminal-input-${inputId}`}
          />
          <span className="terminal-cursor" aria-hidden="true">█</span>
        </div>
      </div>
    </>
  );
}