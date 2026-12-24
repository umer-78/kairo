"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownToLine,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clipboard,
  Clock3,
  Copy,
  FileInput,
  FileOutput,
  FolderSearch,
  Laptop,
  LoaderCircle,
  Bell,
  Play,
  ShieldCheck,
  TerminalSquare,
  Trash2,
  Unplug,
  X,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { Device, MacAction, WorkspaceState } from "@/lib/types";
import { autonomyLabel } from "@/lib/autonomy";

const actionTypes = [
  { id: "list", label: "Inspect folder", icon: FolderSearch, note: "List up to 150 visible entries" },
  { id: "read", label: "Read a file", icon: FileInput, note: "Up to 1 MB, text only" },
  { id: "write", label: "Write a file", icon: FileOutput, note: "Approved content inside a shared folder" },
  { id: "run", label: "Run checked command", icon: TerminalSquare, note: "Fixed allowlist; no shell operators" },
  { id: "notify", label: "Mac notification", icon: Bell, note: "Display a local macOS notification" },
];
const commands = ["pwd", "ls", "ls -la", "git status", "git diff", "git log -5", "npm test", "npm run build", "npm run lint", "npm run typecheck"];

export function MacPanel({ state, reload, notify }: {
  state: WorkspaceState;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
}) {
  const [origin, setOrigin] = useState("");
  const [token, setToken] = useState("");
  const [sharedRoot, setSharedRoot] = useState("~/Projects");
  const [setupBusy, setSetupBusy] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(state.devices[0]?.id ?? "");
  const [kind, setKind] = useState("list");
  const [path, setPath] = useState("~/Projects");
  const [cwd, setCwd] = useState("~/Projects");
  const [content, setContent] = useState("");
  const [command, setCommand] = useState("git status");
  const [message, setMessage] = useState("Your approved Kairo task is complete.");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<"all" | "attention" | "history">("all");
  const [copied, setCopied] = useState(false);

  useEffect(() => { setOrigin(window.location.origin); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => { void reload(true); }, 5000);
    return () => window.clearInterval(timer);
  }, [reload]);
  useEffect(() => {
    if (!state.devices.some((device) => device.id === selectedDevice)) setSelectedDevice(state.devices[0]?.id ?? "");
  }, [state.devices, selectedDevice]);

  async function createToken() {
    setSetupBusy(true);
    try {
      const data = await api<{ token: string }>("/api/mac", { method: "POST", body: JSON.stringify({ operation: "token" }) });
      setToken(data.token); notify("Connection token ready. It stays out of the companion config file.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not create token.", "error"); }
    finally { setSetupBusy(false); }
  }

  const setupCommand = token && origin ? `node kairo-companion.mjs --url ${origin} --token ${token} --root ${sharedRoot}` : "";
  const fullSetup = `${origin ? `curl -O ${origin}/kairo-companion.mjs\n` : ""}${setupCommand}`;

  async function createAction() {
    if (!selectedDevice) { notify("Connect a Mac first.", "error"); return; }
    setCreating(true);
    const payload = kind === "run" ? { command, cwd } : kind === "notify" ? { message } : kind === "write" ? { path, content } : { path };
    const label = kind === "run" ? `${command} in ${cwd}` : kind === "notify" ? `Notify: ${message}` : `${actionTypes.find((item) => item.id === kind)?.label}: ${path}`;
    try {
      const response = await api<{ action: MacAction }>("/api/mac", { method: "POST", body: JSON.stringify({ operation: "create", deviceId: selectedDevice, kind, label, payload }) });
      await reload(true); setFilter("attention");
      notify(response.action.status === "queued" ? `Impact ${response.action.riskScore} is below your threshold. Running automatically.` : `Impact ${response.action.riskScore} reached your threshold. Choose Continue or Stop.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not create action.", "error"); }
    finally { setCreating(false); }
  }

  async function actionOperation(id: string, operation: "approve" | "cancel") {
    try {
      await api("/api/mac", { method: "POST", body: JSON.stringify({ operation, id }) });
      await reload(true); notify(operation === "approve" ? "Continued. The companion will pick it up on its next poll." : "Action stopped.");
    } catch (error) { notify(error instanceof Error ? error.message : "Action update failed.", "error"); }
  }

  async function removeDevice(id: string) {
    if (!window.confirm("Remove this Mac and its action history? The companion will need to register again.")) return;
    try { await api("/api/mac", { method: "POST", body: JSON.stringify({ operation: "remove", deviceId: id }) }); await reload(true); notify("Device removed."); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not remove device.", "error"); }
  }

  const actions = state.actions.filter((action) => filter === "all" || (filter === "attention" ? ["pending", "queued", "running"].includes(action.status) : ["completed", "failed", "cancelled"].includes(action.status)));
  const onlineCount = state.devices.filter((device) => isOnline(device)).length;

  return (
    <div className="thin-scroll max-h-[810px] min-h-[810px] overflow-y-auto bg-[#f8f8f4] p-5 sm:p-7">
      <div className="mx-auto max-w-[1180px]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#8a8e80]">Local companion / Explicit permission</p><h2 className="mt-2 text-3xl font-medium tracking-[-.045em]">Your Mac. Your momentum.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#777b6e]">Kairo cannot reach macOS through this web page. A small companion you run performs approved tasks and returns the real result.</p></div><div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-[10px] ${onlineCount ? "border-[#cfddc6] bg-[#eff5e9] text-[#587348]" : "border-[#e0e1d7] bg-white text-[#858a7a]"}`}><span className={`status-dot ${onlineCount ? "animate-pulse-dot bg-[#71a354]" : "bg-[#bfc2b5]"}`} />{onlineCount ? `${onlineCount} Mac companion online` : "No companion online"}</div></div>

        <div className="mt-6 grid gap-5 xl:grid-cols-[390px_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="rounded-[22px] bg-[#1a1d17] p-5 text-white">
              <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Laptop size={17} className="text-[#dfff68]" /><h3 className="text-xs font-semibold">01 / Connect your Mac</h3></div><a href="/kairo-companion.mjs" download className="flex items-center gap-1 text-[9px] text-white/50 hover:text-white"><ArrowDownToLine size={12} /> Script</a></div>
              <p className="mt-3 text-[10px] leading-5 text-white/45">Requires Node 18+. Review the dependency-free source before running it. Share only the folders Kairo may touch.</p>
              <label className="mt-4 block text-[9px] uppercase tracking-wider text-white/45">Folder to share<input value={sharedRoot} onChange={(e) => setSharedRoot(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[.06] px-3 py-2.5 font-mono text-[11px] text-white outline-none" /></label>
              {!token ? <button onClick={() => void createToken()} disabled={setupBusy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#dfff68] py-3 text-[11px] font-semibold text-[#141610]">{setupBusy ? <LoaderCircle size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Create setup command</button> : <div className="mt-4"><div className="max-h-[150px] overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[9px] leading-5 text-[#d9e3c8]"><span className="text-white/35">curl -O {origin}/kairo-companion.mjs</span><br />{setupCommand}</div><button onClick={async () => { await navigator.clipboard.writeText(fullSetup); setCopied(true); setTimeout(() => setCopied(false), 1800); }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-[10px] text-white">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "Copied setup commands" : "Copy both commands"}</button><p className="mt-3 text-[9px] leading-4 text-white/35">Run these in Terminal. The token is used over HTTP(S), never written by the companion to its config. Keep this page private.</p></div>}
              {state.devices.length > 0 && <div className="mt-5 border-t border-white/10 pt-4"><p className="text-[9px] uppercase tracking-wider text-white/35">Registered devices</p><div className="mt-2 space-y-2">{state.devices.map((device) => <div key={device.id} className="flex items-center gap-3 rounded-xl bg-white/[.05] p-3"><span className={`status-dot ${isOnline(device) ? "bg-[#dfff68]" : "bg-white/20"}`} /><div className="min-w-0 flex-1"><p className="truncate text-[10px] font-medium">{device.name}</p><p className="mt-0.5 truncate text-[8px] text-white/35">{isOnline(device) ? "Online now" : `Last seen ${new Date(device.lastSeenAt).toLocaleString()}`} · {device.roots.length} shared folder{device.roots.length === 1 ? "" : "s"}</p></div><button onClick={() => void removeDevice(device.id)} className="text-white/25 hover:text-[#ff9b82]" aria-label={`Remove ${device.name}`}><Trash2 size={12} /></button></div>)}</div></div>}
            </section>

            <section className="rounded-[22px] border border-[#dfe1d6] bg-white p-5">
              <div className="flex items-center gap-2"><Play size={16} className="text-[#738049]" /><h3 className="text-xs font-semibold">02 / Prepare an action</h3></div>
              <label className="mt-4 block text-[10px] font-medium text-[#777d6c]">Target Mac<select value={selectedDevice} onChange={(e) => setSelectedDevice(e.target.value)} className="field mt-2 !py-2 text-[11px]"><option value="">Choose a registered Mac</option>{state.devices.map((device) => <option key={device.id} value={device.id}>{device.name} · {isOnline(device) ? "online" : "offline"}</option>)}</select></label>
              <div className="mt-3 grid grid-cols-2 gap-2">{actionTypes.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => setKind(item.id)} className={`rounded-xl border p-3 text-left transition ${kind === item.id ? "border-[#9daa7c] bg-[#f0f3e8]" : "border-[#e4e5dc]"}`}><Icon size={14} className="text-[#7e8964]" /><span className="mt-2 block text-[10px] font-semibold">{item.label}</span></button>; })}</div>
              <p className="mt-2 text-[9px] text-[#909586]">{actionTypes.find((item) => item.id === kind)?.note}</p>
              {(kind === "list" || kind === "read" || kind === "write") && <label className="mt-4 block text-[10px] font-medium text-[#777d6c]">Path inside a shared folder<input value={path} onChange={(e) => setPath(e.target.value)} className="field mt-2 font-mono !py-2 text-[11px]" placeholder="~/Projects/README.md" /></label>}
              {kind === "write" && <label className="mt-3 block text-[10px] font-medium text-[#777d6c]">Exact content to write<textarea value={content} onChange={(e) => setContent(e.target.value)} rows={5} className="field mt-2 resize-none font-mono text-[10px]" placeholder="Review this exact content before choosing Continue." /></label>}
              {kind === "run" && <><label className="mt-4 block text-[10px] font-medium text-[#777d6c]">Allowlisted command<select value={command} onChange={(e) => setCommand(e.target.value)} className="field mt-2 font-mono !py-2 text-[11px]">{commands.map((item) => <option key={item}>{item}</option>)}</select></label><label className="mt-3 block text-[10px] font-medium text-[#777d6c]">Working folder<input value={cwd} onChange={(e) => setCwd(e.target.value)} className="field mt-2 font-mono !py-2 text-[11px]" /></label></>}
              {kind === "notify" && <label className="mt-4 block text-[10px] font-medium text-[#777d6c]">Notification text<textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className="field mt-2 resize-none text-[11px]" /></label>}
              <button onClick={() => void createAction()} disabled={creating || !selectedDevice} className="btn-dark mt-4 w-full !rounded-xl">{creating ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />} Evaluate & run</button>
              <p className="mt-3 flex items-start gap-2 text-[9px] leading-4 text-[#8b9080]"><ShieldCheck size={12} className="mt-0.5 flex-none" />Threshold {state.settings.actionThreshold}: {autonomyLabel(state.settings.actionThreshold)}. Only actions that meet the threshold pause for your decision.</p>
            </section>
          </div>

          <section className="min-w-0 rounded-[22px] border border-[#dfe1d6] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold uppercase tracking-[.18em] text-[#898e7e]">03 / Autonomy & results</p><h3 className="mt-1 text-lg font-semibold">Action ledger</h3></div><div className="flex rounded-full bg-[#f0f1eb] p-1">{(["all", "attention", "history"] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-[9px] capitalize ${filter === item ? "bg-white shadow-sm" : "text-[#858a7a]"}`}>{item}</button>)}</div></div>
            <div className="mt-5 space-y-3"><AnimatePresence initial={false}>{actions.map((action) => <ActionCard key={action.id} action={action} threshold={state.settings.actionThreshold} device={state.devices.find((item) => item.id === action.deviceId)} onOperation={actionOperation} />)}</AnimatePresence>{!actions.length && <div className="grid min-h-[390px] place-items-center rounded-2xl border border-dashed border-[#d6d9cb] bg-[#f7f8f2] p-8 text-center"><div><CheckCircle2 size={28} strokeWidth={1.4} className="mx-auto text-[#879173]" /><h3 className="mt-4 text-sm font-semibold">Ready when you are.</h3><p className="mt-2 max-w-sm text-[11px] leading-5 text-[#878d7b]">Low-impact tasks run immediately. Tasks at your autonomy threshold pause here with the exact payload, impact score, and Continue or Stop controls.</p></div></div>}</div>
          </section>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">{[["Scoped files", "Every file path must resolve inside a folder passed with --root. Hidden entries are omitted from lists."], ["Checked commands", "The companion matches complete strings, uses shell: false, and enforces a 60 second timeout. npm scripts still execute project code—approve only projects you trust."], ["Visible evidence", "Queued, running, completed, failed, and cancelled are separate persisted states with raw results."]].map(([title, copy]) => <div key={title} className="rounded-2xl bg-[#eceee4] p-4"><h4 className="text-[11px] font-semibold">{title}</h4><p className="mt-1 text-[10px] leading-5 text-[#7d8372]">{copy}</p></div>)}</div>
      </div>
    </div>
  );
}

function ActionCard({ action, threshold, device, onOperation }: { action: MacAction; threshold: number; device?: Device; onOperation: (id: string, operation: "approve" | "cancel") => Promise<void> }) {
  const [expanded, setExpanded] = useState(action.status === "pending");
  const [busy, setBusy] = useState(false);
  const statusColor = action.status === "completed" ? "bg-[#e5efdf] text-[#4e7141]" : action.status === "failed" ? "bg-[#f8e6df] text-[#a34e38]" : action.status === "pending" ? "bg-[#f4ecd7] text-[#8b6d28]" : "bg-[#e7eceb] text-[#4e706b]";
  async function operate(operation: "approve" | "cancel") { setBusy(true); await onOperation(action.id, operation); setBusy(false); }
  return <motion.article layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 15 }} className="overflow-hidden rounded-2xl border border-[#e0e2d7] bg-[#fbfbf8]"><button onClick={() => setExpanded(!expanded)} className="flex w-full items-center gap-3 p-4 text-left"><span className={`grid h-9 w-9 flex-none place-items-center rounded-xl ${statusColor}`}>{action.status === "running" ? <LoaderCircle size={15} className="animate-spin" /> : action.status === "completed" ? <Check size={15} /> : action.status === "failed" ? <CircleAlert size={15} /> : <Clock3 size={15} />}</span><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{action.label}</p><p className="mt-1 text-[9px] text-[#8d9282]">{device?.name ?? "Removed Mac"} · {new Date(action.createdAt).toLocaleString()}</p></div><span className={`rounded-full px-2 py-1 text-[8px] uppercase tracking-wider ${statusColor}`}>{action.status}</span><ChevronRight size={13} className={`text-[#9a9e90] transition ${expanded ? "rotate-90" : ""}`} /></button>{expanded && <div className="border-t border-[#e6e7de] p-4"><div className="grid gap-2 sm:grid-cols-2"><div><p className="text-[8px] uppercase tracking-wider text-[#969b8b]">Exact payload</p><pre className="mt-1 max-h-[140px] overflow-auto rounded-lg bg-[#eff0ea] p-3 font-mono text-[9px] leading-4 text-[#606756]">{JSON.stringify(action.payload, null, 2)}</pre></div><div><p className="text-[8px] uppercase tracking-wider text-[#969b8b]">Returned result</p><pre className="mt-1 max-h-[220px] overflow-auto rounded-lg bg-[#20241c] p-3 font-mono text-[9px] leading-4 text-[#dce5cf]">{action.result ? JSON.stringify(action.result, null, 2) : action.status === "pending" ? `Paused: impact ${action.riskScore} meets threshold ${threshold}. Choose Continue or Stop.` : action.status === "queued" ? `Impact ${action.riskScore} accepted. Waiting for the local companion.` : action.status === "running" ? "The companion is executing now." : "No result returned."}</pre></div></div>{["pending", "queued"].includes(action.status) && <div className="mt-3 flex gap-2">{action.status === "pending" && <button disabled={busy} onClick={() => void operate("approve")} className="btn-dark !rounded-xl !py-2 text-[10px]"><Check size={13} /> Continue</button>}<button disabled={busy} onClick={() => void operate("cancel")} className="btn-light !rounded-xl !py-2 text-[10px]"><X size={13} /> Stop</button></div>}</div>}</motion.article>;
}

function isOnline(device: Device) { return Date.now() - new Date(device.lastSeenAt).getTime() < 12_000; }
