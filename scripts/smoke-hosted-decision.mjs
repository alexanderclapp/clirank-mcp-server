import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = new URL(process.argv[2] ?? "https://clirank-mcp.fly.dev/mcp");
const task = "send transactional emails";
const options = { timeout: 15_000 };
const client = new Client({ name: "clirank-decision-release-smoke", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(endpoint, {
  requestInit: { headers: { "User-Agent": "CLIRank daily growth monitor" } },
});

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, options);
  assert.equal(result.isError ?? false, false, name + " returned an error");
  return result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");
}

try {
  await client.connect(transport, options);
  const { tools } = await client.listTools(undefined, options);
  const names = new Set(tools.map((tool) => tool.name));
  for (const name of ["recommend", "get_api_docs"]) assert.ok(names.has(name), name);

  const recommend = await call("recommend", { task });
  const primary = recommend.split(/^## Runner-up:/m, 1)[0];
  const name = primary.match(/^## Recommendation: (.+)$/m)?.[1];
  const detail = primary.match(/^Details: (https:\/\/clirank\.dev\/\S+)$/m)?.[1];
  assert.ok(name && detail, "MCP must return a named recommendation with its canonical detail URL");
  const slug = new URL(detail).pathname.split("/").filter(Boolean).at(-1);
  assert.match(slug ?? "", /^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Canonical detail URL must expose a valid slug");

  const docs = await call("get_api_docs", { slug });
  assert.equal(docs.match(/^## (.+) - Agent Docs$/m)?.[1], name, "The quickstart must describe the selected API");
  assert.match(docs, /^### Quickstart$/m);
  assert.match(docs, /^Official docs: https:\/\/\S+$/m);
  assert.match(docs, /^Auth: .+$/m);
  assert.match(docs, /^(Env var: |Required env vars: |Install: ).+$/m);
  assert.ok(!docs.includes("No quickstart documentation available yet."));
  console.log(JSON.stringify({ transport: "streamable-http", task, slug, matchingQuickstart: true, scope: "recommendation_and_docs_only" }));
} finally {
  await client.close();
}
