import type { Memory, Message, ProviderName, ProviderStatus, Settings, Source, Attachment } from "@/lib/types";
import { humanStyleLabel } from "@/lib/utils";
import { customChatUrl, customCredential } from "@/lib/custom-model";

export const defaultModels: Record<string, string> = {
  openai: process.env.OPENAI_MODEL || "gpt-4.1-mini",
  anthropic: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
  gemini: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  ollama: process.env.OLLAMA_MODEL || "llama3.2",
  pollinations: process.env.POLLINATIONS_MODEL || "openai",
  custom: process.env.CUSTOM_MODEL_NAME || "local-model",
};

export function getProviderStatuses(): ProviderStatus[] {
  return [
    {
      id: "openai",
      label: "OpenAI",
      available: Boolean(process.env.OPENAI_API_KEY),
      detail: process.env.OPENAI_API_KEY ? defaultModels.openai : "Add OPENAI_API_KEY",
    },
    {
      id: "anthropic",
      label: "Anthropic",
      available: Boolean(process.env.ANTHROPIC_API_KEY),
      detail: process.env.ANTHROPIC_API_KEY ? defaultModels.anthropic : "Add ANTHROPIC_API_KEY",
    },
    {
      id: "gemini",
      label: "Gemini",
      available: Boolean(process.env.GEMINI_API_KEY),
      detail: process.env.GEMINI_API_KEY ? defaultModels.gemini : "Add GEMINI_API_KEY",
    },
    {
      id: "ollama",
      label: "Ollama",
      available: Boolean(process.env.OLLAMA_BASE_URL),
      detail: process.env.OLLAMA_BASE_URL ? defaultModels.ollama : "Set OLLAMA_BASE_URL to enable",
    },
    {
      id: "pollinations",
      label: "Free AI",
      available: true,
      detail: "Pollinations · no key · rate limited",
    },
    {
      id: "custom",
      label: "Custom model",
      available: true,
      detail: "OpenAI-compatible · configure in Model Studio",
    },
    {
      id: "local",
      label: "Local planner",
      available: true,
      detail: "Rules + live sources; no generation",
    },
  ];
}

export function resolveProvider(preference: string): Exclude<ProviderName, "local"> | null {
  const statuses = getProviderStatuses();
  if (preference !== "auto") {
    const selected = statuses.find((item) => item.id === preference);
    return selected?.available && selected.id !== "local"
      ? (selected.id as Exclude<ProviderName, "local">)
      : null;
  }
  return (["openai", "anthropic", "gemini", "ollama", "pollinations", "custom"] as const).find(
    (id) => statuses.find((item) => item.id === id)?.available,
  ) ?? null;
}

function buildSystemPrompt(
  settings: Settings,
  memories: Memory[],
  mode: string,
  sources: Source[],
  knowledge: Array<{ title: string; content: string; score: number }> = [],
) {
  const index = settings.humanIndex;
  const style = humanStyleLabel(index);
  const length =
    settings.responseLength === "short"
      ? "Keep the core answer under 180 words unless code requires more."
      : settings.responseLength === "deep"
        ? "Give a thorough answer with useful detail, examples, and edge cases."
        : "Be complete but economical; usually 200–450 words.";

  const knowledgeBlock = knowledge.length
    ? `\nRETRIEVED PRIVATE KNOWLEDGE (use when relevant; cite document titles; do not claim facts beyond these excerpts):\n${knowledge.slice(0, 4).map((item) => `- ${item.title} [relevance ${item.score}]\n${item.content.slice(0, 1200)}`).join("\n\n")}`
    : "";

  const memoryBlock = memories.length
    ? memories.slice(0, 20).map((memory) => `- ${memory.title}: ${memory.content.slice(0, 600)}`).join("\n")
    : "No personal memories have been added. Do not invent personal facts.";

  const sourceBlock = sources.length
    ? `\nLIVE SOURCES (use only these for current claims; cite as [1], [2], etc.):\n${sources
        .map((source, i) => `[${i + 1}] ${source.title}\n${source.url}\n${source.snippet.slice(0, 1800)}`)
        .join("\n\n")}`
    : "";

  return `You are Kairo, a personal AI workspace for ${settings.displayName || "its owner"}${
    settings.role ? ` (${settings.role})` : ""
  }. Be capable, candid, and useful. The owner works across software development and marketing engineering: help with architecture, debugging, testing, SQL, DevOps, product instrumentation, positioning, SEO, acquisition experiments, lifecycle campaigns, analytics, and automation. Bring senior-level specificity, make reasonable assumptions explicit, and provide concrete deliverables rather than generic advice. Never claim an action happened unless a tool result explicitly confirms it. Never invent sources, system access, generated media, or execution output.

HUMAN INDEX: ${index}/100 — ${style}.
${
  index < 40
    ? "Use precise technical language, compress explanations, and lead with the answer."
    : index <= 75
      ? "Use natural, plain English. Explain technical terms briefly and use concrete examples where they help."
      : "Use warm everyday language, short sentences, small steps, and a helpful analogy for difficult ideas."
}
Do not become sycophantic or add filler. ${length}
Owner instructions: ${settings.instructions || "None"}.

MODE: ${mode}.
${
  mode === "code"
    ? "Act as a senior software engineer. State assumptions, provide runnable code in fenced blocks with language labels, include important edge cases and tests, and never claim you ran code. The workspace has a separate real JavaScript runner."
    : mode === "research"
      ? "Synthesize the supplied live evidence. Distinguish source facts from inference, mention conflicts, and end with a concise Sources list matching citation numbers."
      : mode === "create"
        ? "Help develop specific creative work. Offer strong art direction, concrete prompts, composition, and a practical next step."
        : "Lead with the most useful answer, then give reasoning or steps as needed."
}

PERSONAL CONTEXT (only enabled memories):
${memoryBlock}
${knowledgeBlock}
${sourceBlock}`;
}

