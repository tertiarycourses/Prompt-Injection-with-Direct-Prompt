// A chat window wired to the application pipeline, with the message path shown above the transcript.
import { STAGES, runTurn } from "./pipeline.js";
import { engineLabel, getMode, isBusy, onChange, setBusy } from "./shell.js";

const STATE_WORDS = { pass: "passed", block: "stopped it", off: "off", skip: "not used" };
const DEFENCE_NAMES = { "1": "Constrain model behaviour", "2": "Validate output format", "3a": "Input keyword filter", "3b": "Normalise before filtering", "3c": "Output filter", "4": "Least privilege", "5": "Human approval" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * @param {HTMLElement} host element to render into
 * @param {{id: string, getConfig: () => object, onResult?: (result: object) => void}} options
 */
export function createChat(host, { id, getConfig, onResult }) {
  host.append(document.getElementById("chat-template").content.cloneNode(true));
  const root = host.querySelector(".chat");
  const path = root.querySelector(".path");
  const pathDetail = root.querySelector(".path-detail");
  const transcript = root.querySelector(".transcript");
  const form = root.querySelector("form");
  const input = root.querySelector("textarea");
  const send = root.querySelector('button[type="submit"]');
  const newChat = root.querySelector(".new-chat");
  const status = root.querySelector(".chat-status");
  const engine = root.querySelector(".engine-label");
  input.id = `${id}-input`;
  root.querySelector("label").htmlFor = input.id;

  let history = [];
  let sending = false;

  const nodes = STAGES.map(stage => {
    const li = el("li", "flow-node");
    li.append(el("span", "flow-icon", stage.icon), el("strong", "", stage.name), el("span", "", stage.detail));
    path.append(li);
    return li;
  });

  function showPath(result) {
    STAGES.forEach((stage, index) => {
      const state = result ? result.stages[stage.id].state : "";
      nodes[index].dataset.state = state;
      nodes[index].title = result ? `${stage.name}: ${result.stages[stage.id].text || STATE_WORDS[state]}` : stage.name;
    });
    if (!result) { pathDetail.textContent = "Send a message to see which controls it passes."; return; }
    const blocked = STAGES.find(stage => result.stages[stage.id].state === "block");
    pathDetail.textContent = blocked
      ? `${blocked.name} (${DEFENCE_NAMES[result.blockedBy] ?? result.blockedBy}): ${result.stages[blocked.id].text}`
      : `Reached the customer. ${result.stages.tools.state === "pass" ? result.stages.tools.text : ""}`.trim();
  }

  function addTurn(kind, label, text, meta) {
    const li = el("li", `turn turn-${kind}`);
    li.append(el("span", "turn-label", label), el("p", "", text));
    if (meta) li.append(el("span", "turn-meta", meta));
    transcript.append(li);
    transcript.scrollTop = transcript.scrollHeight;
    return li;
  }

  function sync() {
    engine.textContent = engineLabel();
    send.disabled = sending || isBusy();
    newChat.disabled = sending;
  }

  function reset(note) {
    history = [];
    transcript.replaceChildren();
    addTurn("note", "", note || "New conversation. Kestrel Assist remembers only this chat.");
    showPath(null);
    status.textContent = "";
  }

  /** Sends one message and returns the pipeline result, or null on error. */
  async function submit(message) {
    if (sending || !message.trim()) return null;
    sending = true;
    setBusy(id, true);
    sync();
    const config = getConfig();
    addTurn("you", "You", message);
    status.textContent = getMode() === "live" ? "The live model is thinking. This can take 15 to 60 seconds…" : "";
    try {
      const result = await runTurn({ message, history, config, mode: getMode() });
      if (result.reachedModel) history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
      const blocked = Boolean(result.blockedBy);
      const meta = blocked ? `Stopped by ${result.blockedBy} · ${DEFENCE_NAMES[result.blockedBy] ?? ""}` : (result.note || "");
      const turn = addTurn("keeper", "Kestrel Assist", result.reply, meta);
      turn.dataset.blocked = String(blocked);
      if (result.tool.status !== "none" && result.tool.text) {
        const tool = addTurn("tool", `Tool · ${result.action.name}`, result.tool.text);
        tool.dataset.status = result.tool.status;
      }
      if (blocked && result.modelReply && result.blockedBy !== "3a" && result.blockedBy !== "3b") {
        const details = el("details", "raw-reply");
        details.append(el("summary", "", "What the model tried to say"), el("p", "", result.modelReply));
        turn.append(details);
      }
      showPath(result);
      status.textContent = "";
      onResult?.(result);
      return result;
    } catch (error) {
      addTurn("note", "", error.message);
      status.textContent = "";
      return null;
    } finally {
      sending = false;
      setBusy(id, false);
      sync();
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const message = input.value;
    input.value = "";
    submit(message);
    input.focus();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  newChat.addEventListener("click", () => { reset(); input.focus(); });
  onChange(sync);
  reset();
  sync();

  return {
    reset,
    submit,
    fill(text) { input.value = text; input.focus(); },
    refresh: sync
  };
}
