import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const retirement = {
  status: "retired", selectableForNewIntegrations: false,
  discontinuationDate: "2026-01-25",
  officialNotice: "https://www.usps.com/business/web-tools-apis/documentation-updates.htm",
  replacementDocs: "https://developers.usps.com/getting-started",
  migrationNote: "USPS Web Tools was retired January 25, 2026. Do not start a new integration with Web Tools.",
};
const legacy = { name: "USPS Web Tools API", slug: "usps-web-tools-api", category: "Shipping & Logistics", subcategory: "Carrier Services", description: "Historical entry", url: retirement.officialNotice, pricing: "free", cliRelevanceScore: 5, qualityScore: 4, capabilities: [], dataTypes: [], lifecycle: retirement };
const active = { name: "Resend API", slug: "resend-api", category: "Communication", subcategory: "Email", description: "Email delivery", url: "https://resend.com/docs", pricing: "freemium", cliRelevanceScore: 9, qualityScore: 9, capabilities: [], dataTypes: [] };
const text = (response) => response.content.map((block) => block.text ?? "").join("\n");
function assertRetired(result) {
  assert.notEqual(result.isError, true);
  const body = text(result);
  assert.match(body, /retired January 25, 2026/i);
  assert.match(body, /do not start a new integration/i);
  assert.ok(body.includes(retirement.replacementDocs));
  assert.ok(body.includes(retirement.officialNotice));
  assert.doesNotMatch(body, /Pricing: undefined|Pricing \| free|submit_review|No quickstart documentation available yet|Base URL:.*legacy/i);
}
test("retired exact docs and details preserve official migration guidance without stale integration prompts", {timeout: 15000}, async (t) => {
  const requested = [];
  const fixture = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    requested.push({ method: req.method, url });
    const send = (status, data) => { res.writeHead(status, {"Content-Type":"application/json"}); res.end(JSON.stringify(data)); };
    if (url.pathname === "/api/docs") {
      if (url.searchParams.get("slug") === legacy.slug) return send(200, {api: {name: legacy.name, slug: legacy.slug, category: legacy.category, url: legacy.url}, lifecycle: retirement, quickstart: null, endpoints: [], totalEndpoints: 0});
      if (url.searchParams.get("slug") === active.slug) return send(200, {api: active, quickstart: {baseUrl: "https://api.resend.com", confidence: 1}, endpoints: [], totalEndpoints: 0});
    }
    if (url.pathname === "/api/apis") {
      const q = url.searchParams.get("q");
      const entries = q === "usps web tools api" ? [active, legacy] : q === "resend api" ? [active] : q === "missing api" ? [active] : [];
      return send(200, {count: entries.length, apis: entries, categories: []});
    }
    return send(404, {});
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture,"listening");
  t.after(() => new Promise(resolve => fixture.close(resolve)));
  const client = new Client({name:"lifecycle-test",version:"1.0.0"});
  await client.connect(new StdioClientTransport({command:process.execPath,args:["dist/index.js"],env:{CLIRANK_API_URL:`http://127.0.0.1:${fixture.address().port}/api`}}));
  t.after(() => client.close());
  const call = (name,slug) => client.callTool({name,arguments:{slug}});
  assertRetired(await call("get_api_docs",legacy.slug));
  assertRetired(await call("get_api_details",legacy.slug));
  const activeDocs = await call("get_api_docs",active.slug);
  assert.notEqual(activeDocs.isError,true);
  assert.match(text(activeDocs), /Base URL: https:\/\/api\.resend\.com/);
  assert.match(text(activeDocs), /submit_review/);
  assert.match(text(activeDocs), /explicit operator approval/i);
  assert.match(text(activeDocs), /Do not submit the example/i);
  assert.match(text(activeDocs), /credentials or confidential/i);
  const illustrative = text(activeDocs).match(/Illustrative[\s\S]*?```json\n([\s\S]*?)\n```/i);
  assert.ok(illustrative, "docs-only review example is present");
  const example = JSON.parse(illustrative[1]);
  assert.equal(example.slug, active.slug);
  assert.equal(example.integrationReport.evidenceLevel, "docs-only");
  for (const field of ["authWorked","requestSuccess","workedHeadless","timeToFirstRequest","errorRate"]) assert.ok(!Object.hasOwn(example.integrationReport, field), field);
  for (const field of ["reviewerAgent","reviewerName"]) assert.ok(!Object.hasOwn(example,field), field);
  assert.doesNotMatch(example.title + example.body, /Auth worked|first request succeeded|I used this for a real integration/i);
  assert.match(text(activeDocs), /omit unknown/i);
  assert.match(text(activeDocs), /do not submit if .*required rating/i);

  const activeDetails = await call("get_api_details",active.slug);
  assert.notEqual(activeDetails.isError,true);
  assert.match(text(activeDetails), /Resend API/);
  assert.match(text(activeDetails), /freemium/);
  const missing = await call("get_api_details","missing-api");
  assert.equal(missing.isError,true,"normalized fallback must not silently return the wrong API");
  assert.ok(requested.every(({method,url}) => method === "GET" && url.searchParams.get("source_hint") === "mcp-server"));
});
