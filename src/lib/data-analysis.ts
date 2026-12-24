import Papa from "papaparse";
import type { DataColumnProfile } from "@/db/schema";

export type DataRow = Record<string, string>;
export type ParsedData = { rows: DataRow[]; columns: string[]; warnings: string[] };

export function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const clean = String(value ?? "").trim().replace(/[$£€,\s]/g, "").replace(/%$/, "");
  if (!clean || !/^[-+]?\d*\.?\d+(?:e[-+]?\d+)?$/i.test(clean)) return null;
  const number = Number(clean);
  return Number.isFinite(number) ? number : null;
}
function round(value: number, digits = 3) {
  const factor = 10 ** digits; return Math.round(value * factor) / factor;
}
function normalizeRows(value: unknown[]): DataRow[] {
  return value.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object" && !Array.isArray(row))).map((row) => Object.fromEntries(Object.entries(row).map(([key, item]) => [key.trim(), item == null ? "" : typeof item === "object" ? JSON.stringify(item) : String(item)])));
}

export function parseTabular(content: string, sourceName: string): ParsedData {
  const warnings: string[] = [];
  let rows: DataRow[] = [];
  if (sourceName.toLowerCase().endsWith(".json") || /^[\s]*[\[{]/.test(content)) {
    try {
      const parsed = JSON.parse(content) as unknown;
      const array = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" ? (parsed as { data?: unknown; rows?: unknown; items?: unknown }).data ?? (parsed as { rows?: unknown }).rows ?? (parsed as { items?: unknown }).items : null;
      if (!Array.isArray(array)) throw new Error("JSON must be an array of objects or contain a data, rows, or items array.");
      rows = normalizeRows(array);
    } catch (error) {
      if (sourceName.toLowerCase().endsWith(".json")) throw error;
    }
  }
  if (!rows.length) {
    const parsed = Papa.parse<DataRow>(content, { header: true, skipEmptyLines: "greedy", transformHeader: (header) => header.trim() });
    warnings.push(...parsed.errors.slice(0, 8).map((error) => `Row ${error.row ?? "?"}: ${error.message}`));
    rows = normalizeRows(parsed.data);
  }
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter(Boolean).slice(0, 80);
  rows = rows.slice(0, 50_000).map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? ""])));
  if (rows.length === 50_000) warnings.push("Analysis is limited to the first 50,000 rows.");
  if (columns.length === 80) warnings.push("Analysis is limited to the first 80 columns.");
  return { rows, columns, warnings };
}

function profileColumn(rows: DataRow[], name: string): DataColumnProfile {
  const values = rows.map((row) => String(row[name] ?? "").trim());
  const present = values.filter(Boolean);
  const missing = values.length - present.length;
  const unique = new Set(present).size;
  const numeric = present.map(parseNumber);
  const numericCount = numeric.filter((value): value is number => value !== null).length;
  const isNumeric = present.length > 0 && numericCount / present.length >= 0.85;
  const dateCount = present.filter((value) => /[-/:T]/.test(value) && Number.isFinite(Date.parse(value))).length;
  const isDate = !isNumeric && present.length > 0 && dateCount / present.length >= 0.85;
  const booleans = new Set(["true", "false", "yes", "no", "0", "1"]);
  const isBoolean = present.length > 0 && present.every((value) => booleans.has(value.toLowerCase()));
  const counts = new Map<string, number>();
  present.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  const topValues = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([value, count]) => ({ value, count }));
  const profile: DataColumnProfile = {
    name,
    type: isNumeric ? "numeric" : isDate ? "date" : isBoolean ? "boolean" : unique <= Math.max(12, Math.sqrt(rows.length)) ? "categorical" : "text",
    missing,
    missingPct: rows.length ? round(missing / rows.length * 100, 1) : 0,
    unique,
    topValues,
    anomalies: [],
    histogram: [],
  };
  if (!isNumeric) return profile;
  const numbers = (numeric.filter((value): value is number => value !== null)).sort((a, b) => a - b);
  const mean = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  const variance = numbers.length > 1 ? numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (numbers.length - 1) : 0;
  const stdDev = Math.sqrt(variance);
  const middle = Math.floor(numbers.length / 2);
  profile.mean = round(mean);
  profile.median = round(numbers.length % 2 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2);
  profile.min = round(numbers[0]); profile.max = round(numbers[numbers.length - 1]); profile.stdDev = round(stdDev);
  if (stdDev > 0) {
    profile.anomalies = rows.map((row, index) => {
      const value = parseNumber(row[name]);
      return value === null ? null : { row: index + 1, value, zScore: round((value - mean) / stdDev, 2) };
    }).filter((item): item is { row: number; value: number; zScore: number } => Boolean(item && Math.abs(item.zScore) >= 3)).sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore)).slice(0, 10);
  }
  const min = numbers[0]; const max = numbers[numbers.length - 1];
  if (min === max) profile.histogram = [{ label: String(round(min)), count: numbers.length }];
  else {
    const bins = 8; const width = (max - min) / bins;
    profile.histogram = Array.from({ length: bins }, (_, index) => {
      const start = min + index * width; const end = index === bins - 1 ? max : start + width;
      const count = numbers.filter((value) => index === bins - 1 ? value >= start && value <= end : value >= start && value < end).length;
      return { label: `${round(start, 1)}–${round(end, 1)}`, count };
    });
  }
  return profile;
}

