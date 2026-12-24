"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowDown, ArrowUp, Bot, Check, ChevronRight, Clock3, Copy, Globe2, LoaderCircle, Play, Plus, RotateCcw, Save, Sparkles, Trash2, Webhook, Workflow } from "lucide-react";
import { api } from "@/components/client-api";
import { agentTemplates } from "@/lib/agent-templates";
import type { Agent, AgentRun, AgentStep, WorkspaceState, AgentDesign } from "@/lib/types";

type Props = { state: WorkspaceState; reload: (quiet?: boolean) => Promise<void>; notify: (text: string, tone?: "success" | "error") => void; focusAgentId?: string | null; designSeed?: { design: AgentDesign; version: number } | null };
const schedules = [{ value: 0, label: "Manual only" }, { value: 15, label: "Every 15 minutes" }, { value: 60, label: "Hourly" }, { value: 360, label: "Every 6 hours" }, { value: 1440, label: "Daily" }, { value: 10080, label: "Weekly" }];
function blankAgent(): Agent {
  return { id: "new", name: "Untitled agent", description: "A custom research and reasoning workflow.", category: "custom", input: "Describe the product, project, audience, or problem this agent should work on.", enabled: false, scheduleMinutes: 0, triggerToken: null, nextRunAt: null, lastRunAt: null, createdAt: "", updatedAt: "", steps: [
    { id: "initial-reason-step", type: "reason", name: "Analyze the objective", prompt: "Analyze this objective and produce a practical, specific deliverable: {{input}}", onError: "stop", config: { mode: "think" } },
    { id: "initial-artifact-step", type: "artifact", name: "Save the result", prompt: "{{agent}} — {{date}}", onError: "stop", config: { language: "markdown" } },
  ] };
}

