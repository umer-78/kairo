export type PlaybookField = { id: string; label: string; placeholder: string; multiline?: boolean };
export type Playbook = {
  id: string;
  title: string;
  category: "Develop" | "Market" | "Launch" | "Analyze";
  description: string;
  deliverable: string;
  mode: "code" | "think" | "research";
  fields: PlaybookField[];
  instruction: string;
  researchField?: string;
};

export const playbooks: Playbook[] = [
  {
    id: "production-debug", title: "Production incident solver", category: "Develop", mode: "code",
    description: "Turn logs and symptoms into ranked hypotheses, an instrumentation plan, a patch, and verification.",
    deliverable: "Triage → hypotheses → patch → regression tests",
    fields: [
      { id: "stack", label: "Runtime and stack", placeholder: "Next.js 16, Node 22, PostgreSQL, Vercel" },
      { id: "symptom", label: "Observed failure", placeholder: "Checkout requests intermittently return 500 after deploy…", multiline: true },
      { id: "evidence", label: "Logs, code, and recent changes", placeholder: "Paste relevant errors, route code, metrics, and the last meaningful diff…", multiline: true },
    ],
    instruction: "Act as the incident lead. Separate facts from assumptions. Rank no more than four hypotheses by evidence and blast radius. Give immediate mitigation, exact instrumentation to confirm the cause, a minimal code patch in fenced blocks, regression tests, and a safe rollback decision. Never claim the fix was executed.",
  },
  {
    id: "architecture-decision", title: "Architecture decision record", category: "Develop", mode: "think",
    description: "Compare architecture options against actual scale and team constraints, then commit to one path.",
    deliverable: "Context → options → ADR → migration plan",
    fields: [
      { id: "product", label: "System being designed", placeholder: "Multi-tenant usage-based billing for an AI API…", multiline: true },
      { id: "scale", label: "Scale and reliability targets", placeholder: "20k tenants, 300 events/sec, 99.95% availability, exact-once billing semantics" },
      { id: "constraints", label: "Team, stack, and constraints", placeholder: "Four engineers, TypeScript, AWS, must launch in eight weeks; no Kubernetes" },
    ],
    instruction: "Produce a senior architecture review and an Architecture Decision Record. Compare three genuinely different options using consistency, operability, latency, cost drivers, failure modes, and team fit. Recommend one, define service/data boundaries, idempotency and observability, then provide a phased migration with reversible checkpoints.",
  },
  {
    id: "code-review", title: "Senior code review", category: "Develop", mode: "code",
    description: "Review a diff for correctness, security, data integrity, performance, and missing tests—not style trivia.",
    deliverable: "Severity-ranked findings with concrete patches",
    fields: [
      { id: "context", label: "Purpose and runtime", placeholder: "Express webhook handler, Node 22, Stripe retries are possible" },
      { id: "risk", label: "Highest-risk behavior", placeholder: "Duplicate events must never create duplicate subscriptions" },
      { id: "diff", label: "Code or diff", placeholder: "Paste the complete function, related types, and tests…", multiline: true },
    ],
    instruction: "Review the supplied code as a principal engineer. Prioritize correctness, race conditions, security, data integrity, compatibility, and asymptotic behavior. Cite the exact code fragment for every finding, assign a justified severity, provide a focused patch, and list tests that would fail before and pass after. Do not manufacture findings to fill space.",
  },
  {
    id: "sql-optimization", title: "SQL performance clinic", category: "Develop", mode: "code",
    description: "Diagnose a slow query and produce indexes, a rewrite, and a safe validation procedure.",
    deliverable: "Plan analysis → indexes → rewritten SQL → benchmarks",
    fields: [
      { id: "database", label: "Database and version", placeholder: "PostgreSQL 17, 80M event rows, 2M tenant rows" },
      { id: "query", label: "Schema and query", placeholder: "Paste CREATE TABLE definitions, existing indexes, and the slow query…", multiline: true },
      { id: "plan", label: "EXPLAIN and workload", placeholder: "Paste EXPLAIN (ANALYZE, BUFFERS), selectivity, frequency, and latency target…", multiline: true },
    ],
    instruction: "Analyze the query and plan without assuming missing statistics. Explain the actual bottleneck, identify misleading plan estimates, propose the smallest useful indexes with column order rationale, rewrite SQL where beneficial, and include rollback plus a before/after benchmark protocol. Address write amplification, index size, bloat, and concurrent deployment.",
  },
  {
    id: "positioning", title: "Positioning and message system", category: "Market", mode: "think",
    description: "Turn product truth into a sharp position, proof-led messaging, and usable homepage copy.",
    deliverable: "Position → narrative → page copy → objection handling",
    fields: [
      { id: "product", label: "Product and differentiated capability", placeholder: "Privacy-first product analytics with autocapture and SQL access…", multiline: true },
      { id: "audience", label: "Best-fit customer and painful moment", placeholder: "Head of Product at 50–200 person B2B SaaS, frustrated by…", multiline: true },
      { id: "proof", label: "Alternatives and evidence", placeholder: "Competes with GA4 and Mixpanel; beta teams reduced reporting time from…", multiline: true },
    ],
    instruction: "Create a positioning strategy, not a list of slogans. Define the competitive frame, best-fit segment, painful trigger, differentiated promise, reasons to believe, and trade-offs. Then write a messaging hierarchy, homepage hero and section copy, three objection responses, and claims that require evidence. Avoid unsupported superlatives.",
  },
  {
    id: "launch", title: "Multi-channel launch campaign", category: "Launch", mode: "think",
    description: "Build a coordinated launch with channel-native assets, owners, measurement, and post-launch learning.",
    deliverable: "Three-week campaign with copy and measurement",
    fields: [
      { id: "offer", label: "Launch and audience", placeholder: "Open-source CI visual review tool for frontend teams…", multiline: true },
      { id: "channels", label: "Date, channels, and resources", placeholder: "Launch May 14; Product Hunt, GitHub, LinkedIn, email; two developers and one designer" },
      { id: "assets", label: "Proof, offer, and existing assets", placeholder: "Public demo, 12 beta testimonials, 30-day team trial, 90-second product video" },
    ],
    instruction: "Design a practical three-week launch covering preparation, launch day, and follow-through. Give a dated workback plan, channel-native copy for each named channel, a founder post, email sequence, repurposing plan, UTM convention, owner assignments, daily launch checklist, and a KPI tree. Do not invent engagement or conversion forecasts.",
  },
  {
    id: "seo", title: "Evidence-led SEO content brief", category: "Market", mode: "research", researchField: "topic",
    description: "Use live results to shape search intent, information gain, structure, and internal-linking decisions.",
    deliverable: "Live SERP evidence → brief → outline → schema",
    fields: [
      { id: "topic", label: "Topic or primary query", placeholder: "PostgreSQL row level security multi tenant SaaS" },
      { id: "audience", label: "Reader and desired action", placeholder: "Senior full-stack developers evaluating RLS; start a technical trial" },
      { id: "differentiator", label: "Product and unique evidence", placeholder: "Our Postgres permissions platform, original benchmark data, GitHub examples…", multiline: true },
    ],
    instruction: "Use the attached live sources to infer search intent without pretending to have complete SERP or search-volume data. Summarize recurring themes and content gaps with citations. Produce a detailed content brief, working titles, H2/H3 outline, original evidence needed, expert quotes to obtain, internal-link targets by purpose, FAQ and structured-data recommendations, and a conversion path that respects technical readers.",
  },
  {
    id: "paid-experiment", title: "Paid acquisition experiment", category: "Market", mode: "think",
    description: "Design a measurable experiment with real variants and stopping rules before spending budget.",
    deliverable: "Hypothesis → variants → tracking → decision rules",
    fields: [
      { id: "offer", label: "Offer and audience", placeholder: "$49/month API monitoring for Django teams with 5+ services" },
      { id: "channel", label: "Channel and budget", placeholder: "LinkedIn, $3,000 test over 21 days, US and UK" },
      { id: "baseline", label: "Funnel baseline and economics", placeholder: "2.1% visitor-to-trial, 24% trial-to-paid, $420 target CAC, gross margin 82%" },
    ],
    instruction: "Build one falsifiable acquisition experiment. Calculate only metrics supported by the inputs and show formulas. Specify audience, offer, three materially different ad concepts with primary text and headlines, landing-page alignment, UTM/event schema, budget allocation, minimum evidence requirements, stopping rules, and what decision each outcome triggers. Flag insufficient data instead of inventing benchmarks.",
  },
  {
    id: "lifecycle", title: "Lifecycle automation blueprint", category: "Market", mode: "code",
    description: "Connect product events to branching lifecycle journeys, message copy, suppression, and measurement.",
    deliverable: "Event schema → decision tree → messages → metrics",
    fields: [
      { id: "trigger", label: "Trigger and user state", placeholder: "Workspace created first API key but sent zero events after 24 hours" },
      { id: "goal", label: "Behavioral goal and timing", placeholder: "Send first successful event within 72 hours; trial ends in 14 days" },
      { id: "tools", label: "Data and messaging stack", placeholder: "Segment, Customer.io, Postgres, Slack; user email and role are available" },
    ],
    instruction: "Design the automation as both an engineer and lifecycle marketer. Define event names and typed properties, entry/exit criteria, idempotency, delays, branching, suppression and frequency caps. Provide channel-specific message copy, fallback behavior for missing data, implementation pseudocode, QA scenarios, and a measurement plan based on behavioral lift rather than opens alone.",
  },
  {
    id: "analytics", title: "Product analytics measurement plan", category: "Analyze", mode: "code",
    description: "Turn a business question into an event taxonomy, analysis SQL, dashboard, and decision cadence.",
    deliverable: "Events → definitions → SQL → dashboard → decisions",
    fields: [
      { id: "question", label: "Decision to support", placeholder: "Should we invest in team invitations or faster single-user activation?" },
      { id: "funnel", label: "Product journey", placeholder: "Signup → create project → invite teammate → first shared report → weekly review" },
      { id: "stack", label: "Data stack and constraints", placeholder: "PostgreSQL events table, Segment, Metabase; anonymous ID before signup" },
    ],
    instruction: "Create a decision-oriented measurement plan. Define north-star and input metrics without gaming, event names and typed properties, identity stitching, inclusion/exclusion rules, cohort windows, and data-quality checks. Include executable PostgreSQL examples for activation, retention, and funnel analysis, a concise dashboard layout, and a recurring decision ritual with guardrails.",
  },
  {
    id: "attribution", title: "Attribution and incrementality review", category: "Analyze", mode: "think",
    description: "Diagnose attribution blind spots and design a practical incrementality test instead of trusting platform credit.",
    deliverable: "Data audit → bias map → experiment → readout template",
    fields: [
      { id: "journey", label: "Customer journey and channels", placeholder: "B2B SaaS, 45-day cycle; search, LinkedIn, partners, outbound, organic content" },
      { id: "data", label: "Available tracking", placeholder: "HubSpot, Stripe, first/last touch fields, UTMs, sales notes, no user-level ad impressions" },
      { id: "decision", label: "Budget decision", placeholder: "Whether to move $20k/month from branded search to LinkedIn prospecting" },
    ],
    instruction: "Audit the measurement system for selection bias, self-selection, view-through credit, identity gaps, offline conversion leakage, and channel interaction. Explain why attribution alone cannot answer the decision. Design a feasible geo, holdout, or matched-market incrementality test with unit, randomization, power limitations, contamination checks, primary metric, and a readout template. State what cannot be inferred from the supplied data.",
  },
];

export function playbookPrompt(playbook: Playbook, values: Record<string, string>) {
  const inputs = playbook.fields.map((field) => `### ${field.label}\n${values[field.id]?.trim() || "Not supplied"}`).join("\n\n");
  return `PLAYBOOK: ${playbook.title}\nEXPECTED DELIVERABLE: ${playbook.deliverable}\n\n${playbook.instruction}\n\nOWNER INPUTS\n${inputs}\n\nBe specific to these inputs. Lead with the most useful deliverable, make assumptions visible, and finish with the next concrete action.`;
}
