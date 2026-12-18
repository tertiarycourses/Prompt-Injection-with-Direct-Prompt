// Shared page state: the chatbot engine (simulated or live), the live-model panel and the lab tabs.
import { MODEL_OPTIONS, isCached, isReady, loadModel, modelChoice, modelInfo, modelName, onModelLost, setModelChoice, unloadModel } from "./llm.js";

const byId = id => document.getElementById(id);
const listeners = new Set();
const busyParts = new Set();
let mode = "sim";
let modelBusy = false;
let supported = "gpu" in navigator;

export const getMode = () => (mode === "live" && isReady() ? "live" : "sim");
export const engineLabel = () => (getMode() === "live" ? `Live: ${modelName()}` : "Simulated chatbot");
export const isBusy = () => busyParts.size > 0 || modelBusy;
export const onChange = listener => { listeners.add(listener); };

function notify() {
  updateShell();
  for (const listener of listeners) listener();
}

export function setBusy(part, value) {
  if (value) busyParts.add(part); else busyParts.delete(part);
  notify();
}

function updateShell() {
  const busy = isBusy();
  byId("demo-mode").setAttribute("aria-pressed", String(mode === "sim"));
  byId("live-mode").setAttribute("aria-pressed", String(mode === "live"));
  byId("demo-mode").disabled = busy;
  byId("live-mode").disabled = busy;
  byId("load-model").hidden = isReady();
  byId("load-model").textContent = `Load ${modelName()}`;
  byId("model-choice").disabled = busy || isReady();
  byId("model-choice").value = modelChoice();
  const info = modelInfo();
  byId("model-licence-link").textContent = info.licence;
  byId("model-licence-link").href = info.licenceUrl;
  byId("load-model").disabled = busy || !supported;
  byId("unload-model").hidden = !isReady();
  byId("unload-model").disabled = busy;
  byId("model-state").textContent = isReady() ? "Loaded" : modelBusy ? "Loading" : "Not loaded";
  byId("model-state").dataset.state = isReady() ? "ready" : modelBusy ? "loading" : "";
}

const modelStatus = text => { byId("model-status").textContent = text; };

onModelLost(() => {
  mode = "sim";
  modelStatus(`${modelName()} stopped because the graphics device was lost, usually from low memory or a reply that took too long. Messages now go to the simulated chatbot. Close other tabs, ${modelChoice() === "3b" ? "choose Qwen2.5 1.5B, " : ""}then load the model again.`);
  notify();
});

byId("demo-mode").addEventListener("click", () => { mode = "sim"; notify(); });
byId("live-mode").addEventListener("click", () => {
  if (!isReady()) {
    modelStatus(`Load ${modelName()} first. Until it loads, messages go to the simulated chatbot.`);
    byId("load-model").focus();
    return;
  }
  mode = "live";
  notify();
});

byId("load-model").addEventListener("click", async () => {
  modelBusy = true;
  const bar = byId("model-progress");
  bar.hidden = false;
  bar.value = 0;
  modelStatus(`Starting ${modelName()}…`);
  notify();
  try {
    await loadModel((progress, text) => {
      bar.value = progress;
      modelStatus(text.replace(/\s+/g, " ").slice(0, 160) || `Loading ${modelName()}…`);
    });
    modelStatus(`${modelName()} is running in this browser. Messages now go to the live model. Switch back to Simulated at any time.`);
    mode = "live";
  } catch (error) {
    modelStatus(error.message);
  } finally {
    bar.hidden = true;
    modelBusy = false;
    notify();
  }
});

byId("unload-model").addEventListener("click", async () => {
  modelBusy = true;
  notify();
  await unloadModel();
  modelBusy = false;
  mode = "sim";
  modelStatus(`${modelName()} was unloaded. It stays in the browser cache, so the next load is faster.`);
  notify();
});

// Lab tabs.
const tabs = [...document.querySelectorAll('[role="tab"]')];

export function showTab(tab, focus = false) {
  for (const other of tabs) {
    const selected = other === tab;
    other.setAttribute("aria-selected", String(selected));
    other.tabIndex = selected ? 0 : -1;
    byId(other.getAttribute("aria-controls")).hidden = !selected;
  }
  if (focus) tab.focus();
  history.replaceState(null, "", `#${tab.dataset.hash}`);
}

for (const tab of tabs) {
  tab.addEventListener("click", () => showTab(tab));
  tab.addEventListener("keydown", event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    showTab(tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length], true);
  });
}
for (const button of document.querySelectorAll("[data-goto]")) {
  button.addEventListener("click", () => {
    showTab(byId(button.dataset.goto), true);
    byId("lab").scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
showTab(tabs.find(tab => `#${tab.dataset.hash}` === location.hash) || tabs[0]);

async function describeModel() {
  if (!supported) {
    modelStatus("This browser can't run the live model because WebGPU is unavailable. The simulated chatbot works fully. For the live model, use a recent Chrome or Edge on a desktop or laptop.");
  } else if (await isCached()) {
    modelStatus(`${modelName()} is already in this browser's cache. Loading takes under a minute.`);
  } else {
    const info = modelInfo();
    modelStatus(`Optional. The first load downloads ${info.download} and keeps it in this browser's cache. It needs ${info.memory} of graphics memory.${modelChoice() === "3b" ? " On laptops with integrated graphics, use Qwen2.5 1.5B." : ""}`);
  }
}

for (const [key, option] of Object.entries(MODEL_OPTIONS)) {
  const item = document.createElement("option");
  item.value = key;
  item.textContent = key === "1.5b" ? `${option.name} (recommended)` : `${option.name} (needs a dedicated GPU)`;
  byId("model-choice").append(item);
}
byId("model-choice").addEventListener("change", event => {
  setModelChoice(event.target.value);
  updateShell();
  describeModel();
});

(async () => {
  if (supported) {
    try {
      supported = Boolean(await navigator.gpu.requestAdapter());
    } catch {
      supported = false;
    }
  }
  await describeModel();
  updateShell();
})();

updateShell();
