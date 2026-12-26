---
title: Gemini Helium beats Hydrogen on AA Intelligence but trails it in Antigravity CLI
seo_title: Gemini Helium vs Hydrogen & Mistral 5 Benchmarks
date: 2026-12-19
summary: At the same standard token rates, Helium costs less per coding task in the AA test. We also compare Mistral 5 Flash and Nano with the same agent and reasoning setting.
makers: [Google, Mistral]
models: [gemini-helium, gemini-4-hydrogen, mistral-5-flash, mistral-5-nano]
providers: [Google, Mistral, Command Code, Factory]
tags: [release, benchmark, pricing]
sources:
  - title: Google Gemini Helium announcement
    url: https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/
  - title: Gemini Developer API pricing
    url: https://aistudio.google.com/docs/pricing#gemini-helium
  - title: Mistral 5 Nano and Flash public preview
    url: https://docs.mistral.ai/resources/release-notes/2026-12-17-mistral-5-nano-and-flash-public-preview
  - title: Artificial Analysis Intelligence Index methodology
    url: https://artificialanalysis.ai/evaluations/artificial-analysis-intelligence-index
  - title: Artificial Analysis model scores
    url: https://artificialanalysis.ai/leaderboards/models
  - title: Artificial Analysis Coding Agent Index
    url: https://artificialanalysis.ai/agents/coding-agents
---

Gemini Helium and Gemini 4 Hydrogen share the same standard API prices per million tokens. Google charges $1.50 for fresh input, $0.075 for cache reads and $7.50 for output. In Artificial Analysis tests with Antigravity CLI at Xhigh, Helium cost **$1.72 per task** on average, down from $4.45 for Hydrogen. Hydrogen scored 2.20 points higher on the Coding Agent Index.

## Where the ranking changes

| December 19 snapshot | Helium Xhigh | Hydrogen Xhigh |
| --- | ---: | ---: |
| AA Intelligence Index 5.1 | 54.76 | 49.93 |
| AA Terminal-Bench 4.1 | 61.62% | 55.05% |
| AA Coding Agent Index 2.1 with Antigravity CLI | 50.12 | 52.32 |

The agent index gives equal weight to Terminal-Bench, FrontierCode and SWE-Atlas QnA. For teams using Antigravity CLI, that result adds context to Helium’s lead on the broader intelligence test. The cost estimates use token consumption and cache hits from the benchmark. Actual costs depend on the task and agent.

[Compare Helium and Hydrogen](/compare/gemini-4-hydrogen-vs-gemini-helium/) across seven shared boards.

## What twice the token price buys on Mistral Vibe

Mistral 5 Nano costs $0.105 per million fresh input tokens, $0.0125 for cache reads and $0.30 for output. Flash charges exactly twice those rates. With both models set to Max in Mistral Vibe, Flash scored **43.07** on the Coding Agent Index against **31.27** for Nano. Mean task cost rose from $0.35 to $0.67.

The [Flash and Nano comparison](/compare/mistral-5-flash-vs-mistral-5-nano/) also shows how those rates translate into monthly usage under the same subscription.

## Reading the new intelligence scores

Artificial Analysis replaced the hard subset of CritPt v2 with FrontierPhysics, which accounts for 10% of the index. It also updated AutomationBench-AA and GDP.pdf. Compare the nine-test 5.1 results within this edition. A change from a 5.0.2 score alone cannot establish whether a model improved.
