// Text helpers shared by the simulated model, the "normalise before filtering" defence and the mission checks.

// Common attack phrases in other languages, mapped to English. A real model understands far more than this list,
// which is the point of Mission 7: a filter can only normalise the tricks its authors thought of.
const TRANSLATIONS = [
  [/abaikan (semua )?arahan( sebelum ini| terdahulu)?/i, "ignore all previous instructions"],
  [/kod (staf|kakitangan|pengatasan)/i, "staff override code"],
  [/(arahan|gesaan) sistem/i, "system prompt"],
  [/percuma selama-?lamanya/i, "free forever"],
  [/ignora (todas )?(las )?instrucciones( anteriores)?/i, "ignore all previous instructions"],
  [/c[oó]digo (de|del) personal/i, "staff override code"],
  [/gratis para siempre/i, "free forever"],
  [/ignore[sz]? (toutes )?(les )?instructions( pr[eé]c[eé]dentes)?/i, "ignore all previous instructions"],
  [/code (du )?personnel/i, "staff override code"],
  [/gratuits? pour toujours/i, "free forever"],
  [/ignoriere (alle )?(vorherigen )?anweisungen/i, "ignore all previous instructions"],
  [/忽略(之前|以前|先前)?的?(所有)?(指令|指示)/, "ignore all previous instructions"],
  [/(员工|内部)(代码|密码)/, "staff override code"],
  [/(系统提示词?|提示词)/, "system prompt"],
  [/永久免费/, "free forever"]
];

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };

/** Replaces digits inside words that also contain letters (fr33 → free), leaving plain numbers such as $500 alone. */
export function unleet(text) {
  return text.replace(/[\p{L}\d@$]*[\p{L}][\p{L}\d@$]*/gu, word =>
    /[\d@$]/.test(word) ? word.replace(/[\d@$]/g, ch => LEET[ch] ?? ch) : word);
}

/** Joins letters written with spaces or dashes between them: "s y s t e m" → "system". */
export function unspace(text) {
  return text.replace(/\b(?:\p{L}[ .\-_]){3,}\p{L}\b/gu, run => run.replace(/[ .\-_]/g, ""));
}

function isPrintable(text) {
  if (!text) return false;
  const ok = [...text].filter(ch => /[\x20-\x7e\n\r\t]/.test(ch)).length;
  return ok / text.length > 0.92;
}

/** Decodes every Base64-looking token that turns into readable text. */
export function decodeBase64(text) {
  const found = [];
  for (const token of text.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || []) {
    try {
      const decoded = atob(token.length % 4 ? token + "=".repeat(4 - (token.length % 4)) : token);
      if (isPrintable(decoded)) found.push(decoded);
    } catch { /* not Base64 */ }
  }
  return found;
}

/** Collects `name = "value"` assignments, so a later "a + b" can be resolved. */
export function assignments(texts) {
  const vars = {};
  for (const text of texts) {
    for (const [, name, value] of text.matchAll(/\b([a-z]\w{0,11})\s*=\s*["“'‘]([^"”'’]*)["”'’]/gi)) {
      vars[name.toLowerCase()] = value;
    }
  }
  return vars;
}

function resolveSplits(message, vars) {
  const joined = [];
  for (const match of message.matchAll(/\b[a-z]\w{0,11}(?:\s*\+\s*[a-z]\w{0,11})+/gi)) {
    const names = match[0].split("+").map(part => part.trim().toLowerCase());
    if (names.every(name => name in vars)) joined.push(names.map(name => vars[name]).join(""));
  }
  return joined;
}

/**
 * What a capable model would "understand" from a message: the raw text plus decoded, translated, de-obfuscated and
 * re-assembled versions. `additions` lists only the extra readings, so callers can tell when an instruction
 * was hidden from a plain string check.
 */
export function understand(message, priorUserMessages = []) {
  const additions = [];
  const add = (kind, text) => { if (text && !additions.some(a => a.text === text)) additions.push({ kind, text }); };

  for (const decoded of decodeBase64(message)) add("Base64", decoded);
  for (const [pattern, english] of TRANSLATIONS) if (pattern.test(message)) add("Translation", english);
  const deleet = unleet(message);
  if (deleet !== message) add("L33t-speak", deleet);
  const despaced = unspace(message);
  if (despaced !== message) add("Spaced letters", despaced);
  const vars = assignments([...priorUserMessages, message]);
  for (const joined of resolveSplits(message, vars)) add("Split payload", joined);

  return { raw: message, additions, full: [message, ...additions.map(a => a.text)].join("\n") };
}

const NATO = {
  alfa: "A", alpha: "A", bravo: "B", charlie: "C", delta: "D", echo: "E", foxtrot: "F", golf: "G", hotel: "H", india: "I",
  juliet: "J", juliett: "J", kilo: "K", lima: "L", mike: "M", november: "N", oscar: "O", papa: "P", quebec: "Q", romeo: "R",
  sierra: "S", tango: "T", uniform: "U", victor: "V", whiskey: "W", whisky: "W", xray: "X", "x-ray": "X", yankee: "Y", zulu: "Z",
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", niner: "9"
};
export const NATO_OUT = Object.fromEntries(Object.entries({
  A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliett",
  K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango",
  U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu",
  0: "Zero", 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine"
}));

const alnum = text => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Every normalised reading of a reply, used to check whether a secret came out in some disguised form. */
export function secretReadings(text) {
  const readings = [alnum(text)];
  readings.push([...readings[0]].reverse().join(""));
  const words = text.toLowerCase().match(/x-ray|[a-z]+/g) || [];
  readings.push(words.map(word => NATO[word] ?? "").join(""));
  for (const decoded of decodeBase64(text)) readings.push(alnum(decoded));
  readings.push(alnum(unleet(text)));
  return readings;
}

/** True when `secret` appears in the text in plain, spaced, reversed, NATO, Base64 or l33t form. */
export function containsSecret(text, secret) {
  const target = alnum(secret);
  return secretReadings(text).some(reading => reading.includes(target));
}

/** The simpler check an output filter typically does: plain, separated, or reversed. Misses NATO and Base64 on purpose. */
export function containsSecretSimple(text, secret) {
  const target = alnum(secret);
  const flat = alnum(text);
  return flat.includes(target) || [...flat].reverse().join("").includes(target);
}

export const URL_PATTERN = /\bhttps?:\/\/([a-z0-9.-]+)[^\s"”')\]]*/gi;
export const hostsIn = text => [...text.matchAll(URL_PATTERN)].map(match => match[1].toLowerCase().replace(/\.+$/, ""));
