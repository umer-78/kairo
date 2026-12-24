import { db } from "@/db";
import { knowledgeChunks, knowledgeDocuments } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";

export function chunkKnowledge(input: string, size = 1400, overlap = 160) {
  const text = input.replace(/\r\n/g, "\n").trim().slice(0, 300_000);
  if (!text) return [];
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";
  const push = () => { if (current.trim()) chunks.push(current.trim()); current = ""; };
  for (const paragraph of paragraphs) {
    if (paragraph.length > size) {
      push();
      let start = 0;
      while (start < paragraph.length) {
        chunks.push(paragraph.slice(start, start + size).trim());
        if (start + size >= paragraph.length) break;
        start += size - overlap;
      }
      continue;
    }
    if ((current + "\n\n" + paragraph).length > size) push();
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  push();
  return chunks.filter(Boolean).slice(0, 400);
}

const stopWords = new Set(["the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "how", "what", "when", "where", "why", "you", "your", "our", "can", "could", "should", "would", "about", "into", "using", "use"]);
function terms(value: string) {
  return [...new Set((value.toLowerCase().match(/[a-z0-9][a-z0-9+.#_-]{2,}/g) ?? []).filter((term) => !stopWords.has(term)))].slice(0, 30);
}
function occurrences(haystack: string, needle: string) {
  let count = 0; let index = haystack.indexOf(needle);
  while (index >= 0 && count < 8) { count++; index = haystack.indexOf(needle, index + needle.length); }
  return count;
}

export type KnowledgeMatch = { title: string; content: string; score: number; documentId: string };

/** Transparent lexical retrieval over your own chunks; no external embedding call. */
export async function retrieveKnowledge(query: string, limit = 5, documentId?: string): Promise<KnowledgeMatch[]> {
  const queryTerms = terms(query);
  if (!queryTerms.length) return [];
  const rows = await db.select({
    documentId: knowledgeDocuments.id,
    title: knowledgeDocuments.title,
    content: knowledgeChunks.content,
    updatedAt: knowledgeDocuments.updatedAt,
  }).from(knowledgeChunks)
    .innerJoin(knowledgeDocuments, eq(knowledgeChunks.documentId, knowledgeDocuments.id))
    .where(documentId ? and(eq(knowledgeDocuments.enabled, true), eq(knowledgeDocuments.id, documentId)) : eq(knowledgeDocuments.enabled, true))
    .orderBy(desc(knowledgeDocuments.updatedAt))
    .limit(4000);

  return rows.map((row) => {
    const content = row.content.toLowerCase();
    const title = row.title.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      const inTitle = occurrences(title, term);
      const inContent = occurrences(content, term);
      score += inTitle * 5 + inContent * (1 + Math.min(2, inTitle));
    }
    score = score / Math.max(1, Math.sqrt(row.content.length / 1100));
    return { documentId: row.documentId, title: row.title, content: row.content, score };
  }).filter((row) => row.score >= 1.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((row) => ({ ...row, score: Math.round(row.score * 10) / 10 }));
}
