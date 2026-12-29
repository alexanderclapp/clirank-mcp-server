import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("CLI discovery and exact detail over MCP stdio", async (t) => {
  const requested = [];
  const record = { slug: "example-cli", name: "Example CLI", installCommand: "doc-only install", firstCommand: "doc-only example", auth: { type: "none" } };
  const fixture = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    requested.push({ url, method: req.method, userAgent: req.headers["user-agent"] });
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (url.pathname === "/api/cli") {
      const task = url.searchParams.get("task");
      if (task === "unavailable") return send(503, { error: "unavailable" });
      if (task === "empty") return send(200, { results: [] });
      return send(200, { results: [record] });
    }
    if (url.pathname === "/api/cli/example-cli") return send(200, record);
    if (url.pathname === "/api/cli/wrong-slug") return send(200, record);
    send(404, {});
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  t.after(() => new Promise((resolve) => fixture.close(resolve)));
  const client = new Client({ name: "clirank-cli-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath, args: ["dist/index.js"],
    env: { CLIRANK_API_URL: `http://127.0.0.1:${fixture.address().port}/api` },
  });
  await client.connect(transport);
  t.after(() => client.close());

  const listed = await client.listTools();
  for (const name of ["discover_clis", "get_cli_details"]) {
    assert.equal(listed.tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint, true);
  }
  const write = listed.tools.find((tool) => tool.name === "submit_review");
  assert.match(write.description, /explicit operator approval/i);
  assert.match(write.description, /public/i);
  assert.equal(write.annotations?.readOnlyHint, false);
  for (const tool of listed.tools.filter((tool) => tool.name !== "submit_review")) {
    assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
    assert.equal(tool.annotations?.openWorldHint, true, tool.name);
    assert.doesNotMatch(tool.description, /Required after any integration/i);
  }
  assert.ok(listed.tools.some((tool) => tool.name === "recommend"));

  const search = await client.callTool({ name: "discover_clis", arguments: { task: "  format CSV & JSON  ", limit: 1 } });
  assert.equal(search.structuredContent.status, "candidates");
  assert.equal(search.structuredContent.task, "format CSV & JSON");
  assert.equal(search.structuredContent.candidates[0].slug, record.slug);
  assert.equal(search.structuredContent.candidates[0].installCommand, undefined);
  assert.deepEqual(JSON.parse(search.content[0].text), search.structuredContent);
  assert.equal(requested[0].url.searchParams.get("task"), "format CSV & JSON");
  assert.equal(requested[0].url.searchParams.get("limit"), "1");

  const detail = await client.callTool(search.structuredContent.nextTool);
  assert.equal(detail.structuredContent.evidenceStatus, "catalog_metadata_only");
  assert.equal(detail.structuredContent.installCommand, record.installCommand);

  const empty = await client.callTool({ name: "discover_clis", arguments: { task: "empty" } });
  assert.equal(empty.structuredContent.status, "no_match");
  assert.equal(empty.structuredContent.nextTool, undefined);
  const miss = await client.callTool({ name: "get_cli_details", arguments: { slug: "not-found" } });
  assert.equal(miss.isError, true);
  assert.equal(miss.structuredContent.recoveryTool, "discover_clis");

  for (const request of [
    { name: "discover_clis", arguments: { task: "unavailable" } },
    { name: "get_cli_details", arguments: { slug: "wrong-slug" } },
  ]) {
    const failure = await client.callTool(request);
    assert.equal(failure.isError, true);
    assert.equal(failure.structuredContent.code, "catalog_unavailable");
  }
  const countBeforeInvalid = requested.length;
  const invalid = await client.callTool({ name: "get_cli_details", arguments: { slug: "Invalid Slug" } });
  assert.equal(invalid.isError, true);
  const blank = await client.callTool({ name: "discover_clis", arguments: { task: "  " } });
  assert.equal(blank.isError, true);
  assert.equal(requested.length, countBeforeInvalid);
  assert.ok(requested.every(({ url, method, userAgent }) => method === "GET" &&
    url.searchParams.get("source_hint") === "mcp-server" && /^clirank-mcp\//.test(userAgent)));
});

test("hosted MCP supports multiple consecutive HTTP requests and matches its card", { timeout: 15000 }, async (t) => {
  const { spawn } = await import("node:child_process");
  const { createInterface } = await import("node:readline");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const upstreamRequests = [];
  const fixture = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    upstreamRequests.push({ source: searchParams.get("source_hint"), userAgent: req.headers["user-agent"] });
    const record = { slug: "docker-hub", name: "Docker Hub", installCommand: "fixture only" };
    const catalog = {
      "/api/cli": { results: [record] },
      "/api/cli/docker-hub": record,
    };
    res.writeHead(pathname in catalog ? 200 : 404, { "Content-Type": "application/json" });
    res.end(JSON.stringify(catalog[pathname] ?? {}));
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  t.after(() => new Promise((resolve) => fixture.close(resolve)));
  const child = spawn(process.execPath, ["dist/index.js"], {
    env: { ...process.env, MCP_TRANSPORT: "http", PORT: "0", CLIRANK_API_URL: `http://127.0.0.1:${fixture.address().port}/api` },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => { child.kill(); });
  const lines = createInterface({ input: child.stdout });
  let port;
  for await (const line of lines) {
    const match = line.match(/HTTP\) listening on port (\d+)/);
    if (match) {
      port = Number(match[1]);
      break;
    }
  }
  assert.ok(port, "server started on an ephemeral port");
  const base = new URL(`http://127.0.0.1:${port}`);
  const client = new Client({ name: "clirank-http-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base)));
  const first = await client.listTools();
  const second = await client.listTools();
  const names = (tools) => tools.map(({ name }) => name).sort();
  assert.deepEqual(names(first.tools), names(second.tools));
  const card = await fetch(new URL("/.well-known/mcp/server-card.json", base)).then((r) => r.json());
  assert.deepEqual(names(card.tools), names(first.tools));
  for (const tool of card.tools) {
    assert.equal(tool.annotations?.readOnlyHint, tool.name !== "submit_review", tool.name);
    assert.equal(tool.annotations?.openWorldHint, true, tool.name);
    if (tool.name === "submit_review") {
      assert.match(tool.description, /explicit operator approval/i);
      assert.match(tool.description, /public/i);
    }
  }
  assert.ok(names(first.tools).includes("discover_clis"));
  const search = await client.callTool({ name: "discover_clis", arguments: { task: "docker hub", limit: 3 } });
  assert.equal(search.structuredContent.status, "candidates");
  assert.equal(search.structuredContent.candidates[0].slug, "docker-hub");
  const detail = await client.callTool(search.structuredContent.nextTool);
  assert.equal(detail.structuredContent.slug, "docker-hub");
  assert.equal(detail.structuredContent.evidenceStatus, "catalog_metadata_only");
  const missing = await client.callTool({ name: "get_cli_details", arguments: { slug: "clirank-release-smoke-missing" } });
  assert.equal(missing.isError, true);
  assert.equal(missing.structuredContent.recoveryTool, "discover_clis");
  const monitor = new Client({ name: "release-smoke-test", version: "1.0.0" });
  t.after(() => monitor.close());
  await monitor.connect(new StreamableHTTPClientTransport(new URL("/mcp", base), {
    requestInit: { headers: { "User-Agent": "CLIRank daily growth monitor" } },
  }));
  const probe = { name: "get_cli_details", arguments: { slug: "docker-hub" } };
  const last = upstreamRequests.length;
  const outcomes = await Promise.all([monitor.callTool(probe), client.callTool(probe)]);
  assert.ok(outcomes.every(({ structuredContent }) => structuredContent.slug === "docker-hub"));
  const attributions = upstreamRequests.slice(last);
  assert.equal(attributions.length, 2);
  assert.ok(attributions.some(({ source, userAgent }) => source === "cron-regression" && userAgent === "CLIRank daily growth monitor"));
  assert.ok(attributions.some(({ source, userAgent }) => source === "mcp-server" && /^clirank-mcp\//.test(userAgent)));
  assert.deepEqual(await fetch(new URL("/health", base)).then((r) => r.json()), { status: "ok" });
});
