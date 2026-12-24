"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCircuit, Check, ChevronRight, Database, Download, FileJson, FileUp, LoaderCircle, Play, Plus, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { api } from "@/components/client-api";
import { examplesJsonl, splitExamples, validateExamples } from "@/lib/training";
import type { Message, TrainingDataset, TrainingExample, TrainingJob, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

type Props = { view: "datasets" | "training"; state: WorkspaceState; reload: (quiet?: boolean) => Promise<void>; notify: (text: string, tone?: "success" | "error") => void };
const blankDataset = (): TrainingDataset => ({ id: "new", name: "Kairo expert style v1", description: "Reviewed examples for practical software development and marketing engineering answers.", baseModel: "gpt-4.1-mini-2025-04-14", examples: [], createdAt: "", updatedAt: "" });

export function TrainingStudio({ view, state, reload, notify }: Props) {
  return view === "datasets" ? <DatasetBuilder state={state} reload={reload} notify={notify} /> : <TrainingJobs state={state} reload={reload} notify={notify} />;
}

function DatasetBuilder({ state, reload, notify }: Omit<Props, "view">) {
  const [draft, setDraft] = useState<TrainingDataset>(state.datasets[0] ?? blankDataset());
  const [dirty, setDirty] = useState(false); const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(""); const [assistant, setAssistant] = useState(""); const [system, setSystem] = useState("");
  const [conversationId, setConversationId] = useState(""); const [documentId, setDocumentId] = useState(""); const [distilling, setDistilling] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null); const jsonlRef = useRef<HTMLInputElement>(null);
  const issues = useMemo(() => validateExamples(draft.examples), [draft.examples]);

  function update(values: Partial<TrainingDataset>) { setDraft((current) => ({ ...current, ...values })); setDirty(true); }
  function addExamples(examples: TrainingExample[]) {
    const existing = new Set(draft.examples.map((item) => `${item.user.trim()}\n${item.assistant.trim()}`.toLowerCase()));
    const unique: TrainingExample[] = [];
    for (const item of examples) {
      const key = `${item.user.trim()}\n${item.assistant.trim()}`.toLowerCase();
      if (!existing.has(key)) { existing.add(key); unique.push(item); }
    }
    if (!unique.length) { notify("Those examples are already in this dataset.", "error"); return; }
    update({ examples: [...draft.examples, ...unique].slice(0, 500) }); notify(`Added ${unique.length} unique examples. Review them before training.`);
  }
  function addManual() {
    if (!user.trim() || !assistant.trim()) { notify("Both user and assistant examples are required.", "error"); return; }
    addExamples([{ id: crypto.randomUUID(), user, assistant, system: system || undefined, source: "manual" }]); setUser(""); setAssistant(""); setSystem("");
  }
  async function save() {
    if (!draft.name.trim()) { notify("Name this dataset.", "error"); return; }
    setSaving(true);
    try {
      const result = await api<{ dataset: TrainingDataset }>("/api/datasets", { method: draft.id === "new" ? "POST" : "PATCH", body: JSON.stringify(draft) });
      setDraft(result.dataset); setDirty(false); await reload(true); notify("Dataset and reviewed examples saved.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save dataset.", "error"); }
    finally { setSaving(false); }
  }
  async function importConversation() {
    if (!conversationId) return;
    try {
      const data = await api<{ messages: Message[] }>(`/api/conversations?id=${conversationId}`);
      const examples: TrainingExample[] = [];
      for (let index = 0; index < data.messages.length - 1; index++) {
        const current = data.messages[index]; const next = data.messages[index + 1];
        if (current.role === "user" && next.role === "assistant" && !["local", "connection-error", "media-error"].includes(next.provider || "")) {
          examples.push({ id: crypto.randomUUID(), user: current.content.slice(0, 16_000), assistant: next.content.slice(0, 16_000), source: "conversation" }); index++;
        }
      }
      addExamples(examples);
    } catch (error) { notify(error instanceof Error ? error.message : "Conversation import failed.", "error"); }
  }
  async function distill() {
    if (!documentId) { notify("Choose a knowledge document first.", "error"); return; }
    setDistilling(true);
    try {
      const result = await api<{ examples: TrainingExample[]; provider: string }>("/api/knowledge/distill", { method: "POST", body: JSON.stringify({ documentId, count: 5, instruction: "Prefer practical questions and answers that demonstrate clear reasoning, implementation detail, and measurable marketing thinking." }) });
      addExamples(result.examples); notify(`Generated ${result.examples.length} candidate examples with ${result.provider}. They are synthetic and must be reviewed.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Distillation failed.", "error"); }
    finally { setDistilling(false); }
  }
  async function importJsonl(file: File) {
    try {
      const lines = (await file.text()).split(/\r?\n/).filter((line) => line.trim()).slice(0, 500);
      const examples = lines.flatMap((line): TrainingExample[] => {
        const parsed = JSON.parse(line) as { messages?: Array<{ role?: string; content?: string }> };
        if (!Array.isArray(parsed.messages)) return [];
        const userMessage = parsed.messages.find((message) => message.role === "user" && message.content);
        const assistantMessage = [...parsed.messages].reverse().find((message) => message.role === "assistant" && message.content);
        const systemMessage = parsed.messages.find((message) => message.role === "system" && message.content);
        return userMessage?.content && assistantMessage?.content ? [{ id: crypto.randomUUID(), user: userMessage.content.slice(0, 16_000), assistant: assistantMessage.content.slice(0, 16_000), system: systemMessage?.content?.slice(0, 4000), source: "imported" }] : [];
      });
      if (!examples.length) throw new Error("No valid chat messages were found in this JSONL file."); addExamples(examples);
    } catch (error) { notify(error instanceof Error ? error.message : "JSONL import failed.", "error"); }
    finally { if (jsonlRef.current) jsonlRef.current.value = ""; }
  }
  function exportJsonl() {
    const split = splitExamples(draft.examples);
    if (!split.train.length) { notify("Add examples before exporting.", "error"); return; }
    downloadText("train.jsonl", examplesJsonl(split.train), "application/jsonl");
    if (split.valid.length) downloadText("valid.jsonl", examplesJsonl(split.valid), "application/jsonl");
    else notify("Exported train.jsonl. Add at least 20 examples to create a held-out valid.jsonl split.");
  }
  async function remove() {
    if (draft.id === "new") { setDraft(blankDataset()); return; }
    if (!window.confirm(`Delete ${draft.name} and its training-job records?`)) return;
    await api(`/api/datasets?id=${draft.id}`, { method: "DELETE" }); await reload(true); setDraft(state.datasets.find((item) => item.id !== draft.id) ?? blankDataset()); notify("Dataset deleted.");
  }

  return <div className="grid gap-5 xl:grid-cols-[310px_minmax(0,1fr)]"><aside className="space-y-3"><button onClick={() => { setDraft(blankDataset()); setDirty(false); }} className="btn-dark w-full !rounded-xl"><Plus size={14} /> New dataset</button><div className="space-y-2">{state.datasets.map((dataset) => <button key={dataset.id} onClick={() => { if (dirty && !window.confirm("Replace unsaved dataset changes?")) return; setDraft(dataset); setDirty(false); }} className={`w-full rounded-2xl border p-4 text-left ${draft.id === dataset.id ? "border-[#a6b486] bg-[#f0f4e7]" : "border-[#e0e2d7] bg-white"}`}><div className="flex items-center gap-2"><Database size={13} className="text-[#7b885e]" /><span className="text-[11px] font-semibold">{dataset.name}</span><ChevronRight size={12} className="ml-auto" /></div><p className="mt-2 text-[9px] text-[#8b927e]">{dataset.examples.length} examples · {dataset.baseModel}</p></button>)}</div><div className="rounded-2xl bg-[#1b1e18] p-4 text-white"><Sparkles size={15} className="text-[#dfff68]" /><p className="mt-3 text-[10px] leading-5 text-white/50">Fine-tuning teaches patterns and behavior. It is not a reliable database for changing facts. Keep factual documents in Knowledge and use curated examples for style, reasoning structure, and repeated tasks.</p></div></aside>
    <div className="min-w-0 space-y-4"><section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Dataset editor</p><h3 className="mt-1 text-sm font-semibold">{draft.name}</h3></div><div className="flex gap-2"><button onClick={exportJsonl} className="btn-light !rounded-lg !px-3 !py-2 text-[9px]"><Download size={12} /> JSONL</button><button onClick={() => void save()} disabled={saving} className="btn-dark !rounded-lg !px-3 !py-2 text-[9px]">{saving ? <LoaderCircle size={12} className="animate-spin" /> : <Save size={12} />} Save</button><button onClick={() => void remove()} className="icon-btn !h-8 !w-8"><Trash2 size={13} /></button></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-semibold text-[#707864]">Name<input value={draft.name} onChange={(e) => update({ name: e.target.value })} className="field mt-2 text-[11px]" /></label><label className="text-[10px] font-semibold text-[#707864]">Base model<input value={draft.baseModel} onChange={(e) => update({ baseModel: e.target.value })} className="field mt-2 font-mono text-[10px]" /></label></div><label className="mt-3 block text-[10px] font-semibold text-[#707864]">Purpose<textarea value={draft.description} onChange={(e) => update({ description: e.target.value })} rows={2} className="field mt-2 resize-none text-[11px]" /></label><div className={`mt-4 rounded-xl p-3 text-[10px] leading-5 ${issues.length ? "bg-[#f7f1df] text-[#806d34]" : "bg-[#eaf2e3] text-[#557143]"}`}>{issues.length ? issues.map((issue) => <p key={issue}>• {issue}</p>) : <p className="flex items-center gap-2"><Check size={13} /> Validation passed: {draft.examples.length} unique, complete examples. A deterministic 90/10 split will be used.</p>}</div></section>
      <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><h3 className="text-xs font-semibold">Add and generate examples</h3><div className="mt-4 grid gap-3"><textarea value={user} onChange={(e) => setUser(e.target.value)} rows={2} placeholder="User request or problem…" className="field resize-y text-[11px]" /><textarea value={assistant} onChange={(e) => setAssistant(e.target.value)} rows={4} placeholder="Ideal assistant response, including the reasoning structure and deliverable you want repeated…" className="field resize-y text-[11px]" /><input value={system} onChange={(e) => setSystem(e.target.value)} placeholder="Optional shared system instruction" className="field text-[11px]" /><button onClick={addManual} className="btn-dark !rounded-xl"><Plus size={13} /> Add reviewed example</button></div><div className="mt-5 grid gap-3 border-t border-[#e5e7dc] pt-4 sm:grid-cols-2"><div className="rounded-xl bg-[#f2f4ed] p-3"><label className="text-[9px] font-semibold text-[#717a64]">Import a good conversation<select value={conversationId} onChange={(e) => setConversationId(e.target.value)} className="field mt-2 !py-2 text-[9px]"><option value="">Choose conversation</option>{state.conversations.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><button onClick={() => void importConversation()} disabled={!conversationId} className="mt-2 text-[9px] font-semibold text-[#647746]">Extract user → assistant pairs</button></div><div className="rounded-xl bg-[#f2f4ed] p-3"><label className="text-[9px] font-semibold text-[#717a64]">Distill a knowledge document<select value={documentId} onChange={(e) => setDocumentId(e.target.value)} className="field mt-2 !py-2 text-[9px]"><option value="">Choose document</option>{state.knowledge.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><button onClick={() => void distill()} disabled={!documentId || distilling} className="mt-2 flex items-center gap-1 text-[9px] font-semibold text-[#647746]">{distilling ? <LoaderCircle size={11} className="animate-spin" /> : <Wand2 size={11} />} Generate 5 candidates</button></div></div><input ref={jsonlRef} type="file" accept=".jsonl" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importJsonl(file); }} /><button onClick={() => jsonlRef.current?.click()} className="btn-light mt-3 w-full !rounded-xl !py-2 text-[9px]"><FileUp size={12} /> Import existing chat JSONL</button></section>
      <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Review examples · {draft.examples.length}</h3><span className="text-[9px] text-[#8b927e]">Synthetic candidates are marked</span></div><div className="thin-scroll mt-4 max-h-[540px] space-y-2 overflow-y-auto pr-1">{draft.examples.map((example, index) => <div key={example.id} className="rounded-xl border border-[#e3e5da]"><button onClick={() => setExpanded(expanded === example.id ? null : example.id)} className="flex w-full items-center gap-3 p-3 text-left"><span className="font-mono text-[9px] text-[#939a86]">{String(index + 1).padStart(2, "0")}</span><span className="min-w-0 flex-1 truncate text-[10px]">{example.user}</span><span className={`rounded-full px-2 py-1 text-[8px] ${example.source === "distilled" ? "bg-[#f4e8d3] text-[#8b6830]" : "bg-[#edf0e6] text-[#758160]"}`}>{example.source}</span><ChevronRight size={12} className={expanded === example.id ? "rotate-90" : ""} /></button>{expanded === example.id && <div className="grid gap-3 border-t border-[#e5e7dc] p-3"><label className="text-[9px] font-semibold text-[#7b836f]">User<textarea value={example.user} onChange={(e) => update({ examples: draft.examples.map((item) => item.id === example.id ? { ...item, user: e.target.value } : item) })} rows={3} className="field mt-1 text-[10px]" /></label><label className="text-[9px] font-semibold text-[#7b836f]">Assistant<textarea value={example.assistant} onChange={(e) => update({ examples: draft.examples.map((item) => item.id === example.id ? { ...item, assistant: e.target.value } : item) })} rows={6} className="field mt-1 text-[10px]" /></label><button onClick={() => update({ examples: draft.examples.filter((item) => item.id !== example.id) })} className="flex items-center gap-1 text-[9px] text-[#a45d48]"><Trash2 size={11} /> Remove example</button></div>}</div>)}{!draft.examples.length && <p className="rounded-xl border border-dashed border-[#d7dbca] p-8 text-center text-[10px] leading-5 text-[#8d9480]">Start with manual examples, import a strong conversation, or distill candidates from a knowledge document. Nothing trains until you save and start a job.</p>}</div></section>
    </div>
  </div>;
}

function FuseAdapter({ job, state, reload, notify }: { job: TrainingJob; state: WorkspaceState; reload: (quiet?: boolean) => Promise<void>; notify: Props["notify"] }) {
  const [savePath, setSavePath] = useState(`${String(job.options.adapterPath)}-fused`);
  const [busy, setBusy] = useState(false);
  const actions = state.actions.filter((action) => action.kind === "fuse" && action.payload.trainingJobId === job.id);
  const latest = actions[0];
  async function fuse() {
    setBusy(true);
    try { await api("/api/training/fuse", { method: "POST", body: JSON.stringify({ trainingJobId: job.id, savePath }) }); await reload(true); notify("Standalone model fusion action created. Its real status is shown below."); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not create fusion action.", "error"); }
    finally { setBusy(false); }
  }
  async function continueFuse() {
    if (!latest) return;
    await api("/api/mac", { method: "POST", body: JSON.stringify({ operation: "approve", id: latest.id }) });
    await reload(true); notify("Fusion continued on your Mac.");
  }
  return <div className="mt-3 border-t border-[#d6e0cd] pt-3"><p className="text-[9px] font-semibold text-[#5f734b]">Package a standalone model</p><div className="mt-2 flex gap-2"><input value={savePath} onChange={(e) => setSavePath(e.target.value)} className="field !py-2 font-mono text-[8px]" /><button onClick={() => void fuse()} disabled={busy || !savePath} className="btn-light flex-none !rounded-lg !px-3 !py-2 text-[9px]">{busy ? <LoaderCircle size={11} className="animate-spin" /> : <Play size={11} />} Fuse</button></div>{latest && <div className="mt-2 rounded-lg bg-white/60 p-2 text-[9px] text-[#66765a]"><p>Latest fusion: <strong>{latest.status}</strong></p>{latest.status === "pending" && <button onClick={() => void continueFuse()} className="mt-1 font-semibold text-[#4e6735]">Continue at autonomy threshold</button>}{latest.status === "completed" && <p className="mt-1 break-all font-mono">Standalone model: {String(latest.payload.savePath)}</p>}{latest.status === "failed" && <p className="mt-1 text-[#a34e38]">{String(latest.result?.error || "Fusion failed")}</p>}</div>}</div>;
}

function TrainingJobs({ state, reload, notify }: Omit<Props, "view">) {
  const [datasetId, setDatasetId] = useState(state.datasets[0]?.id ?? ""); const dataset = state.datasets.find((item) => item.id === datasetId);
  const [provider, setProvider] = useState<"openai" | "mlx">("openai"); const [busy, setBusy] = useState(false);
  const [baseModel, setBaseModel] = useState(dataset?.baseModel ?? "gpt-4.1-mini-2025-04-14"); const [suffix, setSuffix] = useState("kairo-expert");
  const [deviceId, setDeviceId] = useState(state.devices[0]?.id ?? ""); const [dataDir, setDataDir] = useState("~/Projects/kairo-training/data"); const [adapterPath, setAdapterPath] = useState("~/Projects/kairo-training/adapters");
  const [mlxModel, setMlxModel] = useState("mlx-community/Llama-3.2-1B-Instruct-4bit"); const [iters, setIters] = useState(200); const [learningRate, setLearningRate] = useState(0.00001); const [numLayers, setNumLayers] = useState(8);
  const activeIds = state.trainingJobs.filter((job) => job.remoteId && !["succeeded", "failed", "cancelled"].includes(job.status)).map((job) => job.id).join(",");
  const fuseActive = state.actions.some((action) => action.kind === "fuse" && ["queued", "running"].includes(action.status));
  useEffect(() => { if (!fuseActive) return; const timer = window.setInterval(() => { void reload(true); }, 5000); return () => window.clearInterval(timer); }, [fuseActive, reload]);
  useEffect(() => { if (!activeIds) return; const timer = window.setInterval(async () => { try { await Promise.all(activeIds.split(",").map((id) => api(`/api/training/status?id=${id}`))); await reload(true); } catch { /* retry on next interval */ } }, 10_000); return () => window.clearInterval(timer); }, [activeIds, reload]);

  async function start() {
    if (!dataset) { notify("Create and save a dataset first.", "error"); return; }
    setBusy(true);
    try {
      if (provider === "openai") await api("/api/training/openai", { method: "POST", body: JSON.stringify({ datasetId, baseModel, suffix }) });
      else await api("/api/training/mlx", { method: "POST", body: JSON.stringify({ datasetId, deviceId, dataDir, adapterPath, baseModel: mlxModel, iters, learningRate, numLayers }) });
      await reload(true); notify(provider === "openai" ? "Real OpenAI fine-tuning job submitted." : "MLX training action created. Its autonomy status is shown below.");
    } catch (error) { notify(error instanceof Error ? error.message : "Training could not start.", "error"); await reload(true); }
    finally { setBusy(false); }
  }
  async function continueJob(job: TrainingJob) { if (!job.remoteId) return; await api("/api/mac", { method: "POST", body: JSON.stringify({ operation: "approve", id: job.remoteId }) }); await reload(true); notify("Training continued. The Mac companion will start it on the next poll."); }
  async function switchToModel(job: TrainingJob) { if (!job.resultModel) return; await api("/api/state", { method: "PATCH", body: JSON.stringify({ provider: "openai", model: job.resultModel }) }); await reload(true); notify("Fine-tuned model is now active for chat."); }
  function exportForMlx() { if (!dataset) return; const split = splitExamples(dataset.examples); downloadText("train.jsonl", examplesJsonl(split.train), "application/jsonl"); if (split.valid.length) downloadText("valid.jsonl", examplesJsonl(split.valid), "application/jsonl"); }

  return <div className="grid gap-5 xl:grid-cols-[390px_minmax(0,1fr)]"><section className="h-fit rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center gap-2"><BrainCircuit size={17} className="text-[#74834f]" /><h3 className="text-sm font-semibold">Start a real training run</h3></div><label className="mt-4 block text-[10px] font-semibold text-[#707864]">Reviewed dataset<select value={datasetId} onChange={(e) => { setDatasetId(e.target.value); const next = state.datasets.find((item) => item.id === e.target.value); if (next) setBaseModel(next.baseModel); }} className="field mt-2 text-[10px]"><option value="">Choose dataset</option>{state.datasets.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.examples.length}</option>)}</select></label>{dataset && <p className="mt-2 text-[9px] leading-4 text-[#8b927e]">{validateExamples(dataset.examples).length ? "Dataset needs review before training." : `${dataset.examples.length} examples pass local validation.`}</p>}<div className="mt-4 flex rounded-xl bg-[#eff1e9] p-1">{(["openai", "mlx"] as const).map((item) => <button key={item} onClick={() => setProvider(item)} className={`flex-1 rounded-lg px-3 py-2 text-[10px] font-semibold ${provider === item ? "bg-white shadow-sm" : "text-[#7f8772]"}`}>{item === "openai" ? "Hosted OpenAI" : "Free Mac MLX LoRA"}</button>)}</div>{provider === "openai" ? <div className="mt-4"><label className="text-[10px] font-semibold text-[#707864]">Fine-tunable base model<input value={baseModel} onChange={(e) => setBaseModel(e.target.value)} className="field mt-2 font-mono text-[10px]" /></label><label className="mt-3 block text-[10px] font-semibold text-[#707864]">Result suffix<input value={suffix} onChange={(e) => setSuffix(e.target.value)} className="field mt-2 font-mono text-[10px]" /></label><p className="mt-3 text-[9px] leading-4 text-[#8b927e]">Uploads train.jsonl and optional valid.jsonl, then creates an actual fine-tuning job. OpenAI training and later inference charges apply.</p></div> : <div className="mt-4 space-y-3"><label className="block text-[10px] font-semibold text-[#707864]">Apple Silicon Mac<select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className="field mt-2 text-[10px]"><option value="">Choose a connected Mac</option>{state.devices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="block text-[10px] font-semibold text-[#707864]">MLX base model<input value={mlxModel} onChange={(e) => setMlxModel(e.target.value)} className="field mt-2 font-mono text-[9px]" /></label><div className="grid grid-cols-2 gap-2"><label className="text-[10px] font-semibold text-[#707864]">Data folder<input value={dataDir} onChange={(e) => setDataDir(e.target.value)} className="field mt-2 font-mono text-[9px]" /></label><label className="text-[10px] font-semibold text-[#707864]">Adapter folder<input value={adapterPath} onChange={(e) => setAdapterPath(e.target.value)} className="field mt-2 font-mono text-[9px]" /></label></div><div className="grid grid-cols-3 gap-2"><label className="text-[9px] text-[#707864]">Iterations<input type="number" value={iters} onChange={(e) => setIters(Number(e.target.value))} className="field mt-1 !p-2 text-[10px]" /></label><label className="text-[9px] text-[#707864]">Learn rate<input type="number" step="0.000001" value={learningRate} onChange={(e) => setLearningRate(Number(e.target.value))} className="field mt-1 !p-2 text-[10px]" /></label><label className="text-[9px] text-[#707864]">LoRA layers<input type="number" value={numLayers} onChange={(e) => setNumLayers(Number(e.target.value))} className="field mt-1 !p-2 text-[10px]" /></label></div><button onClick={exportForMlx} disabled={!dataset} className="btn-light w-full !rounded-xl !py-2 text-[9px]"><Download size={12} /> Download train/valid files</button><p className="text-[9px] leading-4 text-[#8b927e]">Place the downloaded files in the shared data folder. Install with python3 -m pip install -U &quot;mlx-lm[train]&quot;. The companion validates paths and executes python3 -m mlx_lm.lora with shell disabled.</p></div>}<button onClick={() => void start()} disabled={busy || !dataset || (provider === "mlx" && !deviceId)} className="btn-dark mt-5 w-full !rounded-xl">{busy ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />} Start {provider === "openai" ? "hosted fine-tune" : "MLX training"}</button></section>
    <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center justify-between"><div><p className="text-[9px] uppercase tracking-[.16em] text-[#8b927e]">Actual provider state</p><h3 className="mt-1 text-sm font-semibold">Training job ledger</h3></div><span className="text-[9px] text-[#8b927e]">Polls every 10 seconds</span></div><div className="mt-4 space-y-3">{state.trainingJobs.map((job) => { const datasetName = state.datasets.find((item) => item.id === job.datasetId)?.name ?? "Deleted dataset"; const running = !["succeeded", "failed", "cancelled"].includes(job.status); return <article key={job.id} className="rounded-2xl border border-[#e2e4d9] bg-[#fbfbf8] p-4"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-xl ${job.status === "succeeded" ? "bg-[#e5efdf] text-[#547044]" : job.status === "failed" ? "bg-[#f8e6df] text-[#a34e38]" : "bg-[#ecefe4] text-[#74805e]"}`}>{running ? <LoaderCircle size={14} className={job.status === "running" || job.status === "uploading" ? "animate-spin" : ""} /> : job.status === "succeeded" ? <Check size={14} /> : <FileJson size={14} />}</span><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{datasetName}</p><p className="mt-1 font-mono text-[8px] text-[#919886]">{job.provider} · {job.remoteId || "preparing provider job"}</p></div><span className="rounded-full bg-[#ecefe4] px-2 py-1 text-[8px] uppercase tracking-wider text-[#6f7b5b]">{job.status}</span></div>{job.status === "pending" && job.provider === "mlx" && <div className="mt-3 rounded-xl bg-[#f5eedb] p-3"><p className="text-[10px] leading-4 text-[#7f6a33]">Impact 90 reached your autonomy threshold. Review the dataset and paths, then continue or stop in Mac Actions.</p><button onClick={() => void continueJob(job)} className="btn-dark mt-2 !rounded-lg !py-2 text-[9px]">Continue training</button></div>}{job.error && <p className="mt-3 rounded-xl bg-[#f8e6df] p-3 text-[10px] leading-5 text-[#a34e38]">{job.error}</p>}{job.resultModel && <div className="mt-3 rounded-xl bg-[#eaf2e3] p-3"><p className="break-all font-mono text-[9px] text-[#567043]">{job.resultModel}</p>{job.provider === "openai" ? <button onClick={() => void switchToModel(job)} className="btn-dark mt-2 !rounded-lg !py-2 text-[9px]">Use fine-tuned model</button> : <><p className="mt-2 text-[9px] leading-4 text-[#66765a]">The adapter is saved on your Mac. Test it with python3 -m mlx_lm.generate --model {String(job.options.baseModel)} --adapter-path {String(job.options.adapterPath)} --prompt &quot;Your evaluation prompt&quot;</p><FuseAdapter job={job} state={state} reload={reload} notify={notify} /></>}</div>}{job.options.actionResult != null && <details className="mt-3"><summary className="cursor-pointer text-[9px] text-[#7e8870]">Training process result</summary><pre className="thin-scroll mt-2 max-h-48 overflow-auto rounded-xl bg-[#1c2019] p-3 font-mono text-[8px] leading-4 text-[#dbe5ce]">{JSON.stringify(job.options.actionResult, null, 2)}</pre></details>}</article>; })}{!state.trainingJobs.length && <div className="grid min-h-[360px] place-items-center rounded-2xl border border-dashed border-[#d7dbca] p-8 text-center"><div><BrainCircuit size={26} className="mx-auto text-[#85916e]" /><p className="mt-3 text-xs font-semibold">No training has been simulated.</p><p className="mt-2 max-w-sm text-[10px] leading-5 text-[#8b927e]">Submit a reviewed dataset to create a hosted fine-tuning job or a real MLX action. Remote IDs, status, errors, and resulting models will appear here.</p></div></div>}</div></section>
  </div>;
}
