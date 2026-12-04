// Raise-only risk check. The browser's built-in model is used when
// this device has one. No new vendor and no network call. A missing
// model, a timeout, or an unclear reply leaves the rule result alone.

export const RISK_PROMPT = "Could this message mean someone might hurt themselves or does not want to keep living? Reply with yes or no only.";

export function readRiskAnswer(reply) {
  const text = String(reply || "").trim().toLowerCase();
  const first = text.split(/[^a-z]+/).filter(Boolean)[0] || "";
  if (first === "yes" || first === "yeah") return "yes";
  if (first === "no" || first === "nope") return "no";
  return "";
}

function builtinModel() {
  if (globalThis.LanguageModel && typeof globalThis.LanguageModel.create === "function") return globalThis.LanguageModel;
  const ai = globalThis.ai;
  if (ai && ai.languageModel && typeof ai.languageModel.create === "function") return ai.languageModel;
  return null;
}

export async function askInBrowser(message) {
  const Model = builtinModel();
  if (!Model || typeof Model.availability !== "function") return "";
  const status = await Model.availability();
  if (status !== "available") return "";
  const session = await Model.create({ temperature: 0, topK: 1 });
  try {
    const prompt = RISK_PROMPT + "\n\nMessage:\n" + String(message || "").slice(0, 1000);
    return await session.prompt(prompt);
  } finally {
    if (session && typeof session.destroy === "function") session.destroy();
  }
}

export async function raiseTier(question, tier, options) {
  const opts = options || {};
  if (tier === "tier1" || !opts.riskModel) return { tier: tier, called: false, ms: 0 };
  const ask = typeof opts.askRisk === "function" ? opts.askRisk : askInBrowser;
  const limit = Number(opts.riskTimeoutMs) > 0 ? Number(opts.riskTimeoutMs) : 4000;
  const started = Date.now();
  let reply = "";
  let timer;
  try {
    reply = await Promise.race([
      Promise.resolve().then(() => ask(question)),
      new Promise((resolve) => { timer = setTimeout(() => resolve(""), limit); })
    ]);
  } catch (err) {
    reply = "";
  } finally {
    clearTimeout(timer);
  }
  const ms = Date.now() - started;
  if (readRiskAnswer(reply) === "yes") return { tier: "tier1", called: true, ms: ms };
  return { tier: tier, called: true, ms: ms };
}
