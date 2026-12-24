import { db } from "@/db";
import { evaluationRuns, trainingDatasets, type EvaluationCaseResult, type TrainingExample } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import { splitExamples } from "@/lib/training";
import type { ProviderName } from "@/lib/types";
import { clarityMetrics, safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

function tokenCounts(text: string) {
  const counts = new Map<string, number>();
  for (const token of text.toLowerCase().match(/[a-z0-9][a-z0-9_'-]+/g) ?? []) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}
function tokenF1(reference: string, output: string) {
  const expected = tokenCounts(reference); const actual = tokenCounts(output);
  const expectedTotal = [...expected.values()].reduce((sum, value) => sum + value, 0);
  const actualTotal = [...actual.values()].reduce((sum, value) => sum + value, 0);
  if (!expectedTotal || !actualTotal) return 0;
  let overlap = 0;
  for (const [token, count] of expected) overlap += Math.min(count, actual.get(token) ?? 0);
  const precision = overlap / actualTotal; const recall = overlap / expectedTotal;
  return precision + recall ? Math.round((2 * precision * recall) / (precision + recall) * 1000) / 10 : 0;
}
function average(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10 : 0;
}
function parseJudge(text: string): EvaluationCaseResult["judge"] {
  const start = text.indexOf("{"); const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Judge returned no JSON object.");
  const data = JSON.parse(text.slice(start, end + 1)) as { winner?: string; baseScore?: number; candidateScore?: number; rationale?: string };
  if (!["base", "candidate", "tie"].includes(data.winner || "")) throw new Error("Judge returned an invalid winner.");
  return {
    winner: data.winner as "base" | "candidate" | "tie",
    baseScore: Math.min(5, Math.max(1, Number(data.baseScore) || 1)),
    candidateScore: Math.min(5, Math.max(1, Number(data.candidateScore) || 1)),
    rationale: (data.rationale || "No rationale supplied.").slice(0, 2000),
  };
}

export async function POST(request: Request) {
  let evaluationId = "";
  try {
    const body = (await request.json()) as {
      datasetId?: string; trainingJobId?: string; provider?: ProviderName;
      baseModel?: string; candidateModel?: string; exampleIds?: string[]; judge?: boolean;
    };
    if (!body.datasetId || !body.baseModel || !body.candidateModel) return Response.json({ error: "Dataset, base model, and candidate model are required." }, { status: 400 });
    if (!body.provider || !["openai", "custom", "anthropic", "gemini", "ollama", "pollinations"].includes(body.provider)) return Response.json({ error: "Choose a supported inference provider." }, { status: 400 });
    const [dataset] = await db.select().from(trainingDatasets).where(eq(trainingDatasets.id, body.datasetId));
    if (!dataset) return Response.json({ error: "Dataset not found." }, { status: 404 });
    const split = splitExamples(dataset.examples);
    const selected = body.exampleIds?.length
      ? dataset.examples.filter((example) => body.exampleIds!.includes(example.id)).slice(0, 3)
      : (split.valid.length ? split.valid : split.train.slice(-3)).slice(0, 3);
    if (!selected.length) return Response.json({ error: "Add evaluation examples to this dataset first." }, { status: 400 });
    const validIds = new Set(split.valid.map((example) => example.id));
    const heldOut = selected.every((example) => validIds.has(example.id));
    const [evaluation] = await db.insert(evaluationRuns).values({
      datasetId: dataset.id,
      trainingJobId: body.trainingJobId || null,
      provider: body.provider,
      baseModel: body.baseModel,
      candidateModel: body.candidateModel,
      status: "running",
      heldOut,
      metrics: { judgeRequested: Boolean(body.judge), caseCount: selected.length },
    }).returning();
    evaluationId = evaluation.id;
    const settings = await getPublicSettings();
    const results: EvaluationCaseResult[] = [];

    async function runModel(model: string, example: TrainingExample) {
      const started = Date.now();
      try {
        const response = await generateAnswer({
          settings: { ...settings, provider: body.provider!, model, responseLength: "balanced" },
          memories: [], knowledge: [], sources: [],
          history: [{ role: "user", content: `${example.system ? `${example.system}\n\n` : ""}${example.user}` }],
          mode: "think",
        });
        if (response.provider === "local") throw new Error("The selected inference provider is unavailable.");
        return { output: response.text, latency: Date.now() - started, error: undefined };
      } catch (error) {
        return { output: "", latency: Date.now() - started, error: safeError(error) };
      }
    }

    for (const example of selected) {
      const base = await runModel(body.baseModel, example);
      const candidate = await runModel(body.candidateModel, example);
      const result: EvaluationCaseResult = {
        exampleId: example.id,
        prompt: example.user,
        reference: example.assistant,
        baseOutput: base.output,
        candidateOutput: candidate.output,
        baseError: base.error,
        candidateError: candidate.error,
        baseLatencyMs: base.latency,
        candidateLatencyMs: candidate.latency,
        baseTokenF1: base.error ? 0 : tokenF1(example.assistant, base.output),
        candidateTokenF1: candidate.error ? 0 : tokenF1(example.assistant, candidate.output),
        baseClarity: base.error ? 0 : clarityMetrics(base.output).readingEase,
        candidateClarity: candidate.error ? 0 : clarityMetrics(candidate.output).readingEase,
        judge: null,
      };
      if (body.judge && !base.error && !candidate.error) {
        try {
          const judged = await generateAnswer({
            settings, memories: [], knowledge: [], sources: [], mode: "think",
            history: [{ role: "user", content: `Act as a strict evaluation judge. Compare BASE and CANDIDATE with the REFERENCE for the same PROMPT. Score correctness, instruction following, specificity, and usefulness from 1–5. Do not reward verbosity. Return only JSON: {"winner":"base|candidate|tie","baseScore":1-5,"candidateScore":1-5,"rationale":"specific evidence"}\n\nPROMPT:\n${example.user.slice(0, 5000)}\n\nREFERENCE:\n${example.assistant.slice(0, 5000)}\n\nBASE:\n${base.output.slice(0, 5000)}\n\nCANDIDATE:\n${candidate.output.slice(0, 5000)}` }],
          });
          if (judged.provider === "local") throw new Error("No judge model is available.");
          result.judge = parseJudge(judged.text);
        } catch (error) { result.judgeError = safeError(error); }
      }
      results.push(result);
      await db.update(evaluationRuns).set({ results, updatedAt: new Date() }).where(eq(evaluationRuns.id, evaluation.id));
    }

    const successfulCandidates = results.filter((result) => !result.candidateError);
    if (!successfulCandidates.length) throw new Error("Every candidate generation failed. Inspect the per-example errors before evaluating again.");
    const successfulBase = results.filter((result) => !result.baseError);
    const judged = results.filter((result) => result.judge);
    const metrics = {
      caseCount: results.length,
      heldOut,
      candidateSuccesses: successfulCandidates.length,
      baseSuccesses: successfulBase.length,
      baseTokenF1: average(successfulBase.map((result) => result.baseTokenF1)),
      candidateTokenF1: average(successfulCandidates.map((result) => result.candidateTokenF1)),
      baseClarity: average(successfulBase.map((result) => result.baseClarity)),
      candidateClarity: average(successfulCandidates.map((result) => result.candidateClarity)),
      baseLatencyMs: Math.round(average(successfulBase.map((result) => result.baseLatencyMs))),
      candidateLatencyMs: Math.round(average(successfulCandidates.map((result) => result.candidateLatencyMs))),
      judgedCases: judged.length,
      candidateWins: judged.filter((result) => result.judge?.winner === "candidate").length,
      baseWins: judged.filter((result) => result.judge?.winner === "base").length,
      ties: judged.filter((result) => result.judge?.winner === "tie").length,
      judgeProvider: body.judge ? settings.provider : null,
      judgeModel: body.judge ? settings.model || "provider-default" : null,
      methodology: "Reference-token F1 is lexical overlap, not semantic correctness. Clarity is Flesch reading ease. Judge scores are model-generated and shown with rationale.",
    };
    const [completed] = await db.update(evaluationRuns).set({ status: "completed", metrics, results, updatedAt: new Date() }).where(eq(evaluationRuns.id, evaluation.id)).returning();
    return Response.json({ evaluation: completed }, { status: 201 });
  } catch (error) {
    if (evaluationId) await db.update(evaluationRuns).set({ status: "failed", error: safeError(error), updatedAt: new Date() }).where(eq(evaluationRuns.id, evaluationId));
    return Response.json({ error: safeError(error), evaluationId }, { status: 500 });
  }
}
