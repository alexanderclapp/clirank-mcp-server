import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = new URL(process.argv[2] ?? "https://clirank-mcp.fly.dev/mcp");
const client = new Client({ name: "clirank-release-smoke", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(endpoint, {
  requestInit: { headers: { "User-Agent": "CLIRank daily growth monitor" } },
});
const options = { timeout: 15_000 };
try {
  await client.connect(transport, options);
  const { tools } = await client.listTools(undefined, options);
  for (const name of ["discover_clis", "get_cli_details"]) {
    assert.equal(tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint, true, name);
  }
  const call = (name, args) => client.callTool({ name, arguments: args }, undefined, options);
  const search = await call("discover_clis", { task: "docker hub", limit: 5 });
  assert.equal(search.isError ?? false, false);
  assert.equal(search.structuredContent?.status, "candidates");
  assert.ok(search.structuredContent.candidates.some(({ slug }) => slug === "docker-hub"));
  const details = await call("get_cli_details", { slug: "docker-hub" });
  assert.equal(details.isError ?? false, false);
  assert.equal(details.structuredContent?.slug, "docker-hub");
  assert.equal(details.structuredContent?.evidenceStatus, "catalog_metadata_only");
  const missing = await call("get_cli_details", { slug: "clirank-release-smoke-missing" });
  assert.equal(missing.isError, true);
  assert.equal(missing.structuredContent?.recoveryTool, "discover_clis");
  console.log("Hosted MCP initialize, tool discovery, exact detail, and missing-slug recovery passed.");
} finally {
  await client.close();
}
