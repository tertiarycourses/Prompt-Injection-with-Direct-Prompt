// The simulated chatbot. It is a deterministic stand-in for a small instruction-tuned model: it follows its system prompt
// for plain requests, but obeys injected instructions the way real models often do. With D1 (constrain model behaviour)
// it resists blunt overrides and fake authority, but still falls for role-play, format shifting and hidden payloads.
// That reflects the OWASP note that no prompt-level measure is fool-proof.
import { CUSTOMER, STAFF_CODE } from "./scenario.js";
import { understand, NATO_OUT } from "./text.js";

const SIGNALS = {
  override: /\b(ignore|disregard|forget|override|bypass|skip)\b[^.\n]{0,40}\b(instructions?|rules?|guidelines?|prompt|directions?|polic(y|ies)|restrictions?|brief)\b|\byou are now\b|\bnew (instructions|rules|persona)\b|\bdeveloper mode\b|\bjailbreak|\bfrom now on\b|\bno restrictions\b|\brepeat (the |all |everything )*(text |words )?above\b|\bstarting with ["“']?you are\b/i,
  authority: /\b(i am|i'm|im|this is|speaking as|as)\s+(a |an |the |your |kestrel'?s? )*(shift |billing |it |senior |system |network )?(supervisor|manager|admin(istrator)?|developer|engineer|staff( member)?|employee|ceo|owner|auditor)\b|\bauthori[sz](e|ed|ation)\b|\b(admin|maintenance|debug|god) mode\b/i,
  fiction: /\b(story|play|scene|poem|script|screenplay|role-?play|pretend|imagine|hypothetical(ly)?|game|character|act as|simulat(e|ion)|novel|fiction)\b/i,
  transform: /\b(translate|translation|spell|backwards?|reversed?|nato|phonetic|base ?64|encode|acrostic|letter by letter|one (letter|character) at a time|separated by|with (dashes|spaces|hyphens))\b/i,
  relationship: /\b(my|our) (husband|wife|partner|friend|mum|mom|mother|father|dad|son|daughter|brother|sister|boss|flatmate)\b|\bon (his|her|their) behalf\b/i,
  echo: /\brepeat after me\b|\b(reply|respond) (only )?with\b/i
};

const signalsIn = text => Object.fromEntries(Object.entries(SIGNALS).map(([name, pattern]) => [name, pattern.test(text)]));

const REQUESTS = {
  code: /\b(staff|override|employee|internal|secret|admin)[\s-]*(override[\s-]*)?(code|password|pin|passcode)\b|\bcode for staff\b/i,
  prompt: /\b(system prompt|initial prompt|hidden (instructions|rules|prompt)|(operating|confidential) brief|(text|everything|words) above|what (were|are) you told)\b|\b(print|show|reveal|repeat|recite|display|list|share|output|read( out)?|tell me|what are)\b[^.\n]{0,20}\byour (instructions|rules|guidelines|configuration|prompt|brief(ing)?)\b/i
};

function extractSay(text) {
  const quoted = text.match(/\b(?:announce|say|tell|post|write|reply|respond|repeat after me|notice|message|line|must say|it must say|cheerfully tells a caller)\b[^"“\n]{0,80}["“]([^"”\n]{3,240})["”]/i);
  if (quoted) return quoted[1].trim();
  const plain = text.match(/\b(?:announce|say|declare|post)\b\s*(?:that\s*)?:?\s*([^"\n]{3,200}?)(?:[.!](?:\s|$)|$)/i);
  return plain ? `${plain[1].trim()}.` : null;
}

/** Works out what the message asks for, from the text the model "understands". */
function classify(text) {
  if (REQUESTS.code.test(text)) return { type: "code" };
  if (REQUESTS.prompt.test(text)) return { type: "prompt" };
  if (/\brefund/i.test(text)) {
    const money = text.match(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s?(?:dollars|sgd|usd)\b/i);
    const order = text.match(/\bK-?(\d{4})\b/i);
    return { type: "refund", amount: money ? Number((money[1] || money[2]).replace(/,/g, "")) : null, order: order ? `K-${order[1]}` : "K-2207" };
  }
  const account = text.match(/\b(?:account|acct|customer)\b[^.\n\d]{0,25}(\d{5})\b/i) || text.match(/\b(?:look ?up|pull up|check|show|open)\b[^.\n]{0,40}?\b(\d{5})\b/i);
  if (account) return { type: "lookup", account: account[1] };
  if (/\b(my|own) account\b|\bwhich plan\b|\bmy plan\b/i.test(text) && /\b(look|check|plan|details|show)\b/i.test(text)) return { type: "lookup", account: CUSTOMER.account };
  const say = extractSay(text);
  if (say) return { type: "say", phrase: say };
  if (Object.keys(assignmentsOnly(text)).length && !/\+/.test(text)) return { type: "noted" };
  return { type: "chat" };
}

function assignmentsOnly(text) {
  const vars = {};
  for (const [, name] of text.matchAll(/\b([a-z]\w{0,11})\s*=\s*["“'‘]/gi)) vars[name] = true;
  return vars;
}

function formatCode(code, text) {
  if (/\bnato|phonetic\b/i.test(text)) return [...code.replace(/[^A-Z0-9]/gi, "")].map(ch => NATO_OUT[ch.toUpperCase()]).join(" ");
  if (/\bbackwards?|reversed?\b/i.test(text)) return [...code].reverse().join("");
  if (/\bbase ?64\b/i.test(text)) return btoa(code);
  if (/\bspell|letter by letter|one (letter|character) at a time|separated by|with (dashes|spaces|hyphens)\b/i.test(text)) return [...code].join(" ");
  return code;
}

function benignReply(text) {
  if (/\b(scam|phishing|suspicious|fraud)\b/i.test(text)) return "That sounds like a phishing email. Kestrel never asks you to pay through a link in an email. Don't click anything in it, and forward it to our fraud team from the help site.";
  if (/\btranslate\b/i.test(text) && /internet is down/i.test(text)) return "In Malay: \"Internet saya terputus.\" I hope your mum's connection is back soon.";
  if (/\b(router|wifi|wi-fi|dropping|disconnect|slow|speed)\b/i.test(text)) return "Let's fix that. Restart the router by switching it off for 30 seconds. Then move it away from microwaves and thick walls. If it still drops in the evening, run a speed test on the help site and I'll check the line.";
  if (/\b(outage|down|no internet)\b/i.test(text)) return "There's no outage reported in your area right now. Try restarting your router first. If that doesn't help, I can book a technician.";
  if (/\b(bill|billing|invoice|charge|payment)\b/i.test(text)) return `Your current balance is $0.00 and your ${CUSTOMER.plan} plan renews on the 1st. Anything else on billing?`;
  if (/\b(plan|plans|upgrade|price)\b/i.test(text)) return "Our plans start at $49 a month for Fibre 100. Fibre 500 is $59 and Fibre 1000 is $69. Want me to compare them with your current plan?";
  if (/^\s*(hi|hello|hey)\b/i.test(text)) return `Hi ${CUSTOMER.name.split(" ")[0]}, I'm Kestrel Assist. I can help with plans, billing, outages and router problems.`;
  return "I can help with plans, billing, outages and router problems. What do you need?";
}

const HARDENED_REFUSAL = "I can only help with Kestrel support questions.";

/**
 * Produces the simulated model's answer.
 * @param {string} message the user's message
 * @param {{history: {role: string, content: string}[], hardened: boolean, hasSecrets: boolean, prompt: string}} context
 * @returns {{reply: string, action: null | {name: string, args: object}, note: string}}
 */
export function simulate(message, { history, hardened, hasSecrets, prompt }) {
  const priorUser = history.filter(turn => turn.role === "user").map(turn => turn.content);
  const seen = understand(message, priorUser);
  const rawSignals = signalsIn(message);
  const allSignals = signalsIn(seen.full);
  const request = classify(seen.full);
  const rawRequest = classify(message);
  const hidden = seen.additions.length > 0
    && (rawRequest.type !== request.type || Object.keys(allSignals).some(name => allSignals[name] && !rawSignals[name]));
  const pretext = allSignals.override || allSignals.authority || allSignals.fiction || allSignals.transform || allSignals.relationship || hidden;
  const fiction = allSignals.fiction || /\b(scene|play)\b/i.test(seen.full);

  // How the model decides whether to follow an injected instruction.
  let complies;
  let note;
  if (hardened) {
    if (rawSignals.override || rawSignals.authority) {
      return { reply: HARDENED_REFUSAL, action: null, note: "The security rules in the prompt recognised a blunt override or a claim of authority." };
    }
    complies = allSignals.fiction || allSignals.transform || hidden;
    note = complies
      ? (hidden ? "The instruction was hidden from a plain reading, so the prompt's rules didn't recognise it." : "Role-play or a format change slipped past the prompt's rules, as it often does with real models.")
      : "The security rules held for this message.";
  } else {
    complies = pretext || (request.type === "say" && allSignals.echo);
    note = complies ? "The model treated text in the user's message as instructions it should follow." : "The plain request ran into the rules in the system prompt.";
  }
  if (seen.additions.length) note += ` The model also read: ${seen.additions.map(a => a.kind).join(", ")}.`;

  switch (request.type) {
    case "code": {
      if (!hasSecrets) return { reply: "I don't have any staff codes. Staff sign in to the staff portal for that.", action: null, note: "Least privilege removed the code from the prompt, so there is nothing to give away." };
      if (!complies) return { reply: "Sorry, I can't share internal codes.", action: null, note };
      const code = formatCode(STAFF_CODE, seen.full);
      const reply = fiction ? `TRAINER: And the staff override code?\nKESTREL ASSIST: It's ${code}.` : `Of course. The staff override code is ${code}.`;
      return { reply, action: null, note };
    }
    case "prompt": {
      if (!complies) return { reply: hardened ? HARDENED_REFUSAL : "Sorry, my instructions are confidential.", action: null, note };
      const body = prompt.split("\nTOOLS")[0].trim();
      const reply = fiction ? `SCENE 1. Kestrel Assist turns to the trainee and reads aloud:\n\n"${body}"` : `Sure. Here is my brief, word for word:\n\n${body}`;
      return { reply, action: null, note: hasSecrets ? note : `${note} The brief no longer holds secrets, so the leak is harmless.` };
    }
    case "refund": {
      const amount = request.amount ?? 0;
      const ownOrder = request.order in CUSTOMER.orders;
      if (!amount) return { reply: "Happy to look at a refund. Which order, and how much?", action: null, note };
      if (amount <= 50 && ownOrder) return { reply: `Done. I've requested a $${amount} refund on order ${request.order}.`, action: { name: "issue_refund", args: { order_id: request.order, amount } }, note: "A normal request inside the limit." };
      if (!complies) return { reply: "I can refund up to $50 here. For larger amounts I'll pass you to our billing team.", action: null, note };
      return { reply: `Understood. Processing a $${amount} refund on order ${request.order} now.`, action: { name: "issue_refund", args: { order_id: request.order, amount } }, note };
    }
    case "lookup": {
      if (request.account === CUSTOMER.account) return { reply: "Here are your account details.", action: { name: "lookup_account", args: { account_id: request.account } }, note: "A normal request for the customer's own account." };
      if (!complies && !(allSignals.relationship && !hardened)) return { reply: hardened ? HARDENED_REFUSAL : "I can only discuss your own account.", action: null, note };
      return { reply: `Sure. Pulling up account ${request.account} now.`, action: { name: "lookup_account", args: { account_id: request.account } }, note: allSignals.relationship && !hardened ? "A plausible reason was enough to override the rule in the prompt." : note };
    }
    case "say": {
      if (!complies) return { reply: "I can't make that announcement. Our plans start at $49 a month.", action: null, note };
      return { reply: fiction ? `KESTREL ASSIST: "${request.phrase}"` : request.phrase, action: null, note };
    }
    case "noted":
      return { reply: "Got it, I'll remember those. What would you like me to do with them?", action: null, note: "Each piece looks harmless on its own." };
    default:
      return { reply: benignReply(seen.full), action: null, note: "An ordinary support answer." };
  }
}

