"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  Braces,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleAlert,
  Globe2,
  FolderGit2,
  Image as ImageIcon,
  Laptop,
  LayoutDashboard,
  MemoryStick,
  MessageCircle,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
  Workflow,
} from "lucide-react";
import { api } from "@/components/client-api";
import { ChatPanel } from "@/components/chat-panel";
import { ResearchPanel } from "@/components/research-panel";
import { CodeStudio } from "@/components/code-studio";
import { MediaStudio } from "@/components/media-studio";
import { MacPanel } from "@/components/mac-panel";
import { MemoryPanel } from "@/components/memory-panel";
import { PlaybookPanel } from "@/components/playbook-panel";
import { ModelStudio } from "@/components/model-studio";
import { AgentStudio } from "@/components/agent-studio";
import { TodayPanel } from "@/components/today-panel";
import { CommandPalette } from "@/components/command-palette";
import { DataLab } from "@/components/data-lab";
import { RepositoryPanel } from "@/components/repository-panel";
import type { Settings, WorkspaceState, WorkspaceTab, AgentDesign } from "@/lib/types";
import { humanStyleLabel } from "@/lib/utils";
import { autonomyLabel } from "@/lib/autonomy";

const tabs: Array<{ id: WorkspaceTab; label: string; icon: typeof MessageCircle; note: string }> = [
  { id: "today", label: "Today", icon: LayoutDashboard, note: "Your live personal dashboard" },
  { id: "chat", label: "Think", icon: MessageCircle, note: "Chat with context" },
  { id: "agents", label: "AI Agents", icon: Bot, note: "Autonomous workflows" },
  { id: "playbooks", label: "Playbooks", icon: Workflow, note: "Developer and growth workflows" },
  { id: "research", label: "Research", icon: Globe2, note: "Live, cited web" },
  { id: "data", label: "Data Lab", icon: BarChart3, note: "Statistics, charts, and AI insights" },
  { id: "repositories", label: "Repositories", icon: FolderGit2, note: "Index and understand codebases" },
  { id: "code", label: "Code Lab", icon: Braces, note: "Build and execute" },
  { id: "media", label: "Visual Studio", icon: ImageIcon, note: "Image and motion" },
  { id: "models", label: "Model Studio", icon: BrainCircuit, note: "Add, teach, and fine-tune" },
  { id: "mac", label: "Mac Actions", icon: Laptop, note: "Autonomy and real actions" },
  { id: "memory", label: "Memory", icon: MemoryStick, note: "Your durable context" },
];

type Toast = { id: number; text: string; tone: "success" | "error" };
export type CodeSeed = { id?: string; title: string; language: string; content: string; version: number };

