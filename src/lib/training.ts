import type { TrainingExample } from "@/db/schema";

export function validateExamples(examples: TrainingExample[]) {
  const errors: string[] = [];
  if (examples.length < 10) errors.push("Add at least 10 reviewed examples; 50–100 diverse examples are a better starting point.");
  const seen = new Set<string>();
  examples.forEach((example, index) => {
    if (!example.user.trim() || !example.assistant.trim()) errors.push(`Example ${index + 1} needs both user and assistant content.`);
    if (example.user.length > 16_000 || example.assistant.length > 16_000) errors.push(`Example ${index + 1} exceeds the 16,000-character per-message limit.`);
    const key = `${example.user.trim()}\n${example.assistant.trim()}`.toLowerCase();
    if (seen.has(key)) errors.push(`Example ${index + 1} is an exact duplicate.`);
    seen.add(key);
  });
  return [...new Set(errors)].slice(0, 12);
}

export function splitExamples(examples: TrainingExample[]) {
  if (examples.length < 20) return { train: examples, valid: [] as TrainingExample[] };
  const train: TrainingExample[] = [];
  const valid: TrainingExample[] = [];
  examples.forEach((example, index) => (index % 10 === 9 ? valid : train).push(example));
  return { train, valid };
}

export function examplesJsonl(examples: TrainingExample[]) {
  return examples.map((example) => JSON.stringify({
    messages: [
      ...(example.system?.trim() ? [{ role: "system", content: example.system.trim() }] : []),
      { role: "user", content: example.user.trim() },
      { role: "assistant", content: example.assistant.trim() },
    ],
  })).join("\n") + "\n";
}
