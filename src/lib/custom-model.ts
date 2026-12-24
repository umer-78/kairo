export function customBase(value: string) {
  const trimmed = value.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "").replace(/\/models$/, "");
  const url = new URL(trimmed);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Custom model endpoints must use HTTP or HTTPS.");
  return trimmed;
}

export function customChatUrl(value: string) {
  const base = customBase(value);
  return `${base.endsWith("/v1") ? base : `${base}/v1`}/chat/completions`;
}

export function customModelsUrl(value: string) {
  const base = customBase(value);
  return `${base.endsWith("/v1") ? base : `${base}/v1`}/models`;
}

export function customCredential(envName?: string) {
  const name = envName || "CUSTOM_MODEL_API_KEY";
  if (!/^[A-Z_][A-Z0-9_]*$/.test(name)) throw new Error("Credential environment names may contain only A–Z, 0–9, and underscores.");
  return process.env[name] || "";
}
