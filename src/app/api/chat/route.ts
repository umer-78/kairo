import { db } from "@/db";
import { conversations, memories, messages } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { searchInternet } from "@/lib/research";
import { retrieveKnowledge } from "@/lib/knowledge";
import { getPublicSettings } from "@/lib/store";
import type { Source, Attachment } from "@/lib/types";
import { safeError, titleFromPrompt } from "@/lib/utils";
import { and, asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  let conversationId = "";
  try {
    const body = (await request.json()) as {
      conversationId?: string;
      content?: string;
      mode?: string;
      useWeb?: boolean;
      researchQuery?: string;
      title?: string;
      attachments?: Attachment[];
    };
    const attachments = (Array.isArray(body.attachments) ? body.attachments : []).filter((attachment) => attachment && ["image/jpeg", "image/png", "image/webp"].includes(attachment.type) && typeof attachment.data === "string" && attachment.data.startsWith(`data:${attachment.type};base64,`)).slice(0, 3);
    if (attachments.some((attachment) => attachment.size > 3_000_000 || attachment.data.length > 4_200_000)) return Response.json({ error: "Each image must be under 3 MB." }, { status: 400 });
    if (attachments.reduce((sum, attachment) => sum + attachment.size, 0) > 6_000_000) return Response.json({ error: "Attach at most 6 MB of images per message." }, { status: 400 });
    const content = body.content?.trim() || (attachments.length ? "Analyze the attached image in detail. Explain what matters for my work." : "");
    if (!content) return Response.json({ error: "Write a message first." }, { status: 400 });
    if (content.length > 16_000)
      return Response.json({ error: "Keep each message under 16,000 characters." }, { status: 400 });
    const mode = ["think", "code", "research", "create"].includes(body.mode ?? "")
      ? body.mode!
      : "think";

    if (body.conversationId) {
      const [existing] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, body.conversationId));
      if (!existing) return Response.json({ error: "Conversation not found." }, { status: 404 });
      conversationId = existing.id;
    } else {
      const [created] = await db
        .insert(conversations)
        .values({ title: titleFromPrompt(body.title || content), mode })
        .returning();
      conversationId = created.id;
    }

    await db.insert(messages).values({ conversationId, role: "user", content, mode, attachments });

    const [settings, memoryRows, previous, knowledgeMatches] = await Promise.all([
      getPublicSettings(),
      db.select().from(memories).where(eq(memories.enabled, true)).limit(30),
      db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(asc(messages.createdAt)),
      retrieveKnowledge(content, 5),
    ]);

    let sources: Source[] = [];
    let researchProviders: string[] = [];
    let notice = "";
    const shouldResearch = mode === "research" || (body.useWeb && settings.webEnabled);
    if (shouldResearch) {
      try {
        const research = await searchInternet(body.researchQuery?.trim() || content);
        sources = research.sources;
        researchProviders = research.providers;
        notice = research.notice ?? "";
        if (!sources.length) throw new Error(notice || "No live sources were found.");
      } catch (error) {
        const text = `**Live research did not complete.** ${safeError(
          error,
        )}\n\nI have not substituted stale knowledge or invented citations. Try a narrower query, paste a public article URL, or configure \`TAVILY_API_KEY\` for broader web results.`;
        await db.insert(messages).values({
          conversationId,
          role: "assistant",
          content: text,
          mode,
          provider: "local",
          sources: [],
        });
        const rows = await db
          .select()
          .from(messages)
          .where(eq(messages.conversationId, conversationId))
          .orderBy(asc(messages.createdAt));
        return Response.json({ conversationId, messages: rows, degraded: true });
      }
    }

    let generated;
    let degraded = false;
    try {
      generated = await generateAnswer({
        settings,
        memories: memoryRows.map((memory) => ({
          ...memory,
          createdAt: memory.createdAt.toISOString(),
          updatedAt: memory.updatedAt.toISOString(),
        })),
        history: previous.map((message) => ({
          role: message.role as "user" | "assistant" | "system",
          content: message.content,
        })),
        mode,
        sources,
        knowledge: knowledgeMatches,
        attachments,
      });
    } catch (error) {
      degraded = true;
      generated = {
        provider: "local" as const,
        model: "connection-error",
        text: `**The connected model could not answer.** ${safeError(
          error,
        )}\n\nYour message and ${
          sources.length ? `${sources.length} live sources are` : "conversation are"
        } still saved. Check the model name, credential, quota, or provider selection, then retry. I have not fabricated a fallback answer.`,
      };
    }

    await db.insert(messages).values({
      conversationId,
      role: "assistant",
      content: generated.text,
      mode,
      provider: generated.provider,
      sources,
      knowledge: knowledgeMatches.map((item) => ({ title: item.title, documentId: item.documentId, score: item.score })),
    });
    await db
      .update(conversations)
      .set({ updatedAt: new Date(), mode })
      .where(eq(conversations.id, conversationId));
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt));
    return Response.json({
      conversation,
      conversationId,
      messages: rows,
      sources,
      researchProviders,
      notice,
      degraded,
      model: generated.model,
    });
  } catch (error) {
    return Response.json({ error: safeError(error), conversationId }, { status: 500 });
  }
}
