import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const source=await readFile(new URL("../demo/demo.mjs",import.meta.url),"utf8");
const pageHtml=await readFile(new URL("../demo/index.html",import.meta.url),"utf8");

test("public demos fetch registry and frequently updated Edition packages without stale caches",()=>{
 assert.ok(source.includes("const isPluginRegistry="));
 assert.ok(source.includes("const isEditionCatalog="));
 assert.ok(source.includes("const isTurnAroundLayoutFix="));
 assert.ok(source.includes("const isGraphEditionTiddlers="));
 assert.ok(source.includes("const isGraphStudioPlugin="));
 assert.ok(source.includes("||isGraphEditionTiddlers||isGraphStudioPlugin"));
 assert.ok(source.includes("||isTurnAroundCaptions||isGraphEditionTiddlers"));
 assert.ok(source.includes("||isCutoutEditorPlugin||isTurnAroundLayoutFix"));
 assert.ok(source.includes("isEditionManifest||isPluginRegistry||isEditionCatalog"));
 assert.ok(source.includes("loadChoices(new URL('../assembler/',location.href).href,fetchFreshEditionManifest)"));
 // Both halves of the version comparison MUST be from the same release.
 assert.ok(source.includes("const isRepertoirePlugin="));
 assert.ok(source.includes("||isAbcAudioPlugin||isRepertoirePlugin||isSitePublisherPlugin"));
 assert.match(pageHtml,/\.\/demo\.mjs\?v=score-print-20261123/);
});

for(const [id,edition] of [
 ["music","music"],
 ["repertoire","silba-atno-repertoire"],
 ["story-studio","twister-library"],
 ["story-formats","twister"]
]) test("a cached "+id+" package cannot conflict with a fresh Forge registry",async()=>{
 const start=source.indexOf("let everythingAgain=");
 const end=source.indexOf("\n\nlet blobUrl;",start);
 assert.ok(start>=0&&end>start,"locate the actual browser fetch policy");
 const calls=[];
 const host="https://forge.xn--mns-ula.dk";
 const location={href:host+"/demo/?edition="+edition,origin:host};
 const outdated={title:"$:/plugins/huwiki/"+id,version:"0.1.3-beta.1"};
 const newest={title:outdated.title,version:"0.1.3-beta.2"};
 const registry={items:[{fields:{title:outdated.title,version:newest.version}}]};
 const request=(resource,options={})=>{
  const url=new URL(resource,location.href);
  calls.push({url:url.href,options});
  if(url.pathname.endsWith("/library/plugins/registry.json"))return Promise.resolve({ok:true,json:async()=>registry});
  if(url.pathname.endsWith("/plugins/"+id+"/dist/plugin.json")){
   return Promise.resolve({ok:true,json:async()=>options.cache==="no-store"?newest:outdated});
  }
  return Promise.resolve({ok:true,json:async()=>({})});
 };
 const context={location,URL,Date:{now:()=>123456789},fetch:request};
 runInNewContext(source.slice(start,end)+"\nthis.fetchTest=fetchFreshEditionManifest;",context);
 const fetchTest=context.fetchTest;
 const [registryResponse,packageResponse]=await Promise.all([
  fetchTest(host+"/library/plugins/registry.json"),
  fetchTest(host+"/plugins/"+id+"/dist/plugin.json")
 ]);
 const [published,bundled]=await Promise.all([registryResponse.json(),packageResponse.json()]);
 assert.equal(published.items[0].fields.version,bundled.version);
 for(const call of calls){
  assert.equal(call.options.cache,"no-store",call.url);
  assert.ok(new URL(call.url).searchParams.has("_forge_demo"),"fresh URL must bypass stale network intermediaries");
 }
 if(id==="music"){
  await fetchTest(host+"/editions/shared/jingle.json");
  assert.equal(calls.at(-1).options.cache,"no-store");
 }
 const cachedLarge=host+"/plugins/large-media/dist/plugin.json";
 await fetchTest(cachedLarge);
 const last=calls.at(-1);
 assert.equal(last.url,cachedLarge,"the fix must not force cache busting for every heavy audio/video plugin");
 assert.equal(last.options.cache,"no-cache","but the server is asked whether the file has changed");
 await fetchTest("https://www.youtube.com/iframe_api");
 assert.equal(calls.at(-1).options?.cache,undefined,"files from other sites are left alone");
});

test("files from two releases are fetched once more, and other errors are not repeated",async()=>{
 const start=source.indexOf("async function start(){"),end=source.indexOf("async function build(){");
 assert.ok(start>=0&&end>start);
 const run=async errors=>{
  const context={count:0,errors};
  await runInNewContext("let everythingAgain=false;"+source.slice(start,end)+"async function build(){count++;const e=errors.shift();if(e)throw Error(e);}\nstart().then(()=>'ok',e=>e.message).then(r=>{result=r;})",context);
  return [context.result,context.count];
 };
 assert.deepEqual(await run(["Bundled/registry version mismatch: x"]),["ok",2]);
 assert.deepEqual(await run(["Bundled/registry version mismatch: x","Bundled/registry version mismatch: x"]),["Bundled/registry version mismatch: x",2]);
 assert.deepEqual(await run(["HTTP 404"]),["HTTP 404",1]);
});
