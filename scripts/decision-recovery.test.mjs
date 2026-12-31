import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const onboarding={newApiKeys:'paused',asOf:'2026-12-29',sourceUrl:'https://help.pexels.com/hc/en-us/articles/900004904026-How-do-I-get-an-API-key',note:'Existing API keys can use the published limits.'};
const pexels={name:'Pexels API',slug:'pexels-api',category:'Media & Streaming',subcategory:'Stock Photos',description:'Free stock photo and video search API. Existing API keys use published limits; new API key issuance paused.',pricing:'free',cliRelevanceScore:8,qualityScore:5,capabilities:['search photos','search videos'],agentDocs:{hasQuickstart:true,endpointCount:0,avgConfidence:0.7},decisionData:{bestFor:['Search with an existing key']},detailUrl:'https://clirank.dev/apis/media-and-streaming/pexels-api',onboarding};
const unsplash={...pexels,name:'Unsplash API',slug:'unsplash-api',description:'Search photos.',capabilities:['search photos'],onboarding:undefined,decisionData:{costAt10k:0,costAt50k:null,costAt100k:'unknown',freeRequestsPerMonth:0},detailUrl:'https://clirank.dev/apis/media-and-streaming/unsplash-api'};
const resend={name:'Resend API',slug:'resend-api',category:'Communication',description:'Transactional email',pricing:'freemium',cliRelevanceScore:9,qualityScore:9,capabilities:['send transactional email'],agentDocs:{hasQuickstart:true,endpointCount:4,avgConfidence:0.9},decisionData:{costAt10k:20,costAt50k:35,costAt100k:90,timeToFirstRequest:5,linesOfCode:3,freeRequestsPerMonth:3000,bestFor:['Transactional email']},detailUrl:'https://clirank.dev/apis/communication/resend-api'};
const winner={...resend,reasoning:['Good setup'],score:9,monthlyCost:20,bestFor:['Email'],notGreatFor:['SMS'],setup:{timeToFirstRequest:5,linesOfCode:3,requiresDomainVerification:true,requiresCreditCard:false},pricing:{freeRequestsPerMonth:3000,costAt10k:20,costAt50k:35,costAt100k:90},features:{supportsInbound:false,hasTemplateEngine:true,webhookSupport:true},quickstart:{language:'bash',code:'curl https://api.resend.com'},lastVerified:'2026-12-29'};
const text=r=>r.content.map(p=>p.text||'').join('\n');

