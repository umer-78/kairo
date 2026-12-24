"use client";

import { motion } from "framer-motion";
import { ArrowDownToLine, ArrowUpRight, Braces, Check, Globe2, KeyRound, Laptop, Sparkles } from "lucide-react";

const connections = [
  { name: "Language models", icon: Sparkles, keys: "FREE AI INCLUDED · premium keys optional", copy: "Pollinations is selected by default and supplies no-key, rate-limited text generation. OpenAI, Anthropic, and Gemini keys are optional upgrades you explicitly select. For private local inference, set OLLAMA_BASE_URL and OLLAMA_MODEL on the server." },
  { name: "Broader live search", icon: Globe2, keys: "TAVILY_API_KEY or BRAVE_SEARCH_API_KEY", copy: "Optional. Without either, Research tries DuckDuckGo, Wikipedia, and Hacker News directly, and can read a public URL. A failed lookup is shown instead of replaced with invented sources." },
  { name: "AI images and video", icon: KeyRound, keys: "FREE FLUX · SEEDANCE · VEO · COMFYUI", copy: "Text-to-image works anonymously with published free limits. Seedance and Veo use Pollinations account credits or a key. Replicate is optional. For $0 open-weight video, set COMFYUI_BASE_URL and import an API-format workflow." },
];

export function SetupGuide() {
  return (
    <section id="setup" className="bg-[#e7e9de] px-6 py-24 md:px-12 md:py-32">
      <div className="mx-auto max-w-[1500px]">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-end">
          <div><p className="text-[10px] font-semibold uppercase tracking-[.24em] text-[#777d6b]">Connection guide / No hidden setup</p><h2 className="text-balance mt-5 text-4xl font-medium leading-[1.02] tracking-[-.045em] md:text-6xl">Bring your own keys.<br /><span className="font-editorial italic">Keep your own leverage.</span></h2></div>
          <p className="max-w-lg text-sm leading-7 text-[#68705e] lg:ml-auto">Kairo is the personal layer around models, not a claim to be a secretly superior foundation model. Configure server environment variables, restart, and the workspace detects them without exposing their values to the browser.</p>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-[24px] border border-[#cdd1c0] bg-[#cdd1c0] lg:grid-cols-3">
          {connections.map((item, index) => {
            const Icon = item.icon;
            return <motion.article key={item.name} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .3 }} transition={{ delay: index * .1, duration: .55 }} className="bg-[#f4f5ef] p-7 md:p-9"><div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e3e8d4]"><Icon size={19} strokeWidth={1.6} /></span><span className="font-mono text-[10px] text-[#989e8c]">0{index + 1}</span></div><h3 className="mt-7 text-lg font-semibold tracking-[-.02em]">{item.name}</h3><p className="mt-3 break-words font-mono text-[9px] leading-5 text-[#718044]">{item.keys}</p><p className="mt-4 text-xs leading-6 text-[#747c69]">{item.copy}</p></motion.article>;
          })}
        </div>
        <div className="mt-6 grid gap-6 rounded-[24px] bg-[#171a14] p-7 text-white md:p-10 lg:grid-cols-[1fr_1.2fr]">
          <div><div className="flex items-center gap-3"><Laptop size={22} className="text-[#dfff68]" /><h3 className="text-xl font-medium">The Mac connection is different.</h3></div><p className="mt-4 max-w-md text-sm leading-7 text-white/50">Ollama runs where your server can reach it. Mac file and command actions run through the companion on your Mac. Those are separate connections, and neither gives a web page silent control of your computer.</p><a href="/kairo-companion.mjs" download className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#dfff68] px-5 py-3 text-xs font-semibold text-[#141610] transition hover:-translate-y-0.5"><ArrowDownToLine size={15} /> Download the open companion</a></div>
          <div className="grid gap-3 sm:grid-cols-2">{[["No-key code", "Run JavaScript, preview HTML, and export source locally.", Braces], ["No-key visuals", "Render SVG posters and silent WebM shot drafts.", Sparkles], ["Persistent by default", "Threads, knowledge, datasets, media, training jobs, and actions use PostgreSQL.", Check], ["Threshold control", "Low-impact work runs automatically; consequential work asks to continue.", Laptop]].map(([title, copy, Icon]) => { const ItemIcon = Icon as typeof Check; return <div key={String(title)} className="rounded-2xl border border-white/10 bg-white/[.04] p-5"><ItemIcon size={16} className="text-[#dfff68]" /><h4 className="mt-4 text-xs font-semibold">{String(title)}</h4><p className="mt-2 text-[11px] leading-5 text-white/45">{String(copy)}</p></div>; })}</div>
        </div>
        <div className="mt-8 flex flex-col justify-between gap-4 text-[10px] leading-5 text-[#79816d] sm:flex-row sm:items-center"><p>Optional connections: POLLINATIONS_API_KEY · REPLICATE_API_TOKEN · COMFYUI_BASE_URL · OLLAMA_BASE_URL · model overrides in Settings</p><a href="#workspace" className="flex items-center gap-2 font-semibold text-[#46542c]">Return to your workspace <ArrowUpRight size={13} /></a></div>
      </div>
    </section>
  );
}