export function AgentStudio({ state, reload, notify, focusAgentId, designSeed }: Props) {
  const [draft, setDraft] = useState<Agent>(state.agents[0] ?? blankAgent());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [showDesigner, setShowDesigner] = useState(false);
  const [designIntent, setDesignIntent] = useState("");
  const [designing, setDesigning] = useState(false);
  const runs = state.agentRuns.filter((run) => run.agentId === draft.id);
  const selectedRun = runs.find((run) => run.id === selectedRunId) ?? runs[0];
  const activeRuns = state.agentRuns.some((run) => run.status === "running");

  useEffect(() => { setOrigin(window.location.origin); }, []);
  useEffect(() => {
    if (!designSeed) return;
    applyDesign(designSeed.design);
  }, [designSeed]);
  useEffect(() => {
    if (!focusAgentId) return;
    const focused = state.agents.find((agent) => agent.id === focusAgentId);
    if (focused) { setDraft(focused); setDirty(false); setSelectedRunId(""); }
  }, [focusAgentId]);
  useEffect(() => {
    if (!activeRuns) return;
    const timer = window.setInterval(() => { void reload(true); }, 4000);
    return () => window.clearInterval(timer);
  }, [activeRuns, reload]);

  function applyDesign(design: AgentDesign) {
    setDraft({ ...blankAgent(), ...design }); setDirty(true); setSelectedRunId(""); setShowDesigner(false); notify("AI draft generated. Review every step before saving or running.");
  }
  async function designWithAI() {
    if (!designIntent.trim()) return;
    setDesigning(true);
    try { const result = await api<{ design: AgentDesign; provider: string }>("/api/agents/design", { method: "POST", body: JSON.stringify({ goal: designIntent }) }); applyDesign(result.design); setDesignIntent(""); }
    catch (error) { notify(error instanceof Error ? error.message : "Agent design failed.", "error"); }
    finally { setDesigning(false); }
  }
  function update(values: Partial<Agent>) { setDraft((current) => ({ ...current, ...values })); setDirty(true); }
  function updateStep(id: string, values: Partial<AgentStep>) { update({ steps: draft.steps.map((step) => step.id === id ? { ...step, ...values } : step) }); }
  function move(index: number, direction: -1 | 1) {
    const next = [...draft.steps]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]]; update({ steps: next });
  }
  function selectAgent(agent: Agent) {
    if (dirty && !window.confirm("Replace unsaved agent changes?")) return;
    setDraft(agent); setDirty(false); setSelectedRunId("");
  }
  async function save(): Promise<Agent | null> {
    setSaving(true);
    try {
      const result = await api<{ agent: Agent }>("/api/agents", { method: draft.id === "new" ? "POST" : "PATCH", body: JSON.stringify(draft) });
      setDraft(result.agent); setDirty(false); await reload(true); notify("Agent workflow and schedule saved."); return result.agent;
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save agent.", "error"); return null; }
    finally { setSaving(false); }
  }
  async function runNow() {
    const agent = await save(); if (!agent) return;
    setRunning(true); setSelectedRunId("");
    try {
      const result = await api<{ run: AgentRun }>("/api/agents/run", { method: "POST", body: JSON.stringify({ agentId: agent.id, input: agent.input }) });
      setSelectedRunId(result.run.id); await reload(true); notify(`Agent finished with status: ${result.run.status}.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Agent run failed.", "error"); await reload(true); }
    finally { setRunning(false); }
  }
  async function rotateToken() {
    if (draft.id === "new" || !window.confirm("Rotate this trigger URL? External systems using the old URL will stop working.")) return;
    try { const result = await api<{ agent: Agent }>("/api/agents/token", { method: "POST", body: JSON.stringify({ agentId: draft.id }) }); setDraft(result.agent); await reload(true); notify("Inbound trigger URL rotated."); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not rotate token.", "error"); }
  }

  async function remove() {
    if (draft.id === "new") { setDraft(blankAgent()); return; }
    if (!window.confirm(`Delete ${draft.name} and all of its runs?`)) return;
    await api(`/api/agents?id=${draft.id}`, { method: "DELETE" }); await reload(true);
    setDraft(state.agents.find((agent) => agent.id !== draft.id) ?? blankAgent()); setDirty(false); notify("Agent deleted.");
  }

  return <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f8f8f4] p-5 sm:p-7">
    <div className="mx-auto max-w-[1260px]">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Autonomous workflows / Evidence at every step</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Give Kairo work to finish.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#777b6e]">Compose research, reasoning, media, artifacts, and delivery into durable agents. Run them manually or schedule real executions.</p></div>
        <div className="flex gap-2"><button onClick={() => setShowDesigner(true)} className="btn-light"><Sparkles size={14} /> Design with AI</button><button onClick={() => setShowTemplates(!showTemplates)} className="btn-light"><Sparkles size={14} /> Templates</button><button onClick={() => { setDraft(blankAgent()); setDirty(false); }} className="btn-dark"><Plus size={14} /> New agent</button></div>
      </div>
      <AnimatePresence>{showTemplates && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden"><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{agentTemplates.map((template) => <button key={template.id} onClick={() => { const base = blankAgent(); setDraft({ ...base, name: template.name, description: template.description, category: template.category, input: template.input, steps: template.steps.map((step) => ({ ...step, id: crypto.randomUUID(), config: { ...step.config } })) }); setDirty(true); setShowTemplates(false); }} className="rounded-2xl border border-[#dfe2d5] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#aab690]"><Workflow size={15} className="text-[#778751]" /><span className="mt-3 block text-[11px] font-semibold">{template.name}</span><span className="mt-1 block text-[9px] leading-4 text-[#838a76]">{template.description}</span><span className="mt-3 block text-[8px] uppercase tracking-wider text-[#8b937c]">{template.steps.length} steps · {template.category}</span></button>)}</div></motion.div>}</AnimatePresence>

      <AnimatePresence>{showDesigner && <><motion.button aria-label="Close AI designer" onClick={() => setShowDesigner(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-[#11140f]/50 backdrop-blur-sm" /><motion.div initial={{ opacity: 0, y: 20, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} className="fixed left-1/2 top-1/2 z-[75] w-[calc(100%-32px)] max-w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-[26px] border border-white/10 bg-[#1a1e17] p-6 text-white shadow-2xl sm:p-8"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#dfff68] text-[#171a14]"><Sparkles size={19} /></span><h3 className="mt-5 text-2xl font-medium tracking-[-.035em]">Describe the outcome.<br /><span className="font-editorial italic text-[#dfff68]">Kairo designs the workflow.</span></h3><p className="mt-3 text-xs leading-6 text-white/45">The AI returns an editable draft only. Nothing saves or runs until you review the steps and choose to continue.</p><textarea value={designIntent} onChange={(event) => setDesignIntent(event.target.value)} rows={6} className="mt-5 w-full resize-none rounded-2xl border border-white/10 bg-white/[.055] p-4 text-sm leading-6 text-white outline-none placeholder:text-white/25" placeholder="Every Monday, research our three competitors and produce an evidence-based positioning brief with changes, opportunities, and experiments…" /><div className="mt-4 flex justify-end gap-2"><button onClick={() => setShowDesigner(false)} className="rounded-full border border-white/15 px-4 py-2.5 text-xs text-white/60">Cancel</button><button onClick={() => void designWithAI()} disabled={designing || !designIntent.trim()} className="flex items-center gap-2 rounded-full bg-[#dfff68] px-5 py-2.5 text-xs font-semibold text-[#171a14] disabled:opacity-40">{designing ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}{designing ? "Designing…" : "Generate editable draft"}</button></div></motion.div></>}</AnimatePresence>

      <div className="mt-6 grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside><p className="mb-2 px-1 text-[9px] font-semibold uppercase tracking-[.16em] text-[#8b927e]">Your agents · {state.agents.length}</p><div className="space-y-2">{state.agents.map((agent) => { const latest = state.agentRuns.find((run) => run.agentId === agent.id); return <button key={agent.id} onClick={() => selectAgent(agent)} className={`w-full rounded-2xl border p-4 text-left ${draft.id === agent.id ? "border-[#a5b486] bg-[#f0f4e7]" : "border-[#e0e2d7] bg-white"}`}><div className="flex items-center gap-2"><Bot size={14} className="text-[#778751]" /><span className="min-w-0 flex-1 truncate text-[11px] font-semibold">{agent.name}</span><ChevronRight size={12} /></div><p className="mt-2 line-clamp-2 text-[9px] leading-4 text-[#858c78]">{agent.description}</p><div className="mt-3 flex items-center justify-between text-[8px] text-[#8c947e]"><span>{agent.scheduleMinutes ? schedules.find((item) => item.value === agent.scheduleMinutes)?.label : "Manual"}</span><span className={latest?.status === "failed" ? "text-[#a45c44]" : ""}>{latest?.status ?? "never run"}</span></div></button>; })}{!state.agents.length && <p className="rounded-xl border border-dashed border-[#d7dbca] p-5 text-center text-[10px] leading-5 text-[#8b927e]">No saved agents. Start from a template or build your own.</p>}</div><div className="mt-4 rounded-2xl bg-[#1b1e18] p-4 text-white"><Clock3 size={15} className="text-[#dfff68]" /><p className="mt-3 text-[10px] leading-5 text-white/45">Kairo checks schedules every minute while the workspace is open. For always-on execution, call POST /api/agents/tick from an external cron worker. If CRON_SECRET is set, send it as the bearer token.</p></div></aside>

        <div className="min-w-0 space-y-5">
          <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2"><input value={draft.name} onChange={(e) => update({ name: e.target.value })} className="min-w-0 flex-1 bg-transparent text-xl font-semibold tracking-[-.03em] outline-none" /><button onClick={() => void runNow()} disabled={saving || running || !draft.steps.length} className="btn-dark !rounded-xl">{running ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}{running ? "Running…" : "Save & run"}</button><button onClick={() => void save()} disabled={saving} className="btn-light !rounded-xl">{saving ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />} Save</button><button onClick={() => void remove()} className="icon-btn"><Trash2 size={15} /></button></div>
            <textarea value={draft.description} onChange={(e) => update({ description: e.target.value })} rows={2} className="mt-3 w-full resize-none bg-transparent text-[11px] leading-5 text-[#7c8470] outline-none" placeholder="What does this agent accomplish?" />
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_190px_130px]"><label className="text-[10px] font-semibold text-[#707864]">Persistent input / context<textarea value={draft.input} onChange={(e) => update({ input: e.target.value })} rows={4} className="field mt-2 resize-y text-[10px] font-normal leading-5" /></label><label className="text-[10px] font-semibold text-[#707864]">Schedule<select value={draft.scheduleMinutes} onChange={(e) => { const minutes = Number(e.target.value); update({ scheduleMinutes: minutes, enabled: minutes > 0 ? draft.enabled : false }); }} className="field mt-2 text-[10px]">{schedules.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>{draft.nextRunAt && <span className="mt-2 block text-[9px] font-normal text-[#8b927e]">Next: {new Date(draft.nextRunAt).toLocaleString()}</span>}</label><div><p className="text-[10px] font-semibold text-[#707864]">Automation</p><button role="switch" aria-checked={draft.enabled} onClick={() => { if (!draft.scheduleMinutes) { update({ scheduleMinutes: 60, enabled: true }); } else update({ enabled: !draft.enabled }); }} className={`mt-2 flex w-full items-center gap-2 rounded-xl border p-3 text-[10px] ${draft.enabled ? "border-[#a8b78b] bg-[#edf3e4]" : "border-[#e0e2d7]"}`}><span className={`grid h-6 w-6 place-items-center rounded-lg ${draft.enabled ? "bg-[#1a1d17] text-[#dfff68]" : "bg-[#e2e5d9]"}`}><Check size={12} /></span>{draft.enabled ? "Enabled" : "Paused"}</button></div></div>
          </section>

          <section className="rounded-[22px] border border-[#dfe1d6] bg-[#eef1e7] p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#738451]"><Webhook size={15} /></span><div className="min-w-0 flex-1"><h3 className="text-[11px] font-semibold">Inbound webhook trigger</h3><p className="mt-1 text-[9px] leading-4 text-[#818975]">POST JSON with an optional input field to run this agent from any external system.</p></div>{draft.triggerToken && <div className="flex gap-2"><button onClick={async () => { await navigator.clipboard.writeText(`${origin}/api/agents/trigger/${draft.triggerToken}`); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }} className="btn-light !rounded-lg !px-3 !py-2 text-[9px]">{copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy URL"}</button><button onClick={() => void rotateToken()} className="icon-btn !h-8 !w-8" title="Rotate trigger token"><RotateCcw size={13} /></button></div>}</div>{draft.triggerToken ? <p className="mt-3 truncate rounded-xl bg-white px-3 py-2 font-mono text-[8px] text-[#77836a]">{origin}/api/agents/trigger/{draft.triggerToken}</p> : <p className="mt-3 text-[9px] text-[#8a927d]">Save this agent to generate its private trigger URL.</p>}</section>

          <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Execution graph</p><h3 className="mt-1 text-sm font-semibold">{draft.steps.length} ordered steps</h3></div><button onClick={() => update({ steps: [...draft.steps, { id: crypto.randomUUID(), type: "reason", name: "New reasoning step", prompt: "Build on the current context: {{previous}}", onError: "stop", config: { mode: "think" } }] })} disabled={draft.steps.length >= 10} className="btn-light !rounded-lg !px-3 !py-2 text-[9px]"><Plus size={12} /> Add step</button></div><div className="mt-4 space-y-3">{draft.steps.map((step, index) => <motion.article layout key={step.id} className="relative rounded-2xl border border-[#e1e4d8] bg-[#fafbf7] p-4">{index < draft.steps.length - 1 && <span className="absolute -bottom-4 left-7 h-4 w-px bg-[#c5cdb7]" />}<div className="flex flex-wrap items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1a1d17] font-mono text-[9px] text-[#dfff68]">{index + 1}</span><select value={step.type} onChange={(e) => updateStep(step.id, { type: e.target.value as AgentStep["type"], prompt: "", config: e.target.value === "reason" ? { mode: "think" } : {} })} className="rounded-lg border border-[#dfe2d5] bg-white px-2 py-1.5 text-[9px]"><option value="research">Live research</option><option value="reason">AI reasoning</option><option value="artifact">Save artifact</option><option value="image">Generate image</option><option value="webhook">Send webhook</option><option value="mac_notify">Mac notification</option></select><input value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} className="min-w-[140px] flex-1 bg-transparent text-[11px] font-semibold outline-none" /><div className="flex"><button onClick={() => move(index, -1)} disabled={index === 0} className="icon-btn !h-7 !w-7 disabled:opacity-20"><ArrowUp size={12} /></button><button onClick={() => move(index, 1)} disabled={index === draft.steps.length - 1} className="icon-btn !h-7 !w-7 disabled:opacity-20"><ArrowDown size={12} /></button><button onClick={() => update({ steps: draft.steps.filter((item) => item.id !== step.id) })} className="icon-btn !h-7 !w-7"><Trash2 size={12} /></button></div></div><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_160px]"><label className="text-[9px] font-semibold text-[#7a8270]">{step.type === "research" ? "Search query" : step.type === "reason" ? "Model instruction" : step.type === "artifact" ? "Artifact title" : step.type === "image" ? "Image prompt" : step.type === "mac_notify" ? "Notification message" : "Webhook URL (or use field at right)"}<textarea value={step.prompt} onChange={(e) => updateStep(step.id, { prompt: e.target.value })} rows={step.type === "reason" || step.type === "image" ? 4 : 2} className="field mt-1 resize-y text-[10px] font-normal leading-5" placeholder={step.type === "reason" ? "Use {{input}}, {{previous}}, {{agent}}, and {{date}}" : ""} /></label><div className="space-y-2">{step.type === "mac_notify" && <label className="block text-[9px] text-[#7a8270]">Target Mac<select value={step.config.deviceId || ""} onChange={(e) => updateStep(step.id, { config: { ...step.config, deviceId: e.target.value } })} className="field mt-1 !py-2 text-[9px]"><option value="">Choose device</option>{state.devices.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>}<label className="block text-[9px] text-[#7a8270]">Run condition<select value={step.config.condition || "always"} onChange={(e) => updateStep(step.id, { config: { ...step.config, condition: e.target.value } })} className="field mt-1 !py-2 text-[9px]"><option value="always">Always run</option><option value="previous_contains">Previous contains</option><option value="previous_not_contains">Previous excludes</option><option value="input_contains">Input contains</option><option value="sources_at_least">Minimum sources</option></select></label>{step.config.condition && step.config.condition !== "always" && <label className="block text-[9px] text-[#7a8270]">{step.config.condition === "sources_at_least" ? "Source count" : "Match text"}<input value={step.config.value || ""} onChange={(e) => updateStep(step.id, { config: { ...step.config, value: e.target.value } })} className="field mt-1 !p-2 text-[9px]" placeholder={step.config.condition === "sources_at_least" ? "3" : "required phrase"} /></label>}{step.type === "reason" && <label className="block text-[9px] text-[#7a8270]">Reasoning mode<select value={step.config.mode || "think"} onChange={(e) => updateStep(step.id, { config: { ...step.config, mode: e.target.value } })} className="field mt-1 !py-2 text-[9px]"><option value="think">Think</option><option value="code">Code</option><option value="research">Research</option><option value="create">Create</option></select></label>}{step.type === "image" && <label className="block text-[9px] text-[#7a8270]">Ratio<select value={step.config.ratio || "16:9"} onChange={(e) => updateStep(step.id, { config: { ...step.config, ratio: e.target.value } })} className="field mt-1 !py-2 text-[9px]"><option>16:9</option><option>1:1</option><option>9:16</option><option>4:3</option></select></label>}{step.type === "webhook" && <><label className="block text-[9px] text-[#7a8270]">Public HTTPS URL<input value={step.config.url || ""} onChange={(e) => updateStep(step.id, { config: { ...step.config, url: e.target.value } })} className="field mt-1 !p-2 font-mono text-[8px]" placeholder="https://hooks.slack.com/…" /></label><label className="block text-[9px] text-[#7a8270]">Credential env name<input value={step.config.credentialEnv || ""} onChange={(e) => updateStep(step.id, { config: { ...step.config, credentialEnv: e.target.value.toUpperCase() } })} className="field mt-1 !p-2 font-mono text-[8px]" placeholder="AGENT_WEBHOOK_TOKEN" /></label></>}<label className="block text-[9px] text-[#7a8270]">On failure<select value={step.onError} onChange={(e) => updateStep(step.id, { onError: e.target.value as "stop" | "continue" })} className="field mt-1 !py-2 text-[9px]"><option value="stop">Stop run</option><option value="continue">Record & continue</option></select></label></div></div></motion.article>)}</div></section>

          <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Actual execution</p><h3 className="mt-1 text-sm font-semibold">Run history and evidence</h3></div>{runs.length > 0 && <select value={selectedRun?.id ?? ""} onChange={(e) => setSelectedRunId(e.target.value)} className="rounded-lg border border-[#dfe2d5] bg-white px-2 py-2 text-[9px]">{runs.map((run) => <option key={run.id} value={run.id}>{new Date(run.startedAt).toLocaleString()} · {run.status}</option>)}</select>}</div>{selectedRun ? <RunEvidence run={selectedRun} agent={draft} /> : <div className="mt-4 grid min-h-[220px] place-items-center rounded-2xl border border-dashed border-[#d7dbca] p-6 text-center"><div><Bot size={25} className="mx-auto text-[#85916e]" /><p className="mt-3 text-xs font-semibold">No run has been fabricated.</p><p className="mt-2 max-w-sm text-[10px] leading-5 text-[#8b927e]">Save and run this agent to see live step states, sources, outputs, errors, and delivery receipts.</p></div></div>}</section>
        </div>
      </div>
    </div>
  </div>;
}

function RunEvidence({ run, agent }: { run: AgentRun; agent: Agent }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return <div className="mt-4"><div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f0f2e9] p-3 text-[10px] text-[#707b60]"><span className={`status-dot ${run.status === "failed" ? "bg-[#b35d45]" : run.status === "running" ? "animate-pulse-dot bg-[#b29a45]" : "bg-[#71934d]"}`} /><strong>{run.status}</strong><span>{run.trigger}</span><span>·</span><span>{new Date(run.startedAt).toLocaleString()}</span>{run.finishedAt && <span>· {Math.max(1, Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000))}s</span>}</div>{run.error && <p className="mt-3 rounded-xl bg-[#f8e6df] p-3 text-[10px] text-[#a34e38]">{run.error}</p>}<div className="mt-4 space-y-2">{run.steps.map((result, index) => { const step = agent.steps.find((item) => item.id === result.id); return <div key={result.id} className="rounded-xl border border-[#e2e4d9]"><button onClick={() => setExpanded(expanded === result.id ? null : result.id)} className="flex w-full items-center gap-3 p-3 text-left"><span className="font-mono text-[9px] text-[#929a85]">{index + 1}</span>{result.status === "running" ? <LoaderCircle size={13} className="animate-spin text-[#879364]" /> : result.status === "completed" ? <Check size={13} className="text-[#69854a]" /> : <Globe2 size={13} className="text-[#a17451]" />}<span className="min-w-0 flex-1 truncate text-[10px] font-semibold">{step?.name ?? result.id}</span><span className="text-[8px] uppercase tracking-wider text-[#87917a]">{result.status}</span><ChevronRight size={12} className={expanded === result.id ? "rotate-90" : ""} /></button>{expanded === result.id && <div className="border-t border-[#e5e7dc] p-3">{result.error && <p className="text-[10px] text-[#a34e38]">{result.error}</p>}{result.output && <pre className="thin-scroll max-h-64 overflow-auto whitespace-pre-wrap font-sans text-[10px] leading-5 text-[#68745b]">{result.output}</pre>}{result.metadata && <pre className="mt-2 overflow-auto rounded-lg bg-[#f1f3ec] p-2 font-mono text-[8px] text-[#7c866e]">{JSON.stringify(result.metadata, null, 2)}</pre>}</div>}</div>; })}</div>{run.sources.length > 0 && <details className="mt-4 rounded-xl bg-[#eef3ed] p-3"><summary className="cursor-pointer text-[10px] font-semibold text-[#5f775c]">{run.sources.length} live sources</summary><div className="mt-2 space-y-1">{run.sources.map((source, index) => <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="block truncate text-[9px] text-[#667b5f]">[{index + 1}] {source.title}</a>)}</div></details>}{run.output && <div className="markdown mt-5 border-t border-[#e5e7dc] pt-5"><ReactMarkdown remarkPlugins={[remarkGfm]}>{run.output}</ReactMarkdown></div>}<div className="mt-4 flex items-center gap-2 text-[9px] text-[#8b927e]"><Webhook size={12} />Run ID: {run.id}</div></div>;
}