type ChatInput = Pick<Message, "role" | "content">;

type Generated = { text: string; provider: ProviderName; model: string };

async function responseError(response: Response, provider: string) {
  const body = await response.text();
  let message = `${provider} returned ${response.status}`;
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string };
    if (typeof parsed.error === "string") message = parsed.error;
    else if (parsed.error?.message) message = parsed.error.message;
  } catch {
    if (body) message += `: ${body.slice(0, 220)}`;
  }
  throw new Error(message.slice(0, 500));
}

function maxTokens(length: string) {
  return length === "short" ? 700 : length === "deep" ? 3000 : 1700;
}

function attachmentBytes(attachment: Attachment) {
  return attachment.data.slice(attachment.data.indexOf(",") + 1);
}
function compatibleMessages(history: Array<{ role: string; content: string }>, attachments: Attachment[]) {
  return history.map((message, index) => attachments.length && index === history.length - 1 && message.role === "user"
    ? { role: message.role, content: [{ type: "text", text: message.content }, ...attachments.map((attachment) => ({ type: "image_url", image_url: { url: attachment.data } }))] }
    : message);
}

function localPlanner(
  prompt: string,
  mode: string,
  sources: Source[],
): Generated {
  if (sources.length) {
    const digest = sources
      .slice(0, 5)
      .map((source, index) => `${index + 1}. **${source.title}**\n${source.snippet}`)
      .join("\n\n");
    return {
      provider: "local",
      model: "extractive-source-digest",
      text: `I found live sources for “${prompt}”. No language model is connected, so the digest below quotes and condenses source snippets rather than pretending to be an AI synthesis.\n\n${digest}\n\nOpen the cited links to verify context. Add an OpenAI, Anthropic, or Gemini key for a cross-source written synthesis.`,
    };
  }

  const modeSteps: Record<string, string[]> = {
    code: [
      "Define the input, expected output, and one failure case.",
      "Open Code Lab and build the smallest runnable version.",
      "Run JavaScript in the isolated browser worker; export other languages for their own runtime.",
      "Save the result as an artifact, then ask a connected model for review.",
    ],
    create: [
      "Name the audience, format, and single visual idea.",
      "Use Visual Studio to set the aspect ratio, style, and editable shot plan.",
      "Render a local poster or motion draft without a key, or connect a media provider for AI generation.",
      "Export the brief with the asset so the creative decisions stay reproducible.",
    ],
    research: [
      "Turn on Web in the composer or open Research.",
      "Run a live search and inspect the original sources.",
      "Compare dates, evidence, and disagreements before drawing a conclusion.",
      "Save the resulting brief as a document artifact.",
    ],
    think: [
      "Write down the outcome you want in one sentence.",
      "List the constraints that cannot change.",
      "Choose the smallest reversible next action.",
      "Use Memory for durable preferences and Actions for anything that affects your Mac.",
    ],
  };

  return {
    provider: "local",
    model: "rule-based-planner",
    text: `**Local planner — no generative model is connected.**\n\nYour request is saved: “${prompt.slice(0, 240)}”\n\nI won’t fabricate an AI answer. Here is a practical way to proceed:\n\n${(
      modeSteps[mode] ?? modeSteps.think
    )
      .map((step, index) => `${index + 1}. ${step}`)
      .join("\n")}\n\nFor open-ended generation, add \`OPENAI_API_KEY\`, \`ANTHROPIC_API_KEY\`, or \`GEMINI_API_KEY\` to the server environment. Research, code execution, local visual rendering, memory, and approved Mac actions remain available without one.`,
  };
}

