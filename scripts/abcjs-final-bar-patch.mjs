// ABCJS 6.7.2 aligns only the first child of the final bar, in one pass.
// Move the complete bar in a second pass so double bars and repeat dots stay
// together and every staff uses the same rightmost stroke position.
const original='function(e){for(var t=0,r=0;r<e.length;r++){var n=e[r];if(n.children.length>0){var a=n.children.length-1,i=n.children[a];if("bar"===i.abcelem.el_type){var s=i.children[0].x;s>t?t=s:i.children[0].x=t}}}}(s.voices)';
const previous='function(e){var bars=[],edge=-Infinity;e.forEach(function(v){var b=v.children[v.children.length-1];if(!b||b.abcelem.el_type!=="bar")return;var strokes=b.children.filter(function(c){return c.type==="bar"});if(!strokes.length)return;var dx=Math.max.apply(null,strokes.map(function(c){return c.dx}));bars.push({bar:b,dx:dx});edge=Math.max(edge,b.x+dx)});bars.forEach(function(b){b.bar.setX(edge-b.dx)})}(s.voices)';
const corrected='function(e){var bars=[],edge=-Infinity;e.forEach(function(v){var b=v.children[v.children.length-1];if(!b||b.abcelem.el_type!=="bar")return;var strokes=b.children.filter(function(c){return c.type==="bar"});if(!strokes.length)return;var dx=Math.max.apply(null,strokes.map(function(c){return c.dx}));bars.push({bar:b,dx:dx});edge=Math.max(edge,b.x+dx)});bars.forEach(function(b){b.bar.setX(edge-b.dx)});var groups={};e.forEach(function(v){var time=0;v.children.forEach(function(b){if(b.abcelem.el_type==="bar"){var key=String(Math.round(time*1e8));(groups[key]||(groups[key]=[])).push(b)}if(b.abcelem.el_type==="note")time+=Number(b.duration)||0})});Object.keys(groups).forEach(function(key){var group=groups[key];if(group.length<2||!group.some(function(b){return b.abcelem.type==="bar_thin_thin"}))return;var aligned=[],right=-Infinity;group.forEach(function(b){var strokes=b.children.filter(function(c){return c.type==="bar"});if(!strokes.length)return;var dx=Math.max.apply(null,strokes.map(function(c){return c.dx}));aligned.push({bar:b,dx:dx});right=Math.max(right,b.x+dx)});aligned.forEach(function(b){b.bar.setX(right-b.dx)})});}(s.voices)';
export function patchFinalBars(source){
 if(source.includes(corrected))return source;
 if(source.includes(previous))return source.replace(previous,corrected);
 if(source.split(original).length!==2)throw Error('Unrecognized ABCJS final bar alignment code');
 return source.replace(original,corrected);
}
