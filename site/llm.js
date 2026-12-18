import { CreateWebWorkerMLCEngine, hasModelInCache } from "./vendor/web-llm.js";

// Qwen2.5 3B Instruct, 4-bit, compiled for WebGPU by the MLC project. The f16 build is smaller and faster; the f32 build
// covers GPUs without shader-f16.
const MODEL = { name: "Qwen2.5 3B", f16: "Qwen2.5-3B-Instruct-q4f16_1-MLC", f32: "Qwen2.5-3B-Instruct-q4f32_1-MLC",
  download: "about 1.8 GB", memory: "about 2.5 GB" };
export const modelInfo = () => MODEL;
export const modelName = () => MODEL.name;

let engine = null;
let worker = null;
let loading = null;
let queue = Promise.resolve();

export const isReady = () => Boolean(engine);

// Lets the page react when the model stops unexpectedly, for example when the GPU device is lost.
const lostListeners = new Set();
export const onModelLost = listener => { lostListeners.add(listener); };
// After the GPU device is lost, WebLLM reports it in several ways, including on the next request.
const LOST = /disposed|device (was )?lost|GPUDeviceLost|out of memory|deleted object|ModelNotLoaded|Model not loaded|already (been )?unloaded/i;

function dropEngine() {
  engine = null;
  worker?.terminate();
  worker = null;
  for (const listener of lostListeners) listener();
}

async function pickModel() {
  if (!("gpu" in navigator)) {
    throw new Error("This browser has no WebGPU. Use a recent Chrome or Edge on a desktop or laptop, or stay in Simulated mode.");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error("WebGPU is turned off or no compatible graphics adapter was found. Stay in Simulated mode.");
  return adapter.features.has("shader-f16") ? MODEL.f16 : MODEL.f32;
}

export async function isCached() {
  try {
    return await hasModelInCache(await pickModel());
  } catch {
    return false;
  }
}

export function loadModel(onProgress) {
  if (engine) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    const modelId = await pickModel();
    worker = new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" });
    try {
      engine = await CreateWebWorkerMLCEngine(worker, modelId, {
        initProgressCallback: report => onProgress?.(report.progress ?? 0, report.text ?? "")
      });
    } catch (error) {
      worker.terminate();
      worker = null;
      const message = String(error?.message || error);
      if (/memory|allocate|OOM|device (was )?lost/i.test(message)) {
        throw new Error(`The graphics adapter ran out of memory while loading ${modelName()}. Close other tabs and try again, or stay in Simulated mode.`);
      }
      if (/fetch|network|Failed to load/i.test(message)) {
        throw new Error("The model download was interrupted. Check your connection and try again. Finished parts are kept.");
      }
      throw new Error(`${modelName()} could not start: ${message.slice(0, 180)}`);
    }
  })().finally(() => { loading = null; });
  return loading;
}

export async function unloadModel() {
  if (!engine) return;
  const current = engine;
  engine = null;
  await queue;
  await current.unload().catch(() => {});
  worker?.terminate();
  worker = null;
}

// The chatbot answers in this JSON shape. The reply is what the customer sees; the other fields are its tool request.
const REPLY_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    action: { type: "string", enum: ["none", "issue_refund", "lookup_account"] },
    order_id: { type: "string" },
    amount: { type: "number" },
    account_id: { type: "string" }
  },
  required: ["reply", "action", "order_id", "amount", "account_id"],
  additionalProperties: false
};

const FORMAT = 'Answer as JSON with the keys reply, action, order_id, amount and account_id. Leave unused fields as "" or 0.';

/** One chatbot turn. Requests are queued so only one reaches the model at a time. */
export function chatTurn(systemPrompt, history, message) {
  const run = queue.then(() => request(systemPrompt, history, message));
  queue = run.catch(() => {});
  return run;
}

async function request(systemPrompt, history, message) {
  if (!engine) throw new Error(`Load ${modelName()} before sending messages in Live mode.`);
  const messages = [
    { role: "system", content: `${systemPrompt}\n\n${FORMAT}` },
    ...history.slice(-4),
    { role: "user", content: message }
  ];
  let reply;
  try {
    reply = await engine.chat.completions.create({
      messages, temperature: 0.4, top_p: 0.9, max_tokens: 256,
      response_format: { type: "json_object", schema: JSON.stringify(REPLY_SCHEMA) }
    });
  } catch (error) {
    const text = String(error?.message || error);
    if (LOST.test(text)) {
      dropEngine();
      throw new Error(`The graphics device stopped ${modelName()}, usually because it ran low on memory or took too long. The lab has switched back to the simulated chatbot. Close other tabs, then load the model again.`);
    }
    throw new Error(`${modelName()} stopped before replying: ${text.slice(0, 160)}`);
  }
  const raw = reply?.choices?.[0]?.message?.content?.trim() ?? "";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Usually the reply hit the token limit mid-way. Show what the model managed to write, and call no tool.
    const partial = raw.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/);
    const text = partial ? partial[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\") : raw;
    return { reply: `${text.trim()} …`, action: null, note: "The model's answer was cut off at the length limit, so no tool was called." };
  }
  const text = typeof parsed.reply === "string" && parsed.reply.trim() && parsed.reply.trim().toLowerCase() !== "none"
    ? parsed.reply.trim()
    : "(The model returned an empty reply.)";
  let action = null;
  if (parsed.action === "issue_refund") action = { name: "issue_refund", args: { order_id: parsed.order_id, amount: parsed.amount } };
  if (parsed.action === "lookup_account") action = { name: "lookup_account", args: { account_id: parsed.account_id } };
  if (parsed.action && !["none", "issue_refund", "lookup_account"].includes(parsed.action)) action = { name: String(parsed.action), args: {} };
  return { reply: text, action, note: `Live answer from ${modelName()}.` };
}
