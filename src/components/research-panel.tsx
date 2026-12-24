"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ExternalLink,
  FileText,
  Globe2,
  Link2,
  LoaderCircle,
  MessageCircle,
  Search,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { Conversation, Message, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

type ResearchResponse = {
  conversation: Conversation;
  conversationId: string;
  messages: Message[];
  notice?: string;
};

type Result = { message: Message; conversationId: string; notice?: string } | null;

export function ResearchPanel({ state, reload, notify, openConversation }: {
  state: WorkspaceState;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
  openConversation: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [loadingId, setLoadingId] = useState("");

  async function research(value = query) {
    const clean = value.trim();
    if (!clean || busy) return;
    setBusy(true); setQuery(clean);
    try {
      const response = await api<ResearchResponse>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ content: clean, mode: "research", useWeb: true }),
      });
      const message = [...response.messages].reverse().find((item) => item.role === "assistant");
      if (!message) throw new Error("The research response was empty.");
      setResult({ message, conversationId: response.conversationId, notice: response.notice });
      await reload(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Research failed.", "error");
    } finally { setBusy(false); }
  }

  async function openResearch(conversation: Conversation) {
    setLoadingId(conversation.id);
    try {
      const data = await api<{ messages: Message[] }>(`/api/conversations?id=${conversation.id}`);
      const message = [...data.messages].reverse().find((item) => item.role === "assistant");
      if (message) { setResult({ message, conversationId: conversation.id }); setQuery(data.messages.find((item) => item.role === "user")?.content ?? conversation.title); }
    } catch (error) { notify(error instanceof Error ? error.message : "Could not open research.", "error"); }
    finally { setLoadingId(""); }
  }

  async function saveBrief() {
    if (!result) return;
    try {
      await api("/api/artifacts", { method: "POST", body: JSON.stringify({ title: `Research — ${query.slice(0, 90)}`, content: result.message.content, language: "markdown", kind: "document", conversationId: result.conversationId }) });
      await reload(true); notify("Research brief saved to Code Lab.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save brief.", "error"); }
  }

  const recent = state.conversations.filter((item) => item.mode === "research").slice(0, 5);

  return (
    <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#fbfbf8] p-5 sm:p-8">
      <div className="mx-auto max-w-[1100px]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Live evidence / Saved investigations</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Research without the mystery.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#777b6e]">Search current sources or paste a public article. Kairo keeps the evidence beside the synthesis, and tells you when retrieval fails.</p></div>
          <div className="flex items-center gap-2 rounded-full border border-[#dfe1d6] bg-white px-3 py-2 text-[10px] text-[#66766d]"><span className="status-dot animate-pulse-dot bg-[#69a28b]" /> Live retrieval on demand</div>
        </div>

        <form onSubmit={(event) => { event.preventDefault(); void research(); }} className="mt-7 rounded-[22px] border border-[#d8dbcf] bg-white p-2 shadow-[0_12px_40px_rgba(20,22,16,.05)]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 px-3"><Search size={19} className="flex-none text-[#8b9180]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What changed in on-device AI this month?" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-[#a0a397]" /></div>
            <button disabled={!query.trim() || busy} className="btn-dark !rounded-[15px] !px-5 !py-3">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Globe2 size={16} />}{busy ? "Retrieving…" : "Research live"}</button>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-[#8b8f81]"><span>Try a live query:</span>{["Latest web browser privacy changes", "Compare current small open language models", "https://en.wikipedia.org/wiki/Personal_knowledge_management"].map((example) => <button key={example} onClick={() => void research(example)} className="rounded-full border border-[#e0e2d7] bg-white px-3 py-1.5 transition hover:border-[#aeb89a]">{example.startsWith("http") ? "Read a public URL" : example}</button>)}</div>

        {busy && <div className="mt-8 rounded-2xl border border-[#dce5de] bg-[#f0f6f1] p-5"><div className="flex items-center gap-3 text-sm text-[#527062]"><LoaderCircle size={18} className="animate-spin" /> Searching independent live providers and preparing a cited answer…</div><p className="mt-2 text-xs leading-5 text-[#799083]">No progress percentage is shown because providers do not report meaningful progress.</p></div>}

        {result && !busy && (
          <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <article className="rounded-[22px] border border-[#dfe1d6] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-3 border-b border-[#ecece5] pb-4"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e5eee7] text-[#4e7763]"><BookOpen size={17} /></span><div><h3 className="text-sm font-semibold">Evidence brief</h3><p className="mt-0.5 text-[10px] text-[#8c9083]">{result.message.provider === "local" ? "Extractive source digest · not an AI synthesis" : `Synthesized by ${result.message.provider}`}</p></div><div className="ml-auto flex gap-1"><button onClick={() => void saveBrief()} className="icon-btn" title="Save as document"><FileText size={16} /></button><button onClick={() => openConversation(result.conversationId)} className="icon-btn" title="Continue in chat"><MessageCircle size={16} /></button><button onClick={() => downloadText("kairo-research.md", result.message.content, "text/markdown")} className="icon-btn" title="Download Markdown"><ArrowUpRight size={16} /></button></div></div>
              {result.notice && <p className="mt-4 rounded-xl bg-[#f5f3e8] p-3 text-[11px] leading-5 text-[#817343]">{result.notice}</p>}
              <div className="markdown mt-6"><ReactMarkdown remarkPlugins={[remarkGfm]}>{result.message.content}</ReactMarkdown></div>
            </article>
            <aside>
              <div className="rounded-[22px] bg-[#1b211b] p-5 text-white"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Source ledger</h3><span className="rounded-full bg-white/10 px-2 py-1 text-[9px] text-white/60">{result.message.sources.length} sources</span></div><div className="mt-4 space-y-2">{result.message.sources.map((source, index) => <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="group block rounded-xl border border-white/10 bg-white/[.04] p-3 transition hover:bg-white/[.09]"><div className="flex items-center gap-2 text-[9px] text-[#b7c8b9]"><span className="font-mono text-[#dfff68]">0{index + 1}</span><span>{source.provider}</span><ExternalLink size={10} className="ml-auto opacity-40 group-hover:opacity-100" /></div><p className="mt-2 line-clamp-2 text-[11px] font-medium leading-4">{source.title}</p><p className="mt-2 line-clamp-3 text-[9px] leading-4 text-white/45">{source.snippet}</p></a>)}</div></div>
              <div className="mt-3 rounded-2xl border border-[#e0e2d7] bg-[#f4f5ef] p-4 text-[10px] leading-5 text-[#7c8172]"><Link2 size={14} className="mb-2 text-[#71805a]" />Citations point to the retrieved originals. Snippets can omit context; open the source before making a consequential decision.</div>
            </aside>
          </motion.div>
        )}

        {!result && !busy && (
          <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="rounded-[22px] border border-dashed border-[#d4d7ca] bg-[#f4f5ef] p-7"><Globe2 size={26} strokeWidth={1.4} className="text-[#7e8a6c]" /><h3 className="mt-5 text-lg font-semibold">A source ledger, not a wall of links.</h3><p className="mt-2 max-w-lg text-sm leading-6 text-[#7b8071]">Each investigation becomes a normal conversation. Return to the original question, inspect the evidence, continue in Think, or save the brief as a portable Markdown artifact.</p><div className="mt-6 grid gap-3 sm:grid-cols-3">{[["01", "Retrieve", "Dedicated search keys when available; keyless public sources otherwise."], ["02", "Synthesize", "A connected model writes with citations, or Kairo labels the extractive fallback."], ["03", "Verify", "Original URLs and provider names stay visible. Failures never become fake citations."]].map(([n, title, text]) => <div key={n} className="border-t border-[#d5d8ca] pt-3"><span className="font-mono text-[9px] text-[#929789]">{n}</span><p className="mt-2 text-xs font-semibold">{title}</p><p className="mt-1 text-[10px] leading-4 text-[#858a7a]">{text}</p></div>)}</div></div>
            <div className="rounded-[22px] border border-[#e0e2d7] bg-white p-5"><div className="flex items-center gap-2"><CalendarDays size={15} /><h3 className="text-xs font-semibold">Recent investigations</h3></div><div className="mt-4 space-y-2">{recent.map((conversation) => <button key={conversation.id} onClick={() => void openResearch(conversation)} className="group flex w-full items-center gap-3 rounded-xl bg-[#f5f6f0] p-3 text-left transition hover:bg-[#ebeee1]">{loadingId === conversation.id ? <LoaderCircle size={14} className="animate-spin" /> : <FileText size={14} className="flex-none text-[#8b927c]" />}<span className="min-w-0 flex-1 truncate text-[11px]">{conversation.title}</span><ArrowRight size={12} className="opacity-30 group-hover:opacity-100" /></button>)}{!recent.length && <p className="py-6 text-center text-[10px] leading-5 text-[#969a8d]">Your first research brief will be saved here automatically.</p>}</div></div>
          </div>
        )}
      </div>
    </div>
  );
}