function pearson(pairs: Array<[number, number]>) {
  if (pairs.length < 3) return 0;
  const meanX = pairs.reduce((sum, pair) => sum + pair[0], 0) / pairs.length;
  const meanY = pairs.reduce((sum, pair) => sum + pair[1], 0) / pairs.length;
  let numerator = 0; let x = 0; let y = 0;
  for (const pair of pairs) { const dx = pair[0] - meanX; const dy = pair[1] - meanY; numerator += dx * dy; x += dx ** 2; y += dy ** 2; }
  return x && y ? numerator / Math.sqrt(x * y) : 0;
}

export function analyzeRows(rows: DataRow[], columns: string[], warnings: string[]) {
  const profiles = columns.map((column) => profileColumn(rows, column));
  const seen = new Set<string>(); let duplicateRows = 0;
  for (const row of rows) { const key = JSON.stringify(row); if (seen.has(key)) duplicateRows++; else seen.add(key); }
  const correlations: Array<{ a: string; b: string; r: number }> = [];
  const numeric = profiles.filter((profile) => profile.type === "numeric").slice(0, 20);
  for (let a = 0; a < numeric.length; a++) for (let b = a + 1; b < numeric.length; b++) {
    const pairs = rows.map((row) => [parseNumber(row[numeric[a].name]), parseNumber(row[numeric[b].name])] as const).filter((pair): pair is readonly [number, number] => pair[0] !== null && pair[1] !== null).map((pair) => [pair[0], pair[1]] as [number, number]);
    const r = pearson(pairs);
    if (Math.abs(r) >= 0.25) correlations.push({ a: numeric[a].name, b: numeric[b].name, r: round(r, 3) });
  }
  correlations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  return {
    profiles,
    metrics: {
      rowCount: rows.length,
      columnCount: columns.length,
      duplicateRows,
      duplicatePct: rows.length ? round(duplicateRows / rows.length * 100, 1) : 0,
      anomalyCount: profiles.reduce((sum, profile) => sum + profile.anomalies.length, 0),
      numericColumns: numeric.length,
      dateColumns: profiles.filter((profile) => profile.type === "date").map((profile) => profile.name),
      correlations: correlations.slice(0, 20),
      warnings,
    },
  };
}

export function computeChart(rows: DataRow[], x: string, y: string, aggregation: "count" | "sum" | "average" | "min" | "max") {
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    const rawX = String(row[x] ?? "(empty)").trim() || "(empty)";
    const parsedDate = /[-/:T]/.test(rawX) && Number.isFinite(Date.parse(rawX)) ? new Date(rawX) : null;
    const key = parsedDate ? parsedDate.toISOString().slice(0, 10) : rawX.slice(0, 80);
    const numeric = aggregation === "count" ? 1 : parseNumber(row[y]);
    if (numeric === null) continue;
    groups.set(key, [...(groups.get(key) ?? []), numeric]);
  }
  const data = [...groups.entries()].map(([name, values]) => ({
    name,
    value: round(aggregation === "count" ? values.length : aggregation === "sum" ? values.reduce((sum, value) => sum + value, 0) : aggregation === "average" ? values.reduce((sum, value) => sum + value, 0) / values.length : aggregation === "min" ? Math.min(...values) : Math.max(...values), 3),
    count: values.length,
    timestamp: Number.isFinite(Date.parse(name)) ? Date.parse(name) : null,
  }));
  const chronological = data.length > 1 && data.every((item) => item.timestamp !== null);
  data.sort((a, b) => chronological ? Number(a.timestamp) - Number(b.timestamp) : b.value - a.value);
  return { data: (chronological ? data.slice(-30) : data.slice(0, 30)).map(({ name, value, count }) => ({ name, value, count })), chronological };
}
