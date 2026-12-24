function authHeaders(): Record<string, string> {
  return process.env.POLLINATIONS_API_KEY
    ? { Authorization: `Bearer ${process.env.POLLINATIONS_API_KEY}` }
    : {};
}

function quotaError(response: Response, kind: string) {
  const retry = response.headers.get("retry-after");
  if (response.status === 402 || response.status === 429) {
    return new Error(`Free ${kind} is rate-limited${retry ? `; try again in ${retry} seconds` : ""}. The published anonymous limits apply per IP.`);
  }
  if (response.status === 401 || response.status === 403) {
    return new Error(`${kind} needs a Pollinations key or free account credits. Add POLLINATIONS_API_KEY, or choose local ComfyUI for open-weight generation.`);
  }
  return new Error(`Pollinations ${kind} returned ${response.status}.`);
}

export function freeImageDimensions(ratio: string) {
  if (ratio === "16:9") return { width: 960, height: 540 };
  if (ratio === "9:16") return { width: 540, height: 960 };
  if (ratio === "4:3") return { width: 880, height: 660 };
  if (ratio === "3:4") return { width: 660, height: 880 };
  return { width: 768, height: 768 };
}

export async function generateFreeImage(prompt: string, ratio: string, seed: number) {
  const dimensions = freeImageDimensions(ratio);
  const params = new URLSearchParams({
    width: String(dimensions.width),
    height: String(dimensions.height),
    seed: String(seed),
  });
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params}`;
  const response = await fetch(url, {
    headers: { Accept: "image/*", ...authHeaders() },
    signal: AbortSignal.timeout(150_000),
  });
  if (!response.ok) throw quotaError(response, "image generation");
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new Error("The free image provider returned a page instead of an image. It may be waiting for a rate-limit slot.");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 500) throw new Error("The free image provider returned an empty image.");
  return { url, bytes: bytes.byteLength, ...dimensions };
}

export async function generatePollinationsVideo({
  prompt,
  ratio,
  duration,
  model,
}: {
  prompt: string;
  ratio: string;
  duration: number;
  model: string;
}) {
  const params = new URLSearchParams({
    model,
    duration: String(duration),
    aspectRatio: ratio,
  });
  const requestUrl = `https://gen.pollinations.ai/video/${encodeURIComponent(prompt)}?${params}`;
  const response = await fetch(requestUrl, {
    headers: { Accept: "video/mp4,application/json", ...authHeaders() },
    signal: AbortSignal.timeout(280_000),
  });
  if (!response.ok) throw quotaError(response, "video generation");
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const data = (await response.json()) as {
      data?: Array<{ url?: string; b64_json?: string }>;
      url?: string;
      error?: string;
    };
    if (data.error) throw new Error(data.error);
    const remoteUrl = data.data?.[0]?.url ?? data.url;
    if (remoteUrl) return { remoteUrl, requestUrl, model };
    if (data.data?.[0]?.b64_json) {
      return { remoteUrl: null, requestUrl, model };
    }
    throw new Error("Pollinations returned no video URL.");
  }
  if (!type.startsWith("video/") && !type.includes("octet-stream")) {
    throw new Error("The video provider returned an unexpected response instead of a video.");
  }
  // Reading the response verifies generation succeeded. Pollinations' Link header
  // points at its generated media store, so large video bytes need not enter PostgreSQL.
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 1000) throw new Error("The video provider returned an empty file.");
  const link = response.headers.get("link")?.match(/<([^>]+)>/)?.[1];
  return { remoteUrl: link ?? null, requestUrl, model, bytes: bytes.byteLength };
}
