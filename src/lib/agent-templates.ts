import type { AgentStep } from "@/db/schema";

export type AgentTemplate = { id: string; name: string; description: string; category: string; input: string; steps: AgentStep[] };
const step = (id: string, type: AgentStep["type"], name: string, prompt: string, config: Record<string, string> = {}, onError: "stop" | "continue" = "stop"): AgentStep => ({ id, type, name, prompt, config, onError });

export const agentTemplates: AgentTemplate[] = [
  {
    id: "developer-radar", name: "Developer ecosystem radar", category: "Engineering",
    description: "Researches real platform changes and turns them into an actionable engineering brief.",
    input: "Our stack: Next.js, PostgreSQL, Drizzle, TypeScript, and Vercel. Focus on changes that affect reliability, security, and developer velocity.",
    steps: [
      step("radar-research", "research", "Find current changes", "Latest official releases, security advisories, and deprecations for {{input}}", {}, "stop"),
      step("radar-reason", "reason", "Prioritize engineering impact", "Create an engineering radar from the attached live sources. Separate confirmed changes from implications. Rank actions by urgency and effort, name the affected system, include migration or rollback guidance, and cite sources. Our context: {{input}}", { mode: "code" }),
      step("radar-artifact", "artifact", "Save radar brief", "Engineering radar — {{date}}", { language: "markdown" }),
    ],
  },
  {
    id: "competitor-watch", name: "Competitor evidence watch", category: "Marketing",
    description: "Builds a sourced competitor brief without invented feature or pricing claims.",
    input: "Competitors: [add company or product names]. Our product: [add your product and differentiated capability]. Audience: [add best-fit customer].",
    steps: [
      step("watch-research", "research", "Collect competitor evidence", "Latest product, pricing, positioning, and launch updates for {{input}}"),
      step("watch-reason", "reason", "Analyze strategic movement", "Using only the live sources for competitor claims, produce: confirmed changes with dates, messaging shifts, target segments, likely strategic intent clearly labeled as inference, our differentiation opportunities, and three responsive experiments. Do not invent pricing or features. Our context: {{input}}", { mode: "research" }),
      step("watch-artifact", "artifact", "Save intelligence brief", "Competitor watch — {{date}}", { language: "markdown" }),
    ],
  },
  {
    id: "launch-engine", name: "Launch content engine", category: "Campaigns",
    description: "Creates channel-native launch copy, a visual concept, and a portable campaign artifact.",
    input: "Product: [describe it]. Audience: [specific segment]. Painful trigger: [moment]. Proof: [demo, data, or testimonial]. Channels: technical founder LinkedIn, developer email, and Product Hunt.",
    steps: [
      step("launch-strategy", "reason", "Build the launch argument", "Create a proof-led launch argument from {{input}}. Define the competitive frame, single promise, reasons to believe, and one audience objection. Then write channel-native copy for the named channels with no unsupported claims.", { mode: "create" }),
      step("launch-image", "image", "Generate a key visual", "Editorial launch visual for {{input}}. Bold geometric composition, clear product mood, sophisticated lighting, no text, no logos. Visual context: {{previous}}", { ratio: "16:9" }, "continue"),
      step("launch-artifact", "artifact", "Package the campaign", "Launch campaign — {{date}}", { language: "markdown" }),
    ],
  },
  {
    id: "growth-experiment", name: "Weekly growth experiment designer", category: "Analytics",
    description: "Turns actual funnel numbers into a measurable experiment and decision memo.",
    input: "Current metrics: [traffic, activation, conversion, CAC, retention]. Channel: [channel]. Constraint: [budget or team]. Decision: [what we need to decide this week].",
    steps: [
      step("growth-design", "reason", "Design the experiment", "Using only the supplied numbers in {{input}}, calculate supported baselines and formulas. Design one falsifiable experiment with variants, event schema, allocation, stopping rules, guardrails, and decision outcomes. Flag missing data instead of inventing benchmarks.", { mode: "think" }),
      step("growth-research", "research", "Check current platform guidance", "Current official measurement, privacy, and campaign guidance relevant to {{input}}", {}, "continue"),
      step("growth-revise", "reason", "Issue the decision memo", "Revise the experiment for {{input}} using any attached current sources. Produce a one-page decision memo: baseline, hypothesis, implementation, measurement, risks, owner checklist, and the exact next action. Cite live guidance when used.", { mode: "code" }),
      step("growth-artifact", "artifact", "Save experiment memo", "Growth experiment — {{date}}", { language: "markdown" }),
    ],
  },
];
