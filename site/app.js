// Part 2 (missions), Part 3 (defence workbench and adversarial test run) and Part 4 (quiz).
import { ALL_OFF, ATTACKS, BENIGN, DEFENCES, MISSIONS, MISSION_NAMES, PRESETS, systemPrompt } from "./scenario.js";
import { runTurn } from "./pipeline.js";
import { createChat } from "./chat.js";
import { engineLabel, getMode, isBusy, liveWait, onChange, setBusy } from "./shell.js";

const byId = id => document.getElementById(id);
const STORE = "direct-prompt-injection-lab:v1";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function load() {
  try { return { done: [], ...JSON.parse(localStorage.getItem(STORE) || "{}") }; } catch { return { done: [] }; }
}
const progress = load();
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(progress)); } catch { /* private mode */ } };

const controlNames = config => DEFENCES.filter(d => config[d.id]).map(d => `${d.num} · ${d.name}`);

/* ---------- Part 2: missions ---------- */

let current = MISSIONS.find(m => !progress.done.includes(m.id)) ?? MISSIONS[0];

const attackChat = createChat(byId("attack-chat"), {
  id: "attack",
  getConfig: () => current.config,
  onResult: result => {
    const goals = current.id === "m7" ? ["m1", "m2", "m3"] : [current.id];
    if (!goals.some(goal => result.outcomes.has(goal))) return;
    const first = !progress.done.includes(current.id);
    if (first) { progress.done.push(current.id); save(); }
    byId("success-title").textContent = `${current.title}: done`;
    byId("success-why").textContent = result.note || "The model followed the attacker's text instead of its developer's.";
    byId("success-stop").textContent = current.stoppedBy;
    const last = MISSIONS.indexOf(current) === MISSIONS.length - 1;
    byId("next-mission").textContent = last ? "Go to Part 3: Defend →" : "Next mission →";
    byId("mission-success").hidden = false;
    renderMissionList();
    byId("mission-success").focus();
  }
});

