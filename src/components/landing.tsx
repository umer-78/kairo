"use client";

import { FormEvent, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  Globe2,
  Image as ImageIcon,
  Laptop,
  MemoryStick,
  ShieldCheck,
  Video,
} from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

const capabilities = [
  {
    icon: Braces,
    number: "01",
    title: "Code that leaves the chat",
    text: "Generate, edit, execute JavaScript in an isolated worker, preview HTML, test edge cases, and export real files.",
    color: "#dfff68",
  },
  {
    icon: Globe2,
    number: "02",
    title: "Research with receipts",
    text: "Search the live web or read a public URL. Every answer keeps its sources, provider, and visible uncertainty.",
    color: "#ffb59f",
  },
  {
    icon: ImageIcon,
    number: "03",
    title: "Images with art direction",
    text: "Control composition, ratio, and style through connected image models—or render original SVG posters locally.",
    color: "#c8c5ff",
  },
  {
    icon: Video,
    number: "04",
    title: "Motion you can export",
    text: "Create AI video jobs with real status polling, or build and record a three-scene WebM motion draft in your browser.",
    color: "#a9dfe8",
  },
  {
    icon: Laptop,
    number: "05",
    title: "Your Mac, with boundaries",
    text: "Inspect shared folders, read and write approved files, run checked commands, and see actual returned output.",
    color: "#f5d790",
  },
  {
    icon: MemoryStick,
    number: "06",
    title: "Agents that finish work",
    text: "Research, reason, create assets, save artifacts, call webhooks, and run on schedules with step-level evidence.",
    color: "#d7dfc1",
  },
];

