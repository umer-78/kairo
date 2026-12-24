import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowUpRight, BookOpen, Globe2, LockKeyhole } from "lucide-react";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function getShared(token: string) {
  if (!/^[\w-]{20,80}$/.test(token)) return null;
  const [conversation] = await db.select().from(conversations).where(and(eq(conversations.shareToken, token), eq(conversations.shareEnabled, true)));
  if (!conversation) return null;
  const thread = await db.select().from(messages).where(eq(messages.conversationId, conversation.id)).orderBy(asc(messages.createdAt));
  return { conversation, thread };
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const shared = await getShared(token);
  return { title: shared ? `${shared.conversation.title} — Kairo` : "Shared conversation — Kairo", description: "A read-only conversation shared from a personal Kairo workspace.", robots: { index: false, follow: false } };
}

export default async function SharedConversationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const shared = await getShared(token);
  if (!shared) notFound();
  const { conversation, thread } = shared;
  return <main className="min-h-screen bg-[#f2f1eb] text-[#171a14]">
    <nav className="mx-auto flex max-w-[1180px] items-center justify-between px-6 py-6 md:px-10"><Link href="/" className="flex items-center gap-3"><svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 1L17.4 10.6L27 14L17.4 17.4L14 27L10.6 17.4L1 14L10.6 10.6L14 1Z" fill="#141610" /></svg><span className="text-xs font-semibold tracking-[.22em]">KAIRO</span></Link><span className="flex items-center gap-2 text-[9px] uppercase tracking-[.16em] text-[#838a78]"><LockKeyhole size={12} /> Read-only share</span></nav>
    <header className="border-y border-[#d7d9cc] bg-[#e7eadc]"><div className="mx-auto max-w-[1180px] px-6 py-14 md:px-10 md:py-20"><p className="text-[9px] font-semibold uppercase tracking-[.22em] text-[#79836a]">Shared conversation · {conversation.mode}</p><h1 className="text-balance mt-4 max-w-4xl text-4xl font-medium leading-[1.02] tracking-[-.05em] md:text-6xl">{conversation.title}</h1><div className="mt-6 flex flex-wrap items-center gap-4 text-[10px] text-[#78826b]"><span>{thread.length} messages</span><span>Updated {new Date(conversation.updatedAt).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" })}</span><span>Generated with personal AI context</span></div></div></header>
    <div className="mx-auto max-w-[920px] px-6 py-12 md:px-10 md:py-16"><div className="space-y-12">{thread.map((message, index) => <article key={message.id} className={message.role === "user" ? "ml-auto max-w-[78%]" : "max-w-full"}>{message.role === "user" ? <div className="rounded-[24px] rounded-br-[6px] bg-[#1b1e18] p-6 text-white shadow-[0_15px_40px_rgba(20,22,16,.08)]"><div className="mb-3 flex items-center gap-2 text-[9px] uppercase tracking-[.18em] text-white/35"><span>01</span>You</div>{message.attachments.length > 0 && <div className="mb-4 grid gap-3 sm:grid-cols-2">{message.attachments.map((attachment) => <figure key={`${attachment.name}-${attachment.size}`} className="overflow-hidden rounded-2xl border border-white/10 bg-white/5"><img src={attachment.data} alt={attachment.name} className="max-h-[420px] w-full object-cover" /><figcaption className="truncate px-3 py-2 text-[9px] text-white/45">{attachment.name}</figcaption></figure>)}</div>}<p className="whitespace-pre-wrap text-sm leading-7 text-white/85">{message.content}</p></div> : <div><div className="mb-4 flex items-center gap-3 border-b border-[#d8dbce] pb-3"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#dfe5d1] text-[#66794a]"><BookOpen size={14} /></span><div><p className="text-[10px] font-semibold">Kairo</p><p className="mt-0.5 text-[8px] uppercase tracking-wider text-[#919884]">{message.provider || "assistant"} · {new Date(message.createdAt).toLocaleString()}</p></div><span className="ml-auto font-mono text-[9px] text-[#a0a692]">{String(index + 1).padStart(2, "0")}</span></div><div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>{message.sources.length > 0 && <section className="mt-6 rounded-2xl border border-[#d8e0d5] bg-[#edf2eb] p-5"><h2 className="flex items-center gap-2 text-[11px] font-semibold text-[#567153]"><Globe2 size={14} /> Live sources · {message.sources.length}</h2><div className="mt-3 grid gap-2 sm:grid-cols-2">{message.sources.map((source, sourceIndex) => <a key={`${source.url}-${sourceIndex}`} href={source.url} target="_blank" rel="noreferrer" className="group rounded-xl bg-white p-3"><span className="font-mono text-[8px] text-[#799071]">[{sourceIndex + 1}] {source.provider}</span><span className="mt-1 block text-[10px] font-medium leading-4">{source.title}</span><span className="mt-2 flex items-center gap-1 text-[8px] text-[#8d9a85]">Open source <ArrowUpRight size={9} /></span></a>)}</div></section>}{message.knowledge.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.knowledge.map((item) => <span key={item.documentId} className="rounded-full bg-[#e9e5f0] px-3 py-1.5 text-[8px] text-[#736781]">Knowledge: {item.title} · {item.score}</span>)}</div>}</div>}</article>)}</div>{!thread.length && <p className="py-20 text-center text-sm text-[#8b927e]">This shared conversation has no messages.</p>}</div>
    <footer className="mt-10 border-t border-[#d7d9cc] bg-[#1a1d17] text-white"><div className="mx-auto flex max-w-[1180px] flex-col gap-5 px-6 py-10 md:flex-row md:items-center md:justify-between md:px-10"><div><p className="text-sm font-semibold">A conversation with context and evidence.</p><p className="mt-2 max-w-lg text-xs leading-5 text-white/40">This is a read-only snapshot of a live Kairo thread. The owner can revoke this link at any time.</p></div><Link href="/" className="flex items-center gap-2 self-start rounded-full bg-[#dfff68] px-5 py-3 text-xs font-semibold text-[#171a14]">Open Kairo <ArrowUpRight size={14} /></Link></div></footer>
  </main>;
}
