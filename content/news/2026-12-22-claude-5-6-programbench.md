---
title: Claude Opus 5.6 fully solves 44 ProgramBench tasks while Astra leads on average test coverage
seo_title: Claude Opus 5.6 vs GPT-6.3 Astra on ProgramBench
date: 2026-12-22
summary: Opus finished seven more programs than GPT-6.3 Astra. Astra passed a larger share of tests across the 200 tasks. Sonnet 5.6 had the lowest mean cost of the three.
makers: [Anthropic, OpenAI]
models: [claude-opus-5.6, claude-sonnet-5.6, gpt-6.3-astra]
providers: [Anthropic, OpenAI]
tags: [release, benchmark, pricing]
sources:
  - title: Vals ProgramBench results and methodology
    url: https://www.vals.ai/benchmarks/programbench
  - title: Anthropic Opus 5.6 and Sonnet 5.6 announcement
    url: https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6
  - title: Claude API pricing
    url: https://platform.claude.com/docs/en/about-claude/pricing
  - title: Claude holiday usage terms
    url: https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion
---

Opus 5.6 leads the December 22 Vals ProgramBench snapshot on fully solved programs. GPT-6.3 Astra leads on the average fraction of tests passed. Both results come from the same runs.

## Why the rankings differ

A program passing 99 of 100 tests earns 99% on raw pass rate. It earns no credit on the fully resolved metric because one test still fails. Vals uses fully resolved as its headline score. Tokenews sorts this board by raw pass rate and shows both measures alongside the share of programs that pass at least 95% of tests.

| Model at Max with mini-SWE-agent | Average tests passed | Fully solved out of 200 | Mean task cost |
| --- | ---: | ---: | ---: |
| GPT-6.3 Astra | 90.03% | 37 (18.5%) | $32.78 |
| Claude Sonnet 5.6 | 67.94% | 34 (17%) | $22.27 |
| Claude Opus 5.6 | 58.75% | 44 (22%) | $31.83 |

For a workflow that accepts only programs passing every check, Opus delivered the most finished programs in this comparison. If a developer reviews partially working submissions, Astra’s higher average pass rate is worth considering. The benchmark does not measure how long a developer would spend fixing the remaining failures.

## How much does Sonnet save?

[Sonnet 5.6 and Opus 5.6](/compare/claude-opus-5-6-vs-claude-sonnet-5-6/) have a twofold difference in standard API rates. Per million tokens, Sonnet costs $2 for input, $0.10 for cache reads and $10 for output. Opus costs $4, $0.20 and $20 respectively. On ProgramBench, Sonnet saved about **30% per task**. The models used different numbers and mixes of tokens.

The table reports benchmark costs. For subscriptions, the [Opus and Astra comparison](/compare/claude-opus-5-6-vs-gpt-6-3-astra/) marks estimates separately. Our regular Claude monthly estimates exclude the temporary holiday increase for eligible accounts, which ends January 3 at 4 p.m. Pacific time.
