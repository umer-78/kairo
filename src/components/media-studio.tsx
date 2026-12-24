"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  Clapperboard,
  Download,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Video,
  Wand2,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { Artifact, MediaJob, WorkspaceState } from "@/lib/types";
import { downloadText } from "@/lib/utils";

const styles = ["Editorial photograph", "Cinematic realism", "Minimal 3D render", "Analog film still", "Bold graphic poster", "Architectural concept"];
const cameras = ["Auto — director chooses", "Slow cinematic push-in", "Smooth orbital shot", "Handheld tracking shot", "Locked-off tripod", "Crane reveal", "Macro detail pan"];
const defaultPrompt = "A solitary lighthouse on a dark basalt coast at blue hour, a small warm light in the keeper’s window";
type WorkflowData = Record<string, { class_type?: string; inputs?: Record<string, unknown> }>;

export function MediaStudio({ state, reload, notify }: {
  state: WorkspaceState;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
}) {
  const [tab, setTab] = useState<"image" | "video">("image");
  const [engine, setEngine] = useState<"ai" | "local">("ai");
  const [provider, setProvider] = useState<"free" | "replicate" | "openai">("free");
  const [videoProvider, setVideoProvider] = useState<"pollinations" | "replicate" | "comfyui">("pollinations");
  const [videoModel, setVideoModel] = useState<"seedance" | "veo">("seedance");
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [negativePrompt, setNegativePrompt] = useState("blurry, distorted anatomy, flicker, text, logos");
  const [ratio, setRatio] = useState("16:9");
  const [style, setStyle] = useState(styles[1]);
  const [camera, setCamera] = useState(cameras[0]);
  const [seed, setSeed] = useState(42);
  const [duration, setDuration] = useState(6);
  const [busy, setBusy] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [enhancing, setEnhancing] = useState("");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [localSvg, setLocalSvg] = useState("");
  const [localMotionVersion, setLocalMotionVersion] = useState(0);
  const [scenes, setScenes] = useState(() => shotPlan(defaultPrompt));
  const [workflow, setWorkflow] = useState<WorkflowData | null>(null);
  const [workflowName, setWorkflowName] = useState("");
  const [comfyUrl, setComfyUrl] = useState(state.defaults.comfyUrl);
  const [promptNodeId, setPromptNodeId] = useState("6");
  const [promptField, setPromptField] = useState("text");
  const [seedNodeId, setSeedNodeId] = useState("3");
  const workflowFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const savedWorkflow = window.localStorage.getItem("kairo.comfy.workflow");
      const savedName = window.localStorage.getItem("kairo.comfy.name");
      if (savedWorkflow) setWorkflow(JSON.parse(savedWorkflow) as WorkflowData);
      if (savedName) setWorkflowName(savedName);
      const savedSettings = JSON.parse(window.localStorage.getItem("kairo.comfy.settings") ?? "null") as { url?: string; promptNode?: string; promptField?: string; seedNode?: string } | null;
      if (savedSettings?.url) setComfyUrl(savedSettings.url);
      if (savedSettings?.promptNode) setPromptNodeId(savedSettings.promptNode);
      if (savedSettings?.promptField) setPromptField(savedSettings.promptField);
      if (savedSettings?.seedNode) setSeedNodeId(savedSettings.seedNode);
    } catch { /* Invalid local workflow data is ignored rather than executed. */ }
  }, []);
  useEffect(() => {
    if (workflow) window.localStorage.setItem("kairo.comfy.workflow", JSON.stringify(workflow));
    if (workflowName) window.localStorage.setItem("kairo.comfy.name", workflowName);
  }, [workflow, workflowName]);
  useEffect(() => {
    window.localStorage.setItem("kairo.comfy.settings", JSON.stringify({ url: comfyUrl, promptNode: promptNodeId, promptField, seedNode: seedNodeId }));
  }, [comfyUrl, promptNodeId, promptField, seedNodeId]);

  const processingIds = state.media.filter((job) => job.status === "processing" && job.remoteId).map((job) => job.id).join(",");
  useEffect(() => {
    if (!processingIds) return;
    const timer = window.setInterval(async () => {
      try {
        await Promise.all(processingIds.split(",").map((id) => api(`/api/media/status?id=${id}`)));
        await reload(true);
      } catch { /* Keep the last confirmed status; the next poll can recover. */ }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [processingIds, reload]);

  const relevantJobs = state.media.filter((job) => job.kind === tab);
  const selectedJob = relevantJobs.find((job) => job.id === selectedJobId) ?? relevantJobs[0] ?? null;

  function changeTab(next: "image" | "video") {
    setTab(next); setSelectedJobId(null); setLocalSvg(""); setEngine("ai");
  }

  async function generate() {
    setGenerationError("");
    if (prompt.trim().length < 3) { notify("Describe what you want to create.", "error"); return; }
    if (engine === "local" && tab === "image") {
      setLocalSvg(createPosterSvg(prompt, ratio, style, seed)); setSelectedJobId(null);
      notify("Original SVG poster rendered locally. No AI provider was used."); return;
    }
    if (engine === "local" && tab === "video") {
      setLocalMotionVersion((version) => version + 1);
      notify("Motion preview restarted from your current shot plan. Use Render WebM to export it."); return;
    }
    if (tab === "video" && videoProvider === "comfyui" && !workflow) {
      notify("Import your API-format ComfyUI workflow before starting a local render.", "error"); return;
    }
    setBusy(true); setGenerationError("");
    try {
      const localComfy = tab === "video" && videoProvider === "comfyui";
      const endpoint = localComfy ? "/api/media/comfy" : `/api/media/${tab}`;
      const response = await api<{ job: MediaJob }>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          prompt: tab === "video" ? `${prompt}\nShot plan: ${scenes.join(" | ")}` : prompt,
          ratio, style, duration, seed, camera, negativePrompt,
          provider: tab === "image" ? provider : videoProvider,
          model: videoModel,
          ...(localComfy ? { baseUrl: comfyUrl, workflow, promptNodeId, promptField, seedNodeId } : {}),
        }),
      });
      setSelectedJobId(response.job.id); await reload(true);
      notify(response.job.status === "completed" ? `${tab === "image" ? "Image" : "Video"} generated successfully.` : "Generation queued. Kairo will poll the real job until an output exists.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Generation failed.";
      setGenerationError(message); notify(message, "error");
    } finally { setBusy(false); }
  }

  async function enhance(target: "image" | "video" | "storyboard") {
    if (!prompt.trim()) { notify("Write a concept first.", "error"); return; }
    setEnhancing(target);
    try {
      const result = await api<{ text: string; provider: string }>("/api/media/enhance", {
        method: "POST",
        body: JSON.stringify({ prompt, target, style, ratio, duration, camera }),
      });
      if (target === "storyboard") {
        const shots = result.text.split(/\n+/).map((line) => line.replace(/^(?:shot\s*)?\d+[.):\-]\s*/i, "").replace(/^[-*]\s*/, "").trim()).filter((line) => line.length > 18).slice(0, 3);
        if (shots.length !== 3) throw new Error("The model did not return three usable shots. Try the enhancement again.");
        setScenes(shots);
      } else setPrompt(result.text.replace(/^['"]|['"]$/g, ""));
      notify(`${target === "storyboard" ? "Storyboard" : "Prompt"} enhanced by ${result.provider}. Review it before generating.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Prompt enhancement failed.", "error"); }
    finally { setEnhancing(""); }
  }

  async function importWorkflow(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as WorkflowData;
      if (!parsed || Array.isArray(parsed) || !Object.keys(parsed).length) throw new Error("This is not an API-format workflow object.");
      const valid = Object.values(parsed).every((node) => node && typeof node === "object" && typeof node.class_type === "string");
      if (!valid) throw new Error("Use ComfyUI → Export Workflow (API), not the visual editor JSON.");
      setWorkflow(parsed); setWorkflowName(file.name); notify(`Loaded ${Object.keys(parsed).length} ComfyUI nodes. Confirm prompt and seed node IDs.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not import workflow.", "error"); }
    finally { if (workflowFileRef.current) workflowFileRef.current.value = ""; }
  }

  async function saveStoryboard() {
    const brief = `# ${prompt}\n\n- Format: ${tab === "image" ? "Still image" : "Video"}\n- Aspect ratio: ${ratio}\n- Direction: ${style}\n- Seed: ${seed}\n- Camera: ${camera}\n- Negative direction: ${negativePrompt}\n- Engine: ${tab === "image" ? provider : videoProvider}\n${tab === "video" ? `- Duration: ${duration} seconds\n\n## Shot plan\n${scenes.map((scene, index) => `${index + 1}. ${scene}`).join("\n")}` : ""}\n`;
    try {
      await api<{ artifact: Artifact }>("/api/artifacts", { method: "POST", body: JSON.stringify({ title: `Creative brief — ${prompt.slice(0, 70)}`, content: brief, language: "markdown", kind: tab === "video" ? "storyboard" : "document" }) });
      await reload(true); notify("Creative brief saved as an artifact.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save brief.", "error"); }
  }

  async function saveLocalImage() {
    if (!localSvg) return;
    try {
      await api("/api/artifacts", { method: "POST", body: JSON.stringify({ title: `Poster — ${prompt.slice(0, 70)}.svg`, content: localSvg, language: "svg", kind: "image" }) });
      await reload(true); notify("Editable SVG saved to Code Lab.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save SVG.", "error"); }
  }

  return (
    <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f7f7f2] p-5 sm:p-7">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Visual Studio / Prompt to asset</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Make the idea visible.</h2></div>
          <div className="flex rounded-full border border-[#dcdfd2] bg-white p-1">{(["image", "video"] as const).map((item) => <button key={item} onClick={() => changeTab(item)} className={`flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-medium transition ${tab === item ? "bg-[#141610] text-white" : "text-[#7e8373]"}`}>{item === "image" ? <ImageIcon size={14} /> : <Video size={14} />}{item === "image" ? "Image" : "Video"}</button>)}</div>
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-[370px_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5">
              <div className="flex rounded-xl bg-[#f0f1eb] p-1">{(["ai", "local"] as const).map((item) => <button key={item} onClick={() => setEngine(item)} className={`flex-1 rounded-lg px-3 py-2 text-[10px] font-semibold transition ${engine === item ? "bg-white shadow-sm" : "text-[#8a8f7e]"}`}>{item === "ai" ? "AI generation" : tab === "image" ? "Local SVG renderer" : "Local motion draft"}</button>)}</div>
              {engine === "ai" && <div className="mt-4 grid grid-cols-2 gap-2">
                {tab === "image" ? <label className="col-span-2 text-[10px] font-medium text-[#777d6c]">Image engine<select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className="field mt-2 !py-2 text-[11px]"><option value="free">Free Flux · no key</option><option value="replicate">Replicate · {state.defaults.replicateAvailable ? state.defaults.imageModel : "key needed"}</option><option value="openai">OpenAI · {state.defaults.openAIImageAvailable ? "connected" : "key needed"}</option></select></label> : <>
                  <label className="text-[10px] font-medium text-[#777d6c]">Video engine<select value={videoProvider} onChange={(e) => setVideoProvider(e.target.value as typeof videoProvider)} className="field mt-2 !py-2 text-[10px]"><option value="pollinations">Pollinations</option><option value="replicate">Replicate</option><option value="comfyui">Local ComfyUI · $0</option></select></label>
                  <label className="text-[10px] font-medium text-[#777d6c]">Model{videoProvider === "pollinations" ? <select value={videoModel} onChange={(e) => setVideoModel(e.target.value as typeof videoModel)} className="field mt-2 !py-2 text-[10px]"><option value="seedance">Seedance</option><option value="veo">Veo</option></select> : <input value={videoProvider === "replicate" ? state.defaults.videoModel : "Your workflow"} readOnly className="field mt-2 !py-2 text-[9px] text-[#888]" />}</label>
                </>}
              </div>}
              <div className="mt-5 flex items-center justify-between"><label htmlFor="media-prompt" className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#818676]">{tab === "image" ? "Image prompt" : "Film concept"}</label><button onClick={() => void enhance(tab)} disabled={Boolean(enhancing)} className="flex items-center gap-1 text-[9px] font-semibold text-[#64763a]">{enhancing === tab ? <LoaderCircle size={11} className="animate-spin" /> : <Wand2 size={11} />} Enhance with AI</button></div>
              <textarea id="media-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} className="field mt-2 resize-none text-[12px] font-normal normal-case leading-5 tracking-normal" />
              {engine === "ai" && <label className="mt-3 block text-[10px] font-medium text-[#777d6c]">Avoid / negative direction<textarea value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} rows={2} className="field mt-2 resize-none text-[10px] leading-4" /></label>}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="text-[10px] font-medium text-[#777d6c]">Aspect ratio<select value={ratio} disabled={tab === "video" && videoProvider === "comfyui" && engine === "ai"} onChange={(e) => setRatio(e.target.value)} className="field mt-2 !py-2 text-[11px] disabled:opacity-50"><option>16:9</option><option>9:16</option><option>1:1</option><option>4:3</option><option>3:4</option>{tab === "video" && <option>21:9</option>}</select></label>
                <label className="text-[10px] font-medium text-[#777d6c]">Art direction<select value={style} onChange={(e) => setStyle(e.target.value)} className="field mt-2 !py-2 text-[11px]">{styles.map((item) => <option key={item}>{item}</option>)}</select></label>
              </div>
              {engine === "ai" && tab === "video" && <label className="mt-3 block text-[10px] font-medium text-[#777d6c]">Camera direction<select value={camera} onChange={(e) => setCamera(e.target.value)} className="field mt-2 !py-2 text-[11px]">{cameras.map((item) => <option key={item}>{item}</option>)}</select></label>}
              {(engine === "local" || (tab === "image" && provider !== "openai") || (tab === "video" && videoProvider === "comfyui")) ? <div className="mt-4 flex items-end gap-2"><label className="flex-1 text-[10px] font-medium text-[#777d6c]">Reproducible seed<input type="number" min="0" max="2147483647" value={seed} onChange={(e) => setSeed(Number(e.target.value))} className="field mt-2 !py-2 font-mono text-[11px]" /></label><button onClick={() => { const values = new Uint32Array(1); window.crypto.getRandomValues(values); setSeed(values[0] % 2_147_483_647); }} className="btn-light !rounded-xl !px-3 !py-2.5 text-[10px]">New seed</button></div> : <p className="mt-4 rounded-xl bg-[#f2f3ec] p-3 text-[9px] leading-4 text-[#858b7a]">This provider controls randomness. Adjust the prompt or run another generation for a variation.</p>}
              {tab === "video" && (videoProvider !== "comfyui" || engine === "local" ? <label className="mt-5 block text-[10px] font-medium text-[#777d6c]"><span className="flex justify-between">Duration <strong>{duration} seconds</strong></span><input type="range" min={videoProvider === "pollinations" && engine === "ai" ? "2" : "4"} max={engine === "local" ? "12" : videoProvider === "replicate" ? "15" : "10"} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="range-control mt-4 w-full" /></label> : <p className="mt-4 rounded-xl bg-[#f2f3ec] p-3 text-[10px] leading-4 text-[#7f8574]">Duration, frames, FPS, and dimensions come from your ComfyUI workflow.</p>)}
              {engine === "ai" && tab === "video" && videoProvider === "comfyui" && <div className="mt-4 rounded-2xl border border-[#dfe2d4] bg-[#f5f7ef] p-4"><input ref={workflowFileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importWorkflow(file); }} /><button onClick={() => workflowFileRef.current?.click()} className="btn-light w-full !rounded-xl !py-2 text-[10px]"><FileText size={12} />{workflow ? `Replace ${workflowName}` : "Import API workflow JSON"}</button>{workflow && <p className="mt-2 text-[9px] text-[#6f7d58]">{Object.keys(workflow).length} nodes loaded · saved in this browser</p>}<label className="mt-3 block text-[9px] text-[#777d6c]">ComfyUI address<input value={comfyUrl} onChange={(e) => setComfyUrl(e.target.value)} className="field mt-1 !py-2 font-mono text-[9px]" /></label><div className="mt-2 grid grid-cols-3 gap-2"><label className="text-[9px] text-[#777d6c]">Prompt node<input value={promptNodeId} onChange={(e) => setPromptNodeId(e.target.value)} className="field mt-1 !p-2 font-mono text-[9px]" /></label><label className="text-[9px] text-[#777d6c]">Text field<input value={promptField} onChange={(e) => setPromptField(e.target.value)} className="field mt-1 !p-2 font-mono text-[9px]" /></label><label className="text-[9px] text-[#777d6c]">Seed node<input value={seedNodeId} onChange={(e) => setSeedNodeId(e.target.value)} className="field mt-1 !p-2 font-mono text-[9px]" /></label></div><p className="mt-3 text-[9px] leading-4 text-[#818875]">Export Workflow (API) in ComfyUI. Kairo injects your prompt and seed, queues /prompt, polls /history, and reads the saved output. Open-weight models are free; hardware and model downloads are required. 127.0.0.1 means the Kairo server, so when Kairo is hosted remotely set COMFYUI_BASE_URL to a trusted reachable ComfyUI server.</p></div>}
              <button onClick={() => void generate()} disabled={busy || !prompt.trim()} className="btn-dark mt-5 w-full !rounded-xl !py-3">{busy ? <LoaderCircle size={15} className="animate-spin" /> : engine === "ai" ? <Wand2 size={15} /> : tab === "image" ? <Sparkles size={15} /> : <Clapperboard size={15} />}{busy ? "Generating for real…" : engine === "ai" ? `Generate ${tab}` : tab === "image" ? "Render local SVG" : "Update motion preview"}</button>
              {generationError && <div className="mt-3 rounded-xl border border-[#eccdc0] bg-[#fff1eb] p-3 text-[10px] leading-5 text-[#9d4c35]" role="alert">{generationError}</div>}
              <p className="mt-3 text-[9px] leading-4 text-[#909586]">{engine === "local" ? tab === "image" ? "Algorithmic vector artwork, not AI imagery." : "A silent WebM recorded locally with Canvas and MediaRecorder." : tab === "image" && provider === "free" ? "Free anonymous Pollinations tier: no key, shared per-IP limits, best-effort availability, and a small provider logo." : tab === "image" ? "Uses your selected hosted provider; account charges may apply." : videoProvider === "pollinations" ? "Seedance/Veo through Pollinations. Video uses an account key or its free credit balance; no unlimited-free claim." : videoProvider === "replicate" ? `${state.defaults.videoModel} on Replicate. Hosted charges apply.` : "Open-weight generation on your ComfyUI server. No per-generation fee from Kairo."}</p>
            </section>

            {tab === "video" && <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Editable three-shot plan</h3><div className="flex gap-3"><button onClick={() => void enhance("storyboard")} disabled={Boolean(enhancing)} className="flex items-center gap-1 text-[9px] font-semibold text-[#5f7433]">{enhancing === "storyboard" ? <LoaderCircle size={10} className="animate-spin" /> : <Wand2 size={10} />} AI storyboard</button><button onClick={() => setScenes(shotPlan(prompt))} className="text-[9px] text-[#6f7d4c]">Template</button></div></div><div className="mt-4 space-y-3">{scenes.map((scene, index) => <label key={index} className="flex items-start gap-3"><span className="mt-2 grid h-6 w-6 flex-none place-items-center rounded-lg bg-[#edf0e4] font-mono text-[9px]">0{index + 1}</span><textarea value={scene} onChange={(e) => setScenes(scenes.map((item, i) => i === index ? e.target.value : item))} rows={2} className="field resize-none !p-2.5 text-[10px] leading-4" /></label>)}</div><button onClick={() => void saveStoryboard()} className="btn-light mt-4 w-full !rounded-xl !py-2"><Save size={13} /> Save creative brief</button></section>}
            {tab === "image" && <button onClick={() => void saveStoryboard()} className="btn-light w-full !rounded-xl"><FileText size={13} /> Save creative brief</button>}
          </div>

          <div className="min-w-0">
            <section className="overflow-hidden rounded-[24px] bg-[#191c17] shadow-[0_20px_55px_rgba(20,22,16,.12)]">
              <div className="flex h-12 items-center justify-between border-b border-white/10 px-4 text-white"><div className="flex items-center gap-2 text-[10px] text-white/55"><span className="status-dot bg-[#dfff68]" />{engine === "ai" ? "Provider output" : "Local render"}</div><span className="font-mono text-[9px] text-white/35">{ratio} · {style}</span></div>
              <div className="grid min-h-[480px] place-items-center p-4 sm:p-7">
                {tab === "image" && localSvg && engine === "local" ? <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(localSvg)}`} alt={`Locally rendered poster for ${prompt}`} className="max-h-[520px] w-auto max-w-full rounded-lg shadow-2xl" /> :
                  tab === "video" && engine === "local" ? <MotionDraft key={localMotionVersion} scenes={scenes} prompt={prompt} ratio={ratio} duration={duration} styleName={style} seed={seed} notify={notify} /> :
                    selectedJob ? <JobResult job={selectedJob} /> : <div className="max-w-sm p-8 text-center text-white"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-white/15 bg-white/5">{tab === "image" ? <ImageIcon size={25} className="text-[#dfff68]" /> : <Clapperboard size={25} className="text-[#dfff68]" />}</div><h3 className="mt-5 text-lg font-medium">Your canvas is ready.</h3><p className="mt-2 text-xs leading-6 text-white/45">Configure the idea, then generate. Output appears only after a real provider response or local render.</p></div>}
              </div>
              {(selectedJob?.resultUrl && engine === "ai") || (localSvg && engine === "local" && tab === "image") ? <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-3"><button onClick={() => { if (localSvg && engine === "local") downloadText("kairo-poster.svg", localSvg, "image/svg+xml"); else if (selectedJob?.resultUrl) window.open(selectedJob.resultUrl, "_blank", "noopener,noreferrer"); }} className="flex items-center gap-2 rounded-lg bg-[#dfff68] px-3 py-2 text-[10px] font-semibold text-[#141610]"><Download size={13} /> {engine === "local" ? "Download SVG" : "Open full asset"}</button>{engine === "local" && <button onClick={() => void saveLocalImage()} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-[10px] text-white"><Save size={13} /> Save to Code Lab</button>}<span className="ml-auto pr-2 text-[9px] text-white/35">{engine === "local" ? "Scalable vector · editable source" : `${selectedJob?.provider} · ${selectedJob?.model}`}</span></div> : null}
            </section>

            <div className="mt-5"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Generation history</h3><span className="text-[9px] text-[#919687]">Persisted in PostgreSQL</span></div><div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">{relevantJobs.map((job) => <button key={job.id} onClick={() => { setSelectedJobId(job.id); setEngine("ai"); }} className={`w-[150px] flex-none overflow-hidden rounded-xl border bg-white text-left transition ${selectedJob?.id === job.id && engine === "ai" ? "border-[#8f9b69]" : "border-[#dfe1d6]"}`}><div className="grid h-[80px] place-items-center overflow-hidden bg-[#e7e9df]">{job.resultUrl && job.kind === "image" ? <img src={job.resultUrl} alt="" className="h-full w-full object-cover" /> : job.resultUrl ? <Video size={20} className="text-[#7f8772]" /> : job.status === "processing" ? <LoaderCircle size={17} className="animate-spin text-[#899275]" /> : <RefreshCw size={17} className="text-[#b77a64]" />}</div><div className="p-2.5"><p className="truncate text-[9px] font-medium">{job.prompt}</p><p className="mt-1 text-[8px] uppercase tracking-wider text-[#969b8c]">{job.status} · {job.provider}</p></div></button>)}{!relevantJobs.length && <p className="rounded-xl border border-dashed border-[#d7dacb] px-5 py-4 text-[10px] text-[#929788]">No {tab} jobs yet. Your provider outputs will collect here.</p>}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function JobResult({ job }: { job: MediaJob }) {
  if (job.status === "processing") return <div className="text-center text-white"><LoaderCircle size={30} className="mx-auto animate-spin text-[#dfff68]" /><h3 className="mt-5 text-lg">Provider is generating</h3><p className="mt-2 max-w-sm text-xs leading-6 text-white/45">This is the actual remote job state. Kairo checks the provider every five seconds; no invented progress bar.</p><p className="mt-4 font-mono text-[9px] text-white/30">Job {job.remoteId}</p></div>;
  if (job.status === "failed") return <div className="max-w-md text-center text-white"><RefreshCw size={26} className="mx-auto text-[#ff9b82]" /><h3 className="mt-4">Generation failed</h3><p className="mt-2 text-xs leading-5 text-[#ffae99]">{job.error || "The provider did not return an asset."}</p></div>;
  if (!job.resultUrl) return null;
  return job.kind === "image" || job.options.mediaType === "image" ? <img src={job.resultUrl} alt={job.prompt} className="max-h-[520px] w-auto max-w-full rounded-lg object-contain shadow-2xl" /> : <video src={job.resultUrl} controls playsInline className="max-h-[520px] w-auto max-w-full rounded-lg shadow-2xl" />;
}

function MotionDraft({ scenes, prompt, ratio, duration, styleName, seed, notify }: { scenes: string[]; prompt: string; ratio: string; duration: number; styleName: string; seed: number; notify: PropsNotify }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [time, setTime] = useState(0);
  const [videoUrl, setVideoUrl] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const dimensions = useMemo(() => ratioDimensions(ratio), [ratio]);

  const videoUrlRef = useRef("");
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { videoUrlRef.current = videoUrl; }, [videoUrl]);
  useEffect(() => () => {
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = dimensions[0]; canvas.height = dimensions[1];
    const context = canvas.getContext("2d");
    if (!context) return;
    let frame = 0; let previous = performance.now(); let lastUi = 0;
    const draw = (now: number) => {
      const delta = Math.min(.05, (now - previous) / 1000); previous = now;
      if (playingRef.current) {
        timeRef.current += delta;
        if (timeRef.current >= duration) {
          if (recorderRef.current?.state === "recording") timeRef.current = duration;
          else timeRef.current = 0;
        }
      }
      drawMotionFrame(context, canvas.width, canvas.height, timeRef.current, duration, scenes, prompt, styleName, seed);
      if (now - lastUi > 100) { setTime(timeRef.current); lastUi = now; }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [dimensions, duration, prompt, scenes, styleName, seed]);

  function togglePlay() { if (!recording) setPlaying((value) => !value); }

  function record() {
    const canvas = canvasRef.current;
    if (!canvas || recording) return;
    if (!("captureStream" in canvas) || typeof MediaRecorder === "undefined") { notify("This browser cannot record canvas video. Try current Chrome, Edge, or Firefox.", "error"); return; }
    try {
      const stream = canvas.captureStream(30);
      const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { setRecording(false); setPlaying(false); notify("The browser reported a recording error.", "error"); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        setVideoUrl(URL.createObjectURL(blob)); setRecording(false); setPlaying(false); recorderRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        notify("WebM motion draft rendered in real time and ready to download.");
      };
      recorderRef.current = recorder; timeRef.current = 0; setTime(0); setVideoUrl(""); setRecording(true); setPlaying(true);
      recorder.start(250);
      window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, duration * 1000 + 150);
    } catch (error) { setRecording(false); setPlaying(false); notify(error instanceof Error ? error.message : "Recording is unavailable.", "error"); }
  }

  return <div className="w-full max-w-[720px]"><canvas ref={canvasRef} className="mx-auto max-h-[430px] w-auto max-w-full rounded-lg bg-[#262c23] shadow-2xl" /><div className="mt-4 flex flex-wrap items-center gap-2"><button onClick={togglePlay} disabled={recording} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-[10px] text-white">{playing ? <Pause size={13} /> : <Play size={13} />}{playing ? "Pause" : "Play preview"}</button><button onClick={record} disabled={recording} className="flex items-center gap-2 rounded-lg bg-[#dfff68] px-3 py-2 text-[10px] font-semibold text-[#141610] disabled:opacity-50">{recording ? <LoaderCircle size={13} className="animate-spin" /> : <Clapperboard size={13} />}{recording ? `Recording ${Math.min(duration, time).toFixed(1)} / ${duration}s` : "Render WebM"}</button>{videoUrl && <a href={videoUrl} download="kairo-motion-draft.webm" className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[10px] font-semibold text-[#141610]"><ArrowDownToLine size={13} /> Download WebM</a>}<span className="ml-auto font-mono text-[9px] text-white/35">{time.toFixed(1)}s / {duration}s · silent</span></div>{videoUrl && <video src={videoUrl} controls className="mt-4 max-h-[260px] w-full rounded-lg" />}</div>;
}

type PropsNotify = (text: string, tone?: "success" | "error") => void;

function shotPlan(prompt: string) {
  const clean = prompt.trim() || "Untitled visual idea";
  return [`Establishing shot: ${clean}. Slow, deliberate camera push-in.`, `Detail shot: isolate the most important subject and texture from “${clean.slice(0, 100)}”. Gentle lateral camera movement.`, `Closing shot: return to the full composition as the light settles. Hold the final frame cleanly.`];
}

function hashString(value: string) { let hash = 2166136261; for (let i = 0; i < value.length; i++) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); } return hash >>> 0; }
function randomGenerator(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function ratioDimensions(ratio: string): [number, number] { return ratio === "9:16" ? [540, 960] : ratio === "1:1" ? [720, 720] : ratio === "4:3" ? [800, 600] : ratio === "3:4" ? [600, 800] : ratio === "21:9" ? [1008, 432] : [960, 540]; }
function escapeXml(value: string) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function createPosterSvg(prompt: string, ratio: string, style: string, seed: number) {
  const [width, height] = ratioDimensions(ratio); const random = randomGenerator(hashString(`${prompt}-${style}-${seed}`));
  const palettes = [["#e8ff78", "#172018", "#ff785a", "#f2f0e6"], ["#b9dce3", "#17242b", "#e6a878", "#edf4f2"], ["#d0c6f5", "#262036", "#ffdf76", "#f5f1e9"], ["#e7b9a6", "#35201d", "#d9e79b", "#f7ede5"]];
  const palette = palettes[Math.floor(random() * palettes.length)];
  const shapes = Array.from({ length: 18 }, (_, index) => {
    const x = random() * width; const y = random() * height; const size = (0.04 + random() * .25) * Math.min(width, height);
    const color = palette[index % 3]; const opacity = (.12 + random() * .55).toFixed(2);
    return index % 3 === 0 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(size / 2).toFixed(1)}" fill="${color}" opacity="${opacity}"/>` : index % 3 === 1 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${(size * (.25 + random())).toFixed(1)}" rx="${(size * .08).toFixed(1)}" fill="${color}" opacity="${opacity}" transform="rotate(${Math.round(random() * 80 - 40)} ${x} ${y})"/>` : `<path d="M ${x} ${y} Q ${x + size} ${y - size} ${x + size * 1.8} ${y + size * .2}" fill="none" stroke="${color}" stroke-width="${Math.max(2, size * .035)}" opacity="${opacity}"/>`;
  }).join("");
  const title = escapeXml(prompt.length > 80 ? `${prompt.slice(0, 80)}…` : prompt);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${palette[3]}"/><stop offset="1" stop-color="${palette[0]}"/></linearGradient><filter id="grain"><feTurbulence baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/><feBlend mode="soft-light" in="SourceGraphic"/></filter></defs><rect width="100%" height="100%" fill="url(#bg)"/><g filter="url(#grain)">${shapes}</g><rect x="${width * .06}" y="${height * .06}" width="${width * .88}" height="${height * .88}" fill="none" stroke="${palette[1]}" stroke-opacity=".3"/><text x="${width * .09}" y="${height * .12}" font-family="monospace" font-size="${Math.max(11, width * .014)}" letter-spacing="4" fill="${palette[1]}">KAIRO / LOCAL CONCEPT 01</text><text x="${width * .09}" y="${height * .78}" font-family="Georgia,serif" font-style="italic" font-size="${Math.max(24, width * .046)}" fill="${palette[1]}"><tspan x="${width * .09}" dy="0">${title.slice(0, 42)}</tspan>${title.length > 42 ? `<tspan x="${width * .09}" dy="1.2em">${title.slice(42, 84)}</tspan>` : ""}</text><text x="${width * .09}" y="${height * .89}" font-family="Arial,sans-serif" font-size="${Math.max(10, width * .012)}" letter-spacing="3" fill="${palette[1]}" opacity=".7">${escapeXml(style.toUpperCase())} · ${ratio}</text></svg>`;
}

function drawMotionFrame(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, duration: number, scenes: string[], prompt: string, styleName: string, seedValue: number) {
  const seed = hashString(`${prompt}-${seedValue}`); const random = randomGenerator(seed); const sceneLength = duration / scenes.length;
  const sceneIndex = Math.min(scenes.length - 1, Math.floor(time / sceneLength)); const local = (time % sceneLength) / sceneLength;
  const palettes = [["#dfff68", "#172018", "#ff785a"], ["#b9dce3", "#17242b", "#e6a878"], ["#d0c6f5", "#262036", "#ffdf76"]];
  const palette = palettes[seed % palettes.length];
  const gradient = ctx.createLinearGradient(0, 0, width, height); gradient.addColorStop(0, palette[1]); gradient.addColorStop(1, "#080a08"); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.translate(Math.sin(time * .35) * width * .025, Math.cos(time * .25) * height * .025);
  for (let i = 0; i < 12; i++) { const baseX = random() * width; const baseY = random() * height; const radius = (.03 + random() * .15) * Math.min(width, height); const x = baseX + Math.sin(time * (.2 + random() * .3) + i) * width * .07; const y = baseY + Math.cos(time * .2 + i) * height * .06; ctx.beginPath(); ctx.arc(x, y, radius * (1 + Math.sin(time + i) * .06), 0, Math.PI * 2); ctx.fillStyle = `${palette[i % 2]}${i % 3 === 0 ? "55" : "20"}`; ctx.fill(); }
  ctx.restore();
  const fade = Math.min(1, local * 6, (1 - local) * 6); ctx.globalAlpha = Math.max(0, fade);
  ctx.fillStyle = palette[0]; ctx.font = `${Math.max(11, width * .014)}px monospace`; ctx.fillText(`KAIRO / SHOT 0${sceneIndex + 1}`, width * .07, height * .1);
  ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.font = `italic ${Math.max(24, width * .038)}px Georgia`; drawWrapped(ctx, scenes[sceneIndex] || prompt, width * .07, height * .7, width * .78, Math.max(30, width * .048), 3);
  ctx.globalAlpha = 1; ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.font = `${Math.max(9, width * .01)}px monospace`; ctx.fillText(styleName.toUpperCase(), width * .07, height * .91);
  scenes.forEach((_, index) => { ctx.fillStyle = index === sceneIndex ? palette[0] : "rgba(255,255,255,.2)"; ctx.fillRect(width * .07 + index * width * .08, height * .94, width * .065, 2); });
  ctx.fillStyle = palette[0]; ctx.fillRect(0, height - 3, width * Math.min(1, time / duration), 3);
}
function drawWrapped(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) { const words = text.split(" "); let line = ""; let row = 0; for (const word of words) { const test = line ? `${line} ${word}` : word; if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, y + row * lineHeight); row++; line = word; if (row >= maxLines - 1) break; } else line = test; } if (row < maxLines) ctx.fillText(line, x, y + row * lineHeight); }
