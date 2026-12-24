"use client";

import { useEffect, useRef, useState } from "react";
import {
  Braces,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  LoaderCircle,
  Play,
  Save,
  Search,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { CodeSeed } from "@/components/workspace";
import type { Artifact, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

const starterCode = `// A real, runnable readability utility. Edit it, then press Run.
function syllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length <= 3) return 1;
  const groups = clean
    .replace(/(?:[^laeiouy]e|ed|es)$/, "")
    .replace(/^y/, "")
    .match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function readingEase(text) {
  const words = text.match(/[a-zA-Z’'-]+/g) || [];
  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  if (!words.length) return 0;
  const totalSyllables = words.reduce((sum, word) => sum + syllables(word), 0);
  const score = 206.835 - 1.015 * (words.length / sentences)
    - 84.6 * (totalSyllables / words.length);
  return Math.round(Math.max(0, Math.min(100, score)));
}

const sample = "Kairo explains hard ideas in clear language. You control the detail.";
console.log("Words:", sample.split(/\\s+/).length);
console.log("Reading ease:", readingEase(sample));
console.assert(readingEase("") === 0, "Empty text should score zero");
console.assert(readingEase(sample) > 40, "Plain language should be readable");
"All local assertions completed";`;

type RunResult = { ok: boolean; logs: string[]; result?: string; error?: string; duration: number };

export function CodeStudio({ state, reload, notify, seed }: {
  state: WorkspaceState;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
  seed: CodeSeed | null;
}) {
  const initial = state.artifacts[0];
  const [selectedId, setSelectedId] = useState(initial?.id ?? "new");
  const [title, setTitle] = useState(initial?.title ?? "readability.js");
  const [language, setLanguage] = useState(initial?.language ?? "javascript");
  const [content, setContent] = useState(initial?.content ?? starterCode);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!seed) return;
    setSelectedId(seed.id ?? "new"); setTitle(seed.title); setLanguage(normalizeLanguage(seed.language));
    setContent(seed.content); setDirty(!seed.id); setRunResult(null); setPreview(false);
  }, [seed]);

  function loadArtifact(artifact: Artifact) {
    if (dirty && !window.confirm("Replace unsaved editor changes with this artifact?")) return;
    setSelectedId(artifact.id); setTitle(artifact.title); setLanguage(artifact.language);
    setContent(artifact.content); setDirty(false); setRunResult(null); setPreview(false);
  }

  function newFile() {
    if (dirty && !window.confirm("Discard unsaved editor changes?")) return;
    setSelectedId("new"); setTitle("untitled.js"); setLanguage("javascript"); setContent(starterCode);
    setDirty(false); setRunResult(null); setPreview(false); editorRef.current?.focus();
  }

  async function save() {
    if (!title.trim()) { notify("Give this file a name first.", "error"); return; }
    setSaving(true);
    try {
      const payload = { title, language, content, kind: language === "markdown" ? "document" : "code" };
      const response = selectedId !== "new"
        ? await api<{ artifact: Artifact }>("/api/artifacts", { method: "PATCH", body: JSON.stringify({ id: selectedId, ...payload }) })
        : await api<{ artifact: Artifact }>("/api/artifacts", { method: "POST", body: JSON.stringify(payload) });
      setSelectedId(response.artifact.id); setDirty(false); await reload(true); notify("Artifact saved to PostgreSQL.");
    } catch (error) { notify(error instanceof Error ? error.message : "Save failed.", "error"); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (selectedId === "new") { newFile(); return; }
    if (!window.confirm(`Delete ${title}?`)) return;
    try {
      await api(`/api/artifacts?id=${selectedId}`, { method: "DELETE" });
      await reload(true); setSelectedId("new"); setTitle("untitled.js"); setLanguage("javascript"); setContent(starterCode); setDirty(false); notify("Artifact deleted.");
    } catch (error) { notify(error instanceof Error ? error.message : "Delete failed.", "error"); }
  }

  async function run() {
    if (!["javascript", "js"].includes(language)) {
      notify("The sandbox executes JavaScript. Export TypeScript or Python to run in its own runtime.", "error"); return;
    }
    setRunning(true); setPreview(false); setRunResult(null);
    try { setRunResult(await runJavaScript(content)); }
    catch (error) { setRunResult({ ok: false, logs: [], error: error instanceof Error ? error.message : "Execution failed.", duration: 0 }); }
    finally { setRunning(false); }
  }

  function showPreview() {
    if (!["html", "css", "markdown", "svg"].includes(language)) {
      notify("Preview supports HTML, CSS, SVG, and Markdown files. JavaScript uses Run.", "error"); return;
    }
    setPreview(true); setRunResult(null);
  }

  const filtered = state.artifacts.filter((artifact) => artifact.title.toLowerCase().includes(search.toLowerCase()));
  const previewDocument = language === "html" || language === "svg" ? content : language === "css"
    ? `<!doctype html><style>body{font-family:system-ui;padding:32px}${content}</style><main><p class="eyebrow">CSS live preview</p><h1>A small, useful surface.</h1><p>Edit the stylesheet to change this sandboxed document.</p><button>Example control</button></main>`
    : `<!doctype html><style>body{font:16px/1.7 system-ui;max-width:760px;margin:40px auto;padding:20px;white-space:pre-wrap}</style>${escapeHtml(content)}`;

  return (
    <div className="grid min-h-[810px] lg:grid-cols-[185px_minmax(0,1fr)] xl:grid-cols-[185px_minmax(0,1fr)_300px]">
      <aside className="hidden border-r border-[#e0e1d7] bg-[#f5f5f0] p-3 lg:block">
        <button onClick={newFile} className="btn-dark w-full !rounded-xl !py-2.5"><FilePlus2 size={14} /> New artifact</button>
        <label className="mt-3 flex items-center gap-2 rounded-lg border border-[#e0e1d7] bg-white px-2.5 py-2 text-[#96998d]"><Search size={13} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a file" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
        <p className="mb-2 mt-5 px-2 text-[9px] font-semibold uppercase tracking-[.18em] text-[#94988a]">Saved artifacts</p>
        <div className="thin-scroll max-h-[570px] space-y-1 overflow-y-auto">{filtered.map((artifact) => <button key={artifact.id} onClick={() => loadArtifact(artifact)} className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left transition ${selectedId === artifact.id ? "bg-[#e3e7d8]" : "hover:bg-[#ebeee4]"}`}>{artifact.kind === "document" ? <FileText size={13} className="flex-none text-[#8b927b]" /> : <FileCode2 size={13} className="flex-none text-[#8b927b]" />}<span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-medium">{artifact.title}</span><span className="mt-0.5 block text-[8px] uppercase tracking-wider text-[#969b8b]">{artifact.language}</span></span>{selectedId === artifact.id && <ChevronRight size={11} />}</button>)}{!filtered.length && <p className="p-4 text-center text-[10px] leading-5 text-[#969a8b]">No matching artifacts.<br />Save this file to create one.</p>}</div>
      </aside>

      <div className="flex min-w-0 flex-col bg-[#171a15] text-white">
        <div className="flex min-h-[58px] flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
          <FileCode2 size={15} className="text-[#a8b08e]" /><input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} className="min-w-0 flex-1 bg-transparent text-xs font-medium outline-none sm:max-w-[240px]" aria-label="File name" />
          {dirty && <span className="text-[9px] text-[#e9c778]">Unsaved</span>}
          <select value={language} onChange={(e) => { setLanguage(e.target.value); setDirty(true); setRunResult(null); }} className="rounded-lg border border-white/10 bg-[#252921] px-2 py-1.5 text-[10px] text-white/70 outline-none"><option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="html">HTML</option><option value="css">CSS</option><option value="python">Python</option><option value="markdown">Markdown</option><option value="json">JSON</option><option value="svg">SVG</option></select>
          <button onClick={() => void save()} disabled={saving} className="flex items-center gap-1.5 rounded-lg bg-[#dfff68] px-3 py-2 text-[10px] font-semibold text-[#141610] disabled:opacity-50">{saving ? <LoaderCircle size={12} className="animate-spin" /> : <Save size={12} />} Save</button>
        </div>
        <div className="relative min-h-[520px] flex-1">
          <div className="pointer-events-none absolute bottom-3 right-4 z-10 text-[9px] text-white/25">{content.split("\n").length} lines · {content.length.toLocaleString()} chars</div>
          <textarea ref={editorRef} value={content} onChange={(e) => { setContent(e.target.value); setDirty(true); }} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); void save(); } if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void run(); } if (e.key === "Tab") { e.preventDefault(); const target = e.currentTarget; const start = target.selectionStart; const next = `${content.slice(0, start)}  ${content.slice(target.selectionEnd)}`; setContent(next); setDirty(true); requestAnimationFrame(() => { target.selectionStart = target.selectionEnd = start + 2; }); } }} spellCheck={false} className="code-editor thin-scroll absolute inset-0 h-full w-full p-5 pb-10 sm:p-7" aria-label="Code editor" />
        </div>
        <div className="flex min-h-[52px] flex-wrap items-center gap-1 border-t border-white/10 px-3 py-2">
          <button onClick={() => void run()} disabled={running} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-[10px] font-medium text-[#dfff68] transition hover:bg-white/15">{running ? <LoaderCircle size={13} className="animate-spin" /> : <Play size={13} />} Run JS <span className="hidden text-white/30 sm:inline">⌘↵</span></button>
          <button onClick={showPreview} className="rounded-lg px-3 py-2 text-[10px] text-white/60 transition hover:bg-white/10">Preview</button>
          <button onClick={async () => { await navigator.clipboard.writeText(content); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/10" title="Copy code">{copied ? <Check size={13} /> : <Copy size={13} />}</button>
          <button onClick={() => downloadText(title || `artifact.${extension(language)}`, content, mime(language))} className="grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/10" title="Download file"><Download size={13} /></button>
          <button onClick={() => void remove()} className="grid h-8 w-8 place-items-center rounded-lg text-white/40 hover:bg-white/10 hover:text-[#ff9b82]" title="Delete artifact"><Trash2 size={13} /></button>
          <span className="ml-auto hidden text-[9px] text-white/25 md:block">⌘S to save · Network disabled in JS runner</span>
        </div>
      </div>

      <aside className="border-t border-[#e0e1d7] bg-[#f4f5ef] p-4 lg:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0">
        <div className="flex items-center justify-between"><p className="text-[9px] font-semibold uppercase tracking-[.2em] text-[#898e7d]">Output / Preview</p>{(runResult || preview) && <button onClick={() => { setRunResult(null); setPreview(false); }} className="text-[9px] text-[#8c9180]">Clear</button>}</div>
        {preview ? <iframe title="Sandboxed artifact preview" sandbox="allow-scripts" srcDoc={previewDocument} className="mt-4 h-[500px] w-full rounded-xl border border-[#d9dccf] bg-white" /> : runResult ? <div className="mt-4"><div className={`flex items-center gap-2 rounded-xl p-3 text-[11px] ${runResult.ok ? "bg-[#e4eddd] text-[#49633c]" : "bg-[#f7e5de] text-[#a14c37]"}`}>{runResult.ok ? <Check size={14} /> : <CircleAlert size={14} />}{runResult.ok ? `Completed in ${runResult.duration} ms` : "Execution stopped"}</div><div className="mt-3 max-h-[470px] overflow-y-auto rounded-xl bg-[#20241c] p-4 font-mono text-[10px] leading-5 text-[#d7dfca]">{runResult.logs.map((log, index) => <div key={index} className="border-b border-white/5 py-1.5"><span className="mr-2 text-white/25">›</span>{log}</div>)}{runResult.result && <div className="py-1.5 text-[#dfff68]"><span className="mr-2 text-white/25">←</span>{runResult.result}</div>}{runResult.error && <pre className="whitespace-pre-wrap py-1.5 text-[#ff9e88]">{runResult.error}</pre>}{!runResult.logs.length && !runResult.result && !runResult.error && <span className="text-white/35">Program completed without console output.</span>}</div></div> : <div className="mt-4 rounded-2xl border border-dashed border-[#d3d7c7] p-5"><TerminalSquare size={22} strokeWidth={1.4} className="text-[#7e876c]" /><h3 className="mt-4 text-xs font-semibold">Real output, not a simulation.</h3><p className="mt-2 text-[10px] leading-5 text-[#7f8573]">JavaScript runs in a disposable browser Worker with a 1.5 second timeout and network APIs disabled. Console values and returned values appear here.</p><div className="mt-4 space-y-2 text-[9px] text-[#8a907b]"><p>JavaScript · execute + assertions</p><p>HTML / CSS / Markdown · sandbox preview</p><p>TypeScript / Python · edit + export</p></div></div>}
      </aside>
    </div>
  );
}

function normalizeLanguage(language: string) {
  const map: Record<string, string> = { js: "javascript", ts: "typescript", jsx: "javascript", tsx: "typescript", py: "python", md: "markdown" };
  return map[language] ?? (["javascript", "typescript", "html", "css", "python", "markdown", "json"].includes(language) ? language : "javascript");
}
function extension(language: string) { return ({ javascript: "js", typescript: "ts", html: "html", css: "css", python: "py", markdown: "md", json: "json", svg: "svg" } as Record<string, string>)[language] ?? "txt"; }
function mime(language: string) { return language === "html" ? "text/html" : language === "json" ? "application/json" : language === "markdown" ? "text/markdown" : language === "svg" ? "image/svg+xml" : "text/plain"; }
function escapeHtml(value: string) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

async function runJavaScript(code: string): Promise<RunResult> {
  const started = performance.now();
  const workerSource = `
    const serialize = (value) => {
      const seen = new WeakSet();
      if (typeof value === "string") return value;
      if (typeof value === "undefined") return "undefined";
      if (typeof value === "function") return "[Function " + (value.name || "anonymous") + "]";
      try { return JSON.stringify(value, (key, item) => { if (typeof item === "bigint") return String(item) + "n"; if (typeof item === "object" && item !== null) { if (seen.has(item)) return "[Circular]"; seen.add(item); } return item; }, 2); } catch { return String(value); }
    };
    self.fetch = () => { throw new Error("Network access is disabled in this sandbox."); };
    self.XMLHttpRequest = undefined;
    self.WebSocket = undefined;
    self.importScripts = () => { throw new Error("External scripts are disabled in this sandbox."); };
    self.onmessage = async (event) => {
      const logs = [];
      const record = (level) => (...args) => logs.push((level === "log" ? "" : level.toUpperCase() + ": ") + args.map(serialize).join(" "));
      self.console = { log: record("log"), info: record("info"), warn: record("warn"), error: record("error"), assert: (condition, ...args) => { if (!condition) logs.push("ASSERT: " + (args.map(serialize).join(" ") || "Assertion failed")); } };
      try {
        const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
        const execute = new AsyncFunction('"use strict";\\n' + event.data);
        const returned = await execute();
        self.postMessage({ ok: true, logs, result: typeof returned === "undefined" ? "" : serialize(returned) });
      } catch (error) { self.postMessage({ ok: false, logs, error: error && error.stack ? error.stack : String(error) }); }
    };
  `;
  const url = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  const worker = new Worker(url);
  return new Promise<RunResult>((resolve) => {
    let settled = false;
    const finish = (result: Omit<RunResult, "duration">) => {
      if (settled) return; settled = true; worker.terminate(); URL.revokeObjectURL(url);
      resolve({ ...result, duration: Math.round(performance.now() - started) });
    };
    const timer = setTimeout(() => finish({ ok: false, logs: [], error: "Execution exceeded the 1.5 second limit. Check for an infinite loop." }), 1500);
    worker.onmessage = (event: MessageEvent<Omit<RunResult, "duration">>) => { clearTimeout(timer); finish(event.data); };
    worker.onerror = (event) => { clearTimeout(timer); finish({ ok: false, logs: [], error: event.message }); };
    worker.postMessage(code);
  });
}