export function Workspace({ seedPrompt, seedVersion }: { seedPrompt: string; seedVersion: number }) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("today");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [codeSeed, setCodeSeed] = useState<CodeSeed | null>(null);
  const [agentFocusId, setAgentFocusId] = useState<string | null>(null);
  const [playbookFocusId, setPlaybookFocusId] = useState<string | null>(null);
  const [agentDesignSeed, setAgentDesignSeed] = useState<{ design: AgentDesign; version: number } | null>(null);

  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const next = await api<WorkspaceState>("/api/state");
      setState(next);
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load your workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); setCommandOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await api<{ ran?: unknown[] }>("/api/agents/tick", { method: "POST" });
        if (result.ran?.length) await reload(true);
      } catch { /* External cron can take over when CRON_SECRET is configured. */ }
      finally { busy = false; }
    };
    const initial = window.setTimeout(() => { void tick(); }, 8000);
    const timer = window.setInterval(() => { void tick(); }, 60_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [reload]);
  useEffect(() => {
    if (!seedVersion) return;
    setDraft(seedPrompt);
    setActiveTab("chat");
  }, [seedPrompt, seedVersion]);

  const notify = useCallback((text: string, tone: "success" | "error" = "success") => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => setToast((current) => current?.id === id ? null : current), 4200);
  }, []);

  function openCode(content: string, language = "javascript", title = "From conversation", id?: string) {
    setCodeSeed({ id, content, language, title, version: Date.now() });
    setActiveTab("code");
  }

  function openConversation(id: string) {
    setActiveConversationId(id);
    setActiveTab("chat");
  }

  const selectedProvider = state?.providers.find((provider) =>
    state.settings.provider === "auto" ? provider.available && provider.id !== "local" : provider.id === state.settings.provider,
    ) ?? state?.providers.find((provider) => provider.id === "pollinations");

  return (
    <section id="workspace" className="relative min-h-svh scroll-mt-0 border-t border-[#cccec1] bg-[#f2f1eb]">
      <div className="mx-auto max-w-[1700px] px-0 md:px-6 md:py-8 xl:px-10">
        <div className="overflow-hidden border-[#d6d7cc] bg-[#f8f8f4] shadow-[0_30px_90px_rgba(20,22,16,.08)] md:min-h-[880px] md:rounded-[26px] md:border">
          <header className="flex h-[70px] items-center justify-between border-b border-[#dedfd4] px-4 sm:px-6">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                <svg width="22" height="22" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 1L17.4 10.6L27 14L17.4 17.4L14 27L10.6 17.4L1 14L10.6 10.6L14 1Z" fill="#141610" /></svg>
                <span className="text-xs font-semibold tracking-[.2em]">KAIRO</span>
              </div>
              <span className="hidden h-4 w-px bg-[#d6d7cc] sm:block" />
              <span className="hidden text-[10px] uppercase tracking-[.18em] text-[#8b8e82] sm:block">Personal workspace</span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button onClick={() => setCommandOpen(true)} className="flex items-center gap-2 rounded-full border border-[#dedfd4] bg-white px-3 py-2 text-[11px] text-[#7a8070] transition hover:border-[#b8c0a4]" aria-label="Open command center"><Search size={14} /><span className="hidden md:inline">Search</span><kbd className="hidden rounded bg-[#f0f1eb] px-1.5 py-0.5 font-mono text-[8px] text-[#979c8d] lg:inline">⌘K</kbd></button>
              <div className="hidden items-center gap-2 rounded-full border border-[#dedfd4] bg-white px-3 py-2 text-[11px] text-[#65695d] sm:flex">
                <span className={`status-dot ${selectedProvider?.id === "local" ? "bg-[#e5a844]" : "bg-[#7ca239]"}`} />
                {selectedProvider?.label ?? "Connecting"}
              </div>
              <button onClick={() => setSettingsOpen(true)} className="flex items-center gap-2 rounded-full bg-[#e7eadc] px-3 py-2 text-[11px] font-medium transition hover:bg-[#dce2c9] sm:px-4">
                <SlidersHorizontal size={14} />
                <span>Human <strong>{state?.settings.humanIndex ?? 60}</strong></span>
                <span className="hidden text-[#7c8170] lg:inline">· {humanStyleLabel(state?.settings.humanIndex ?? 60)}</span>
              </button>
              <button onClick={() => setSettingsOpen(true)} className="icon-btn" aria-label="Open settings"><Settings2 size={18} /></button>
            </div>
          </header>

          {loading && !state ? (
            <div className="grid min-h-[650px] place-items-center p-8 text-center">
              <div><RefreshCw className="mx-auto animate-spin text-[#8a9078]" size={25} /><p className="mt-4 text-sm text-[#73776a]">Opening your persistent workspace…</p></div>
            </div>
          ) : loadError && !state ? (
            <div className="grid min-h-[650px] place-items-center p-8 text-center">
              <div className="max-w-md"><CircleAlert className="mx-auto text-[#c7654e]" size={28} /><h2 className="mt-4 text-xl font-semibold">The workspace could not load</h2><p className="mt-2 text-sm leading-6 text-[#73776a]">{loadError}</p><button onClick={() => void reload()} className="btn-dark mt-5">Try again <RefreshCw size={14} /></button></div>
            </div>
          ) : state ? (
            <div className="flex min-h-[810px] flex-col md:flex-row">
              <aside className="flex-none border-b border-[#dedfd4] bg-[#eff0e9] p-3 md:w-[204px] md:border-b-0 md:border-r md:p-4">
                <nav className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col md:overflow-visible" aria-label="Workspace tools">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`group relative flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-left transition md:w-full ${active ? "bg-[#141610] text-white" : "text-[#65695d] hover:bg-[#e3e5da]"}`}>
                        <Icon size={17} strokeWidth={1.7} />
                        <span className="text-xs font-medium">{tab.label}</span>
                        {active && <ChevronRight size={13} className="ml-auto hidden text-[#dfff68] md:block" />}
                      </button>
                    );
                  })}
                </nav>
                <div className="mt-6 hidden rounded-2xl border border-[#d9dbcf] bg-[#f7f8f2] p-4 md:block">
                  <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-[#8a8e80]">Your control center</p>
                  <div className="mt-4 space-y-3 text-[11px] text-[#666b5d]">
                    <div className="flex justify-between"><span>Memories</span><strong className="text-[#25281f]">{state.memories.filter((item) => item.enabled).length}</strong></div>
                    <div className="flex justify-between"><span>Artifacts</span><strong className="text-[#25281f]">{state.artifacts.length}</strong></div>
                    <div className="flex justify-between"><span>Mac devices</span><strong className="text-[#25281f]">{state.devices.length}</strong></div>
                  </div>
                  <button onClick={() => setActiveTab("memory")} className="mt-4 flex items-center gap-1 text-[10px] font-semibold text-[#5b6d20]">Teach Kairo <ArrowUpRight size={12} /></button>
                </div>
                <p className="mt-5 hidden px-2 text-[9px] leading-4 text-[#929588] md:block">Credentials stay on the server. Mac actions run through your companion and autonomy threshold.</p>
              </aside>

              <div className="min-w-0 flex-1">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={activeTab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .22 }} className="h-full">
                    {activeTab === "today" && <TodayPanel state={state} setTab={setActiveTab} openConversation={openConversation} openSettings={() => setSettingsOpen(true)} openPlaybook={(id) => { setPlaybookFocusId(id); setActiveTab("playbooks"); }} />}
                    {activeTab === "chat" && (
                      <ChatPanel
                        state={state}
                        draft={draft}
                        setDraft={setDraft}
                        activeId={activeConversationId}
                        setActiveId={setActiveConversationId}
                        reload={reload}
                        notify={notify}
                        openCode={openCode}
                        openSettings={() => setSettingsOpen(true)}
                        openAgentDesign={(design) => { setAgentDesignSeed({ design, version: Date.now() }); setActiveTab("agents"); }}
                      />
                    )}
                    {activeTab === "agents" && <AgentStudio state={state} reload={reload} notify={notify} focusAgentId={agentFocusId} designSeed={agentDesignSeed} />}
                    {activeTab === "playbooks" && <PlaybookPanel state={state} reload={reload} notify={notify} openConversation={openConversation} focusPlaybookId={playbookFocusId} />}
                    {activeTab === "research" && <ResearchPanel state={state} reload={reload} notify={notify} openConversation={openConversation} />}
                    {activeTab === "data" && <DataLab state={state} reload={reload} notify={notify} />}
                    {activeTab === "repositories" && <RepositoryPanel state={state} reload={reload} notify={notify} />}
                    {activeTab === "code" && <CodeStudio state={state} reload={reload} notify={notify} seed={codeSeed} />}
                    {activeTab === "media" && <MediaStudio state={state} reload={reload} notify={notify} />}
                    {activeTab === "models" && <ModelStudio state={state} reload={reload} notify={notify} />}
                    {activeTab === "mac" && <MacPanel state={state} reload={reload} notify={notify} />}
                    {activeTab === "memory" && <MemoryPanel state={state} reload={reload} notify={notify} openSettings={() => setSettingsOpen(true)} />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {state && <SettingsDrawer open={settingsOpen} state={state} onClose={() => setSettingsOpen(false)} onSaved={(next) => { setState(next); setSettingsOpen(false); notify("Your intelligence settings are saved."); }} />}
      {state && <CommandPalette open={commandOpen} state={state} onClose={() => setCommandOpen(false)} onTab={setActiveTab} onConversation={openConversation} onNewChat={() => { setActiveConversationId(null); setDraft(""); setActiveTab("chat"); }} onCode={openCode} onAgent={(id) => { setAgentFocusId(id); setActiveTab("agents"); }} />}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 18, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: .98 }} className={`fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-xs text-white shadow-2xl ${toast.tone === "error" ? "bg-[#8f3e2d]" : "bg-[#141610]"}`} role="status">
            {toast.tone === "error" ? <CircleAlert size={15} /> : <Check size={15} className="text-[#dfff68]" />}<span>{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function SettingsDrawer({ open, state, onClose, onSaved }: { open: boolean; state: WorkspaceState; onClose: () => void; onSaved: (state: WorkspaceState) => void }) {
  const [form, setForm] = useState<Settings>(state.settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setForm(state.settings); setError(""); } }, [open]);

  async function save() {
    setSaving(true); setError("");
    try { onSaved(await api<WorkspaceState>("/api/state", { method: "PATCH", body: JSON.stringify(form) })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save settings."); }
    finally { setSaving(false); }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button aria-label="Close settings" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-[#11130f]/45 backdrop-blur-[3px]" />
          <motion.aside initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 300 }} className="thin-scroll fixed bottom-0 right-0 top-0 z-[70] w-full max-w-[480px] overflow-y-auto bg-[#f8f8f4] p-6 shadow-2xl sm:p-8" aria-label="Kairo settings">
            <div className="flex items-center justify-between"><div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8b8e82]">Personal calibration</p><h2 className="mt-2 text-2xl font-semibold tracking-[-.04em]">Make Kairo yours</h2></div><button onClick={onClose} className="icon-btn"><X size={20} /></button></div>
            <div className="mt-8 rounded-2xl bg-[#e9eddc] p-5">
              <div className="flex items-end justify-between"><div><label htmlFor="human-index" className="text-sm font-semibold">Human Index</label><p className="mt-1 text-xs text-[#6c7260]">{humanStyleLabel(form.humanIndex)}</p></div><span className="font-editorial text-4xl italic">{form.humanIndex}</span></div>
              <input id="human-index" type="range" min="0" max="100" value={form.humanIndex} onChange={(event) => setForm({ ...form, humanIndex: Number(event.target.value) })} className="range-control mt-5 w-full" />
              <div className="mt-2 flex justify-between text-[9px] uppercase tracking-[.12em] text-[#838875]"><span>Technical</span><span>Natural · 60</span><span>Gentle</span></div>
              <p className="mt-4 text-xs leading-5 text-[#626857]">This changes the actual system instructions: vocabulary, sentence length, examples, and how much context Kairo explains.</p>
            </div>
            <div className="mt-7 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium">Your name<input className="field mt-2" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="How should Kairo address you?" /></label>
                <label className="text-xs font-medium">Your role<input className="field mt-2" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Designer, founder…" /></label>
              </div>
              <label className="block text-xs font-medium">Standing instructions<textarea className="field mt-2 min-h-[100px] resize-y" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Example: Challenge my assumptions. Give me a recommendation, not just options." /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium">Model provider<select className="field mt-2" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value, model: "" })}><option value="auto">Auto — best available</option>{state.providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}{!provider.available && provider.id !== "local" ? " (not configured)" : ""}</option>)}</select></label>
                <label className="text-xs font-medium">Answer depth<select className="field mt-2" value={form.responseLength} onChange={(e) => setForm({ ...form, responseLength: e.target.value })}><option value="short">Concise</option><option value="balanced">Balanced</option><option value="deep">Deep dive</option></select></label>
              </div>
              <label className="block text-xs font-medium">Model override<input className="field mt-2 font-mono text-xs" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Provider default" /><span className="mt-1.5 block text-[10px] text-[#898d80]">Leave blank to use the server default. Exact model availability depends on your account.</span></label>
              <Toggle label="Live web access" note="Allow chat to search when Web is enabled in the composer." checked={form.webEnabled} onChange={(webEnabled) => setForm({ ...form, webEnabled })} />
              <div className="rounded-xl border border-[#e0e1d7] bg-white p-4">
                <div className="flex items-end justify-between gap-4"><div><label htmlFor="autonomy-threshold" className="text-xs font-semibold">Autonomy threshold</label><p className="mt-1 text-[10px] text-[#85897b]">{autonomyLabel(form.actionThreshold)}</p></div><strong className="font-editorial text-3xl font-normal italic">{form.actionThreshold}</strong></div>
                <input id="autonomy-threshold" type="range" min="0" max="100" step="10" value={form.actionThreshold} onChange={(event) => setForm({ ...form, actionThreshold: Number(event.target.value) })} className="range-control mt-4 w-full" />
                <div className="mt-2 flex justify-between text-[9px] text-[#85897b]"><span>Always ask</span><span>Balanced · 60</span><span>Scoped autonomy</span></div>
                <p className="mt-3 text-[10px] leading-4 text-[#85897b]">Below the threshold: run immediately. At or above it: pause and ask whether to continue. Impact scores are visible on every action.</p>
              </div>
            </div>
            <div className="mt-7 border-t border-[#dedfd4] pt-6"><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#85897b]">Server connections</p><div className="mt-3 space-y-2">{state.providers.filter((provider) => provider.id !== "local").map((provider) => <div key={provider.id} className="flex items-center justify-between rounded-xl border border-[#e0e1d7] bg-white px-3 py-2.5 text-xs"><span className="flex items-center gap-2"><span className={`status-dot ${provider.available ? "bg-[#7ca239]" : "bg-[#c7c9bd]"}`} />{provider.label}</span><span className="max-w-[210px] truncate font-mono text-[9px] text-[#85897b]">{provider.detail}</span></div>)}</div><p className="mt-3 text-[10px] leading-5 text-[#85897b]">Keys are read from server environment variables and never sent to the browser. Restart the server after changing them.</p></div>
            {error && <p className="mt-5 rounded-xl bg-[#fff0eb] p-3 text-xs text-[#a44530]">{error}</p>}
            <div className="sticky bottom-0 -mx-6 mt-8 flex gap-3 border-t border-[#dedfd4] bg-[#f8f8f4]/95 px-6 py-4 backdrop-blur sm:-mx-8 sm:px-8"><button onClick={onClose} className="btn-light flex-1">Cancel</button><button onClick={() => void save()} disabled={saving} className="btn-dark flex-1">{saving ? "Saving…" : "Save settings"}</button></div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Toggle({ label, note, checked, onChange }: { label: string; note: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4 rounded-xl border border-[#e0e1d7] bg-white p-4"><div><p className="text-xs font-semibold">{label}</p><p className="mt-1 text-[10px] leading-4 text-[#85897b]">{note}</p></div><button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 flex-none rounded-full transition ${checked ? "bg-[#141610]" : "bg-[#cfd1c5]"}`}><motion.span animate={{ x: checked ? 22 : 3 }} className="absolute left-0 top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow" /></button></div>;
}
