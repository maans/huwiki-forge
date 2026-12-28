// ABCJS checks adjacent notes individually, mistaking chords for subdivisions.
const original=`!function(e,t,r,n){if(!(4!==r.den&&8!==r.den||(t=parseFloat(t),isNaN(t)||t<=50))){t>75&&(t=75),t=t/50-1;var a=0,i=.25;8===r.den&&(i/=2);for(var s=i/2,o=s*t,c=0;c<e.length;c++)for(var l=e[c],h=0;h<l.length;h++){var u=l[h];if((u.start-n)%s==0&&(u.start-n)%i!=0&&(0===h||l[h-1].start<=l[h].start-s)&&(h===l.length-1||l[h+1].start>=l[h].start+s)){var d=u.start;u.start+=o,u.volume*=1+a,h>0&&l[h-1].end===d&&(l[h-1].end=u.start,l[h-1].volume*=1-a)}}}}`;
const grouped=`!function(e,t,r,n){
  if((r.den!==4&&r.den!==8)||!(parseFloat(t)>50))return;
  var half=0.5/r.den,shift=half*(Math.min(parseFloat(t),75)/50-1),pickup=n;
  e.forEach(function(track){
  // Swing distinct attacks as units, including every note of a chord.
  var eps=0.0000011, prev=-1;
  for(var first=0,after;first<track.length;first=after){
    var at=track[first].start;
    for(after=first+1;after<track.length&&Math.abs(track[after].start-at)<eps;after++){}
    var step=Math.round((at-pickup)/half);
    if(step%2!==0&&Math.abs(at-pickup-step*half)<eps&&
       (prev<0||track[prev].start<=at-half+eps)&&
       (after===track.length||track[after].start>=at+half-eps)){
      for(var k=first;k<after;k++){
        track[k].start=at+shift;

      }
      for(var k=prev;k>=0&&k<first;k++){
        if(Math.abs(track[k].end-at)<eps)track[k].end=at+shift;
      }
    }
    prev=first;
  }
});
}`;
export function patchSwing(source){
  if(source.includes(grouped))return source;
  if(source.split(original).length!==2)throw Error('Review swing timing for this ABCJS version');
  return source.replace(original,grouped);
}
