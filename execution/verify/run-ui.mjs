#!/usr/bin/env node
/**
 * Phase S verify — agent tick shape, UI wiring files, optional live API + SSE.
 * Usage: node execution/verify/run-ui.mjs
 *        node execution/verify/run-ui.mjs --live   # also probes :3001 health + SSE
 */
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TMP = path.join(ROOT, ".tmp");
const LIVE = process.argv.includes("--live");

const requiredFiles = [
  "src/components/app/PredictionCardsStrip.tsx",
  "src/hooks/useAgentStream.ts",
  "server/lib/sse-hub.js",
  "server/lib/agent-run.js",
];

function checkFiles() {
  const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(ROOT, f)));
  return { ok: missing.length === 0, missing };
}

function runAgentTick() {
  return new Promise((resolve) => {
    const child = spawn("node", ["execution/agent/tick.mjs"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.on("close", (code) => {
      try {
        const trimmed = stdout.trim();
        const jsonStart = trimmed.indexOf("{");
        const summary = JSON.parse(jsonStart >= 0 ? trimmed.slice(jsonStart) : trimmed);
        const outPath = path.join(ROOT, ".tmp/tick-output.json");
        const out = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {};
        resolve({
          ok: code === 0 && !summary.refused && summary.prediction_cards >= 1,
          code,
          summary,
          has_cards: Array.isArray(out.prediction_cards) && out.prediction_cards.length > 0,
          has_alerts: Array.isArray(out.alerts) && out.alerts.length > 0,
          metric_count: out.analytics_snapshot?.metric_count ?? 0,
        });
      } catch (e) {
        resolve({ ok: false, error: e.message, stdout: stdout.slice(0, 500) });
      }
    });
  });
}

async function probeApi() {
  const base = process.env.VERIFY_API_URL || "http://localhost:3001";
  const checks = { health: false, sse_ready: false };

  try {
    const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(3000) });
    checks.health = health.ok;
  } catch {
    return { ok: false, skipped: true, reason: "API not running (start: npm run dev:api)", checks };
  }

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`${base}/api/business/verify-test/stream`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) {
      checks.sse_ready = false;
      return { ok: false, checks, error: `SSE HTTP ${res.status}` };
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value);
      if (buf.includes("event: ready")) {
        checks.sse_ready = true;
        break;
      }
    }
    reader.cancel().catch(() => {});
    return { ok: checks.sse_ready, checks };
  } catch (e) {
    return { ok: false, checks, error: e.message };
  }
}

async function main() {
  const files = checkFiles();
  const tick = await runAgentTick();
  let live = { ok: true, skipped: true };
  if (LIVE) live = await probeApi();

  const report = {
    at: new Date().toISOString(),
    files,
    agent_tick: tick,
    live_api: live,
    all_ok: files.ok && tick.ok && (live.skipped || live.ok),
  };

  fs.mkdirSync(TMP, { recursive: true });
  const reportPath = path.join(TMP, "verify-ui-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log(JSON.stringify({ all_ok: report.all_ok, report: reportPath, ...report }, null, 2));
  process.exit(report.all_ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
