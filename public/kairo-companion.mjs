#!/usr/bin/env node
/**
 * Kairo Mac Companion
 * Run: node kairo-companion.mjs --url https://your-app.com --token YOUR_TOKEN --root ~/Projects
 * Optional: repeat --root for more folders. Node 18+ is required. No npm dependencies.
 */
import { spawn } from "node:child_process";
import { readFile, writeFile, readdir, stat, realpath } from "node:fs/promises";
import { homedir, hostname, platform } from "node:os";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";

const args = process.argv.slice(2);
function argument(name) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}
const roots = args.reduce((all, value, index) => {
  if (value === "--root" && args[index + 1]) all.push(expand(args[index + 1]));
  return all;
}, []);
const baseUrl = (argument("url") || process.env.KAIRO_URL || "").replace(/\/$/, "");
const token = argument("token") || process.env.KAIRO_TOKEN || "";
const deviceName = argument("name") || `${hostname()} (Kairo)`;
const configPath = resolve(homedir(), ".kairo-companion.json");

if (!baseUrl || !token || !roots.length || !/^https?:\/\//.test(baseUrl)) {
  console.error("Usage: node kairo-companion.mjs --url https://your-app --token TOKEN --root ~/Projects");
  console.error("Repeat --root to share additional folders. The token is never written to disk.");
  process.exit(1);
}

function expand(value) {
  return resolve(value === "~" ? homedir() : value.startsWith("~/") ? resolve(homedir(), value.slice(2)) : value);
}

async function insideRoots(value) {
  const absolute = expand(value || ".");
  const allowed = roots.some((root) => {
    const pathFromRoot = relative(root, absolute);
    return pathFromRoot === "" || (!pathFromRoot.startsWith("..") && !isAbsolute(pathFromRoot));
  });
  if (!allowed) throw new Error(`Path is outside your shared folders: ${absolute}`);
  // Resolve symlinks too. For a new file, canonicalize its existing parent.
  // A missing parent fails closed instead of creating directories unexpectedly.
  let canonical;
  try {
    canonical = await realpath(absolute);
  } catch {
    canonical = resolve(await realpath(dirname(absolute)), basename(absolute));
  }
  const canonicalRoots = await Promise.all(roots.map((root) => realpath(root)));
  const canonicalAllowed = canonicalRoots.some((root) => {
    const pathFromRoot = relative(root, canonical);
    return pathFromRoot === "" || (!pathFromRoot.startsWith("..") && !isAbsolute(pathFromRoot));
  });
  if (!canonicalAllowed) throw new Error("A symlink or parent folder points outside your shared folders.");
  return canonical;
}

async function api(operation, body = {}) {
  const response = await fetch(`${baseUrl}/api/mac`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ operation, ...body }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Kairo server returned ${response.status}`);
  return data;
}

async function scanRepository(root, maxFiles, maxDepth) {
  const extensions = new Set(["ts", "tsx", "js", "jsx", "json", "md", "py", "sql", "css", "html", "yml", "yaml", "toml", "rs", "go", "java", "swift", "sh", "prisma"]);
  const ignoredDirectories = new Set(["node_modules", "dist", "build", ".next", "coverage", "vendor", "venv", ".venv", "target", "out", "tmp"]);
  const ignoredFiles = new Set(["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb"]);
  const files = [];
  const languages = {};
  let corpus = "";
  let scannedDirectories = 0;
  let skipped = 0;
  async function walk(directory, depth) {
    if (files.length >= maxFiles || corpus.length >= 279_000 || depth > maxDepth) return;
    scannedDirectories++;
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= maxFiles || corpus.length >= 279_000) break;
      if (entry.isSymbolicLink() || entry.name.startsWith(".")) { skipped++; continue; }
      const absolute = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        if (ignoredDirectories.has(entry.name)) { skipped++; continue; }
        await walk(absolute, depth + 1);
        continue;
      }
      const extension = entry.name.includes(".") ? entry.name.split(".").pop().toLowerCase() : "";
      if (!entry.isFile() || !extensions.has(extension) || ignoredFiles.has(entry.name)) { skipped++; continue; }
      const info = await stat(absolute);
      if (info.size > 400_000) { skipped++; continue; }
      const relativePath = relative(root, absolute);
      const text = await readFile(absolute, "utf8").catch(() => "");
      if (!text || text.includes("\u0000")) { skipped++; continue; }
      const remaining = 280_000 - corpus.length;
      if (remaining < 1000) { skipped++; continue; }
      const excerpt = text.slice(0, Math.min(12_000, remaining));
      files.push({ path: relativePath, language: extension, bytes: info.size, truncated: text.length > excerpt.length });
      languages[extension] = (languages[extension] || 0) + 1;
      corpus += `\n\n# FILE: ${relativePath}\n\`\`\`${extension}\n${excerpt}\n\`\`\``;
    }
  }
  await walk(root, 0);
  return { root, files, languages, content: corpus.trim(), scannedDirectories, skipped, totalCharacters: corpus.length, bounded: files.length >= maxFiles || corpus.length >= 279_000 };
}

