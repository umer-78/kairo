"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  Check,
  Download,
  Edit3,
  FileUp,
  MemoryStick,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { Memory, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

const categories = ["preference", "profile", "project", "goal", "boundary"];
const suggestions = [
  { category: "preference", title: "How I like explanations", content: "Lead with your recommendation. Then explain the trade-offs in plain language and give one concrete example." },
  { category: "project", title: "Current project", content: "Describe the project, its current stage, the stack, and the next milestone. Update this as the project changes." },
  { category: "boundary", title: "A hard boundary", content: "Never send messages, publish work, delete files, or spend money without asking me first." },
];

export function MemoryPanel({ state, reload, notify, openSettings }: {
  state: WorkspaceState;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
  openSettings: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("preference");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function edit(memory: Memory) { setEditingId(memory.id); setTitle(memory.title); setContent(memory.content); setCategory(memory.category); window.scrollTo({ top: document.getElementById("workspace")?.offsetTop, behavior: "smooth" }); }
  function reset() { setEditingId(null); setTitle(""); setContent(""); setCategory("preference"); }

  async function save() {
    if (!title.trim() || !content.trim()) { notify("Add both a short title and useful details.", "error"); return; }
    setSaving(true);
    try {
      await api("/api/memories", { method: editingId ? "PATCH" : "POST", body: JSON.stringify({ id: editingId, title, content, category }) });
      await reload(true); notify(editingId ? "Memory updated." : "Memory added to future conversations."); reset();
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save memory.", "error"); }
    finally { setSaving(false); }
  }

  async function toggle(memory: Memory) {
    try { await api("/api/memories", { method: "PATCH", body: JSON.stringify({ id: memory.id, enabled: !memory.enabled }) }); await reload(true); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not update memory.", "error"); }
  }

  async function remove(memory: Memory) {
    if (!window.confirm(`Forget “${memory.title}”? This cannot be undone.`)) return;
    try { await api(`/api/memories?id=${memory.id}`, { method: "DELETE" }); await reload(true); if (editingId === memory.id) reset(); notify("Memory permanently deleted."); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not delete memory.", "error"); }
  }

  async function importMemories(file: File) {
    try {
      const data = JSON.parse(await file.text()) as unknown;
      const rows = Array.isArray(data) ? data : (data as { memories?: unknown[] }).memories;
      if (!Array.isArray(rows)) throw new Error("Import a Kairo JSON export containing a memories array.");
      const valid = rows.filter((row): row is { title: string; content: string; category?: string } => Boolean(row && typeof row === "object" && typeof (row as Memory).title === "string" && typeof (row as Memory).content === "string")).slice(0, 30);
      if (!valid.length) throw new Error("No valid memories with title and content were found.");
      for (const memory of valid) await api("/api/memories", { method: "POST", body: JSON.stringify(memory) });
      await reload(true); notify(`Imported ${valid.length} memor${valid.length === 1 ? "y" : "ies"}.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Import failed.", "error"); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }

  const filtered = state.memories.filter((memory) => (filter === "all" || memory.category === filter) && `${memory.title} ${memory.content}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f8f8f4] p-5 sm:p-7">
      <div className="mx-auto max-w-[1100px]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Durable context / Fully editable</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Teach it what matters.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#777b6e]">Memory should be a deliberate choice, not a mystery. Add facts, switch them off, correct them, or take them with you.</p></div><div className="flex gap-2"><input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importMemories(file); }} /><button onClick={() => fileRef.current?.click()} className="btn-light"><FileUp size={14} /> Import</button><button disabled={!state.memories.length} onClick={() => downloadText("kairo-memories.json", JSON.stringify({ exportedAt: new Date().toISOString(), memories: state.memories }, null, 2), "application/json")} className="btn-light"><Download size={14} /> Export</button></div></div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="rounded-[22px] bg-[#1a1d17] p-5 text-white"><div className="flex items-center gap-2"><Brain size={17} className="text-[#dfff68]" /><h3 className="text-xs font-semibold">{editingId ? "Edit this memory" : "Add a precise memory"}</h3>{editingId && <button onClick={reset} className="ml-auto text-white/40"><X size={15} /></button>}</div><label className="mt-5 block text-[9px] uppercase tracking-wider text-white/45">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#252920] px-3 py-2.5 text-[11px] capitalize text-white outline-none">{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="mt-3 block text-[9px] uppercase tracking-wider text-white/45">Short title<input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[.06] px-3 py-2.5 text-[11px] normal-case tracking-normal text-white outline-none placeholder:text-white/25" placeholder="How I like code reviews" /></label><label className="mt-3 block text-[9px] uppercase tracking-wider text-white/45">Useful details<textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6} className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-white/[.06] px-3 py-2.5 text-[11px] normal-case leading-5 tracking-normal text-white outline-none placeholder:text-white/25" placeholder="Be specific enough to change a future answer…" /></label><button onClick={() => void save()} disabled={saving} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#dfff68] py-3 text-[11px] font-semibold text-[#141610] disabled:opacity-50">{saving ? <MemoryStick size={14} className="animate-pulse" /> : editingId ? <Check size={14} /> : <Plus size={14} />}{editingId ? "Save correction" : "Remember this"}</button><p className="mt-3 text-[9px] leading-4 text-white/35">Enabled memories are inserted into model instructions for future chat and research requests. They are not sent by local code or media rendering.</p></section>
            <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Profile context</h3><button onClick={openSettings} className="icon-btn !h-7 !w-7"><Settings2 size={14} /></button></div><div className="mt-4 space-y-3 text-[11px]"><div><span className="text-[#969b8b]">Name</span><p className="mt-1">{state.settings.displayName || "Not set — Kairo will not invent one"}</p></div><div><span className="text-[#969b8b]">Role</span><p className="mt-1">{state.settings.role || "Not set"}</p></div><div><span className="text-[#969b8b]">Standing instructions</span><p className="mt-1 line-clamp-3 leading-5">{state.settings.instructions || "None. Add your working style in settings."}</p></div></div></section>
          </div>

          <div className="min-w-0">
            {!state.memories.length && <div className="mb-4 grid gap-2 sm:grid-cols-3">{suggestions.map((suggestion) => <button key={suggestion.title} onClick={() => { setCategory(suggestion.category); setTitle(suggestion.title); setContent(suggestion.content); setEditingId(null); }} className="rounded-2xl border border-dashed border-[#cfd4c2] bg-[#f0f2e9] p-4 text-left transition hover:border-[#a8b38e]"><Plus size={13} className="text-[#7b8961]" /><p className="mt-3 text-[10px] font-semibold">{suggestion.title}</p><p className="mt-1 line-clamp-3 text-[9px] leading-4 text-[#858c78]">{suggestion.content}</p></button>)}</div>}
            <div className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex flex-col gap-3 sm:flex-row"><label className="flex flex-1 items-center gap-2 rounded-xl border border-[#e0e2d7] bg-[#f8f8f4] px-3 py-2.5 text-[#969b8b]"><Search size={14} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your memories" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label><select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-xl border border-[#e0e2d7] bg-white px-3 py-2 text-[10px] capitalize outline-none"><option value="all">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></div>
              <div className="mt-5 space-y-3"><AnimatePresence initial={false}>{filtered.map((memory) => <motion.article layout key={memory.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }} className={`rounded-2xl border p-4 transition ${memory.enabled ? "border-[#e0e2d7] bg-[#fbfbf8]" : "border-[#e6e7df] bg-[#f2f2ed] opacity-65"}`}><div className="flex items-start gap-3"><button role="switch" aria-checked={memory.enabled} onClick={() => void toggle(memory)} className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-lg border transition ${memory.enabled ? "border-[#1a1d17] bg-[#1a1d17] text-[#dfff68]" : "border-[#cdd0c2] text-transparent"}`} title={memory.enabled ? "Disable memory" : "Enable memory"}><Check size={12} /></button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-[12px] font-semibold">{memory.title}</h3><span className="rounded-full bg-[#eceee5] px-2 py-1 text-[8px] uppercase tracking-wider text-[#7e8571]">{memory.category}</span></div><p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-[#6f7664]">{memory.content}</p><p className="mt-3 text-[8px] text-[#a0a496]">Updated {new Date(memory.updatedAt).toLocaleDateString()} · {memory.enabled ? "included in future context" : "paused"}</p></div><div className="flex gap-1"><button onClick={() => edit(memory)} className="icon-btn !h-8 !w-8" aria-label={`Edit ${memory.title}`}><Edit3 size={13} /></button><button onClick={() => void remove(memory)} className="icon-btn !h-8 !w-8 hover:!text-[#b34f38]" aria-label={`Delete ${memory.title}`}><Trash2 size={13} /></button></div></div></motion.article>)}</AnimatePresence>{!filtered.length && <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-[#d8dbcd] p-6 text-center"><div><ShieldCheck size={25} strokeWidth={1.4} className="mx-auto text-[#8b9478]" /><p className="mt-3 text-xs font-semibold">{state.memories.length ? "No memories match this view" : "A blank memory is an honest start."}</p><p className="mt-2 max-w-xs text-[10px] leading-5 text-[#8b9180]">{state.memories.length ? "Try another search or category." : "Kairo currently knows no personal facts beyond your settings. Add one above or choose a thoughtful starting point."}</p></div></div>}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
