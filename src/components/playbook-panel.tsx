"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowRight, BarChart3, Braces, Check, Download, FileText, Globe2, LoaderCircle, Megaphone, Play, Rocket, Search, Sparkles } from "lucide-react";
import { api } from "@/components/client-api";
import { playbookPrompt, playbooks, type Playbook } from "@/lib/playbooks";
import type { Conversation, Message, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

type RunResponse = { conversation: Conversation; conversationId: string; messages: Message[] };
const categories = ["All", "Develop", "Market", "Launch", "Analyze"] as const;
const categoryIcons = { Develop: Braces, Market: Megaphone, Launch: Rocket, Analyze: BarChart3 };

export function PlaybookPanel({ state, reload, notify, openConversation, focusPlaybookId }: {
  state: WorkspaceState;
  focusPlaybookId?: string | null;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
  openConversation: (id: string) => void;
}) {
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Playbook>(playbooks[0]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: Message; conversationId: string } | null>(null);

  const filtered = useMemo(() => playbooks.filter((playbook) => (category === "All" || playbook.category === category) && `${playbook.title} ${playbook.description}`.toLowerCase().includes(search.toLowerCase())), [category, search]);
  const complete = selected.fields.every((field) => values[field.id]?.trim());
  useEffect(() => {
    if (!focusPlaybookId) return;
    const focused = playbooks.find((playbook) => playbook.id === focusPlaybookId);
    if (focused) { setSelected(focused); setValues({}); setResult(null); }
  }, [focusPlaybookId]);

  function select(playbook: Playbook) { setSelected(playbook); setValues({}); setResult(null); }

  async function run() {
    if (!complete || busy) return;
    setBusy(true);
    try {
      const content = playbookPrompt(selected, values);
      const response = await api<RunResponse>("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          content,
          title: `${selected.title} — ${values[selected.fields[0].id].slice(0, 55)}`,
          mode: selected.mode,
          useWeb: selected.mode === "research",
          researchQuery: selected.researchField ? values[selected.researchField] : undefined,
        }),
      });
      const message = [...response.messages].reverse().find((item) => item.role === "assistant");
      if (!message) throw new Error("The playbook returned no deliverable.");
      setResult({ message, conversationId: response.conversationId });
      await reload(true);
    } catch (error) { notify(error instanceof Error ? error.message : "Playbook run failed.", "error"); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!result) return;
    try {
      await api("/api/artifacts", { method: "POST", body: JSON.stringify({ title: selected.title, content: result.message.content, language: "markdown", kind: "document", conversationId: result.conversationId }) });
      await reload(true); notify("Deliverable saved to your artifact library.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save deliverable.", "error"); }
  }

  const SelectedIcon = categoryIcons[selected.category];

  return (
    <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f8f8f4] p-5 sm:p-7">
      <div className="mx-auto max-w-[1220px]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Developer + marketing engineer / Execution library</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Don’t start with a blank prompt.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#777b6e]">Choose a rigorous workflow, supply your real context, and produce a deliverable you can save, export, or continue in chat.</p></div><div className="rounded-full border border-[#dce3cf] bg-[#f0f4e7] px-4 py-2 text-[10px] text-[#5d713b]">Free AI available · {playbooks.length} expert workflows</div></div>
        <div className="mt-6 grid gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
          <aside className="min-w-0">
            <label className="flex items-center gap-2 rounded-xl border border-[#dfe1d6] bg-white px-3 py-2.5 text-[#969b8b]"><Search size={14} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a playbook" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
            <div className="no-scrollbar mt-3 flex gap-1 overflow-x-auto pb-1">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`rounded-full px-3 py-1.5 text-[9px] ${category === item ? "bg-[#1a1d17] text-white" : "bg-[#eceee5] text-[#7a806e]"}`}>{item}</button>)}</div>
            <div className="mt-3 space-y-2">{filtered.map((playbook) => {
              const Icon = categoryIcons[playbook.category];
              return <button key={playbook.id} onClick={() => select(playbook)} className={`w-full rounded-2xl border p-4 text-left transition ${selected.id === playbook.id ? "border-[#9fad7d] bg-[#eef2e4]" : "border-[#e0e2d7] bg-white hover:border-[#c3c9b5]"}`}><div className="flex items-center gap-2"><Icon size={14} className="text-[#748251]" /><span className="text-[8px] uppercase tracking-[.15em] text-[#8a927a]">{playbook.category}</span>{selected.id === playbook.id && <Check size={13} className="ml-auto text-[#6d7d48]" />}</div><h3 className="mt-2 text-[12px] font-semibold">{playbook.title}</h3><p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[#808674]">{playbook.description}</p></button>;
            })}</div>
          </aside>

          <div className="min-w-0 space-y-5">
            <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-6">
              <div className="flex items-start gap-4"><span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-[#1a1d17] text-[#dfff68]"><SelectedIcon size={19} /></span><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8d9381]">{selected.category} playbook</p><h3 className="mt-1 text-xl font-semibold tracking-[-.025em]">{selected.title}</h3><p className="mt-1 text-[10px] text-[#7f8673]">{selected.deliverable}</p></div></div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">{selected.fields.map((field) => <label key={field.id} className={`block text-[10px] font-semibold text-[#69715e] ${field.multiline ? "sm:col-span-2" : ""}`}>{field.label}{field.multiline ? <textarea value={values[field.id] ?? ""} onChange={(e) => setValues({ ...values, [field.id]: e.target.value })} rows={4} placeholder={field.placeholder} className="field mt-2 resize-y text-[11px] font-normal leading-5" /> : <input value={values[field.id] ?? ""} onChange={(e) => setValues({ ...values, [field.id]: e.target.value })} placeholder={field.placeholder} className="field mt-2 text-[11px] font-normal" />}</label>)}</div>
              <div className="mt-5 flex flex-col gap-3 border-t border-[#e8e9e0] pt-4 sm:flex-row sm:items-center"><p className="flex-1 text-[9px] leading-4 text-[#8b9180]">{selected.mode === "research" ? <><Globe2 size={11} className="mr-1 inline" />Uses live web evidence and preserves citations.</> : <><Sparkles size={11} className="mr-1 inline" />Uses your selected provider and Human Index of {state.settings.humanIndex}.</>}</p><button onClick={() => void run()} disabled={!complete || busy} className="btn-dark !rounded-xl !px-5">{busy ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}{busy ? "Building deliverable…" : "Run playbook"}</button></div>
            </section>

            <AnimatePresence mode="wait">
              {result && <motion.section key={result.message.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#e8e9e0] pb-4"><FileText size={16} className="text-[#748251]" /><div><h3 className="text-xs font-semibold">Completed deliverable</h3><p className="mt-0.5 text-[9px] text-[#8c9280]">{result.message.provider} · persisted as a conversation</p></div><div className="ml-auto flex gap-1"><button onClick={() => void save()} className="btn-light !rounded-lg !px-3 !py-2 text-[9px]"><FileText size={12} /> Save</button><button onClick={() => downloadText(`${selected.id}.md`, result.message.content, "text/markdown")} className="btn-light !rounded-lg !px-3 !py-2 text-[9px]"><Download size={12} /> Export</button><button onClick={() => openConversation(result.conversationId)} className="btn-dark !rounded-lg !px-3 !py-2 text-[9px]">Continue <ArrowRight size={12} /></button></div></div>
                <div className="markdown mt-6"><ReactMarkdown remarkPlugins={[remarkGfm]}>{result.message.content}</ReactMarkdown></div>
                {result.message.sources.length > 0 && <div className="mt-6 grid gap-2 border-t border-[#e8e9e0] pt-5 sm:grid-cols-2">{result.message.sources.map((source, index) => <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="rounded-xl bg-[#f2f5ef] p-3 text-[10px] leading-4 transition hover:bg-[#e9eee2]"><span className="font-mono text-[#748251]">[{index + 1}] {source.provider}</span><span className="mt-1 block font-medium">{source.title}</span></a>)}</div>}
              </motion.section>}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
