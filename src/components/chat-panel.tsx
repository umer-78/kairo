"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUp,
  Bot,
  Braces,
  Check,
  Copy,
  Download,
  FileText,
  Globe2,
  GitBranch,
  Lightbulb,
  Link2,
  LoaderCircle,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  Square,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "@/components/client-api";
import type { Conversation, Message, WorkspaceState, Attachment, AgentDesign } from "@/lib/types";
import { clarityMetrics, downloadText, formatTime } from "@/lib/utils";

type ChatResponse = {
  conversation: Conversation;
  conversationId: string;
  messages: Message[];
  sources?: Message["sources"];
  notice?: string;
};

type RecognitionEvent = { results: { length: number; [index: number]: { isFinal: boolean; 0: { transcript: string } } } };
type RecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((message: string) => void) | null;
  start: () => void;
  stop: () => void;
};
function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error(`Could not read ${file.name}`)); reader.readAsDataURL(file);
  });
}

type Props = {
  state: WorkspaceState;
  draft: string;
  setDraft: (value: string) => void;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  reload: (quiet?: boolean) => Promise<void>;
  notify: (text: string, tone?: "success" | "error") => void;
  openCode: (content: string, language?: string, title?: string) => void;
  openSettings: () => void;
  openAgentDesign: (design: AgentDesign) => void;
};
type MemoryCandidate = { id: string; category: string; title: string; content: string; reason: string; selected: boolean };

const modes = [
  { id: "think", label: "Think" },
  { id: "code", label: "Code" },
  { id: "research", label: "Research" },
  { id: "create", label: "Create" },
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
];

