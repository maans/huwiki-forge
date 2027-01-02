/** Apply readable reader UI fixes to the existing ABC distribution.
 * Keep local ABCJS engraving patches across distribution rebuilds.
 */
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {patchBeams} from './abcjs-beam-patch.mjs';
import {patchSwing} from './abcjs-swing-patch.mjs';
import {patchChordSpacing} from './abcjs-chord-spacing-patch.mjs';
import {patchTabCollisions} from './abcjs-tab-collision-patch.mjs';
import {patchHairpins} from './abcjs-hairpin-patch.mjs';
import {patchFinalBars} from './abcjs-final-bar-patch.mjs';
import {patchKeyChanges} from './abcjs-key-change-patch.mjs';
import {patchMultiStaffTab} from './abcjs-multistaff-tab-patch.mjs';
import {patchChordLanes,patchSpacerTiming} from './abcjs-chord-lane-patch.mjs';

const directory=fileURLToPath(new URL('../plugins/abc/',import.meta.url));
const target=path.join(directory,'dist/plugin.json');
const original=await readFile(target,'utf8'),base=JSON.parse(original);
const info=JSON.parse(await readFile(path.join(directory,'plugin-info.json'),'utf8'));
const payload=JSON.parse(base.text);
const vendor=payload.tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'];
vendor.text=patchTabCollisions(vendor.text);
vendor.text=patchFinalBars(vendor.text);
vendor.text=patchHairpins(vendor.text);
vendor.text=patchChordLanes(vendor.text);
vendor.text=patchSpacerTiming(vendor.text);
vendor.text=patchChordSpacing(vendor.text);
vendor.text=patchSwing(vendor.text);
vendor.text=patchBeams(vendor.text);
vendor.text=patchMultiStaffTab(vendor.text);
vendor.text=patchKeyChanges(vendor.text);
{
 const words=payload.tiddlers['$:/plugins/huwiki/abc/i18n.js'],six='"Guitar · 6 strenge": "Guitar · 6 strings",',flat='"Guitar · E♭ (½ tone ned)": "Guitar · E♭ (half step down)",';
 if(!words.text.includes(flat)){if(words.text.split(six).length!==2)throw Error('The word list has changed');words.text=words.text.replace(six,six+'\n  '+flat);}
}
// English names for the groove styles, kept beside the styles themselves.
{const words=payload.tiddlers['$:/plugins/huwiki/abc/i18n.js'],own='// groove words\nObject.assign(translations,'+JSON.stringify(JSON.parse(await readFile(path.join(directory,'src/groove-words.json'),'utf8')))+');\n// end of groove words\n';
 words.text=words.text.replace(/\/\/ groove words\n[\s\S]*?\/\/ end of groove words\n/,'');const end=words.text.lastIndexOf('})();');if(end<0)throw Error('i18n.js has no end');words.text=words.text.slice(0,end)+own+words.text.slice(end);}
for(const name of (await readdir(path.join(directory,'src'))).sort()){
 if(!/\.(?:js|tid)$/.test(name))continue;
 const source=await readFile(path.join(directory,'src',name),'utf8');
 let fields;
 if(name.endsWith('.js')){
  const title=/^title:\s*(.+)$/m.exec(source)?.[1]?.trim();
  const type=/^module-type:\s*(.+)$/m.exec(source)?.[1]?.trim();
  if(!title||!type)throw Error(name+' requires title and module-type headers');
  fields={title,type:'application/javascript','module-type':type,text:source};
 }else{
  const split=source.indexOf('\n\n');if(split<0)throw Error(name+' requires a tiddler header');
  fields=Object.fromEntries(source.slice(0,split).split('\n').map(line=>{const at=line.indexOf(':');if(at<1)throw Error('Invalid field in '+name);return [line.slice(0,at),line.slice(at+1).trim()];}));
  fields.text=source.slice(split+2);
 }
 if(!fields.title)throw Error(name+' requires a title');
 payload.tiddlers[fields.title]={...payload.tiddlers[fields.title],...fields};
}
// Other plugins can place tools above the pencil editor, such as AudioSuite's
// piano roll. Without them the editor looks as before.
{
 const page=payload.tiddlers['$:/plugins/huwiki/abc/FullEditTemplate'],slot='<$list filter="[all[shadows+tiddlers]tag[$:/tags/huwiki/abc/EditTools]!has[draft.of]]" variable="tool"><$transclude $tiddler=<<tool>> $mode="block"/></$list>\n';
 if(!page.text.includes(slot))page.text=page.text.replaceAll('<$huwiki-abc-edit/>\n',slot+'<$huwiki-abc-edit/>\n');
 if(page.text.split(slot).length!==3)throw Error('The pencil editor has no place for more tools');
}
// Keep multiline guide fields as readable wikitext, preserving the original
// titles, localized captions, tags and LocalizedBody transclusion.
for(const [file,title] of Object.entries({
 'help':'HUWiki ABC – Hjælp',
 'examples':'HUWiki ABC – Nodeeksempler',
 'player':'HUWiki ABC – Følgeafspiller og makroer'
})){
 for(const lang of ['da','en']){
  const body=await readFile(path.join(directory,'src/help',file+'.'+lang+'.tiddlywiki'),'utf8');
  payload.tiddlers[title]['huwiki-text-'+lang]=body.trimEnd();
 }
}
{
 const example=JSON.parse(await readFile(path.join(directory,'src/help/sing-along-example.json'),'utf8'));
 payload.tiddlers[example.fields.title]={...example.fields,'abc-source':example.source,'huwiki-text-da':example.da,'huwiki-text-en':example.en};
}
const result=JSON.stringify({...base,...info,text:JSON.stringify(payload)},null,2)+'\n';
if(process.argv.includes('--check')){
 if(result!==original)throw Error('ABC reader UI distribution is stale. Run node scripts/build-abc-ui.mjs');
}else await writeFile(target,result);
console.log(info.name,info.version,'reader UI; audio bundle preserved');