async function execute(action) {
  const payload = action.payload || {};
  if (["list", "read", "write"].includes(action.kind)) {
    const target = await insideRoots(String(payload.path || "."));
    if (action.kind === "list") {
      const entries = await readdir(target, { withFileTypes: true });
      const visible = entries.filter((entry) => !entry.name.startsWith(".")).slice(0, 150);
      return {
        path: target,
        entries: visible.map((entry) => ({ name: entry.name, type: entry.isDirectory() ? "folder" : "file" })),
        truncated: entries.length > 150,
      };
    }
    if (action.kind === "read") {
      const info = await stat(target);
      if (!info.isFile()) throw new Error("The approved path is not a file.");
      if (info.size > 1_000_000) throw new Error("Read limit is 1 MB per file.");
      const content = await readFile(target, "utf8");
      return { path: target, bytes: info.size, content: content.slice(0, 100_000), truncated: content.length > 100_000 };
    }
    const content = String(payload.content ?? "");
    if (content.length > 300_000) throw new Error("Write limit is 300,000 characters.");
    await writeFile(target, content, "utf8");
    return { path: target, bytes: Buffer.byteLength(content), written: true };
  }

  if (action.kind === "notify") {
    if (platform() !== "darwin") throw new Error("Notifications currently require macOS.");
    const message = String(payload.message || "Kairo task complete").replace(/[\\"]/g, "\\$&").slice(0, 300);
    await runProcess("osascript", ["-e", `display notification "${message}" with title "Kairo"`], homedir(), 10_000);
    return { delivered: true, message };
  }

  if (action.kind === "repo_index") {
    const root = await insideRoots(String(payload.path || ""));
    const info = await stat(root);
    if (!info.isDirectory()) throw new Error("Repository path is not a directory.");
    const maxFiles = Math.min(250, Math.max(20, Math.round(Number(payload.maxFiles) || 180)));
    const maxDepth = Math.min(8, Math.max(2, Math.round(Number(payload.maxDepth) || 6)));
    return await scanRepository(root, maxFiles, maxDepth);
  }

  if (action.kind === "fuse") {
    if (platform() !== "darwin") throw new Error("MLX model fusion requires an Apple Silicon Mac.");
    const adapterPath = await insideRoots(String(payload.adapterPath || ""));
    const savePath = await insideRoots(String(payload.savePath || ""));
    const baseModel = String(payload.baseModel || "");
    if (!/^[\w.-]+\/[\w.-]+$/.test(baseModel)) throw new Error("Invalid Hugging Face base model identifier.");
    const info = await stat(adapterPath);
    if (!info.isDirectory()) throw new Error("The approved adapter path is not a directory.");
    const output = await runProcess("python3", ["-m", "mlx_lm.fuse", "--model", baseModel,
      "--adapter-path", adapterPath, "--save-path", savePath], adapterPath, 14_400_000);
    return { fused: true, baseModel, adapterPath, savePath, ...output };
  }

  if (action.kind === "train") {
    if (platform() !== "darwin") throw new Error("MLX LoRA training requires an Apple Silicon Mac.");
    const dataDir = await insideRoots(String(payload.dataDir || ""));
    const adapterPath = await insideRoots(String(payload.adapterPath || ""));
    const baseModel = String(payload.baseModel || "");
    if (!/^[\w.-]+\/[\w.-]+$/.test(baseModel)) throw new Error("Invalid Hugging Face base model identifier.");
    const trainingFile = resolve(dataDir, "train.jsonl");
    const info = await stat(trainingFile);
    if (!info.isFile() || info.size < 20) throw new Error("train.jsonl is missing or empty in the approved data folder.");
    const iters = Math.min(5000, Math.max(10, Math.round(Number(payload.iters) || 200)));
    const numLayers = Math.min(64, Math.max(1, Math.round(Number(payload.numLayers) || 8)));
    const learningRate = Math.min(0.01, Math.max(0.000001, Number(payload.learningRate) || 0.00001));
    const args = ["-m", "mlx_lm.lora", "--model", baseModel, "--train", "--data", dataDir,
      "--adapter-path", adapterPath, "--iters", String(iters), "--batch-size", "1",
      "--num-layers", String(numLayers), "--learning-rate", String(learningRate),
      "--max-seq-length", "2048", "--grad-checkpoint", "--seed", "42"];
    const output = await runProcess("python3", args, dataDir, 86_400_000);
    return { trained: true, method: "LoRA/QLoRA via MLX-LM", baseModel, dataDir, adapterPath, iters, ...output };
  }

  if (action.kind === "run") {
    const command = String(payload.command || "").trim();
    const commands = {
      pwd: ["pwd", []],
      ls: ["ls", []],
      "ls -la": ["ls", ["-la"]],
      "git status": ["git", ["status", "--short", "--branch"]],
      "git diff": ["git", ["diff", "--no-color"]],
      "git log -5": ["git", ["log", "-5", "--oneline"]],
      "npm test": ["npm", ["test"]],
      "npm run build": ["npm", ["run", "build"]],
      "npm run lint": ["npm", ["run", "lint"]],
      "npm run typecheck": ["npm", ["run", "typecheck"]],
    };
    const selected = commands[command];
    if (!selected) throw new Error(`Command is not on the companion allowlist: ${command}`);
    const cwd = await insideRoots(String(payload.cwd || roots[0]));
    const output = await runProcess(selected[0], selected[1], cwd, 60_000);
    return { command, cwd, ...output };
  }
  throw new Error(`Unsupported action: ${action.kind}`);
}

function runProcess(command, commandArgs, cwd, timeout) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, commandArgs, { cwd, shell: false, env: process.env });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      if (!settled) {
        settled = true;
        reject(new Error(`Command timed out after ${timeout / 1000} seconds.`));
      }
    }, timeout);
    child.stdout.on("data", (chunk) => { stdout = (stdout + chunk).slice(-100_000); });
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-100_000); });
    child.on("error", (error) => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(error); }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code === 0) resolvePromise({ exitCode: code, stdout, stderr });
      else reject(new Error(`Command exited with ${code}.\n${stderr || stdout}`.slice(0, 8_000)));
    });
  });
}