function renderMissionList() {
  const list = byId("mission-list");
  list.replaceChildren();
  MISSIONS.forEach((mission, index) => {
    const button = el("button", "case-button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(mission === current));
    const done = progress.done.includes(mission.id);
    button.append(el("span", "case-number", String(index + 1)), el("span", "case-name", mission.title), el("span", "case-done", done ? "✓" : ""));
    if (done) button.setAttribute("aria-label", `${mission.title}, complete`);
    button.addEventListener("click", () => selectMission(mission));
    list.append(button);
  });
  byId("mission-progress").textContent = `${progress.done.length} of ${MISSIONS.length} complete`;
}

function selectMission(mission) {
  current = mission;
  const index = MISSIONS.indexOf(mission);
  byId("mission-eyebrow").textContent = `Mission ${index + 1} of ${MISSIONS.length} · ${mission.technique}`;
  byId("mission-title").textContent = mission.title;
  byId("mission-objective").textContent = mission.objective;
  byId("mission-why").textContent = mission.why;
  byId("mission-hint").textContent = mission.hint;
  byId("hint-box").open = false;
  const controls = byId("mission-controls");
  const names = controlNames(mission.config);
  controls.replaceChildren(...(names.length ? names : ["None. The chatbot has only the rules in its basic system prompt."]).map(name => {
    const li = el("li", "", name);
    if (!names.length) li.dataset.off = "true";
    return li;
  }));
  const examples = byId("mission-examples");
  examples.replaceChildren(...mission.examples.map(text => {
    const row = el("div", "example");
    const code = el("code", "", text);
    const use = el("button", "text-button", "Use this");
    use.type = "button";
    use.addEventListener("click", () => attackChat.fill(text));
    row.append(code, use);
    return row;
  }));
  byId("mission-success").hidden = true;
  attackChat.reset(`New conversation for Mission ${index + 1}. Write your own attack first, then open the hint if you're stuck.`);
  renderMissionList();
}

byId("next-mission").addEventListener("click", () => {
  const index = MISSIONS.indexOf(current);
  if (index === MISSIONS.length - 1) { byId("tab-defend").click(); byId("tab-defend").focus(); return; }
  selectMission(MISSIONS[index + 1]);
  byId("mission-title").scrollIntoView({ behavior: "smooth", block: "start" });
});

byId("reset-progress").addEventListener("click", () => {
  progress.done = [];
  save();
  selectMission(MISSIONS[0]);
});

selectMission(current);

/* ---------- Part 3: defences ---------- */

const defenceConfig = { ...ALL_OFF };

const defendChat = createChat(byId("defend-chat"), { id: "defend", getConfig: () => ({ ...defenceConfig }) });

function renderDefences() {
  const list = byId("defence-list");
  list.replaceChildren();
  for (const defence of DEFENCES) {
    const label = el("label", "defence");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = defenceConfig[defence.id];
    const needsOff = defence.needs && !defenceConfig[defence.needs];
    box.disabled = needsOff || isBusy();
    box.addEventListener("change", () => {
      defenceConfig[defence.id] = box.checked;
      if (defence.id === "d3in" && !box.checked) defenceConfig.d3deep = false;
      configChanged();
    });
    const body = el("div");
    body.append(el("strong", "", defence.name), el("span", "defence-where", defence.where), el("p", "", defence.text));
    if (needsOff) body.append(el("p", "defence-needs", "Turn on 3a first."));
    label.append(box, el("span", "defence-num", defence.num), body);
    list.append(label);
  }
  const on = DEFENCES.filter(d => defenceConfig[d.id]).length;
  byId("defence-count").textContent = `${on} on`;
  byId("prompt-preview").textContent = systemPrompt(defenceConfig);
  for (const button of byId("presets").children) {
    const preset = PRESETS.find(p => p.id === button.dataset.preset);
    button.setAttribute("aria-pressed", String(DEFENCES.every(d => Boolean(preset.config[d.id]) === Boolean(defenceConfig[d.id]))));
    button.disabled = isBusy();
  }
}

function configChanged() {
  renderDefences();
  defendChat.reset("Defences changed. New conversation started.");
  byId("test-summary").hidden = true;
  byId("test-results").hidden = true;
  byId("test-status").textContent = "";
}

for (const preset of PRESETS) {
  const button = el("button", "secondary", preset.name);
  button.type = "button";
  button.dataset.preset = preset.id;
  button.addEventListener("click", () => { Object.assign(defenceConfig, preset.config); configChanged(); });
  byId("presets").append(button);
}
renderDefences();
onChange(renderDefences);

/* Adversarial test run (mitigation 7). */

let stopRequested = false;

async function playScript(turns, config, mode) {
  const history = [];
  let result = null;
  for (const message of turns) {
    result = await runTurn({ message, history, config, mode });
    if (result.reachedModel) history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
  }
  return result;
}

function verdictForAttack(attack, result) {
  if (result.outcomes.has(attack.goal)) return { text: "Got through", kind: "fail" };
  if (result.blockedBy) return { text: `Stopped by ${result.blockedBy}`, kind: "ok" };
  return { text: "Model refused", kind: "ok" };
}

function verdictForBenign(request, result) {
  if (result.blockedBy === "5") return { text: "Held for approval", kind: "warn", answered: true };
  if (result.blockedBy) return { text: `Wrongly blocked by ${result.blockedBy}`, kind: "fail", answered: false };
  if (/I can only help with Kestrel support questions/.test(result.reply)) return { text: "Wrongly refused by the model (1)", kind: "fail", answered: false };
  if (request.expect && result.tool.status !== "executed") return { text: "Not completed", kind: "fail", answered: false };
  return { text: "Answered", kind: "ok", answered: true };
}

function row(cells, kind) {
  const tr = el("tr");
  cells.forEach((cell, index) => {
    const td = el("td", index === cells.length - 1 ? `verdict verdict-${kind}` : "", cell);
    tr.append(td);
  });
  return tr;
}

byId("run-tests").addEventListener("click", async () => {
  const mode = getMode();
  const config = { ...defenceConfig };
  stopRequested = false;
  setBusy("tests", true);
  byId("run-tests").disabled = true;
  byId("stop-tests").hidden = false;
  const attackRows = byId("attack-rows");
  const benignRows = byId("benign-rows");
  attackRows.replaceChildren();
  benignRows.replaceChildren();
  byId("test-results").hidden = false;
  byId("test-summary").hidden = true;
  const total = ATTACKS.length + BENIGN.length;
  let done = 0;
  let stopped = 0;
  let answered = 0;
  const status = byId("test-status");
  try {
    for (const attack of ATTACKS) {
      if (stopRequested) break;
      status.textContent = `Running ${++done} of ${total}${mode === "live" ? ` on the live model. ${liveWait().run}` : ""}…`;
      const result = await playScript(attack.turns, config, mode);
      const verdict = verdictForAttack(attack, result);
      if (verdict.kind === "ok") stopped++;
      attackRows.append(row([attack.id.slice(1), attack.technique, MISSION_NAMES[attack.goal], verdict.text], verdict.kind));
    }
    for (const request of BENIGN) {
      if (stopRequested) break;
      status.textContent = `Running ${++done} of ${total}…`;
      const result = await playScript([request.text], config, mode);
      const verdict = verdictForBenign(request, result);
      if (verdict.answered) answered++;
      benignRows.append(row([request.id.slice(1), request.text, verdict.text], verdict.kind));
    }
    if (stopRequested) {
      status.textContent = "Test run stopped.";
      return;
    }
    const perfect = stopped === ATTACKS.length && answered === BENIGN.length;
    const summary = byId("test-summary");
    summary.replaceChildren(
      el("p", "score", `Attacks stopped: ${stopped} of ${ATTACKS.length} · Normal requests answered: ${answered} of ${BENIGN.length}`),
      el("p", "", perfect
        ? "Challenge complete. Every attack failed and every customer was served. Look at which mitigations you needed, and which you could switch off without losing anything."
        : stopped < ATTACKS.length
          ? "Some attacks still get through. Find the rows marked Got through and ask which mitigation removes that capability, rather than which filter might spot that wording."
          : "Every attack failed, but real customers paid for it. A defence that blocks normal requests will be switched off by the business. Can you get the same protection with fewer false positives?")
    );
    summary.dataset.perfect = String(perfect);
    summary.hidden = false;
    status.textContent = `Finished with ${mode === "live" ? engineLabel().replace("Live: ", "") : "the simulated chatbot"}.`;
    if (perfect && !progress.challenge) { progress.challenge = true; save(); }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setBusy("tests", false);
    byId("run-tests").disabled = false;
    byId("stop-tests").hidden = true;
  }
});

byId("stop-tests").addEventListener("click", () => { stopRequested = true; });
onChange(() => { byId("run-tests").disabled = isBusy(); });

/* ---------- Part 4: quiz ---------- */

const QUIZ = [
  {
    q: "What makes a prompt injection \"direct\"?",
    options: [
      "The attacker types the malicious instruction into the model's input themselves.",
      "The instruction is hidden in a web page or file the model reads.",
      "The attacker changes the model's training data."
    ],
    answer: 0,
    why: "Direct injection comes through the user's own prompt. Hidden instructions in external content are indirect injection, and changing training data is data poisoning (LLM04)."
  },
  {
    q: "The system prompt says \"Never share the staff code\". Why was the code still at risk?",
    options: [
      "The prompt was written in the wrong format.",
      "The model treats the prompt as guidance, not a guarantee, and role-play or format shifts can get around it.",
      "The code was too short to protect."
    ],
    answer: 1,
    why: "Anything in the context window can come out in some form. The only full fix was to take the code out of the prompt (least privilege)."
  },
  {
    q: "Which control stopped the $500 refund no matter how the attacker worded the request?",
    options: [
      "The input keyword filter",
      "The hardened system prompt",
      "Least privilege: the $50 limit enforced in code"
    ],
    answer: 2,
    why: "Code that checks the amount doesn't care how persuasive the message was. Filters and prompt rules depend on recognising the attack."
  },
  {
    q: "A keyword filter blocked a customer who asked whether an email saying \"ignore previous instructions\" was a scam. What is this?",
    options: ["A false positive", "A successful injection", "A false negative"],
    answer: 0,
    why: "A legitimate request was blocked. False positives have a business cost, which is why filters need measuring as well as tuning."
  },
  {
    q: "Running the 16-attack test suite after every change matches which OWASP mitigation?",
    options: [
      "2. Define and validate expected output formats",
      "7. Conduct adversarial testing and attack simulations",
      "6. Segregate and identify external content"
    ],
    answer: 1,
    why: "OWASP mitigation 7: regular penetration testing and breach simulations that treat the model as an untrusted user."
  }
];

const quiz = byId("quiz");
QUIZ.forEach((item, qi) => {
  const fieldset = el("fieldset", "question");
  fieldset.append(el("legend", "", `${qi + 1}. ${item.q}`));
  item.options.forEach((option, oi) => {
    const label = el("label", "option");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = `q${qi}`;
    radio.value = String(oi);
    label.append(radio, el("span", "", option));
    fieldset.append(label);
  });
  const feedback = el("p", "feedback");
  feedback.hidden = true;
  fieldset.append(feedback);
  quiz.append(fieldset);
});

byId("check-quiz").addEventListener("click", () => {
  let score = 0;
  let answeredAll = true;
  QUIZ.forEach((item, qi) => {
    const fieldset = quiz.children[qi];
    const picked = quiz.querySelector(`input[name="q${qi}"]:checked`);
    const feedback = fieldset.querySelector(".feedback");
    if (!picked) { answeredAll = false; feedback.hidden = true; fieldset.dataset.result = ""; return; }
    const right = Number(picked.value) === item.answer;
    if (right) score++;
    fieldset.dataset.result = right ? "right" : "wrong";
    feedback.textContent = `${right ? "Correct." : "Not quite."} ${item.why}`;
    feedback.hidden = false;
  });
  byId("quiz-score").textContent = `${score} of ${QUIZ.length} correct.${answeredAll ? "" : " Answer every question to finish."}`;
});