export function ChatPanel({ state, draft, setDraft, activeId, setActiveId, reload, notify, openCode, openSettings, openAgentDesign }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState("think");
  const [useWeb, setUseWeb] = useState(state.settings.webEnabled);
  const [busy, setBusy] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [listening, setListening] = useState(false);
  const [designingId, setDesigningId] = useState("");
  const [extractingId, setExtractingId] = useState("");
  const [candidates, setCandidates] = useState<MemoryCandidate[]>([]);
  const [memoryReviewOpen, setMemoryReviewOpen] = useState(false);
  const [savingMemories, setSavingMemories] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareInfo, setShareInfo] = useState<{ token: string | null; enabled: boolean }>({ token: null, enabled: false });
  const [shareOrigin, setShareOrigin] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const currentConversation = state.conversations.find((item) => item.id === activeId);

  useEffect(() => { setShareOrigin(window.location.origin); }, []);
  useEffect(() => {
    let cancelled = false;
    if (!activeId) { setMessages([]); return; }
    setLoadingThread(true);
    api<{ messages: Message[] }>(`/api/conversations?id=${encodeURIComponent(activeId)}`)
      .then((data) => { if (!cancelled) setMessages(data.messages); })
      .catch((error) => notify(error.message, "error"))
      .finally(() => { if (!cancelled) setLoadingThread(false); });
    return () => { cancelled = true; };
  }, [activeId]); // Intentionally load only when changing threads.

  useEffect(() => { setTitleInput(currentConversation?.title ?? ""); setRenaming(false); }, [activeId]);
  useEffect(() => { setShareInfo({ token: currentConversation?.shareToken ?? null, enabled: currentConversation?.shareEnabled ?? false }); }, [activeId, currentConversation?.shareToken, currentConversation?.shareEnabled]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: busy ? "smooth" : "auto", block: "nearest" }); }, [messages, busy]);
  useEffect(() => () => { recognitionRef.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  async function attachFiles(files: File[]) {
    const remaining = 3 - attachments.length;
    const accepted = files.slice(0, remaining);
    const next: Attachment[] = [];
    for (const file of accepted) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { notify(`${file.name}: use PNG, JPEG, or WebP.`, "error"); continue; }
      if (file.size > 3_000_000) { notify(`${file.name}: images must be under 3 MB.`, "error"); continue; }
      const data = await readAsDataUrl(file);
      next.push({ name: file.name.slice(0, 180), type: file.type as Attachment["type"], data, size: file.size });
    }
    if (attachments.reduce((sum, item) => sum + item.size, 0) + next.reduce((sum, item) => sum + item.size, 0) > 6_000_000) { notify("Attach at most 6 MB of images per message.", "error"); return; }
    setAttachments((current) => [...current, ...next]);
    if (fileRef.current) fileRef.current.value = "";
  }

  function toggleListening() {
    if (listening) { recognitionRef.current?.stop(); setListening(false); return; }
    const speechWindow = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
    const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) { notify("This browser does not expose speech recognition. Try current Chrome or Edge, or type your message.", "error"); return; }
    const recognition = new Constructor();
    const original = draft;
    recognition.continuous = false; recognition.interimResults = true; recognition.lang = "en-US";
    recognition.onresult = (event) => { let transcript = ""; for (let index = 0; index < event.results.length; index++) transcript += `${event.results[index][0].transcript} `; setDraft(`${original}${original ? " " : ""}${transcript.trim()}`); };
    recognition.onend = () => setListening(false);
    recognition.onerror = (message) => { setListening(false); notify(`Microphone: ${message}`, "error"); };
    recognitionRef.current = recognition; setListening(true); recognition.start();
  }

  async function send() {
    const content = draft.trim() || (attachments.length ? "Analyze the attached image in detail. Explain what matters for my work." : "");
    if (!content || busy) return;
    if ((mode === "image" || mode === "video") && attachments.length) { notify("Reference-image generation is not enabled in this mode. Switch to Think for image understanding.", "error"); return; }
    const outgoingAttachments = [...attachments];
    recognitionRef.current?.stop(); setListening(false);
    const optimistic: Message = {
      id: `local-${Date.now()}`,
      conversationId: activeId ?? "new",
      role: "user",
      content,
      mode,
      provider: null,
      sources: [],
      knowledge: [],
      attachments: outgoingAttachments,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, optimistic]);
    setDraft(""); setAttachments([]); setBusy(true);
    try {
      const result = mode === "image" || mode === "video"
        ? await runMediaConversation(content, mode)
        : await api<ChatResponse>("/api/chat", {
          method: "POST",
          body: JSON.stringify({ conversationId: activeId, content, mode, useWeb: mode === "research" || useWeb, attachments: outgoingAttachments }),
        });
      setMessages(result.messages);
      setActiveId(result.conversationId);
      await reload(true);
    } catch (error) {
      setMessages((current) => current.filter((message) => message.id !== optimistic.id));
      setDraft(content); setAttachments(outgoingAttachments);
      notify(error instanceof Error ? error.message : "Message failed.", "error");
    } finally { setBusy(false); inputRef.current?.focus(); }
  }

  async function runMediaConversation(content: string, kind: "image" | "video"): Promise<ChatResponse> {
    let conversationId = activeId;
    let conversation: Conversation;
    if (!conversationId) {
      const created = await api<{ conversation: Conversation }>("/api/conversations", { method: "POST", body: JSON.stringify({ title: content, mode: "create" }) });
      conversationId = created.conversation.id;
      conversation = created.conversation;
    } else {
      const existing = await api<{ conversation: Conversation }>(`/api/conversations?id=${encodeURIComponent(conversationId)}`);
      conversation = existing.conversation;
    }
    await api("/api/messages", { method: "POST", body: JSON.stringify({ conversationId, role: "user", content, mode: "create" }) });
    let assistant = "";
    let provider = "media";
    try {
      const media = await api<{ job: { id: string; prompt: string; provider: string; model: string; status: string; resultUrl: string | null } }>(`/api/media/${kind}`, {
        method: "POST",
        body: JSON.stringify({
          prompt: content,
          provider: kind === "image" ? "free" : "pollinations",
          model: kind === "video" ? "seedance" : undefined,
          ratio: "16:9",
          style: "Cinematic realism",
          duration: 6,
          seed: Date.now() % 2_147_483_647,
          camera: "Auto — director chooses",
        }),
      });
      provider = media.job.provider;
      if (media.job.resultUrl && kind === "image") {
        assistant = `**Image generated with ${media.job.model}.**\n\n![Generated visual](${media.job.resultUrl})\n\n[Open full image](${media.job.resultUrl}) · Provider: ${media.job.provider} · Saved in Visual Studio.`;
      } else if (media.job.resultUrl) {
        assistant = `**Video generated with ${media.job.model}.**\n\n[Watch or download the video](${media.job.resultUrl})\n\nProvider: ${media.job.provider}. The job and prompt are saved in Visual Studio.`;
      } else {
        assistant = `**${kind === "image" ? "Image" : "Video"} job accepted by ${media.job.provider}.**\n\nThe provider is still processing job ${media.job.id}. No output is claimed yet. Open Visual Studio to watch its real status and retrieve the asset when complete.`;
      }
    } catch (error) {
      provider = "media-error";
      assistant = `**${kind === "image" ? "Image" : "Video"} generation did not complete.** ${error instanceof Error ? error.message : "Provider error"}\n\nYour prompt is saved. No asset or fake progress has been created. You can retry, open Visual Studio to choose another engine, or use the local motion draft for video.`;
    }
    await api("/api/messages", { method: "POST", body: JSON.stringify({ conversationId, role: "assistant", content: assistant, mode: "create", provider }) });
    const finished = await api<{ conversation: Conversation; messages: Message[] }>(`/api/conversations?id=${encodeURIComponent(conversationId)}`);
    return { conversation: finished.conversation, conversationId, messages: finished.messages };
  }

  async function removeConversation(id: string) {
    if (!window.confirm("Delete this conversation and its messages? Artifacts you saved will remain.")) return;
    try {
      await api(`/api/conversations?id=${id}`, { method: "DELETE" });
      if (activeId === id) { setActiveId(null); setMessages([]); }
      await reload(true); notify("Conversation deleted.");
    } catch (error) { notify(error instanceof Error ? error.message : "Delete failed.", "error"); }
  }

  async function branchConversation(message: Message) {
    try {
      const result = await api<{ conversation: Conversation; messages: Message[] }>("/api/conversations/branch", { method: "POST", body: JSON.stringify({ conversationId: message.conversationId, messageId: message.id }) });
      setActiveId(result.conversation.id); setMessages(result.messages); await reload(true); notify("Branch created with the complete conversation up to this answer.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not create a branch.", "error"); }
  }
  async function togglePin(conversation: Conversation) {
    try { await api("/api/conversations", { method: "PATCH", body: JSON.stringify({ id: conversation.id, pinned: !conversation.pinned }) }); await reload(true); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not update pin.", "error"); }
  }
  async function renameConversation() {
    if (!renaming || !activeId || !titleInput.trim()) { setRenaming(false); return; }
    try { await api("/api/conversations", { method: "PATCH", body: JSON.stringify({ id: activeId, title: titleInput }) }); setRenaming(false); await reload(true); notify("Conversation renamed."); }
    catch (error) { notify(error instanceof Error ? error.message : "Rename failed.", "error"); }
  }
  async function toggleShare(enabled: boolean) {
    if (!activeId) return;
    setShareBusy(true);
    try { const result = await api<{ conversation: Conversation }>("/api/conversations/share", { method: "POST", body: JSON.stringify({ id: activeId, enabled }) }); setShareInfo({ token: result.conversation.shareToken, enabled: result.conversation.shareEnabled }); await reload(true); notify(enabled ? "Read-only share link enabled." : "Share link revoked. The public page is no longer accessible."); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not update sharing.", "error"); }
    finally { setShareBusy(false); }
  }
  function exportThread() {
    const title = state.conversations.find((item) => item.id === activeId)?.title ?? "Kairo conversation";
    const body = [`# ${title}`, "", ...messages.flatMap((message) => [`## ${message.role === "user" ? "You" : "Kairo"}`, "", message.content, "", ...(message.attachments.length ? [`Attachments: ${message.attachments.map((item) => item.name).join(", ")}`, ""] : []), ...(message.sources.length ? ["Sources:", ...message.sources.map((source) => `- [${source.title}](${source.url})`), ""] : [])])].join("\n");
    downloadText(`${title.replace(/[^a-z0-9]+/gi, "-")}.md`, body, "text/markdown");
  }

  async function designAgent(message: Message) {
    setDesigningId(message.id);
    try { const result = await api<{ design: AgentDesign }>("/api/agents/design", { method: "POST", body: JSON.stringify({ goal: `Turn this answer into a reusable agent workflow that accomplishes the same kind of work. Preserve useful constraints and make the steps editable:\n\n${message.content}` }) }); openAgentDesign(result.design); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not design an agent.", "error"); }
    finally { setDesigningId(""); }
  }
  async function extractMemories(message: Message) {
    setExtractingId(message.id);
    try {
      const result = await api<{ candidates: MemoryCandidate[] }>("/api/memories/extract", { method: "POST", body: JSON.stringify({ conversationId: message.conversationId, messageId: message.id }) });
      if (!result.candidates.length) { notify("No new durable personal facts were explicit in this conversation. Memory was not changed."); return; }
      setCandidates(result.candidates); setMemoryReviewOpen(true);
    } catch (error) { notify(error instanceof Error ? error.message : "Memory extraction failed.", "error"); }
    finally { setExtractingId(""); }
  }
  async function saveCandidateMemories() {
    const selected = candidates.filter((candidate) => candidate.selected);
    if (!selected.length) return;
    setSavingMemories(true);
    try {
      let saved = 0;
      for (const candidate of selected) {
        const duplicate = state.memories.some((memory) => memory.title.toLowerCase() === candidate.title.toLowerCase() && memory.content.toLowerCase() === candidate.content.toLowerCase());
        if (duplicate) continue;
        await api("/api/memories", { method: "POST", body: JSON.stringify({ title: candidate.title, content: candidate.content, category: candidate.category }) }); saved++;
      }
      await reload(true); setMemoryReviewOpen(false); setCandidates([]); notify(saved ? `${saved} reviewed memories are now active.` : "Those exact memories already existed. Nothing was duplicated.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save reviewed memories.", "error"); }
    finally { setSavingMemories(false); }
  }

  async function saveBrief(message: Message) {
    try {
      await api("/api/artifacts", { method: "POST", body: JSON.stringify({ title: `Note — ${new Date().toLocaleDateString()}`, content: message.content, language: "markdown", kind: "document", conversationId: message.conversationId }) });
      await reload(true); notify("Saved as a document artifact in Code Lab.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save note.", "error"); }
  }

  const filtered = state.conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()));
  const enabledMemories = state.memories.filter((memory) => memory.enabled);

  return (
    <div className="grid h-full min-h-[810px] lg:grid-cols-[205px_minmax(0,1fr)] 2xl:grid-cols-[205px_minmax(0,1fr)_220px]">
      <aside className="hidden flex-col border-r border-[#e0e1d7] bg-[#f5f5f0] p-3 lg:flex">
        <button onClick={() => { setActiveId(null); setMessages([]); setDraft(""); inputRef.current?.focus(); }} className="btn-dark w-full !rounded-xl !py-2.5"><Plus size={15} /> New conversation</button>
        <label className="mt-3 flex items-center gap-2 rounded-lg border border-[#e0e1d7] bg-white px-2.5 py-2 text-[#96998d]"><Search size={13} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a thread" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
        <div className="thin-scroll mt-3 flex-1 space-y-1 overflow-y-auto">
          {filtered.map((conversation) => (
            <div key={conversation.id} className={`group relative rounded-xl transition ${activeId === conversation.id ? "bg-[#e4e7d9]" : "hover:bg-[#eceee5]"}`}>
              <button onClick={() => setActiveId(conversation.id)} className="w-full px-3 py-2.5 text-left"><span className="block truncate pr-10 text-[11px] font-medium leading-4">{conversation.title}</span><span className="mt-1 block text-[9px] uppercase tracking-[.12em] text-[#96998d]">{conversation.mode}</span></button>
              <button onClick={() => void togglePin(conversation)} className={`absolute right-7 top-3 text-[#96998d] hover:text-[#647b3f] ${conversation.pinned ? "block text-[#6c813f]" : "hidden group-hover:block"}`} aria-label={`${conversation.pinned ? "Unpin" : "Pin"} ${conversation.title}`}><Pin size={12} fill={conversation.pinned ? "currentColor" : "none"} /></button>
              <button onClick={() => void removeConversation(conversation.id)} className="absolute right-2 top-3 hidden text-[#96998d] hover:text-[#b24e38] group-hover:block" aria-label={`Delete ${conversation.title}`}><Trash2 size={12} /></button>
            </div>
          ))}
          {!filtered.length && <p className="px-3 py-6 text-center text-[10px] leading-5 text-[#96998d]">No matching threads.<br />Your conversations will appear here.</p>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col bg-[#fbfbf8]">
        <div className="flex h-[55px] flex-none items-center justify-between gap-3 border-b border-[#e6e7dd] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2"><MessageCircle size={15} className="flex-none text-[#7d8273]" />{renaming ? <input autoFocus value={titleInput} onChange={(event) => setTitleInput(event.target.value)} onBlur={() => void renameConversation()} onKeyDown={(event) => { if (event.key === "Enter") void renameConversation(); if (event.key === "Escape") setRenaming(false); }} className="min-w-0 rounded-lg border border-[#cfd4c2] bg-white px-2 py-1.5 text-xs font-semibold outline-none" /> : <button onClick={() => { if (activeId) { setTitleInput(currentConversation?.title ?? ""); setRenaming(true); } }} className="flex min-w-0 items-center gap-1.5 text-xs font-semibold" title="Rename conversation"><span className="truncate">{activeId ? currentConversation?.title ?? "Conversation" : "New conversation"}</span>{activeId && <Pencil size={11} className="flex-none text-[#a0a695]" />}</button>}{currentConversation?.parentId && <span className="rounded-full bg-[#eceee4] px-2 py-1 text-[8px] text-[#7e8870]">Branch</span>}</div>
          <div className="flex flex-none items-center gap-1"><span className="mr-2 hidden items-center gap-2 text-[9px] uppercase tracking-[.14em] text-[#8d9184] xl:flex"><span className="status-dot bg-[#9aae55]" /> Memory {enabledMemories.length}</span><button onClick={exportThread} disabled={!activeId || !messages.length} className="icon-btn !h-8 !w-8 disabled:opacity-30" title="Export thread as Markdown"><Download size={14} /></button><button onClick={() => setShareOpen(true)} disabled={!activeId} className="flex items-center gap-1.5 rounded-lg border border-[#e0e2d7] px-2.5 py-2 text-[9px] font-medium text-[#6f7963] disabled:opacity-30"><Link2 size={13} /><span className="hidden sm:inline">{shareInfo.enabled ? "Shared" : "Share"}</span></button></div>
        </div>

        <div className="thin-scroll max-h-[590px] min-h-[450px] flex-1 overflow-y-auto px-4 py-6 sm:px-7">
          {!activeId && !messages.length ? (
            <div className="mx-auto flex h-full max-w-xl flex-col justify-center py-8">
              <motion.div initial={{ opacity: 0, scale: .8, rotate: -10 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} className="grid h-12 w-12 place-items-center rounded-2xl bg-[#141610] text-[#dfff68]"><Sparkles size={21} /></motion.div>
              <h2 className="mt-6 text-3xl font-medium tracking-[-.045em]">Where should we begin{state.settings.displayName ? `, ${state.settings.displayName}` : ""}?</h2>
              <p className="mt-3 max-w-md text-sm leading-6 text-[#74786c]">Bring a question, a half-formed idea, or a stubborn problem. Kairo will use your Human Index of {state.settings.humanIndex} and only the memories you enable.</p>
              <div className="mt-7 grid gap-2 sm:grid-cols-2">
                {[
                  ["Think through a decision", "Help me make a decision by clarifying the trade-offs, then recommend one path.", Lightbulb],
                  ["Build something useful", "Design a small JavaScript tool I can run and export in Code Lab.", Braces],
                  ["Understand what changed", "Research the latest developments in a topic I choose, with cited sources.", Globe2],
                  ["Explain it like a human", "Explain a difficult technical concept in plain language with one concrete example.", MessageCircle],
                ].map(([title, prompt, Icon]) => {
                  const SuggestionIcon = Icon as typeof Lightbulb;
                  return <button key={String(title)} onClick={() => { setDraft(String(prompt)); inputRef.current?.focus(); }} className="group rounded-2xl border border-[#e0e1d7] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#b8bea4]"><SuggestionIcon size={16} className="text-[#7f8c4c]" /><span className="mt-3 block text-xs font-semibold">{String(title)}</span><span className="mt-1 block line-clamp-2 text-[10px] leading-4 text-[#888c7e]">{String(prompt)}</span></button>;
                })}
              </div>
            </div>
          ) : loadingThread ? (
            <div className="grid h-full place-items-center text-xs text-[#8b8e82]"><LoaderCircle className="mr-2 animate-spin" size={16} /> Loading conversation…</div>
          ) : (
            <div className="mx-auto max-w-[790px] space-y-7">
              <AnimatePresence initial={false}>
                {messages.map((message) => (
                  <motion.article key={message.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className={message.role === "user" ? "flex justify-end" : ""}>
                    {message.role === "user" ? (
                      <div className="max-w-[85%] rounded-[20px] rounded-br-[5px] bg-[#20231b] px-5 py-3.5 text-sm leading-6 text-white shadow-sm">{message.attachments.length > 0 && <div className="mb-3 grid gap-2">{message.attachments.map((attachment) => <a key={`${attachment.name}-${attachment.size}`} href={attachment.data} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-white/10"><img src={attachment.data} alt={attachment.name} className="max-h-72 w-full object-cover" /><span className="block truncate bg-white/5 px-2 py-1 text-[9px] text-white/55">{attachment.name}</span></a>)}</div>}<p className="whitespace-pre-wrap">{message.content}</p></div>
                    ) : (
                      <div className="w-full">
                        <div className="mb-3 flex items-center gap-2 text-[9px] uppercase tracking-[.17em] text-[#8a8e80]"><span className="grid h-6 w-6 place-items-center rounded-lg bg-[#e7eadb] text-[#657238]"><Sparkles size={12} /></span>Kairo · {message.provider ?? "assistant"}<span className="ml-auto normal-case tracking-normal">{formatTime(message.createdAt)}</span></div>
                        <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>
                        {message.sources.length > 0 && <Sources message={message} />}
                        {message.knowledge.length > 0 && <details className="mt-3 rounded-xl border border-[#e4e2ee] bg-[#f5f3fa] p-3"><summary className="cursor-pointer text-[10px] font-semibold text-[#6d6487]">Private knowledge used · {message.knowledge.length} retrieved excerpts</summary><div className="mt-2 space-y-1">{message.knowledge.map((item) => <div key={item.documentId} className="flex justify-between gap-3 text-[9px] text-[#817995]"><span>{item.title}</span><span className="font-mono">relevance {item.score}</span></div>)}</div></details>}
                        <MessageTools message={message} onBranch={() => void branchConversation(message)} copied={copiedId === message.id} onCopy={async () => { await navigator.clipboard.writeText(message.content); setCopiedId(message.id); setTimeout(() => setCopiedId(""), 1800); }} onSave={() => void saveBrief(message)} openCode={openCode} onBuildAgent={() => void designAgent(message)} onExtractMemory={() => void extractMemories(message)} designing={designingId === message.id} extracting={extractingId === message.id} />
                      </div>
                    )}
                  </motion.article>
                ))}
              </AnimatePresence>
              {busy && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 text-xs text-[#777c6c]"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#e7eadb]"><LoaderCircle size={14} className="animate-spin" /></span>{mode === "image" ? "Generating a real image with Free Flux…" : mode === "video" ? "Requesting a real Seedance video. This can take several minutes…" : mode === "research" || useWeb ? "Searching live sources, then composing the answer…" : "Contacting the selected intelligence provider…"}</motion.div>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="flex-none border-t border-[#e2e3d9] bg-[#f7f7f2] p-3 sm:px-5 sm:py-4">
          <div className="mx-auto max-w-[820px] rounded-[20px] border border-[#d9dbcf] bg-white p-2 shadow-[0_8px_30px_rgba(20,22,16,.05)] focus-within:border-[#aeb699]">
            {attachments.length > 0 && <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1">{attachments.map((attachment, index) => <div key={`${attachment.name}-${index}`} className="relative"><img src={attachment.data} alt={attachment.name} className="h-16 w-16 rounded-xl border border-[#dfe1d6] object-cover" /><button onClick={() => setAttachments(attachments.filter((_, itemIndex) => itemIndex !== index))} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#1a1d17] text-[9px] text-white" aria-label={`Remove ${attachment.name}`}>×</button><span className="mt-1 block max-w-16 truncate text-[8px] text-[#858b79]">{attachment.name}</span></div>)}</div>}
            <textarea ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} rows={3} placeholder={mode === "research" ? "Ask a current question or paste a public URL…" : mode === "image" ? "Describe the image to generate with Free Flux…" : mode === "video" ? "Describe the video to generate with Seedance…" : "Ask, build, plan, or create…"} className="max-h-[180px] w-full resize-none bg-transparent px-3 py-2 text-sm leading-6 outline-none placeholder:text-[#a0a397]" />
            <div className="flex items-center justify-between gap-2 px-1 pb-1">
              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                {modes.map((item) => <button key={item.id} onClick={() => { setMode(item.id); if (item.id === "research") setUseWeb(true); }} className={`rounded-full px-2.5 py-1.5 text-[10px] font-medium transition ${mode === item.id ? "bg-[#e8ebdd] text-[#424a2d]" : "text-[#8a8e80] hover:bg-[#f0f1eb]"}`}>{item.label}</button>)}
                <span className="mx-1 h-4 w-px bg-[#e1e2d8]" />
                <button disabled={!state.settings.webEnabled} onClick={() => setUseWeb(!useWeb)} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-medium transition ${useWeb && state.settings.webEnabled ? "bg-[#e0edeb] text-[#326f6b]" : "text-[#8a8e80] hover:bg-[#f0f1eb]"}`} title={state.settings.webEnabled ? "Toggle live web lookup" : "Enable web access in settings"}>{useWeb && state.settings.webEnabled ? <Wifi size={12} /> : <WifiOff size={12} />} Web</button>
              </div>
              <div className="flex flex-none items-center gap-1"><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => void attachFiles(Array.from(e.target.files ?? []))} /><button onClick={() => fileRef.current?.click()} disabled={mode === "image" || mode === "video" || attachments.length >= 3} className="icon-btn !h-9 !w-9 disabled:opacity-30" title="Attach up to three PNG, JPEG, or WebP images" aria-label="Attach images"><Paperclip size={15} /></button><button onClick={toggleListening} className={`grid h-9 w-9 place-items-center rounded-xl transition ${listening ? "bg-[#ffe4da] text-[#b3533b]" : "text-[#777e6b] hover:bg-[#eef0e8]"}`} title={listening ? "Stop dictation" : "Dictate with browser speech recognition"} aria-label={listening ? "Stop dictation" : "Start dictation"}>{listening ? <MicOff size={15} /> : <Mic size={15} />}</button><button onClick={() => void send()} disabled={(!draft.trim() && !attachments.length) || busy} className="grid h-9 w-9 place-items-center rounded-xl bg-[#141610] text-white transition hover:scale-95 disabled:opacity-30" aria-label="Send message"><ArrowUp size={17} /></button></div>
            </div>
          </div>
          <p className="mt-2 text-center text-[9px] text-[#9a9d92]">Enter to send · Attach up to 3 images · Vision requires a capable model · Verify important decisions</p>
        </div>
      </div>

      <aside className="hidden border-l border-[#e0e1d7] bg-[#f5f5f0] p-4 2xl:block">
        <p className="text-[9px] font-semibold uppercase tracking-[.2em] text-[#8b8f80]">Active context</p>
        <button onClick={openSettings} className="mt-4 w-full rounded-2xl bg-[#e8ebdc] p-4 text-left transition hover:bg-[#e0e5d1]"><span className="text-[10px] text-[#737a62]">Human Index</span><div className="mt-1 flex items-end justify-between"><strong className="font-editorial text-4xl font-normal italic">{state.settings.humanIndex}</strong><span className="pb-1 text-[9px] text-[#7c826e]">Adjust</span></div></button>
        <div className="mt-6"><div className="flex items-center justify-between"><p className="text-[10px] font-semibold">Enabled memories</p><span className="text-[10px] text-[#93978a]">{enabledMemories.length}</span></div><div className="mt-3 space-y-2">{enabledMemories.slice(0, 4).map((memory) => <div key={memory.id} className="rounded-xl border border-[#e0e2d7] bg-white p-3"><p className="truncate text-[10px] font-medium">{memory.title}</p><p className="mt-1 line-clamp-2 text-[9px] leading-4 text-[#8b8f80]">{memory.content}</p></div>)}{!enabledMemories.length && <p className="rounded-xl border border-dashed border-[#d6d8cb] p-4 text-[10px] leading-5 text-[#8b8f80]">No personal memories yet. Kairo will not invent facts about you.</p>}</div></div>
        <div className="mt-6 border-t border-[#dfe1d5] pt-5 text-[10px] leading-5 text-[#83877a]"><p className="font-semibold text-[#4e5347]">What Kairo knows</p><p className="mt-2">Your profile, enabled memories, this thread, and any live sources attached to the current answer.</p></div>
      </aside>
      <AnimatePresence>{shareOpen && <><motion.button aria-label="Close share dialog" onClick={() => setShareOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-[#11140f]/45 backdrop-blur-sm" /><motion.section initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} className="fixed left-1/2 top-1/2 z-[75] w-[calc(100%-32px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-[26px] bg-[#f7f8f2] p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e5ecd8] text-[#6f824e]"><Link2 size={18} /></span><button onClick={() => setShareOpen(false)} className="icon-btn">×</button></div><h3 className="mt-5 text-2xl font-semibold tracking-[-.035em]">Share this conversation</h3><p className="mt-2 text-xs leading-6 text-[#7b846f]">Anyone with the link can read the thread, including text, citations, knowledge document titles, and attached images. No workspace controls are exposed.</p>{shareInfo.enabled && shareInfo.token ? <div className="mt-5"><label className="text-[10px] font-semibold text-[#6f7863]">Read-only public URL<div className="mt-2 flex gap-2"><input readOnly value={`${shareOrigin}/share/${shareInfo.token}`} className="field min-w-0 font-mono text-[9px]" onFocus={(event) => event.target.select()} /><button onClick={async () => { await navigator.clipboard.writeText(`${shareOrigin}/share/${shareInfo.token}`); setShareCopied(true); window.setTimeout(() => setShareCopied(false), 1500); }} className="btn-dark flex-none !rounded-xl !px-3">{shareCopied ? <Check size={13} /> : <Copy size={13} />}</button></div></label><div className="mt-4 flex flex-wrap gap-2"><a href={`/share/${shareInfo.token}`} target="_blank" rel="noreferrer" className="btn-light">Open public page <Link2 size={13} /></a><button onClick={() => void toggleShare(false)} disabled={shareBusy} className="rounded-full border border-[#e2b9aa] px-4 py-2 text-xs font-semibold text-[#a0533c]">Revoke link</button></div></div> : <button onClick={() => void toggleShare(true)} disabled={shareBusy} className="btn-dark mt-5 w-full !rounded-xl">{shareBusy ? <LoaderCircle size={14} className="animate-spin" /> : <Link2 size={14} />} Enable read-only link</button>}</motion.section></>}</AnimatePresence>
      <AnimatePresence>{memoryReviewOpen && <><motion.button aria-label="Close memory review" onClick={() => setMemoryReviewOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-[#11140f]/45 backdrop-blur-sm" /><motion.section initial={{ opacity: 0, y: 22, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} className="thin-scroll fixed left-1/2 top-1/2 z-[75] max-h-[86vh] w-[calc(100%-28px)] max-w-[820px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[26px] bg-[#f7f8f2] p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between"><div><p className="text-[9px] font-semibold uppercase tracking-[.2em] text-[#89917c]">Review before remembering</p><h3 className="mt-2 text-2xl font-semibold tracking-[-.035em]">What should Kairo retain?</h3><p className="mt-2 max-w-xl text-xs leading-5 text-[#7d8670]">These are AI-proposed candidates from explicit user messages. Edit or deselect anything. Nothing is saved until you confirm.</p></div><button onClick={() => setMemoryReviewOpen(false)} className="icon-btn">×</button></div><div className="mt-6 space-y-3">{candidates.map((candidate) => <article key={candidate.id} className={`rounded-2xl border p-4 ${candidate.selected ? "border-[#b8c59f] bg-white" : "border-[#e1e4d8] bg-[#edefe8] opacity-60"}`}><div className="flex items-center gap-3"><button onClick={() => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, selected: !item.selected } : item))} className={`grid h-7 w-7 place-items-center rounded-lg ${candidate.selected ? "bg-[#1a1d17] text-[#dfff68]" : "bg-[#dfe3d6]"}`}><Check size={13} /></button><input value={candidate.title} onChange={(event) => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, title: event.target.value } : item))} className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" /><select value={candidate.category} onChange={(event) => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, category: event.target.value } : item))} className="rounded-lg border border-[#dfe2d5] bg-white px-2 py-1.5 text-[9px]"><option>preference</option><option>profile</option><option>project</option><option>goal</option><option>boundary</option></select></div><textarea value={candidate.content} onChange={(event) => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, content: event.target.value } : item))} rows={3} className="field mt-3 resize-y text-[11px] leading-5" /><p className="mt-2 text-[9px] leading-4 text-[#87907b]">Why suggested: {candidate.reason}</p></article>)}</div><div className="mt-6 flex items-center justify-between gap-3 border-t border-[#dfe2d5] pt-4"><p className="text-[10px] text-[#87907b]">{candidates.filter((candidate) => candidate.selected).length} selected · exact duplicates are skipped</p><div className="flex gap-2"><button onClick={() => setMemoryReviewOpen(false)} className="btn-light">Cancel</button><button onClick={() => void saveCandidateMemories()} disabled={savingMemories || !candidates.some((candidate) => candidate.selected)} className="btn-dark">{savingMemories ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />} Save reviewed memories</button></div></div></motion.section></>}</AnimatePresence>
    </div>
  );
}

function Sources({ message }: { message: Message }) {
  return <details className="group mt-5 rounded-2xl border border-[#dfe3db] bg-[#f2f6f3] p-4"><summary className="flex cursor-pointer list-none items-center gap-2 text-[11px] font-semibold text-[#4d6e66]"><Globe2 size={14} /> {message.sources.length} live sources<span className="ml-auto text-[#8b9992] group-open:rotate-90">›</span></summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{message.sources.map((source, index) => <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="rounded-xl bg-white p-3 transition hover:shadow-sm"><span className="text-[9px] font-mono text-[#7b958b]">[{index + 1}] {source.provider}</span><span className="mt-1 block line-clamp-2 text-[11px] font-medium leading-4">{source.title}</span><span className="mt-1 block truncate text-[9px] text-[#939b95]">{source.url}</span></a>)}</div></details>;
}

function MessageTools({ message, onBranch, copied, onCopy, onSave, openCode, onBuildAgent, onExtractMemory, designing, extracting }: { message: Message; onBranch: () => void; copied: boolean; onCopy: () => void; onSave: () => void; openCode: Props["openCode"]; onBuildAgent: () => void; onExtractMemory: () => void; designing: boolean; extracting: boolean }) {
  const [speaking, setSpeaking] = useState(false);
  const metrics = clarityMetrics(message.content);
  function toggleSpeech() {
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    if (!window.speechSynthesis) { return; }
    const utterance = new SpeechSynthesisUtterance(message.content.replace(/```[\s\S]*?```/g, " Code block omitted from speech. ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_#>`]/g, "").slice(0, 12_000));
    utterance.rate = 1.02; utterance.onend = () => setSpeaking(false); utterance.onerror = () => setSpeaking(false);
    setSpeaking(true); window.speechSynthesis.speak(utterance);
  }
  const blocks = extractCodeBlocks(message.content);
  return <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-[#ecece5] pt-3"><button onClick={onCopy} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]">{copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy"}</button><button onClick={toggleSpeech} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]" title="Listen with your browser's speech engine">{speaking ? <Square size={11} /> : <Volume2 size={12} />}{speaking ? "Stop" : "Listen"}</button><button onClick={onSave} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]"><FileText size={12} /> Save note</button><button onClick={onBuildAgent} disabled={designing} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]">{designing ? <LoaderCircle size={12} className="animate-spin" /> : <Bot size={12} />} Agent</button><button onClick={onBranch} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]"><GitBranch size={12} /> Branch</button><button onClick={onExtractMemory} disabled={extracting} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]">{extracting ? <LoaderCircle size={12} className="animate-spin" /> : <Sparkles size={12} />} Learn</button>{blocks.map((block, index) => <button key={index} onClick={() => openCode(block.code, block.language, `Conversation code ${index + 1}`)} className="icon-btn !h-8 !w-auto gap-1.5 !px-2 text-[10px]"><Braces size={12} /> Open {block.language || "code"} in Lab</button>)}<span className="ml-auto text-[9px] text-[#a0a398]" title="Flesch reading-ease estimate calculated locally from this answer">Clarity {metrics.readingEase} · {metrics.words} words</span><button onClick={() => downloadText("kairo-answer.md", message.content, "text/markdown")} className="icon-btn !h-8 !w-8" title="Download Markdown"><FileText size={12} /></button></div>;
}

function extractCodeBlocks(content: string) {
  const blocks: Array<{ language: string; code: string }> = [];
  const pattern = /```([\w+-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content))) blocks.push({ language: match[1] || "text", code: match[2].trim() });
  return blocks.slice(0, 3);
}