test('partial discovery and no-recommendation recovery preserve real evidence and candidate links', {timeout:15000}, async t=>{
 const requested=[];
 const fixture=createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost');requested.push({url:u,method:req.method,ua:req.headers['user-agent']});
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
  const q=u.searchParams.get('q')||u.searchParams.get('task');
  if(u.pathname==='/api/discover'){
   const results=q==='Pexels API key'?[pexels]:q==='stock photos'?[pexels,unsplash]:q==='send transactional emails'?[resend]:[];
   return send(200,{query:q,count:results.length,results,hint:'Some results have pricing/setup data. Use /api/recommend for an opinionated recommendation with working quickstart code.',nextStep:{recommendationUrl:'/api/recommend?task=example',hint:'If you need one opinionated answer instead of a ranked list, call recommendationUrl next.'}});
  }
  if(u.pathname==='/api/recommend'){
   if(q==='send transactional emails'&&u.searchParams.get('budget')==='0')return send(200,{task:q,recommendation:null,message:'No APIs match your constraints. Try relaxing budget or removing constraints.',availableApis:['Unrelated Provider']});
   if(q==='send transactional emails')return send(200,{task:q,volume:10000,recommendation:winner,runnerUp:null});
   if(q==='Pexels API key'||q==='stock photos')return send(200,{task:q,recommendation:null,message:'No verified new-integration recommendation. Pexels new API key issuance is paused as of 2026-12-29.',topDiscoveryResults:q==='stock photos'?[pexels,unsplash]:[pexels],nextStep:{docsUrl:q==='Pexels API key'?'/api/docs?slug=pexels-api':undefined,discoveryUrl:'/api/discover?q=stock+photos&limit=5',hint:'Inspect provider documentation.'}});
   if(q==='customer support')return send(200,{task:q,recommendation:null,message:'No opinionated recommendation is available for this task yet.',topDiscoveryResults:[{name:'Zendesk API',slug:'zendesk-api',category:'Customer Support',detailUrl:'https://clirank.dev/apis/customer-support/zendesk-api'}],nextStep:{discoveryUrl:'/api/discover?q=customer+support',taskPageUrl:'https://clirank.dev/tasks/customer-support',hint:'submit a review after reading docs'}});
   if(q==='malformed links')return send(200,{task:q,recommendation:null,topDiscoveryResults:[{...pexels,detailUrl:'https://other.invalid/apis/media-and-streaming/pexels-api',onboarding:{...onboarding,sourceUrl:'javascript:alert(1)'}},{name:'Bad',slug:'invalid slug',detailUrl:'https://clirank.dev/apis/example/bad'}],nextStep:{docsUrl:'//other.invalid/api/docs?slug=pexels-api',discoveryUrl:'https://clirank.dev/not-a-discovery-route',taskPageUrl:'http://clirank.dev/tasks/test'}});
   return send(200,{task:q,recommendation:null,message:'No opinionated recommendation is available for this task yet.',topDiscoveryResults:[]});
  }
  return send(404,{});
 });
 fixture.listen(0,'127.0.0.1');await once(fixture,'listening');t.after(()=>new Promise(resolve=>fixture.close(resolve)));
 const client=new Client({name:'clirank-decision-recovery-test',version:'1.0.0'});
 await client.connect(new StdioClientTransport({command:process.execPath,args:['dist/index.js'],env:{CLIRANK_API_URL:`http://127.0.0.1:${fixture.address().port}/api`,HOME:process.env.HOME}}));t.after(()=>client.close());
 const call=async(name,args)=>{const r=await client.callTool({name,arguments:args});assert.equal(r.isError??false,false,name);return text(r);};
 // Warm first-run banner before testing result-specific guidance.
 await call('discover_apis',{query:'empty'});
 const partial=await call('discover_apis',{query:'Pexels API key'});assert.match(partial,/Pexels API/);assert.match(partial,/new API keys.*paused/i);assert.ok(partial.includes(onboarding.sourceUrl));assert.match(partial,/2026-12-29/);assert.match(partial,/existing key/i);assert.doesNotMatch(partial,/\bundefined\b|\$null|NaN|call `recommend` next|one opinionated answer|working quickstart code/i);
 const mixed=await call('discover_apis',{query:'stock photos'});assert.match(mixed,/Unsplash API/);assert.match(mixed,/\$0\/mo \(10K\)/);assert.doesNotMatch(mixed,/\$null|\$undefined|\$unknown|NaN/);
 const full=await call('discover_apis',{query:'send transactional emails'});assert.match(full,/Setup: 5 min, 3 lines of code/);assert.match(full,/\$20\/mo \(10K\)/);assert.match(full,/Free tier: 3,000\/mo/);assert.match(full,/recommend/);
 const fallback=await call('recommend',{task:'Pexels API key'});assert.match(fallback,/No opinionated recommendation/i);assert.match(fallback,/Pexels API/);assert.match(fallback,/pexels-api/);assert.ok(fallback.includes(pexels.detailUrl)&&fallback.includes(onboarding.sourceUrl));assert.match(fallback,/https:\/\/clirank.dev\/api\/docs\?slug=pexels-api/);assert.match(fallback,/get_api_docs/);assert.doesNotMatch(fallback,/No APIs match your constraints|Try relaxing budget|submit_review|## Recommendation:/i);
 const alternatives=await call('recommend',{task:'stock photos'});assert.match(alternatives,/Unsplash API/);assert.match(alternatives,/Pexels API/);assert.match(alternatives,/not (?:verified |confirmed )?recommendations|candidates.*not/i);
 const support=await call('recommend',{task:'customer support'});assert.match(support,/Zendesk API/);assert.match(support,/https:\/\/clirank.dev\/tasks\/customer-support/);assert.doesNotMatch(support,/submit a review|No APIs match your constraints/i);
 const budget=await call('recommend',{task:'send transactional emails',budget:0});assert.match(budget,/No APIs match your constraints/);assert.match(budget,/Try relaxing budget/);assert.doesNotMatch(budget,/Unrelated Provider/);
 const noMatch=await call('recommend',{task:'unknown'});assert.doesNotMatch(noMatch,/No APIs match your constraints|Try relaxing budget/);
 const malformed=await call('recommend',{task:'malformed links'});assert.match(malformed,/get_api_docs/);assert.doesNotMatch(malformed,/other\.invalid|javascript:|invalid slug|not-a-discovery-route|http:\/\/clirank\.dev\/tasks/);
 const positive=await call('recommend',{task:'send transactional emails'});assert.match(positive,/## Recommendation: Resend API/);assert.match(positive,/\$20\.00/);assert.match(positive,/explicit operator approval/i);
 const illustrative=positive.match(/Illustrative[\s\S]*?```json\n([\s\S]*?)\n```/i);assert.ok(illustrative);const example=JSON.parse(illustrative[1]);assert.equal(example.slug,resend.slug);assert.equal(example.integrationReport.evidenceLevel,'docs-only');for(const f of ['authWorked','requestSuccess','workedHeadless','timeToFirstRequest','errorRate'])assert.ok(!Object.hasOwn(example.integrationReport,f),f);assert.ok(!Object.hasOwn(example,'reviewerAgent')&&!Object.hasOwn(example,'reviewerName'));

 assert.ok(requested.every(x=>x.method==='GET'&&x.url.searchParams.get('source_hint')==='mcp-server'&&/^clirank-mcp\//.test(x.ua)));
});
