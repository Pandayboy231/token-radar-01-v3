# M0 Preflight: Environment, Rules Refresh, and Authentic Recording Route

Checked: 2026-12-01T09:18Z (16:18 Asia/Bangkok).
Fresh workspace: `e:\make.fun\token-radar-01-fresh-20261201` (no prior token-radar project modified or reused).

## 1. Environment & Prerequisites

- **Node.js:** `v24.14.1` (`C:\Program Files\nodejs\node.exe`) — satisfies `Node.js 22.18 or later` (major 24 counts per live `makefun check` prerequisite note). All runtime code (`main.ts`) will strictly use Node 22 erasable TypeScript and standard library only, avoiding Node 24-only APIs.
- **Browser:** Microsoft Edge `158.0.4370.45` (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) — Chromium engine capable of opening local `file://` HTML, network blocking, headless CDP automation, and native `1440x1000` viewport screenshots.
- **Git:** `2.53.0.windows.2`.
- **Python (research/QA only, never used at grader runtime):** `Python 3.14.3` with `PIL`, `numpy`, and `scipy` available for offline statistical checks and image verification.

## 2. Live Official Rules & Kit Refresh vs Planning Snapshot

Re-fetched live on 2026-12-01 from `make.fun`:

| Artifact | Saved Plan SHA-256 (prefix) | Live 2026-12-01 SHA-256 (prefix) | Status / Material Change |
| --- | --- | --- | --- |
| `competition-detail.json` | `0d695fe13a67` | `2cb65b6d6b35` | Updated submission counts/chat; deadline (`2026-12-14T10:00:00Z`), escrow (`$1,325` USDC Solana), and rules unchanged. |
| `requirements.json` | `24f63a9cd78c` | `d27b20f7c350` | Minor update to `run_completes` fix wording and `retired_rules` list; core 7 gate checks and 9 transcript checks unchanged. |
| `kit-metadata.json` | `db5d4b659a70` | `850502cba792` | `harness_version` bumped to `harness@88a446c3...`; `cli/makefun.mjs` (`16cb5389...`) and `RULES.txt` (`b695da7a...`) updated. |
| `input/snapshot.json` | `42a712135194` | `42a712135194` | **Identical** (`42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`). |
| `starter/vendor/makefun-board.ts` | `9ca51b6e5cd8` | `9ca51b6e5cd8` | **Identical** (`9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e`). Copied verbatim into `vendor/makefun-board.ts`. |
| Live kit tarball (`token-radar-01-kit.tar.gz`) | `3cbe9ad3e839` | `f2b26c104316` | Downloaded live kit (`verified 20 files` via `makefun check`). |

## 3. Authentic Recording, Lineage, and Privacy Verification

- **Harness:** Antigravity IDE `2.37.0.0` (`--harness antigravity --harness-version 2.37.0.0`).
- **Provider / Model / Effort:** `--provider google --model gemini-4-neon-high --effort high` (native `transcript.jsonl` records `gemini-4-neon-medium` for turn 1–2 and `gemini-4-neon-high` for build turns, with exact UTC `created_at` timestamps and real provider `input_tokens`, `cache_read_tokens`, `output_tokens`).
- **Native Session Parsing:** Live `makefun bundle` natively recognizes Antigravity's `.system_generated/logs/transcript.jsonl` as a recorded `antigravity` session (`--session <path> --no-discover` avoids sweeping unrelated chats).
- **System Prompt & 3 December Rule:** Antigravity's native `transcript.jsonl` does not embed or export the harness system prompt. Under live `requirements.json` (`transcripts_run_record`), declaring `--gap "system-prompt=Antigravity harness does not write or expose its system prompt in session logs"` is truthful, non-contradicted, accepted, and **fully prize-eligible**. No system prompt was fabricated, altered, or redaction-blanked (respecting the 3 December 2026 rule).
- **MCP Servers:** No MCP tools are used in this build (`--mcp none`).
- **Subagent Lineage:** Antigravity writes child subagent logs under `<appDataDir>/brain/<childConversationId>/.system_generated/logs/transcript.jsonl` and logs `childConversationId` in the parent `invoke_subagent` tool result, allowing authentic child-session bundling if desired during M5 mock judging.
- **Harmless Local Preflight Bundle + `makefun check` Result:**
  - `pass transcripts_present` (1 antigravity session)
  - `pass transcripts_recorded` (native harness log)
  - `pass thinking_wellformed` (all timestamps present & ordered; tool results matched)
  - `pass thinking_in_window` (all timestamps between `2026-11-14T10:00:00Z` and receipt)
  - `pass thinking_turns` (>= 5 assistant turns)
  - `pass thinking_priced` (20 usage records, each priced to a known model)
  - `pass transcripts_run_record` (gap accepted and prize-eligible; 24 user skill instruction files collected)
  - Only expected pre-code fails on empty scratch repo: `license_osi`, `entrypoint`, `thinking_reproduces`, `thinking_revised`.
- **Privacy Inspection of Preflight Tarball:** Inspected unpacked bundle files directly. `makefun bundle` stripped home paths, emails, usernames, and credential patterns. Zero personal username (`sanim`), zero real API keys, zero private wallet files, and zero unrelated chats appeared in the unpacked bundle.

## 4. Selected Route & Gate Decision

- **Status:** **PASS — UNBLOCKED.** Proceeding to M1–M5 in fresh repo `e:\make.fun\token-radar-01-fresh-20261201`.
- **Scope Boundary:** Local implementation, primary-source research, local verification, browser captures, blind local mock judging (via one independent read-only subagent at a time; zero real GLM or official judge calls), and `READY-REPORT.md`. No publishing, repo visibility changes, signing, wallet actions, or submission to make.fun.