export async function generateAnswer({
  settings,
  memories,
  history,
  mode,
  sources = [],
  knowledge = [],
  attachments = [],
}: {
  settings: Settings;
  memories: Memory[];
  history: ChatInput[];
  mode: string;
  sources?: Source[];
  knowledge?: Array<{ title: string; content: string; score: number }>;
  attachments?: Attachment[];
}): Promise<Generated> {
  const provider = resolveProvider(settings.provider);
  const latest = history.at(-1)?.content ?? "";
  if (!provider) return localPlanner(latest, mode, sources);

  const model = settings.model.trim() || defaultModels[provider];
  const system = buildSystemPrompt(settings, memories, mode, sources, knowledge);
  const trimmedHistory = history.slice(-18).map((message) => ({
    role: message.role === "assistant" ? "assistant" : "user",
    content: message.content,
  }));

  if (provider === "openai") {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        instructions: system,
        input: trimmedHistory.map((message, index) => attachments.length && index === trimmedHistory.length - 1 && message.role === "user"
          ? { role: "user", content: [{ type: "input_text", text: message.content }, ...attachments.map((attachment) => ({ type: "input_image", image_url: attachment.data }))] }
          : message),
        max_output_tokens: maxTokens(settings.responseLength),
        store: false,
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) await responseError(response, "OpenAI");
    const data = (await response.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
    };
    const text =
      data.output_text ||
      data.output
        ?.flatMap((item) => item.content ?? [])
        .filter((item) => item.type === "output_text")
        .map((item) => item.text ?? "")
        .join("\n") || "";
    if (!text) throw new Error("OpenAI returned no text output.");
    return { text, provider, model };
  }

  if (provider === "anthropic") {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens(settings.responseLength),
        system,
        messages: trimmedHistory.map((message, index) => attachments.length && index === trimmedHistory.length - 1 && message.role === "user"
          ? { role: "user", content: [...attachments.map((attachment) => ({ type: "image", source: { type: "base64", media_type: attachment.type, data: attachmentBytes(attachment) } })), { type: "text", text: message.content }] }
          : message),
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) await responseError(response, "Anthropic");
    const data = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
    const text = (data.content ?? [])
      .filter((item) => item.type === "text")
      .map((item) => item.text ?? "")
      .join("\n");
    if (!text) throw new Error("Anthropic returned no text output.");
    return { text, provider, model };
  }

  if (provider === "gemini") {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: trimmedHistory.map((message, index) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: [
              ...(attachments.length && index === trimmedHistory.length - 1 && message.role === "user" ? attachments.map((attachment) => ({ inline_data: { mime_type: attachment.type, data: attachmentBytes(attachment) } })) : []),
              { text: message.content },
            ],
          })),
          generationConfig: { maxOutputTokens: maxTokens(settings.responseLength) },
        }),
        signal: AbortSignal.timeout(90_000),
      },
    );
    if (!response.ok) await responseError(response, "Gemini");
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("\n");
    if (!text) throw new Error("Gemini returned no text output.");
    return { text, provider, model };
  }

  if (provider === "custom") {
    const baseUrl = settings.customBaseUrl || process.env.CUSTOM_MODEL_BASE_URL || "";
    if (!baseUrl) throw new Error("Add your OpenAI-compatible base URL in Model Studio.");
    const key = customCredential(settings.customApiKeyEnv);
    const response = await fetch(customChatUrl(baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...compatibleMessages(trimmedHistory, attachments)],
        max_tokens: maxTokens(settings.responseLength),
        stream: false,
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!response.ok) await responseError(response, "Custom model");
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text) throw new Error("The custom model returned no text output.");
    return { text, provider, model };
  }

  if (provider === "pollinations") {
    const freeSystem = system.length > 12_000 ? `${system.slice(0, 11_800)}\n[Context truncated to fit the free provider limit.]` : system;
    const freeMessages = [{ role: "system", content: freeSystem }, ...compatibleMessages(trimmedHistory, attachments)];
    let characters = freeMessages.reduce((sum, message) => sum + JSON.stringify(message.content).length, 0);
    while (freeMessages.length > 2 && characters > 14_000) {
      const removed = freeMessages.splice(1, 1)[0];
      characters -= JSON.stringify(removed.content).length;
    }
    const response = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.POLLINATIONS_API_KEY
          ? { Authorization: `Bearer ${process.env.POLLINATIONS_API_KEY}` }
          : {}),
      },
      body: JSON.stringify({
        model,
        messages: freeMessages,
        max_tokens: Math.min(1400, maxTokens(settings.responseLength)),
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      if (response.status === 402 || response.status === 429) {
        const retry = response.headers.get("retry-after");
        throw new Error(`The free AI quota is busy${retry ? `; retry in ${retry} seconds` : ""}. You can wait, choose another provider, or use a local Ollama model.`);
      }
      await responseError(response, "Free AI");
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text) throw new Error("Free AI returned no text output.");
    return { text, provider, model };
  }

  const baseUrl = process.env.OLLAMA_BASE_URL;
  if (!baseUrl) return localPlanner(latest, mode, sources);
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [{ role: "system", content: system }, ...trimmedHistory.map((message, index) => attachments.length && index === trimmedHistory.length - 1 && message.role === "user" ? { ...message, images: attachments.map(attachmentBytes) } : message)],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) await responseError(response, "Ollama");
  const data = (await response.json()) as { message?: { content?: string } };
  if (!data.message?.content) throw new Error("Ollama returned no text output.");
  return { text: data.message.content, provider, model };
}
