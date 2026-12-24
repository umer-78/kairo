"use client";

import { useState } from "react";
import { Landing } from "@/components/landing";
import { Workspace } from "@/components/workspace";
import { SetupGuide } from "@/components/setup-guide";

export function HomeExperience() {
  const [seedPrompt, setSeedPrompt] = useState("");
  const [seedVersion, setSeedVersion] = useState(0);

  function launch(prompt = "") {
    setSeedPrompt(prompt);
    setSeedVersion((value) => value + 1);
    window.setTimeout(() => {
      document.getElementById("workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  }

  return (
    <main>
      <Landing onLaunch={launch} />
      <Workspace seedPrompt={seedPrompt} seedVersion={seedVersion} />
      <SetupGuide />
      <footer className="bg-[#141610] px-6 py-10 text-white md:px-12">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3 text-sm font-semibold tracking-[.18em]">KAIRO <span className="h-1 w-1 rounded-full bg-[#dfff68]" /></div>
            <p className="mt-3 max-w-md text-sm leading-6 text-white/50">Personal intelligence with visible limits, durable context, and your permission at the center.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/45">
            <a className="transition hover:text-white" href="#workspace">Workspace</a>
            <a className="transition hover:text-white" href="/kairo-companion.mjs" download>Mac companion</a>
            <a className="transition hover:text-white" href="/api/health">System health</a>
            <span>Local-first controls · Model agnostic</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
