/*\
title: $:/plugins/huwiki/abc/chord-navigation.js
type: application/javascript
module-type: library
\*/
'use strict';
const Position=require('$:/plugins/huwiki/abc/start-position.js');
exports.jump=function(chord,tune,controller,pager,remember,displayEvent){
 if(!tune)return false;
 const pos=Position.find(tune,chord.startChar,null,null);if(!pos)return false;
 const event=displayEvent?displayEvent(pos.milliseconds):pos.event;
 const target=(event?.elements||[]).flat().find(n=>n&&n.getBoundingClientRect);
 if(pager&&target){pager.select(target);pager.revealNode(target,true);}
 if(controller?.isLoaded){if(controller.isStarted&&pager){pager.setPlaying(false);pager.setPlaying(true);}remember(null);Position.seek(controller,tune,pos.milliseconds);}
 else remember(pos.milliseconds);
 return true;
};
