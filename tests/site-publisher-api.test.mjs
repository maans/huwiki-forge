import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const plugin=JSON.parse(await readFile(new URL("../plugins/story-studio/dist/plugin.json",import.meta.url),"utf8"));
const source=JSON.parse(plugin.text).tiddlers["$:/plugins/huwiki/story-studio/site-adapter.js"].text;
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function publisher(fields){
 const records={"$:/language":{text:"$:/languages/en-GB"},"$:/SiteTitle":{text:"Fixture wiki"},...fields};
 Object.values(records).forEach(Object.freeze);
 const rendered=[];
 const writes=[];
 const wiki={
  getTiddler:title=>records[title]?{fields:records[title]}:undefined,
  getTiddlerText:(title,fallback)=>records[title]?.text??fallback,
  each:fn=>Object.keys(records).forEach(title=>fn({fields:records[title]},title)),
  renderText(outputType,inputType,text){rendered.push(text);return "<p>"+escape(text)+"</p>";}
 };
 for(const method of ["addTiddler","addTiddlers","deleteTiddler","setText","setTiddlerData"])
  wiki[method]=(...args)=>{writes.push({method,args});throw Error("Publication wrote to the wiki");};
 const document={documentElement:{lang:"en"},createElement:()=>({innerHTML:"",querySelector:()=>null,querySelectorAll:()=>[]})};
 const api={},tw={wiki,utils:{parseStringArray:text=>text.match(/\[\[.*?\]\]|\S+/g)||[]},modules:{execute(){throw Error("Optional plugin not installed");}}};
 runInNewContext(source,{exports:api,$tw:tw,document,navigator:{language:"en"}});
 return {api,records,rendered,writes,wiki,tw};
}
function payload(html){
 const match=html.match(/<script id="publisher-data" type="application\/json">([\s\S]*?)<\/script>/);
 assert.ok(match,"The actual publisher must return complete audience HTML");
 return JSON.parse(match[1]);
}

test("buildSite publishes exactly the ordered explicit titles with no wiki writes or input mutation",()=>{
 const fixture=publisher({First:{title:"First",text:"first scene"},Second:{title:"Second",text:"second scene",list:["Unselected"]},Unselected:{title:"Unselected",text:"must not appear"}});
 const entries=Object.freeze([Object.freeze({title:"Second"}),"First"]);
 const options=Object.freeze({title:"A <title>",lang:"en-GB",showTitle:false});
 const before=JSON.stringify(fixture.records);
 const html=fixture.api.buildSite(entries,options),data=payload(html);
 assert.deepEqual(data.entries.map(row=>row.title),["Second","First"]);
 assert.deepEqual(fixture.rendered,["second scene","first scene"]);
 assert.equal(data.lang,"en");
 assert.equal(data.siteTitle,"A <title>");
 assert.equal(data.showTitle,false);
 assert.match(html,/<title>A &lt;title&gt;<\/title>/);
 assert.doesNotMatch(html,/must not appear/);
 assert.equal(JSON.stringify(fixture.records),before);
 assert.deepEqual(fixture.writes,[]);
 const defaults=payload(fixture.api.buildSite(["First"]));
 assert.equal(defaults.lang,"en");
 assert.equal(defaults.showTitle,true);
 assert.equal(defaults.layout,"standard");
});

test("buildSite refuses missing, private, unpublished and draft sources before rendering",()=>{
 const rows={Allowed:{title:"Allowed",text:"public"}};
 for(const [name,fields] of Object.entries({DraftOf:{"draft.of":"Allowed"},DraftTitle:{"draft.title":"Allowed"},Private:{private:"yes"},PediaPrivate:{"pedia-private":"yes"},StoryPrivate:{"story-private":"true"},PrivateTag:{tags:["$:/tags/Private"]},Unpublished:{publish:"no"}}))rows[name]={title:name,text:"must not render",...fields};
 const fixture=publisher(rows);
 for(const title of Object.keys(rows).filter(title=>title!=="Allowed"))
  assert.throws(()=>fixture.api.buildSite(["Allowed",{title}]),/private, a draft or marked publish:no/);
 assert.throws(()=>fixture.api.buildSite(["Missing"]),/source tiddler is missing/);
 for(const value of [undefined,[],"Allowed",[{}],[" "]])
  assert.throws(()=>fixture.api.buildSite(value),/explicit/);
 assert.throws(()=>fixture.api.buildSite(["Allowed"],{lang:'en" onload="bad'}),/language/);
 assert.deepEqual(fixture.rendered,[]);
 assert.deepEqual(fixture.writes,[]);
});

test("the side-by-side adapter accepts an explicit wiki and never replaces the live global wiki",()=>{
 const host=publisher({Article:{title:"Article",text:"host content"}});
 const selected=publisher({Article:{title:"Article",text:"selected content"},Secret:{title:"Secret",private:"yes",text:"must not escape"}});
 const liveWiki=host.tw.wiki;
 selected.wiki.renderText=function(){
  assert.equal(host.tw.wiki,liveWiki,"the live wiki stays unchanged during the compiler call");
  assert.notEqual(this,selected.wiki,"rendering receives a scoped wiki facade");
  return "<p>selected content</p>";
 };
 assert.match(payload(host.api.buildSite(["Article"],{},selected.wiki)).entries[0].html,/selected content/);
 assert.equal(host.tw.wiki,liveWiki);
 selected.wiki.renderText=function(){
  assert.equal(host.tw.wiki,liveWiki);
  this.getTiddler("Secret");
  return "<p>not reached</p>";
 };
 assert.throws(()=>host.api.buildSite(["Article"],{},selected.wiki),/dependency is private/);
 assert.equal(host.tw.wiki,liveWiki,"restored even when the renderer catches a denied read");
 selected.wiki.renderText=function(){this.addTiddler({title:"Accidental write",text:"no"});};
 assert.throws(()=>host.api.buildSite(["Article"],{},selected.wiki),/cannot modify/);
 assert.deepEqual(selected.writes,[]);
 assert.equal(host.tw.wiki,liveWiki);
 assert.match(payload(host.api.buildSite(["Article"])).entries[0].html,/host content/);
});

test("the Twister-only adapter reports incompatible installed publisher helpers",()=>{
 const article={Article:{title:"Article",text:"public"}};
 const supported=publisher({...article,"$:/plugins/huwiki/site-publisher":{version:"0.1.19-test.2"}});
 assert.match(supported.api.buildSite(["Article"]),/publisher-data/);
 const incompatible=publisher({...article,"$:/plugins/huwiki/site-publisher":{version:"99.0.0"}});
 assert.throws(()=>incompatible.api.buildSite(["Article"]),/Twister.*requires SitePublisher 0\.1\.19-test\.2/);
 assert.deepEqual(incompatible.rendered,[]);
});
