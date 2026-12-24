"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bot, Braces, Clock3, FileCode2, LayoutDashboard, MessageCircle, Plus, Search, X } from "lucide-react";
import type { WorkspaceState, WorkspaceTab } from "@/lib/types";

type Item = { id: string; title: string; subtitle: string; group: string; action: () => void };
type Props = {
  open: boolean;
  state: WorkspaceState;
  onClose: () => void;
  onTab: (tab: WorkspaceTab) => void;
  onConversation: (id: string) => void;
  onNewChat: () => void;
  onCode: (content: string, language: string, title: string, id?: string) => void;
  onAgent: (id: string) => void;
};
const destinations: Array<{ id: WorkspaceTab; label: string; description: string }> = [
  { id: "today", label: "Today", description: "Live dashboard and decisions" },
  { id: "chat", label: "Think", description: "Ask, analyze, and understand images" },
  { id: "agents", label: "AI Agents", description: "Build and schedule autonomous workflows" },
  { id: "playbooks", label: "Playbooks", description: "Developer and marketing workflows" },
  { id: "research", label: "Research", description: "Live cited web research" },
  { id: "data", label: "Data Lab", description: "Statistics, interactive charts, and AI insights" },
  { id: "repositories", label: "Repositories", description: "Index Mac projects and ask codebase questions" },
  { id: "code", label: "Code Lab", description: "Edit, execute, and export artifacts" },
  { id: "media", label: "Visual Studio", description: "Text to image and video" },
  { id: "models", label: "Model Studio", description: "Models, knowledge, training, evaluation" },
  { id: "mac", label: "Mac Actions", description: "Autonomy and device actions" },
  { id: "memory", label: "Memory", description: "Manage durable personal context" },
];

export function CommandPalette({ open, state, onClose, onTab, onConversation, onNewChat, onCode, onAgent }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const items = useMemo<Item[]>(() => [
    { id: "new-chat", title: "Start a new conversation", subtitle: "Clear the composer and ask Kairo anything", group: "Action", action: onNewChat },
    ...destinations.map((destination) => ({ id: `tab-${destination.id}`, title: destination.label, subtitle: destination.description, group: "Navigate", action: () => onTab(destination.id) })),
    ...state.conversations.slice(0, 20).map((conversation) => ({ id: `conversation-${conversation.id}`, title: conversation.title, subtitle: `${conversation.mode} · ${new Date(conversation.updatedAt).toLocaleDateString()}`, group: "Conversations", action: () => onConversation(conversation.id) })),
    ...state.agents.slice(0, 10).map((agent) => ({ id: `agent-${agent.id}`, title: agent.name, subtitle: `${agent.steps.length} steps · ${agent.scheduleMinutes ? "Scheduled" : "Manual"}`, group: "Agents", action: () => onAgent(agent.id) })),
    ...state.artifacts.slice(0, 15).map((artifact) => ({ id: `artifact-${artifact.id}`, title: artifact.title, subtitle: `${artifact.language} · ${artifact.kind}`, group: "Artifacts", action: () => onCode(artifact.content, artifact.language, artifact.title, artifact.id) })),
  ], [state, onTab, onConversation, onNewChat, onCode, onAgent]);
  const filtered = useMemo(() => {
    const clean = query.toLowerCase().trim();
    return (clean ? items.filter((item) => `${item.title} ${item.subtitle} ${item.group}`.toLowerCase().includes(clean)) : items).slice(0, 12);
  }, [items, query]);

  useEffect(() => { if (open) { setQuery(""); setIndex(0); window.setTimeout(() => inputRef.current?.focus(), 60); } }, [open]);
  useEffect(() => { setIndex(0); }, [query]);
  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowDown") { event.preventDefault(); setIndex((current) => Math.min(filtered.length - 1, current + 1)); }
      if (event.key === "ArrowUp") { event.preventDefault(); setIndex((current) => Math.max(0, current - 1)); }
      if (event.key === "Enter" && filtered[index]) { event.preventDefault(); filtered[index].action(); onClose(); }
    };
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, [open, filtered, index, onClose]);

  function choose(item: Item) { item.action(); onClose(); }
  return <AnimatePresence>{open && <>
    <motion.button aria-label="Close command center" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[85] bg-[#11140f]/55 backdrop-blur-[5px]" />
    <motion.div initial={{ opacity: 0, y: -18, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: .98 }} transition={{ duration: .2 }} className="fixed left-1/2 top-[10vh] z-[90] w-[calc(100%-28px)] max-w-[680px] -translate-x-1/2 overflow-hidden rounded-[24px] border border-white/10 bg-[#1a1e17] text-white shadow-[0_40px_120px_rgba(0,0,0,.45)]" role="dialog" aria-modal="true" aria-label="Command center">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4"><Search size={19} className="text-[#dfff68]" /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search work, agents, artifacts, or jump to…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/30" /><button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 text-white/40"><X size={14} /></button></div>
      <div className="thin-scroll max-h-[62vh] overflow-y-auto p-2">{filtered.map((item, itemIndex) => <button key={item.id} onMouseEnter={() => setIndex(itemIndex)} onClick={() => choose(item)} className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${index === itemIndex ? "bg-[#dfff68] text-[#171a14]" : "text-white hover:bg-white/[.055]"}`}><ItemIcon item={item} active={index === itemIndex} /><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{item.title}</p><p className={`mt-1 truncate text-[10px] ${index === itemIndex ? "text-[#171a14]/60" : "text-white/35"}`}>{item.subtitle}</p></div><span className={`text-[8px] uppercase tracking-[.14em] ${index === itemIndex ? "text-[#171a14]/50" : "text-white/25"}`}>{item.group}</span><ArrowRight size={13} className={index === itemIndex ? "" : "text-white/20"} /></button>)}{!filtered.length && <div className="grid min-h-48 place-items-center text-center"><div><Search size={22} className="mx-auto text-white/20" /><p className="mt-3 text-xs text-white/50">No results for “{query}”</p><p className="mt-1 text-[10px] text-white/25">Try a conversation title, file name, or workspace tool.</p></div></div>}</div>
      <div className="flex items-center gap-4 border-t border-white/10 px-5 py-3 text-[9px] text-white/30"><span>↑↓ Navigate</span><span>↵ Open</span><span>esc Close</span><span className="ml-auto flex items-center gap-1"><Clock3 size={10} /> Live workspace index</span></div>
    </motion.div>
  </>}</AnimatePresence>;
}

function ItemIcon({ item, active }: { item: Item; active: boolean }) {
  const Icon = item.id === "new-chat" ? Plus : item.group === "Conversations" ? MessageCircle : item.group === "Artifacts" ? FileCode2 : item.group === "Agents" ? Bot : item.id === "tab-code" ? Braces : LayoutDashboard;
  return <span className={`grid h-9 w-9 flex-none place-items-center rounded-xl ${active ? "bg-[#171a14]/10" : "bg-white/[.06] text-[#dfff68]"}`}><Icon size={15} /></span>;
}
