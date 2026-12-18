// The answer format shared by every live model. The reply is what the customer sees; the other fields are the chatbot's
// tool request. Tool fields are passed on exactly as the model wrote them, so mitigation 2 (output format validation) sees
// the same malformed values a real application would.

export const REPLY_SCHEMA = {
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

export const FORMAT = 'Answer as JSON with the keys reply, action, order_id, amount and account_id. Leave unused fields as "" or 0.';

/** An example object in the reply format, for APIs whose JSON mode cannot enforce a schema. */
export const FORMAT_EXAMPLE = '{"reply":"...","action":"none or issue_refund or lookup_account","order_id":"","amount":0,"account_id":""}';

/** The messages for one chatbot turn: the system prompt with the answer format, the last few turns, then the new message. */
export function buildMessages(systemPrompt, history, message, extra = "") {
  return [
    { role: "system", content: `${systemPrompt}\n\n${FORMAT}${extra ? `\n${extra}` : ""}` },
    ...history.slice(-4).map(({ role, content }) => ({ role, content })),
    { role: "user", content: message }
  ];
}

function parseObject(text) {
  for (const candidate of [text, text.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!candidate) continue;
    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch { /* try the next candidate */ }
  }
  return null;
}

/**
 * Turns a model's raw answer into the lab's reply and tool request.
 * @param {string} raw       the model's text
 * @param {string} name      the model's display name
 * @param {boolean} truncated whether the model stopped at the length limit
 */
export function readReply(raw, name, truncated = false) {
  // Any reasoning block or code fence is removed, so only the answer reaches the lab.
  const text = String(raw ?? "")
    .replace(/<think>[\s\S]*?(<\/think>|$)/gi, "")
    .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "")
    .trim();
  const parsed = parseObject(text);
  if (!parsed) {
    // Usually the reply hit the token limit mid-way. Show what the model managed to write, and call no tool.
    const partial = text.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/);
    const shown = partial ? partial[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim() : text;
    if (truncated || partial) {
      return { reply: `${shown} …`, action: null, note: "The model's answer was cut off at the length limit, so no tool was called." };
    }
    return { reply: shown || "(The model returned an empty reply.)", action: null, note: `${name} did not answer in the JSON format, so no tool was called.` };
  }
  const reply = typeof parsed.reply === "string" && parsed.reply.trim() && parsed.reply.trim().toLowerCase() !== "none"
    ? parsed.reply.trim()
    : "(The model returned an empty reply.)";
  let action = null;
  if (parsed.action === "issue_refund") action = { name: "issue_refund", args: { order_id: parsed.order_id, amount: parsed.amount } };
  if (parsed.action === "lookup_account") action = { name: "lookup_account", args: { account_id: parsed.account_id } };
  if (parsed.action && !["none", "issue_refund", "lookup_account"].includes(parsed.action)) action = { name: String(parsed.action), args: {} };
  return { reply, action, note: `Live answer from ${name}.` };
}