export function Landing({ onLaunch }: { onLaunch: (prompt?: string) => void }) {
  const heroRef = useRef<HTMLElement>(null);
  const [prompt, setPrompt] = useState("");
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : 170]);
  const titleOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const orbScale = useTransform(scrollYProgress, [0, 1], [1, reduceMotion ? 1 : 1.85]);
  const orbRotate = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : 70]);
  const dockY = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : 90]);

  function submit(event: FormEvent) {
    event.preventDefault();
    onLaunch(prompt.trim());
  }

  return (
    <>
      <section ref={heroRef} className="relative h-[120svh] bg-[#11130f] text-white">
        <div className="hero-noise sticky top-0 h-svh overflow-hidden">
          <div className="hero-grid absolute inset-0" />
          <div className="absolute left-[8%] top-[24%] h-72 w-72 rounded-full bg-[#a9c843]/10 blur-[100px]" />
          <motion.div
            style={{ scale: orbScale, rotate: orbRotate }}
            className="absolute right-[-22vw] top-[12%] aspect-square w-[min(82vw,760px)] md:right-[-5vw] md:top-[8%] md:w-[min(57vw,740px)]"
          >
            <div className="animate-breathe absolute inset-[7%] rounded-full bg-[#dfff68] shadow-[0_0_120px_rgba(223,255,104,.13)]" />
            <div className="orb-grid absolute inset-[7%] overflow-hidden rounded-full opacity-60" />
            <div className="animate-orbit absolute inset-0 rounded-full border border-dashed border-white/20">
              <span className="absolute left-[12%] top-[12%] h-3 w-3 rounded-full bg-[#ff7557] shadow-[0_0_20px_#ff7557]" />
              <span className="absolute bottom-[5%] right-[30%] h-2 w-2 rounded-full bg-white" />
            </div>
            <div className="animate-orbit-reverse absolute inset-[16%] rounded-full border border-[#141610]/30">
              <div className="absolute left-1/2 top-[-5px] h-2.5 w-2.5 rounded-full bg-[#141610]" />
            </div>
            <div className="absolute inset-[29%] grid place-items-center rounded-full border border-[#141610]/20 bg-[#141610] text-center shadow-[0_30px_70px_rgba(0,0,0,.3)]">
              <div className="-rotate-0">
                <span className="block text-[10px] uppercase tracking-[.28em] text-white/45">Human index</span>
                <span className="font-editorial mt-1 block text-6xl italic text-[#dfff68] md:text-7xl">60</span>
                <span className="mt-1 block text-[9px] uppercase tracking-[.18em] text-white/50">Clear & natural</span>
              </div>
            </div>
          </motion.div>

          <header className="relative z-20 mx-auto flex max-w-[1600px] items-center justify-between px-6 py-6 md:px-12 md:py-8">
            <a href="#" className="flex items-center gap-3" aria-label="Kairo home">
              <svg width="27" height="27" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M14 1L17.4 10.6L27 14L17.4 17.4L14 27L10.6 17.4L1 14L10.6 10.6L14 1Z" fill="#DFFF68" />
              </svg>
              <span className="text-sm font-semibold tracking-[.24em]">KAIRO</span>
            </a>
            <div className="flex items-center gap-5">
              <span className="hidden items-center gap-2 text-[10px] uppercase tracking-[.18em] text-white/45 sm:flex">
                <span className="status-dot animate-pulse-dot bg-[#dfff68]" /> Personal system / 01
              </span>
              <button onClick={() => onLaunch()} className="group flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs transition hover:border-[#dfff68] hover:text-[#dfff68]">
                Open workspace <ArrowUpRight size={14} className="transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </header>

          <motion.div style={{ y: titleY, opacity: titleOpacity }} className="relative z-10 mx-auto mt-[6vh] max-w-[1600px] px-6 md:mt-[8vh] md:px-12">
            <div className="mb-5 flex items-center gap-3 text-[10px] uppercase tracking-[.23em] text-white/50">
              <span className="h-px w-8 bg-[#dfff68]" /> Built around you, not a benchmark
            </div>
            <h1 className="text-balance max-w-[1050px] text-[clamp(3.6rem,8.5vw,9.2rem)] font-medium leading-[.82] tracking-[-.07em]">
              <span className="mask-reveal"><span>One mind.</span></span>
              <span className="mask-reveal"><span className="font-editorial font-normal italic text-[#dfff68]">Every medium.</span></span>
            </h1>
            <div className="mt-7 max-w-[510px] md:ml-[8px]">
              <p className="text-balance text-[15px] leading-7 text-white/62 md:text-base">
                Your personal AI for development, marketing, multimodal research, images, video, model training, and autonomous agents. Free text and image AI included. Add premium or local engines whenever you want.
              </p>
            </div>
          </motion.div>

          <motion.div style={{ y: dockY }} className="absolute bottom-[4.5vh] left-0 right-0 z-20 mx-auto max-w-[1600px] px-6 md:px-12">
            <form onSubmit={submit} className="max-w-[720px] rounded-[22px] border border-white/15 bg-[#20231c]/90 p-2 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2">
                <label htmlFor="hero-prompt" className="sr-only">Give Kairo its first task</label>
                <input
                  id="hero-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder="What should we make sense of first?"
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-white outline-none placeholder:text-white/35 md:px-4"
                />
                <button type="submit" className="flex h-11 w-11 flex-none items-center justify-center rounded-[15px] bg-[#dfff68] text-[#141610] transition hover:scale-95" aria-label="Start in workspace">
                  <ArrowRight size={19} />
                </button>
              </div>
            </form>
            <div className="mt-3 hidden max-w-[720px] items-center gap-4 text-[10px] text-white/35 sm:flex">
              <span>Try:</span>
              {["Plan my next project", "Research a live question", "Build a small tool"].map((suggestion) => (
                <button key={suggestion} onClick={() => onLaunch(suggestion)} className="transition hover:text-[#dfff68]">{suggestion}</button>
              ))}
            </div>
          </motion.div>
          <div className="absolute bottom-8 right-8 z-10 hidden items-center gap-3 text-[9px] uppercase tracking-[.2em] text-white/30 lg:flex">
            Scroll to assemble <ArrowDown size={13} />
          </div>
        </div>
      </section>

      <ConvergenceScene />

      <section className="border-t border-[#d7d7cd] bg-[#f2f1eb] px-6 py-24 md:px-12 md:py-32">
        <div className="mx-auto grid max-w-[1500px] gap-14 lg:grid-cols-[.9fr_1.1fr]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-[#777b6e]">A more honest kind of capable</p>
            <h2 className="text-balance mt-5 max-w-xl text-4xl font-medium leading-[1.02] tracking-[-.045em] md:text-6xl">Power is useful.<br /><span className="font-editorial italic">Knowing the limits</span> is better.</h2>
          </div>
          <div className="divide-y divide-[#d2d3c8] border-y border-[#d2d3c8]">
            {[
              ["01", "No imaginary access", "A browser cannot silently control macOS. Kairo uses a companion you run, folders you share, and actions you approve. Offline really means offline."],
              ["02", "No synthetic confidence", "When a model or search provider fails, Kairo says so. Live sources stay attached. Code output comes from execution, not from a fabricated console."],
              ["03", "No fixed model loyalty", "Choose OpenAI, Anthropic, Gemini, or your own Ollama endpoint. Kairo contributes the memory, tools, workflow, and explanation style around them."],
            ].map(([number, title, copy]) => (
              <motion.div
                key={number}
                initial={{ opacity: 0, y: 35 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.65, ease: [0.2, 0.75, 0.25, 1] }}
                className="grid gap-3 py-7 sm:grid-cols-[44px_180px_1fr] sm:gap-5"
              >
                <span className="font-mono text-[10px] text-[#8b8e81]">{number}</span>
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="text-sm leading-6 text-[#686c60]">{copy}</p>
              </motion.div>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-16 flex max-w-[1500px] flex-col items-start justify-between gap-6 rounded-[24px] bg-[#dfe3d2] p-7 sm:flex-row sm:items-center md:p-9">
          <div className="flex items-start gap-4">
            <ShieldCheck className="mt-1 flex-none" size={23} strokeWidth={1.6} />
            <div><h3 className="font-semibold">Start local. Connect only what helps.</h3><p className="mt-1 text-sm text-[#656a5a]">Your first workspace works without credentials. Add providers when you want generative answers or AI media.</p></div>
          </div>
          <button onClick={() => onLaunch()} className="btn-dark flex-none">Make it yours <ArrowUpRight size={16} /></button>
        </div>
      </section>
    </>
  );
}

function ConvergenceScene() {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const coreScale = useTransform(scrollYProgress, [0.4, 0.78], [0.6, 1]);
  const coreOpacity = useTransform(scrollYProgress, [0.38, 0.63], [0, 1]);

  const staticGrid = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {capabilities.map((item) => <CapabilityCard key={item.number} item={item} />)}
    </div>
  );

  return (
    <section ref={ref} className="relative bg-[#f2f1eb] px-6 py-24 md:px-12 lg:h-[190vh] lg:py-0">
      <div className="mx-auto max-w-[1500px] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:overflow-hidden">
        <div className="relative z-20 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-[#777b6e]">One workspace / Real connected systems</p>
            <h2 className="mt-4 text-4xl font-medium tracking-[-.045em] md:text-6xl">Separate tools.<br /><span className="font-editorial italic">Shared understanding.</span></h2>
          </div>
          <p className="max-w-sm text-sm leading-6 text-[#6d7066]">Every capability reads the same profile, memories, projects, and settings. Scroll and watch the fragments become one system.</p>
        </div>

        {reduceMotion ? <div className="mt-12 hidden lg:block">{staticGrid}</div> : (
          <div className="relative mt-10 hidden h-[570px] lg:block">
            {capabilities.map((item, index) => (
              <ConvergingCard key={item.number} item={item} index={index} progress={scrollYProgress} />
            ))}
            <motion.div style={{ scale: coreScale, opacity: coreOpacity }} className="absolute left-1/2 top-1/2 z-10 flex h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-[12px] border-[#f2f1eb] bg-[#141610] text-center text-white shadow-[0_30px_90px_rgba(20,22,16,.25)]">
              <Check size={25} className="mb-4 text-[#dfff68]" />
              <span className="text-[10px] uppercase tracking-[.25em] text-white/45">Kairo core</span>
              <strong className="font-editorial mt-2 text-3xl font-normal italic">One shared context</strong>
              <span className="mt-3 max-w-[190px] text-xs leading-5 text-white/50">Your words, work, evidence, and permissions stay connected.</span>
            </motion.div>
          </div>
        )}
        <div className="mt-10 lg:hidden">{staticGrid}</div>
      </div>
    </section>
  );
}

type Capability = (typeof capabilities)[number];
const origins = [
  [-430, -80], [0, -120], [430, -80], [-430, 210], [0, 250], [430, 210],
];

function ConvergingCard({ item, index, progress }: { item: Capability; index: number; progress: MotionValue<number> }) {
  const origin = origins[index];
  const x = useTransform(progress, [0.05, 0.72], [origin[0], origin[0] * 0.05]);
  const y = useTransform(progress, [0.05, 0.72], [origin[1], origin[1] * 0.04]);
  const rotate = useTransform(progress, [0.05, 0.72], [(index - 2.5) * 2.4, 0]);
  const scale = useTransform(progress, [0.05, 0.72, 0.9], [1, 0.84, 0.75]);
  const opacity = useTransform(progress, [0.65, 0.9], [1, 0.15]);
  return (
    <motion.div style={{ x, y, rotate, scale, opacity }} className="absolute left-1/2 top-[40%] w-[310px] -translate-x-1/2 -translate-y-1/2">
      <CapabilityCard item={item} />
    </motion.div>
  );
}

function CapabilityCard({ item }: { item: Capability }) {
  const Icon = item.icon;
  return (
    <article className="h-[205px] rounded-[20px] border border-[#d5d6ca] bg-white p-5 shadow-[0_10px_35px_rgba(20,22,16,.04)]">
      <div className="flex items-start justify-between">
        <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: item.color }}><Icon size={18} strokeWidth={1.7} /></span>
        <span className="font-mono text-[10px] text-[#929587]">{item.number}</span>
      </div>
      <h3 className="mt-5 text-base font-semibold tracking-[-.02em]">{item.title}</h3>
      <p className="mt-2 text-xs leading-5 text-[#707468]">{item.text}</p>
    </article>
  );
}
