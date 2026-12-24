"use client";

import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, BarChart3, Bot, BrainCircuit, Braces, CheckCircle2, Clock3, Database, Gauge, Globe2, Image as ImageIcon, Laptop, LayoutDashboard, LoaderCircle, MessageCircle, Play, Plus, Sparkles, Workflow, Zap } from "lucide-react";
import type { WorkspaceState, WorkspaceTab } from "@/lib/types";

type Props = { state: WorkspaceState; setTab: (tab: WorkspaceTab) => void; openConversation: (id: string) => void; openSettings: () => void; openPlaybook: (id: string) => void };
type Activity = { id: string; type: string; title: string; detail: string; date: string; status: string; tab: WorkspaceTab; conversationId?: string };

export function TodayPanel({ state, setTab, openConversation, openSettings, openPlaybook }: Props) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const enabledAgents = state.agents.filter((agent) => agent.enabled);
  const nextAgent = [...enabledAgents].filter((agent) => agent.nextRunAt).sort((a, b) => new Date(a.nextRunAt!).getTime() - new Date(b.nextRunAt!).getTime())[0];
  const pendingActions = state.actions.filter((action) => action.status === "pending");
  const activeRuns = state.agentRuns.filter((run) => run.status === "running");
  const completedModels = state.trainingJobs.filter((job) => job.status === "succeeded");
  const latestEvaluation = state.evaluations.find((run) => run.status === "completed");
  const activeProvider = state.providers.find((provider) => provider.id === state.settings.provider);
  const onlineDevices = state.devices.filter((device) => Date.now() - new Date(device.lastSeenAt).getTime() < 12_000);
  const activity: Activity[] = [
    ...state.conversations.slice(0, 5).map((item) => ({ id: `conversation-${item.id}`, type: "Conversation", title: item.title, detail: `${item.mode} workspace`, date: item.updatedAt, status: "Saved", tab: "chat" as WorkspaceTab, conversationId: item.id })),
    ...state.agentRuns.slice(0, 5).map((item) => ({ id: `run-${item.id}`, type: "Agent run", title: state.agents.find((agent) => agent.id === item.agentId)?.name ?? "Agent", detail: `${item.steps.filter((step) => step.status === "completed").length}/${item.steps.length} steps completed`, date: item.startedAt, status: item.status, tab: "agents" as WorkspaceTab })),
    ...state.media.slice(0, 4).map((item) => ({ id: `media-${item.id}`, type: item.kind === "image" ? "Image" : "Video", title: item.prompt, detail: `${item.provider} · ${item.model}`, date: item.createdAt, status: item.status, tab: "media" as WorkspaceTab })),
    ...state.trainingJobs.slice(0, 3).map((item) => ({ id: `training-${item.id}`, type: "Model training", title: state.datasets.find((dataset) => dataset.id === item.datasetId)?.name ?? "Dataset", detail: item.resultModel || item.provider, date: item.createdAt, status: item.status, tab: "models" as WorkspaceTab })),
    ...state.dataReports.slice(0, 3).map((item) => ({ id: `data-${item.id}`, type: "Data analysis", title: item.name, detail: `${item.rowCount.toLocaleString()} rows · ${item.columns.length} columns`, date: item.updatedAt, status: "Profiled", tab: "data" as WorkspaceTab })), 
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 8);
  const focus = [
    ...pendingActions.map((action) => ({ id: action.id, title: action.label, detail: `Impact ${action.riskScore} reached your threshold`, tab: "mac" as WorkspaceTab, action: "Review" })),
    ...state.trainingJobs.filter((job) => job.status === "pending").map((job) => ({ id: job.id, title: `Training paused: ${state.datasets.find((dataset) => dataset.id === job.datasetId)?.name ?? "Dataset"}`, detail: `${job.provider} needs your decision`, tab: "models" as WorkspaceTab, action: "Continue" })),
    ...state.agentRuns.filter((run) => run.status === "failed").slice(0, 2).map((run) => ({ id: run.id, title: `Agent needs attention: ${state.agents.find((agent) => agent.id === run.agentId)?.name ?? "Agent"}`, detail: run.error || "Run failed", tab: "agents" as WorkspaceTab, action: "Inspect" })),
  ].slice(0, 4);

  return <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f4f5ef] p-5 sm:p-7">
    <div className="mx-auto max-w-[1260px]">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#89907c]">{new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">{greeting}{state.settings.displayName ? `, ${state.settings.displayName}` : ""}.</h2><p className="mt-2 text-sm text-[#7b8370]">Your work, intelligence, and next decisions in one place.</p></div>
        <button onClick={() => setTab("chat")} className="btn-dark self-start"><Plus size={15} /> Ask Kairo anything</button>
      </div>

      <section className="hero-noise relative mt-6 overflow-hidden rounded-[26px] bg-[#171a14] p-6 text-white sm:p-8">
        <div className="hero-grid absolute inset-0 opacity-50" /><div className="absolute -right-20 -top-24 h-80 w-80 rounded-full border border-[#dfff68]/20 bg-[#dfff68]/[.06]" /><div className="animate-orbit absolute -right-4 -top-12 h-56 w-56 rounded-full border border-dashed border-[#dfff68]/20" />
        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.2fr_.8fr] lg:items-end">
          <div><div className="flex items-center gap-2 text-[9px] uppercase tracking-[.2em] text-[#dfff68]"><Zap size={13} /> Personal system online</div><h3 className="text-balance mt-4 max-w-xl text-3xl font-medium leading-[1.05] tracking-[-.04em] sm:text-4xl">Build, market, research, train, and automate—without losing the thread.</h3><p className="mt-4 max-w-lg text-xs leading-6 text-white/50">{activeProvider?.label ?? "Free AI"} is active with Human Index {state.settings.humanIndex}. Your workspace includes {state.knowledge.length} knowledge sources, {state.datasets.reduce((sum, dataset) => sum + dataset.examples.length, 0)} training examples, and {state.artifacts.length} saved artifacts.</p><div className="mt-6 flex flex-wrap gap-2"><button onClick={() => setTab("agents")} className="flex items-center gap-2 rounded-full bg-[#dfff68] px-4 py-2.5 text-[11px] font-semibold text-[#171a14]"><Play size={13} /> Run your agents</button><button onClick={() => setTab("playbooks")} className="flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[11px] text-white/75"><Workflow size={13} /> Open playbooks</button></div></div>
          <div className="grid grid-cols-2 gap-2"><DashboardMetric icon={Bot} label="Active agents" value={enabledAgents.length} detail={activeRuns.length ? `${activeRuns.length} running now` : nextAgent?.nextRunAt ? `Next ${relativeTime(nextAgent.nextRunAt)}` : "No run scheduled"} /><DashboardMetric icon={BrainCircuit} label="Trained models" value={completedModels.length} detail={latestEvaluation ? `${latestEvaluation.results.length} cases evaluated` : "Evaluation ready"} /><DashboardMetric icon={Database} label="Knowledge chunks" value={state.knowledge.reduce((sum, doc) => sum + doc.chunkCount, 0)} detail={`${state.knowledge.filter((doc) => doc.enabled).length} active sources`} /><DashboardMetric icon={Laptop} label="Mac connection" value={onlineDevices.length} detail={pendingActions.length ? `${pendingActions.length} decisions waiting` : "No actions waiting"} /></div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
        <section className="rounded-[22px] border border-[#dfe2d5] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Live workspace</p><h3 className="mt-1 text-sm font-semibold">Recent activity</h3></div><LayoutDashboard size={17} className="text-[#879373]" /></div><div className="mt-4 divide-y divide-[#eceee5]">{activity.map((item, index) => <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .035 }} key={item.id} onClick={() => item.conversationId ? openConversation(item.conversationId) : setTab(item.tab)} className="group flex w-full items-center gap-3 py-3 text-left"><ActivityIcon type={item.type} /><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{item.title}</p><p className="mt-1 truncate text-[9px] text-[#8b927e]">{item.type} · {item.detail}</p></div><div className="text-right"><span className={`block text-[8px] font-medium ${item.status.includes("failed") ? "text-[#a45d45]" : "text-[#73865b]"}`}>{item.status.replaceAll("_", " ")}</span><span className="mt-1 block text-[8px] text-[#a0a693]">{relativeTime(item.date)}</span></div><ArrowUpRight size={12} className="text-[#a2a994] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></motion.button>)}{!activity.length && <div className="py-12 text-center"><Sparkles size={23} className="mx-auto text-[#8b9873]" /><p className="mt-3 text-xs font-semibold">Your workspace is ready for its first idea.</p><button onClick={() => setTab("chat")} className="mt-3 text-[10px] font-semibold text-[#607747]">Start a conversation <ArrowRight size={11} className="inline" /></button></div>}</div></section>
        <section className="rounded-[22px] border border-[#dfe2d5] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Decision queue</p><h3 className="mt-1 text-sm font-semibold">Needs your attention</h3></div><span className="grid h-7 min-w-7 place-items-center rounded-full bg-[#f0f2e9] px-2 text-[10px]">{focus.length}</span></div><div className="mt-4 space-y-2">{focus.map((item) => <button key={item.id} onClick={() => setTab(item.tab)} className="w-full rounded-xl border border-[#e5e6dc] bg-[#fafaf6] p-3 text-left transition hover:border-[#b7c29f]"><div className="flex items-center gap-2"><Clock3 size={13} className="flex-none text-[#a18b4e]" /><p className="min-w-0 flex-1 truncate text-[10px] font-semibold">{item.title}</p><ChevronAction label={item.action} /></div><p className="mt-1 line-clamp-2 pl-5 text-[9px] leading-4 text-[#8b927e]">{item.detail}</p></button>)}{!focus.length && <div className="grid min-h-[190px] place-items-center rounded-xl bg-[#f2f5eb] p-6 text-center"><div><CheckCircle2 size={24} className="mx-auto text-[#79945c]" /><p className="mt-3 text-xs font-semibold">Nothing is blocked.</p><p className="mt-1 text-[10px] text-[#869176]">Your agents and actions are clear to continue.</p></div></div>}</div><button onClick={openSettings} className="mt-4 flex w-full items-center justify-between rounded-xl bg-[#1b1e18] p-3 text-left text-white"><span><span className="block text-[9px] text-white/40">Autonomy threshold</span><strong className="mt-1 block text-xs">{state.settings.actionThreshold} · Human {state.settings.humanIndex}</strong></span><Gauge size={16} className="text-[#dfff68]" /></button></section>
      </div>

      <section className="mt-5"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Start with momentum</p><h3 className="mt-1 text-sm font-semibold">Quick actions</h3></div></div><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{[
        { title: "Solve an incident", copy: "Rank causes, patch code, and verify the fix.", icon: Braces, tab: "playbooks" as WorkspaceTab, playbookId: "production-debug", color: "#e5eccf" },
        { title: "Build a campaign", copy: "Positioning, launch copy, and measurement.", icon: Workflow, tab: "playbooks" as WorkspaceTab, playbookId: "launch", color: "#f3e2d8" },
        { title: "Analyze your data", copy: "Statistics, anomalies, charts, and AI insight.", icon: BarChart3, tab: "data" as WorkspaceTab, color: "#e2ead6" },
        { title: "Create an asset", copy: "Text to image, video, and AI art direction.", icon: ImageIcon, tab: "media" as WorkspaceTab, color: "#dde9eb" },
        { title: "Train your model", copy: "Knowledge, datasets, evaluation, deployment.", icon: BrainCircuit, tab: "models" as WorkspaceTab, color: "#e7e1f0" },
      ].map((item) => { const Icon = item.icon; return <button key={item.title} onClick={() => "playbookId" in item && item.playbookId ? openPlaybook(item.playbookId) : setTab(item.tab)} className="group rounded-[20px] border border-[#dfe2d5] bg-white p-5 text-left transition hover:-translate-y-1 hover:shadow-[0_12px_30px_rgba(20,22,16,.07)]"><span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: item.color }}><Icon size={17} /></span><h4 className="mt-4 text-xs font-semibold">{item.title}</h4><p className="mt-2 text-[10px] leading-5 text-[#838a76]">{item.copy}</p><ArrowUpRight size={13} className="mt-4 text-[#9aa58a] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></button>; })}</div></section>
    </div>
  </div>;
}

function DashboardMetric({ icon: Icon, label, value, detail }: { icon: typeof Bot; label: string; value: number; detail: string }) {
  return <div className="rounded-2xl border border-white/10 bg-white/[.055] p-4 backdrop-blur"><Icon size={15} className="text-[#dfff68]" /><p className="mt-4 text-3xl font-medium tracking-[-.04em]">{value}</p><p className="mt-1 text-[9px] font-semibold text-white/70">{label}</p><p className="mt-1 text-[8px] leading-4 text-white/35">{detail}</p></div>;
}
function ActivityIcon({ type }: { type: string }) {
  const Icon = type === "Agent run" ? Bot : type === "Model training" ? BrainCircuit : type === "Data analysis" ? BarChart3 : type === "Image" || type === "Video" ? ImageIcon : type === "Conversation" ? MessageCircle : Globe2;
  return <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[#eff1e8] text-[#76865b]"><Icon size={14} /></span>;
}
function ChevronAction({ label }: { label: string }) { return <span className="flex items-center gap-1 text-[9px] font-semibold text-[#6a7c4e]">{label}<ArrowRight size={10} /></span>; }
function relativeTime(value: string) {
  const diff = new Date(value).getTime() - Date.now(); const absolute = Math.abs(diff); const minutes = Math.round(absolute / 60000);
  if (minutes < 1) return diff >= 0 ? "now" : "just now";
  if (minutes < 60) return diff >= 0 ? `in ${minutes}m` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60); if (hours < 24) return diff >= 0 ? `in ${hours}h` : `${hours}h ago`;
  const days = Math.round(hours / 24); return diff >= 0 ? `in ${days}d` : `${days}d ago`;
}
