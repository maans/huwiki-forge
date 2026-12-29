// Every score is drawn through renderAbc. Let ABC Musik join loose flags there.
// Standalone exports have no wiki modules and keep the source as written.
const marker='Object.defineProperty(ABC,"huwikiCreateAudioLibrary",{value:create});';
const hook='\n /* HUWiki: beams by the beat, for display only. */\n if(typeof require==="function"&&typeof $tw!=="undefined")try{var beams=require("$:/plugins/huwiki/abc/beams.js"),draw=ABC.renderAbc;ABC.renderAbc=function(target,source,options){return draw.call(ABC,target,beams.join(ABC,source),options);};}catch(e){}';
export function patchBeams(source){
 if(source.includes(hook))return source;
 if(source.split(marker).length!==2)throw Error('Unrecognized ABCJS module header');
 return source.replace(marker,()=>marker+hook);
}
