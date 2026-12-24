export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function titleFromPrompt(prompt: string) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New conversation";
  return clean.length > 52 ? `${clean.slice(0, 52).trim()}…` : clean;
}

export function stripHtml(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function safeError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(
    new Date(value),
  );
}

export function downloadText(filename: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function humanStyleLabel(index: number) {
  if (index < 30) return "Direct & technical";
  if (index < 50) return "Crisp & clear";
  if (index < 75) return "Clear & natural";
  if (index < 90) return "Warm & explanatory";
  return "Gentle, step by step";
}

export function countSyllables(word: string) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const groups = clean
    .replace(/(?:[^laeiouy]e|ed|es)$/, "")
    .replace(/^y/, "")
    .match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/** A transparent, local readability estimate—not a pretend model score. */
export function clarityMetrics(text: string) {
  const words = text.match(/[\w’'-]+/g) ?? [];
  const sentences = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const syllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
  const wordCount = Math.max(1, words.length);
  const readingEase = clamp(
    206.835 - 1.015 * (wordCount / sentences) - 84.6 * (syllables / wordCount),
    0,
    100,
  );
  return {
    readingEase: Math.round(readingEase),
    words: words.length,
    averageSentence: Math.round(wordCount / sentences),
  };
}
