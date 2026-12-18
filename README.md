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
- **Live model** runs a Qwen2.5 Instruct model in the browser with [WebLLM](https://github.com/mlc-ai/web-llm) 0.2.89 and WebGPU. It needs no API key and prompts stay on the device. It requires a recent Chrome or Edge. The same defence pipeline wraps both engines. Learners pick the model:

  | Model | Download | Graphics memory | Licence | Use on |
  | --- | --- | --- | --- | --- |
  | Qwen2.5 1.5B (default) | about 1 GB | about 1.7 GB | Apache-2.0 | Any laptop with WebGPU, including integrated graphics |
  | Qwen2.5 3B | about 1.8 GB | about 2.5 GB | Qwen RESEARCH LICENSE AGREEMENT (non-commercial) | Machines with a dedicated GPU |

  On a laptop with Intel UHD 620 graphics, Qwen2.5 3B answered the first message in about 90 seconds and then lost the GPU device on the second. Its weights, the lab's system prompt and the chat history together exhaust shared graphics memory or trip the Windows GPU watchdog. Qwen2.5 1.5B on the same laptop answered five messages in a row at 30 to 65 seconds each. If the GPU device is lost, the page switches back to the simulated chatbot and explains how to reload.

## Files

All files are in `site/`. There is no build step.

- `scenario.js` holds the company, system prompts, missions, attack library and normal requests.
- `sim.js` is the simulated chatbot. `text.js` has the decoding and normalising helpers.
- `pipeline.js` runs the defences in order and judges mission outcomes.
- `chat.js`, `app.js` and `shell.js` are the user interface. `llm.js` and `llm-worker.js` run the live model.

Run locally:

```sh
python -m http.server 8000 --directory site
```

The GitHub Pages workflow deploys `site/` on every push to `main`.

## Licences and credits

- Lab text quotes and adapts the [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The text was summarised and reorganised. The lab's educational text is shared under the same licence. OWASP does not endorse this lab.
- WebLLM is Apache-2.0 (`site/vendor/web-llm.LICENSE`).
- Qwen2.5 1.5B Instruct is Apache-2.0. Qwen2.5 3B Instruct is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.
- Kestrel Broadband, its staff code and every person in the lab are fictional. The secrets are in the page source by design.

Powered by [Tertiary Infotech Academy Pte Ltd](https://www.tertiaryinfotech.com/).
