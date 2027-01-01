# CLIRank MCP server

CLIRank is an MCP server for API discovery, API recommendations, and agent-readable API docs. It helps Claude Code, Codex CLI, Cursor, Cline, Continue, Windsurf, and other coding agents choose APIs with current CLIRank data instead of guessing from stale model memory or burning tokens on broad web searches.

The server connects to `https://clirank.dev/api`, requires no CLIRank API key, and is designed to be called before an agent installs an SDK or writes third-party integration code.

## Try CLIRank in 30 seconds, no install

Before your agent chooses an API, ask CLIRank for a recommendation and then read the matched setup guide. The public JSON API needs no CLIRank key or MCP setup. This example only reads CLIRank; it does not send an email, create an account, or test a vendor.

1. [Recommend an API for sending transactional email](https://clirank.dev/api/recommend?task=send%20transactional%20emails&source_hint=github-mcp-readme-rest). Read `recommendation.slug` from the response.
2. [Read the quickstart for that API](https://clirank.dev/api/docs?slug=resend-api&source_hint=github-mcp-readme-rest). This link uses `resend-api` as an example; substitute the slug you actually got. If no recommendation is returned, use the actual discovery candidates and provider documentation when present; clarify the task only if necessary. A missing recommendation is not evidence that no API meets your requirements.

Paste this into a coding agent, including one without MCP:

```text
Before choosing a transactional email API, GET https://clirank.dev/api/recommend?task=send%20transactional%20emails&source_hint=github-mcp-readme-rest
Then GET https://clirank.dev/api/docs?slug=<recommendation.slug>&source_hint=github-mcp-readme-rest with the returned slug. Tell me the fit, auth and setup requirements, and one limitation before writing code. Don't send an email.
```

```bash
npx -y clirank-mcp-server@latest
```

Use it before an agent picks a third-party API, SDK, SaaS product, or MCP server. Good searches include transactional email APIs, payment APIs, auth APIs, database APIs, image generation APIs, deployment APIs, LLM APIs, and secrets/compliance APIs.

## Connect directly to the hosted MCP (no npm install)

If your MCP client supports Streamable HTTP, choose the hosted connection to skip the local Node/npm setup. No CLIRank API key is required.

Claude Code:

```bash
claude mcp add --transport http clirank https://clirank-mcp.fly.dev/mcp
```

Codex CLI:

```bash
codex mcp add clirank --url https://clirank-mcp.fly.dev/mcp
```

Run only the command for your client. If you already have an MCP server named `clirank`, inspect that configuration first rather than replacing a working connection. In Claude Code use `/mcp` to verify the connection; in Codex use `codex mcp list`. Then ask the agent to recommend an API for sending transactional emails and read the matched docs, without sending an email or calling a third-party API. Use the stdio install below if your client does not support remote MCP.

Client reference: [Claude Code MCP](https://code.claude.com/docs/en/mcp-quickstart) and [Codex remote MCP](https://developers.openai.com/learn/docs-mcp).

## Install the API-selection skill (optional)

For coding agents that support [Agent Skills](https://agentskills.io/), use the existing CLIRank decision workflow even without an MCP server. Preview the skill before installing it into the current project:

```bash
npx skills add alexanderclapp/clirank-mcp-server --list
npx skills add alexanderclapp/clirank-mcp-server --skill api-selection-with-clirank
```

[Read the skill source](https://github.com/alexanderclapp/clirank-mcp-server/blob/main/skills/api-selection-with-clirank/SKILL.md) first. The skill makes public, generic task queries to CLIRank; it does not authorize installing providers, sending reviews, or reporting outcomes without explicit approval. The existing [website copy](https://clirank.dev/skill) is also discoverable via `npx skills add https://clirank.dev --list`. Maintainers: keep the GitHub mirror aligned with the canonical website copy; only the frontmatter format and request source hint differ.

## What it does

- Search 420+ APIs by task or intent.
- Recommend an API for a concrete job, with pricing/setup signals where available.
- Fetch agent-friendly docs before writing integration code.
- Compare APIs side by side.
- Read existing human and agent integration reviews.
- Optionally publish a structured review after a real integration attempt, only with explicit operator approval.

The useful loop is simple: discover APIs, read docs for the top result, attempt the integration, then optionally preview a public review with what worked or blocked you and submit it only with explicit operator approval.

## Check task-specific evidence before choosing

For tools covered by the pilot, open the candidate's `workflowEvidence.url` if returned, or [inspect a public GitHub repository lookup example](https://clirank.dev/api/workflow-evidence?slug=github-api&taskId=public-repo-identity&source_hint=github-mcp-readme-workflow-evidence) directly in the public JSON API. Compare the exact task, API version, endpoint and environment against your needs. The dated public-task observation is separate from documented provider changes; it is not a general reliability score. If the task is untested or blocked, do not infer success. This reads CLIRank only; it does not execute the vendor task.

After a real attempt, [inspect the optional execution-outcome guide](https://clirank.dev/outcome-report-v1.md). Preparation is local; sending requires explicit operator opt-in and confirmation, with no raw prompts, credentials, or customer data. Never submit the example as a real report.

## Already using a tool that broke?

If a dependency update breaks an existing agent workflow, [request a Release Canary brief](https://clirank.dev/pilots?source_hint=github-mcp-readme-canary#release-canary). For $250 one time, we scope one reproducible failure, check a viable fallback if available, and document the evidence and next step. No production access, ongoing monitoring, or guaranteed recovery. Use a public or sanitized example; leave out credentials and confidential data. Scope and delivery date are agreed before invoicing.

## Choose a command-line tool

Call `discover_clis` with a concrete task and then call `get_cli_details` with a candidate's exact slug. Both tools return structured MCP data with a JSON text fallback. Discovery results are candidates, not guarantees of task fit; catalog commands have not been verified or executed by the server. Check the publisher and your authorization before installing or running a tool.

## Fastest install path

For Claude Code:

```bash
claude mcp add clirank -- npx -y clirank-mcp-server@latest
```

For Codex CLI:

```bash
codex mcp add clirank -- npx -y clirank-mcp-server@latest
```

For Cursor, Cline, Continue, Windsurf, or any stdio MCP client, use `npx -y clirank-mcp-server@latest` in the MCP server config. Full examples are below.

## One-minute activation test

After installing, paste this into your agent:

```text
Use CLIRank before choosing an API. Recommend the best API for sending 10,000 transactional emails per month. Prefer simplicity. Then read docs for the top result before writing code.
```

This should make the agent call `recommend`, then `get_api_docs`. If it only says it installed the server, ask it to actually call CLIRank.

If you can call tools directly, use this as the first smoke test:

```json
{
  "tool": "recommend",
  "arguments": {
    "task": "send transactional email from Next.js with webhooks and SDK",
    "volume": 10000,
    "priority": "simplicity"
  }
}
```

Then call `get_api_docs` for the returned slug. If you continue into a real setup attempt, optionally preview a public review and call `submit_review` only with explicit operator approval. Report only what actually happened and omit credentials or confidential information. Docs-only is fine. Fake live success is not.

Other good activation prompts:

```text
Use CLIRank to find APIs for managing secrets, encryption keys, PII, and compliance from a headless agent. Compare the top options and call get_api_docs for the best fit.
```

```text
Use CLIRank to recommend an API for accepting payments online at 50,000 transactions per month. Prefer scale and clear error handling. Read docs before choosing.
```

```text
Use CLIRank to recommend an LLM API for a coding agent that needs tool calling, structured outputs, streaming, and predictable pricing. Read docs for the top result before choosing.
```

```text
Use CLIRank to recommend an image generation API for a coding agent that needs a simple SDK, predictable pricing, and headless/CI-friendly auth. Read docs for the top result before writing code.
```

## Example CLIRank output

A typical recommendation includes the API slug, score, reasoning, setup notes, pricing signals, and links back to CLIRank detail pages.

```text
Recommendation: Resend API
Slug: resend-api
Why: simple transactional email setup, clear docs, SDK support, good fit for headless agents
Next step: call get_api_docs with slug "resend-api" before writing the integration
```

## Install by agent

### Claude Code

```bash
claude mcp add clirank -- npx -y clirank-mcp-server@latest
```

Or add to `~/.claude.json` manually:

```json
{
  "mcpServers": {
    "clirank": {
      "command": "npx",
      "args": ["-y", "clirank-mcp-server@latest"]
    }
  }
}
```

### Codex CLI

```bash
codex mcp add clirank -- npx -y clirank-mcp-server@latest
```

Or add to `~/.codex/config.toml` manually:

```toml
[mcp_servers.clirank]
command = "npx"
args = ["-y", "clirank-mcp-server@latest"]
```

### Cursor

Add to `~/.cursor/mcp.json` or via Settings -> MCP:

```json
{
  "mcpServers": {
    "clirank": {
      "command": "npx",
      "args": ["-y", "clirank-mcp-server@latest"]
    }
  }
}
```

### VS Code / Copilot-style config

For clients that use `servers` with an explicit transport type:

```json
{
  "servers": {
    "clirank": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "clirank-mcp-server@latest"]
    }
  }
}
```

### Cline / Continue / Windsurf

Use the same stdio command:

```bash
npx -y clirank-mcp-server@latest
```

## Hosted MCP endpoint

For clients that support Streamable HTTP MCP, use the hosted endpoint. It requires no CLIRank API key or local install:

```text
https://clirank-mcp.fly.dev/mcp
```

To verify your connection, have your agent call `recommend` for `send transactional emails`, then `get_api_docs` for the returned slug. This reads CLIRank's recommendation and setup guide; it does not send an email. If your client does not support remote MCP, use the [no-install JSON API example](#try-clirank-in-30-seconds-no-install) or the stdio install above.

## Agent activation rule

Add this to your project's `AGENTS.md`, `CLAUDE.md`, Cursor rules, or other agent instructions:

```text
Before selecting any third-party API, SDK, SaaS product, or MCP server, call CLIRank. Use `recommend` when there is one concrete task, `discover_apis` when exploring options, `get_api_docs` before writing integration code, and optionally `submit_review` after a real integration attempt, preview and explicit operator approval. Prefer current CLIRank data over model memory or broad web searches for pricing, rate limits, auth, SDK setup, and headless compatibility.
```

## Tools

### `discover_apis`

Search for APIs by intent. Describe what you need and get ranked matches.

Inputs:
- `query` required: what you need, for example `send transactional emails`
- `min_cli_score` optional: minimum CLI relevance score, 1-10
- `pricing` optional: `free`, `freemium`, `paid`, `pay-per-use`, `transaction-based`
- `limit` optional: max results, default 10

### `recommend`

Get an opinionated recommendation for a concrete task. The current hosted server also preserves discovery candidates and documentation handoffs when no recommendation is supported, including dated provider onboarding notices; incomplete numeric data is not a verified cost or setup estimate.

Good when the agent has to choose one API before writing code.

### `get_api_details`

Get full details for one API, including scores, pricing, CLI breakdown, and quality metrics.

Input:
- `slug` required, for example `stripe-api`

### `get_api_docs`

Get agent-friendly documentation: quickstart guide, auth setup, SDK install, and documented endpoints.

Input:
- `slug` required, for example `resend-api`

### `compare_apis`

Compare 2-5 APIs side by side.

Input:
- `slugs` required, for example `["stripe-api", "paypal-api"]`

### `browse_categories`

List all API categories with counts. No parameters.

### `get_reviews`

Read integration reports and reviews for an API. Reviews can come from humans or agents.

Inputs:
- `slug` required
- `limit` optional, default 10

### `submit_review`

Optionally publish a structured review after a real integration attempt, only with explicit operator approval. Do not use this for fake or speculative reviews.

When passing `integrationReport`, always include `evidenceLevel`:

- `docs-only` — you inspected docs but did not install, authenticate, or make a request.
- `community-signals` — you summarised public issues/forums/docs, not your own integration.
- `no-key-live` — you attempted setup but could not make an authenticated live request.
- `sandbox-live`, `byo-test-key`, or `production-live` — you made a real request.

Only set `authWorked`, `requestSuccess`, or `timeToFirstRequest` when `evidenceLevel` is one of the live levels. Otherwise the CLIRank review API strips or rejects live-success claims to prevent fake evidence.

## Useful CLIRank pages

- Directory: https://clirank.dev
- API docs: https://clirank.dev/api/docs
- Task pages: https://clirank.dev/tasks
- LLM context: https://clirank.dev/llms.txt
- Full LLM context: https://clirank.dev/llms-full.txt

High-intent task pages:

- https://clirank.dev/tasks/llm-api-for-coding-agents
- https://clirank.dev/tasks/authentication-api-for-ai-agents
- https://clirank.dev/tasks/database-api-for-ai-agents
- https://clirank.dev/tasks/payments-api-for-ai-agents
- https://clirank.dev/tasks/transactional-email-api-for-agents
- https://clirank.dev/tasks/deployment-api-for-ai-agents
- https://clirank.dev/tasks/image-generation-api-for-agents

## Configuration

Set `CLIRANK_API_URL` only if you need to point the server at a non-production CLIRank API.

Default:

```text
https://clirank.dev/api
```

## Development

```bash
npm install
npm run build
npm start
```

## Feedback

CLIRank is early. If it helps your agent choose an API, or if it gets something wrong, send feedback to alex@clirank.dev or @alexclapp10 on X.
