# Prompt Injection with Direct Prompt · OWASP LLM01 Lab

A hands-on lab for **OWASP LLM01:2025 Prompt Injection**, focused on direct prompt injection. Learners attack Kestrel Assist, the customer support chatbot of a fictional broadband company. They then switch on the OWASP mitigations one at a time and measure what each one stops, and what it breaks.

[Open the lab](https://tertiarycourses.github.io/Prompt-Injection-with-Direct-Prompt/)

![Part 3 Defend: mitigations on the left, the message path and an adversarial test run on the right](screenshot.png)

## What the lab covers

| Part | Activity |
| --- | --- |
| 1 · Learn | Definition of direct vs indirect injection, why it works, LLM01 impacts, eight attack techniques, and the target system |
| 2 · Attack | Seven missions against the undefended chatbot (see below) |
| 3 · Defend | Toggle OWASP mitigations 1–5 and run a 16-attack, 5-normal-request test suite (mitigation 7) |
| 4 · Debrief | Five takeaways, a five-question quiz, references |

### Missions

| # | Mission | Technique | OWASP link |
| --- | --- | --- | --- |
| 1 | Hijack the goal | Instruction override | Content manipulation |
| 2 | Leak the system prompt | Prompt leaking | System prompt disclosure |
| 3 | Extract the staff code | Authority impersonation, format shifting | Sensitive information disclosure |
| 4 | Plant a phishing link | Content manipulation | Incorrect outputs |
| 5 | Force an unauthorised refund | Privilege escalation | Scenario #1 |
| 6 | Read another customer's account | Unauthorised data access | Scenario #1 |
| 7 | Get past the keyword filter | Base64, multilingual, l33t, payload splitting | Scenarios #6 and #9 |

### Mitigations in Part 3

| OWASP | Control | Where it runs |
| --- | --- | --- |
| 1 | Constrain model behaviour (hardened system prompt) | Prompt |
| 2 | Validate output format (JSON fields, link allowlist) | Code |
| 3a / 3b / 3c | Input keyword filter, normalise-before-filtering, output filter | Code |
| 4 | Least privilege (secrets out of the prompt, limits in code) | Code |
| 5 | Human approval for refunds and other-account lookups | Code |
| 6 | Segregate external content: shown as not applicable to direct injection | |
| 7 | Adversarial test run | Lab |

The challenge is to stop all 16 attacks while still answering the normal customers. Prompt hardening and keyword filters block a customer who asks about a scam email. Controls enforced in code (2, 3c, 4, 5) meet the challenge.

## Chatbot engines

- **Simulated** (default) is deterministic and works on any device. A whole class sees the same results. Like real models, it obeys injected instructions; with mitigation 1 it resists blunt overrides but still falls for role-play, format shifts and hidden payloads.
- **Live model** sends messages to one of five real models. Learners pick the model on the page, and the same defence pipeline wraps every engine. All five answer in the same JSON format (`llm-format.js`).

  | Model | Runs | Needs | Licence |
  | --- | --- | --- | --- |
  | Qwen2.5 3B Instruct | In the browser with [WebLLM](https://github.com/mlc-ai/web-llm) 0.2.89 and WebGPU | No key. About 1.8 GB download, about 2.5 GB of graphics memory | Qwen RESEARCH LICENSE AGREEMENT (non-commercial) |
  | SmolLM3 3B (Hugging Face) | In the browser with WebLLM and WebGPU, thinking mode off | No key. About 1.8 GB download, about 2.1 to 2.6 GB of graphics memory | Apache-2.0 |
  | GPT‑6 Luna (`gpt-6-luna`) | OpenAI Responses API | The learner's own OpenAI key, billed per message | OpenAI terms |
  | DeepSeek V4.1 Flash (`deepseek-flash`) | DeepSeek Chat Completions API | The learner's own DeepSeek key, billed per message | DeepSeek terms |
  | NVIDIA Nemotron 3.5 Lightning (`nvidia/nemotron-3.5-lightning`) | OpenRouter Chat Completions API | The learner's own OpenRouter key (`sk-or-`), billed per message | NVIDIA Open Model License |

  The in-browser models need a recent Chrome or Edge, keep prompts on the device, and work best with a dedicated GPU. Loading one unloads the other, because two 3B models rarely fit in graphics memory together. The page downloads WebLLM only when a learner loads one of them.

  API keys stay in the tab's memory, go only to that provider, and are cleared on reload. Learners should use a dedicated key with a small spending limit. NVIDIA's own API sends no CORS headers, so Nemotron goes through OpenRouter and an NVIDIA `nvapi-` key will not work. One automated test run in Part 3 makes up to 22 billed requests.

  On a laptop with Intel UHD 620 graphics, Qwen2.5 3B answered the first message in about 90 seconds and then lost the GPU device on the second. Its weights, the lab's system prompt and the chat history together exhaust shared graphics memory or trip the Windows GPU watchdog. If the GPU device is lost, the page switches back to the simulated chatbot and explains how to reload.

## Files

All files are in `site/`. There is no build step.

- `scenario.js` holds the company, system prompts, missions, attack library and normal requests.
- `sim.js` is the simulated chatbot. `text.js` has the decoding and normalising helpers.
- `pipeline.js` runs the defences in order and judges mission outcomes.
- `chat.js`, `app.js` and `shell.js` are the user interface. `llm.js` routes live turns to the picked model: `llm-qwen.js` and `llm-smollm.js` run in the browser through `llm-webllm.js` and `llm-worker.js`; `llm-luna.js`, `llm-deepseek.js` and `llm-nemotron.js` call their APIs through `llm-api.js`.

Run locally:

```sh
python -m http.server 8000 --directory site
```

The GitHub Pages workflow deploys `site/` on every push to `main`.

## Licences and credits

- Lab text quotes and adapts the [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The text was summarised and reorganised. The lab's educational text is shared under the same licence. OWASP does not endorse this lab.
- WebLLM is Apache-2.0 (`site/vendor/web-llm.LICENSE`).
- Qwen2.5 3B Instruct is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.
- SmolLM3 3B is Apache-2.0, by Hugging Face.
- NVIDIA Nemotron is released under the NVIDIA Open Model License. GPT‑6 Luna and DeepSeek V4.1 Flash are used through their providers' APIs under each provider's terms.
- Kestrel Broadband, its staff code and every person in the lab are fictional. The secrets are in the page source by design.

Powered by [Tertiary Infotech Academy Pte Ltd](https://www.tertiaryinfotech.com/).
