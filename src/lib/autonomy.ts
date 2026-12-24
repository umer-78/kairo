export const actionRisk = {
  list: 10,
  notify: 20,
  read: 30,
  repo_index: 40,
  run: 70,
  write: 80,
  train: 90,
  fuse: 85,
} as const;

export type ActionKind = keyof typeof actionRisk;

export function riskForKind(kind: string) {
  return actionRisk[kind as ActionKind] ?? 100;
}

export function shouldPause(kind: string, threshold: number) {
  return riskForKind(kind) >= threshold;
}

export function autonomyLabel(threshold: number) {
  if (threshold <= 20) return "Ask before almost everything";
  if (threshold <= 50) return "Read-only autonomy";
  if (threshold <= 75) return "Balanced autonomy";
  if (threshold <= 90) return "Build and write autonomously";
  return "Maximum scoped autonomy";
}
