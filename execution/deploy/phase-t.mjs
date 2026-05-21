#!/usr/bin/env node
/**
 * Phase T deploy helper — probe tables, write ready SQL, optional Edge deploy.
 * Usage: node execution/deploy/phase-t.mjs
 *        SUPABASE_ACCESS_TOKEN=sbp_... node execution/deploy/phase-t.mjs --deploy-functions
 */
import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";
import { env as probeEnv } from "../probes/_env.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TMP = path.join(ROOT, ".tmp");
const PROJECT_REF = "ldaaeyjyhwyxavwalhib";
const DEPLOY_FUNCTIONS = process.argv.includes("--deploy-functions");

const AGENT_TABLES = [
  "predictions",
  "agent_runs",
  "analytics_snapshots",
  "theme_timeseries",
  "agent_memory",
  "automation_rules",
  "theme_embeddings",
];

async function restHead(table) {
  const res = await fetch(`${probeEnv.SUPABASE_URL}/rest/v1/${table}?select=id&limit=1`, {
    headers: {
      apikey: probeEnv.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${probeEnv.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    signal: AbortSignal.timeout(15000),
  });
  return { table, ok: res.status < 500 && res.status !== 404, status: res.status };
}

function ensureCronSecret() {
  const envPath = path.join(ROOT, "server/.env");
  let text = fs.readFileSync(envPath, "utf8");
  if (/^CRON_SECRET=/m.test(text)) {
    const m = text.match(/^CRON_SECRET=(.+)$/m);
    return m?.[1]?.trim() ?? null;
  }
  const secret = randomBytes(24).toString("hex");
  text += `\n# Phase T — pg_cron + Edge Functions\nCRON_SECRET=${secret}\n`;
  fs.writeFileSync(envPath, text);
  return secret;
}

function writeReadySql(cronSecret) {
  const extSql = fs.readFileSync(path.join(ROOT, "execution/probes/sql/enable-extensions.sql"), "utf8");
  let cronSql = fs
    .readFileSync(path.join(ROOT, "execution/probes/sql/phase-t-cron.sql"), "utf8")
    .replaceAll("YOUR_PROJECT_REF", PROJECT_REF)
    .replaceAll("YOUR_CRON_SECRET", cronSecret);

  fs.mkdirSync(TMP, { recursive: true });
  const extPath = path.join(TMP, "enable-extensions-ready.sql");
  const cronPath = path.join(TMP, "phase-t-cron-ready.sql");
  fs.writeFileSync(extPath, extSql);
  fs.writeFileSync(cronPath, cronSql);
  return { extPath, cronPath };
}

async function runManagementSql(query, accessToken) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(120000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function tryRunSqlViaApi(extPath, cronPath) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) return { skipped: true, reason: "Set SUPABASE_ACCESS_TOKEN to run SQL via API" };

  const ext = fs.readFileSync(extPath, "utf8");
  const r1 = await runManagementSql(ext, token);
  if (!r1.ok) return { skipped: false, ok: false, step: "extensions", ...r1 };

  const cron = fs.readFileSync(cronPath, "utf8");
  const statements = cron
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("--") && !s.match(/^SELECT cron\.unschedule/));

  for (const stmt of statements) {
    if (!stmt.includes("cron.schedule") && !stmt.includes("CREATE EXTENSION")) continue;
    const r = await runManagementSql(stmt + ";", token);
    if (!r.ok) return { skipped: false, ok: false, step: "cron", statement: stmt.slice(0, 80), ...r };
  }
  return { skipped: false, ok: true };
}

function deployFunctions(cronSecret) {
  const supabase = spawnSync(
    "npx",
    ["--yes", "supabase@latest", "functions", "deploy", "agent-tick", "--project-ref", PROJECT_REF],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        SUPABASE_ACCESS_TOKEN: process.env.SUPABASE_ACCESS_TOKEN,
      },
      stdio: "pipe",
      encoding: "utf8",
    },
  );
  const out = (supabase.stdout || "") + (supabase.stderr || "");
  if (supabase.status !== 0) {
    return { ok: false, error: out.slice(-500) };
  }

  spawnSync("npx", ["--yes", "supabase@latest", "functions", "deploy", "agent-backfill", "--project-ref", PROJECT_REF], {
    cwd: ROOT,
    env: process.env,
    stdio: "inherit",
  });

  const secrets = [
    `DEEPSEEK_API_KEY=${probeEnv.DEEPSEEK_API_KEY}`,
    `SCRAPE_DO_API_KEY=${probeEnv.SCRAPE_DO_API_KEY}`,
    `CRON_SECRET=${cronSecret}`,
    `AGENT_SKILLS=false`,
    `SCRAPE_MAX_SOURCES=5`,
  ].join("\n");

  const secFile = path.join(TMP, "edge-secrets.env");
  fs.writeFileSync(secFile, secrets);
  spawnSync(
    "npx",
    ["--yes", "supabase@latest", "secrets", "set", "--env-file", secFile, "--project-ref", PROJECT_REF],
    { cwd: ROOT, stdio: "inherit" },
  );
  fs.unlinkSync(secFile);

  return { ok: true, note: out.slice(-200) };
}

async function main() {
  const cronSecret = ensureCronSecret();
  const { extPath, cronPath } = writeReadySql(cronSecret);

  const tables = [];
  for (const t of AGENT_TABLES) tables.push(await restHead(t));

  const sqlApi = await tryRunSqlViaApi(extPath, cronPath);
  let functions = { skipped: true };
  if (DEPLOY_FUNCTIONS && process.env.SUPABASE_ACCESS_TOKEN) {
    functions = deployFunctions(cronSecret);
  }

  const report = {
    at: new Date().toISOString(),
    project_ref: PROJECT_REF,
    sql_editor: `https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new`,
    cron_secret_set: Boolean(cronSecret),
    tables,
    sql_files: { extensions: extPath, cron: cronPath },
    sql_api: sqlApi,
    functions,
    next_steps: [],
  };

  if (!tables.every((t) => t.ok)) {
    report.next_steps.push(`Run SQL: ${extPath} in Supabase SQL Editor`);
  }
  if (!sqlApi.ok && !sqlApi.skipped) {
    report.next_steps.push("SQL API failed — paste enable-extensions-ready.sql manually");
  }
  if (sqlApi.skipped) {
    report.next_steps.push(`Paste ${extPath} then ${cronPath} in SQL Editor`);
  }
  if (!DEPLOY_FUNCTIONS) {
    report.next_steps.push(
      "Deploy functions: SUPABASE_ACCESS_TOKEN=sbp_xxx node execution/deploy/phase-t.mjs --deploy-functions",
    );
  }

  fs.mkdirSync(TMP, { recursive: true });
  const reportPath = path.join(TMP, "phase-t-deploy-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log(
    JSON.stringify(
      {
        project_ref: PROJECT_REF,
        sql_editor: report.sql_editor,
        tables_missing: tables.filter((t) => !t.ok).map((t) => t.table),
        sql_api: sqlApi.skipped ? "manual" : sqlApi.ok ? "ok" : "failed",
        functions: functions.skipped ? "skipped" : functions.ok ? "ok" : "failed",
        report: reportPath,
        next_steps: report.next_steps,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