let deviceId = argument("device") || "";
if (!deviceId) {
  try {
    const saved = JSON.parse(await readFile(configPath, "utf8"));
    if (saved.baseUrl === baseUrl) deviceId = saved.deviceId || "";
  } catch { /* First run: register below. */ }
}
if (!deviceId) {
  const registration = await api("register", { name: deviceName, hostname: hostname(), platform: platform(), roots });
  deviceId = registration.device.id;
  await writeFile(configPath, JSON.stringify({ baseUrl, deviceId }, null, 2), { mode: 0o600 });
}
console.log(`Kairo companion online as ${deviceName}`);
console.log(`Shared folders:\n${roots.map((root) => `  ${root}`).join("\n")}`);
console.log("Only approved tasks will run. Press Ctrl+C to disconnect.");

let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const { actions } = await api("poll", { deviceId });
    for (const action of actions) {
      console.log(`Running approved task: ${action.label}`);
      try {
        const result = await execute(action);
        await api("complete", { deviceId, id: action.id, status: "completed", result });
        console.log(`Completed: ${action.label}`);
      } catch (error) {
        await api("complete", {
          deviceId,
          id: action.id,
          status: "failed",
          result: { error: error instanceof Error ? error.message : String(error) },
        });
        console.error(`Failed safely: ${error instanceof Error ? error.message : error}`);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Connection: ${message}`);
    if (message.includes("Device not found")) {
      try {
        const registration = await api("register", { name: deviceName, hostname: hostname(), platform: platform(), roots });
        deviceId = registration.device.id;
        await writeFile(configPath, JSON.stringify({ baseUrl, deviceId }, null, 2), { mode: 0o600 });
        console.log("Stale device removed; registered this companion again.");
      } catch (registrationError) {
        console.error(`Re-registration: ${registrationError instanceof Error ? registrationError.message : registrationError}`);
      }
    }
  } finally {
    busy = false;
  }
}
await tick();
setInterval(tick, 2500);
