export type ReplicatePrediction = {
  id: string;
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: string | string[] | { url?: string } | null;
  error?: string | null;
  logs?: string;
};

function validateModel(model: string) {
  if (!/^[\w-]+\/[\w.-]+$/.test(model)) throw new Error("Invalid Replicate model identifier.");
  return model;
}

export function outputUrl(output: ReplicatePrediction["output"]) {
  if (typeof output === "string") return output;
  if (Array.isArray(output)) return output.find((item) => typeof item === "string") ?? null;
  return output?.url ?? null;
}

export async function createPrediction(model: string, input: Record<string, unknown>) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("REPLICATE_API_TOKEN is not configured.");
  const response = await fetch(
    `https://api.replicate.com/v1/models/${validateModel(model)}/predictions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "wait",
      },
      body: JSON.stringify({ input }),
      signal: AbortSignal.timeout(75_000),
    },
  );
  if (!response.ok) {
    const body = await response.text();
    let detail = `Replicate returned ${response.status}`;
    try {
      const parsed = JSON.parse(body) as { detail?: string; error?: string };
      detail = parsed.detail || parsed.error || detail;
    } catch {
      // Keep the concise HTTP error when the provider does not return JSON.
    }
    throw new Error(detail.slice(0, 500));
  }
  return (await response.json()) as ReplicatePrediction;
}

export async function getPrediction(id: string) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("REPLICATE_API_TOKEN is not configured.");
  if (!/^[\w-]+$/.test(id)) throw new Error("Invalid prediction id.");
  const response = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Replicate status returned ${response.status}`);
  return (await response.json()) as ReplicatePrediction;
}
