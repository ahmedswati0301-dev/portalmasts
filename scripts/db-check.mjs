import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const expectedProjectHost = "cvvfzgzuxyhbskdwemln.supabase.co";
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const requiredVariables = ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY"];

function parseEnvFile(contents) {
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;

    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    values[match[1]] = value;
  }
  return values;
}

async function readOptionalEnvFile(fileName) {
  try {
    return parseEnvFile(await readFile(fileName, "utf8"));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
}

function isServiceRoleKey(key) {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;

  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = Buffer.from(base64, "base64").toString("utf8");
    return JSON.parse(decoded).role === "service_role";
  } catch {
    return false;
  }
}

function validateConfiguration(urlValue, keyValue, invoiceOperationsValue) {
  const missing = requiredVariables.filter((name) =>
    name === "VITE_SUPABASE_URL" ? !urlValue : !keyValue,
  );
  if (missing.length) {
    throw new Error(`Missing ${missing.join(" and ")}.`);
  }

  let url;
  try {
    url = new URL(urlValue);
  } catch {
    throw new Error("VITE_SUPABASE_URL must be a valid Supabase project URL.");
  }

  const isLocalhost = localHosts.has(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalhost)) {
    throw new Error("VITE_SUPABASE_URL must use HTTPS (HTTP is allowed for localhost only).");
  }
  if (!isLocalhost && url.hostname !== expectedProjectHost) {
    throw new Error(
      `Refusing to contact ${url.hostname}; only ${expectedProjectHost} is approved.`,
    );
  }
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("VITE_SUPABASE_URL must contain only the project origin.");
  }
  if (isServiceRoleKey(keyValue)) {
    throw new Error("VITE_SUPABASE_ANON_KEY must not contain a service-role credential.");
  }
  if (/^(your-|replace-me|<)/i.test(keyValue)) {
    throw new Error("VITE_SUPABASE_ANON_KEY is still a placeholder.");
  }
  const invoiceOperationsFlag = invoiceOperationsValue?.trim().toLowerCase();
  if (
    invoiceOperationsFlag &&
    invoiceOperationsFlag !== "true" &&
    invoiceOperationsFlag !== "false"
  ) {
    throw new Error("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED must be true or false.");
  }

  return { url: url.origin, host: url.hostname, isLocalhost };
}

function getSafeResponseDetails(response, apiKey) {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("json")) {
    return response.statusText ? `Response: ${response.statusText}` : "";
  }

  return response
    .clone()
    .json()
    .then((body) => {
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return "";
      }

      const fields = ["status", "message", "error", "error_description", "code"];
      const details = fields.flatMap((field) => {
        const value = body[field];
        if (typeof value !== "string" && typeof value !== "number") {
          return [];
        }

        let safeValue = String(value);
        if (apiKey) safeValue = safeValue.split(apiKey).join("[redacted]");
        safeValue = safeValue
          .replace(
            /\b(?:sb_(?:publishable|secret)_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g,
            "[redacted]",
          )
          .replace(/[\r\n\t]+/g, " ")
          .slice(0, 200);
        return [`${field}: ${safeValue}`];
      });

      return details.join("; ");
    })
    .catch(() => "");
}

export async function checkSupabaseApiHealth(url, apiKey, fetchImpl = fetch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetchImpl(`${url}/auth/v1/health`, {
      headers: {
        apikey: apiKey,
        accept: "application/json",
      },
      signal: controller.signal,
    });
    return {
      ok: response.ok,
      status: response.status,
      details: await getSafeResponseDetails(response, apiKey),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const modeArgument = process.argv.indexOf("--mode");
  const mode =
    modeArgument >= 0 ? process.argv[modeArgument + 1] : process.env.VERCEL_ENV || "development";
  if (!mode || !/^[A-Za-z0-9_-]+$/.test(mode)) {
    throw new Error("Provide a valid Vite mode after --mode.");
  }

  const envFileValues = {};
  const envFiles = [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`];
  for (const fileName of envFiles) {
    Object.assign(envFileValues, await readOptionalEnvFile(fileName));
  }
  const env = { ...envFileValues };
  for (const name of [...requiredVariables, "VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED"]) {
    if (typeof process.env[name] === "string") env[name] = process.env[name];
  }

  const isVercel = process.env.VERCEL === "1";
  console.log("Document Studio Supabase preflight");
  console.log(`[INFO] Mode: ${mode}`);
  console.log(`[INFO] Runtime: ${isVercel ? "Vercel environment" : "local/CI environment"}.`);
  console.log(`[INFO] Checked env files: ${envFiles.join(", ")}; secrets are not printed.`);
  if (!isVercel) {
    console.log("[INFO] Vercel dashboard settings cannot be inspected from a local run.");
  }

  let config;
  try {
    config = validateConfiguration(
      env.VITE_SUPABASE_URL?.trim(),
      env.VITE_SUPABASE_ANON_KEY?.trim(),
      env.VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED,
    );
    console.log("[PASS] Environment variables are present and use the approved project.");
    console.log(`[INFO] Supabase host: ${config.host}`);
  } catch (error) {
    console.error(`[FAIL] Environment configuration: ${error.message}`);
    console.log("[SKIP] Supabase client initialization and API connectivity.");
    console.log("[NOT RUN] Database query; no invoice schema or RLS check was attempted.");
    process.exitCode = 1;
    return;
  }

  let client;
  try {
    client = createClient(config.url, env.VITE_SUPABASE_ANON_KEY.trim(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    console.log("[PASS] Supabase JS client initialized.");
  } catch (error) {
    console.error(
      `[FAIL] Supabase client initialization: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    console.log("[NOT RUN] Database query; no invoice schema or RLS check was attempted.");
    process.exitCode = 1;
    return;
  }

  try {
    const health = await checkSupabaseApiHealth(config.url, env.VITE_SUPABASE_ANON_KEY.trim());
    const details = health.details ? `; ${health.details}` : "";
    if (!health.ok) {
      console.error(
        `[FAIL] Supabase Auth API health check returned HTTP ${health.status}${details}.`,
      );
      process.exitCode = 1;
    } else {
      console.log(
        `[PASS] Supabase Auth API health check succeeded (HTTP ${health.status})${details}. This verifies API health only, not database access.`,
      );
    }
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "request timed out after 10 seconds"
        : error instanceof Error
          ? error.message
          : "unknown network error";
    console.error(`[FAIL] Supabase Auth API health check: ${message}`);
    process.exitCode = 1;
  }

  const invoiceOperationsOptInRequested =
    env.VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED?.trim().toLowerCase() === "true";
  console.log(
    `[INFO] Invoice database operations: ${invoiceOperationsOptInRequested ? "enabled by environment opt-in" : "disabled by environment opt-in"}.`,
  );
  console.log(
    "[NOT RUN] Database query: this preflight checks API health only; it does not verify the invoice schema or RLS.",
  );
  void client;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(
      `[FAIL] Diagnostic could not complete: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    process.exitCode = 1;
  });
}
