/*\
title: $:/plugins/huwiki/abc/groove-styles.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Pop, rock and acoustic grooves. Original patterns for this plugin, written on
// a grid of semiquavers. The bass locks with the kick drum, stays on the root,
// and leads into the next chord. The fifth is only a spice.
//
// Bass:   R root  O octave  T third  L fifth below  F fifth above  S sixth
//         B seventh (or sixth)  A leads into the next chord  W the step before A
//         g a dead note.  - held  . rest
// Chords: D all strings  d softer  U upper strings  u softer  x muted
//         1-5 one string at a time  - held  . rest
//         z the short fifth string of a banjo, the same note all the time
// Walk:   N the next note of a line that is made for each bar: steps in the key,
//         chord notes on the strong beats, and the next root as its goal
// Layers: more instruments on the same bus as the chords. A pad follows the
//         harmony and keeps its common notes; a row has a pattern of its own.
// Drums:  X accent  x normal  o soft  . nothing
var EPS=.00002;
var FOUR='x.x.x.x.x.x.x.x.',SIX='xoxoxoxoxoxoxoxo',BACK='....X.......X...';
var styles={
 'pop-8':{label:'Pop · lige ottendedele',meter:4,bass:33,chord:0,
  line:['R-R-R-R-R-R-R-R-','R-R-R-R-R-R-W-A-'],fill:'R-R-R-O-R-T-W-A-',
  comp:['D---d---D---d---','D---d---D---d-u-'],
  kick:['X.......X.......','X.......X.x.....'],snare:[BACK],hat:[FOUR],roll:'............x.xX'},
 'pop-sync':{label:'Pop · synkoperet',meter:4,bass:33,chord:4,
  line:['R-----R-..R-R-A-','R-----R-..R-O-A-'],fill:'R-----R-T---W-A-',
  comp:['D-----D-----D---','D-----D-----D-u-'],
  kick:['X.....x...x.....','X.....x...x...o.'],snare:[BACK],hat:[FOUR],roll:'............X.xX'},
 'pop-16':{label:'Pop · sekstendedele',meter:4,bass:33,chord:27,
  line:['R--RR---..RRO-A-','R--RR---..RRW-A-'],fill:'R--RR---R-T-W-A-',
  comp:['D-xuDxxu.xxuDxxu'],
  kick:['X..x....x.x.....','X..x....x.x....o'],snare:['....X..o.o..X...'],hat:[SIX],roll:'..........xxX.xX'},
 'pop-ballad':{label:'Popballade',meter:4,bass:33,chord:0,
  line:['R---------------','R-----------W-A-'],fill:'R-------T---W-A-',
  comp:['D---d---d---d---'],
  kick:['X.......x.......','X.......x.x.....'],snare:['....x.......x...'],rim:true,hat:['x.o.x.o.x.o.x.o.'],roll:'............x.xx'},
 'pop-disco':{label:'Pop · disco (oktavbas)',meter:4,bass:33,chord:27,
  line:['R.O.R.O.R.O.R.O.','R.O.R.O.R.O.W.A.'],fill:'R.O.R.O.T.S.W.A.',
  comp:['..xux.xu..xux.xu'],
  kick:['X...X...X...X...'],snare:[BACK],hat:['o.X.o.X.o.X.o.X.'],open:true,roll:'............XxxX'},
 'rock-8':{label:'Rock · drivende ottendedele',meter:4,bass:34,chord:29,power:true,
  line:['R.R.R.R.R.R.R.R.','R.R.R.R.R.R.R.A.'],fill:'R.R.R.R.R.R.W.A.',
  comp:['D-D-D-D-D-D-D-D-'],
  kick:['X.......X.x.....','X.....x.X.x.....'],snare:[BACK],hat:['X.x.X.x.X.x.X.x.'],roll:'........X.X.XXXX'},
 'rock-riff':{label:'Rock · klassisk riff',meter:4,bass:34,chord:29,power:true,blues:true,
  line:['R-..R-B-R-..T-R-','R-..R-B-R-..W-A-'],fill:'R-R-B-R-T-R-W-A-',
  comp:['D---..d-D---....','D---..d-D---d-d-'],
  kick:['X.....x.X.x.....'],snare:[BACK],hat:[FOUR],roll:'........X.x.X.XX'},
 'rock-half':{label:'Rock · half-time',meter:4,bass:34,chord:29,power:true,
  line:['R-----R-R-------','R-----R-R---W-A-'],fill:'R-----R-T---W-A-',
  comp:['D-------d-------','D-------d---d---'],
  kick:['X.....x...x.....'],snare:['........X.......'],hat:['x...x...x...x...'],roll:'........X..xX.XX'},
 'rock-roll':{label:'Rock’n’roll · boogiebas',meter:4,bass:32,chord:0,swing:.6,
  line:['R-R-T-T-F-F-S-S-','B-B-S-S-F-F-T-A-'],fill:'R-R-T-T-S-S-W-A-',
  comp:['..D-..D-..D-..D-'],
  kick:['X...x...X...x...'],snare:['....X.......X.x.'],hat:['X.x.X.x.X.x.X.x.'],ride:true,roll:'........X.X.X.XX'},
 'rock-shuffle':{label:'Rock/blues · shuffle',meter:4,bass:33,chord:27,swing:.667,blues:true,
  line:['R-..T-..F-..S-..','R-..R-T-F-..W-A-'],fill:'R-R-T-T-S-S-W-A-',
  comp:['D-d-D-d-D-d-D-d-'],
  kick:['X...x...X...x.x.'],snare:[BACK],hat:['X.x.X.x.X.x.X.x.'],roll:'........x.x.X.XX'},
 'country-train':{label:'Country/americana · train beat',meter:4,bass:32,chord:25,
  line:['R---L---R---R-A-','R---T---R---W-A-'],fill:'R---T---F---W-A-',
  comp:['..D-..Du..D-..Du'],
  kick:['X.......X.......'],snare:['ooXoooXoooXoooXo'],hat:['................'],roll:'oooXoooXooXoXXXX'},
 'soul':{label:'Soul · Motown',meter:4,bass:33,chord:27,
  line:['R---R-gRT-F-S-F-','R---R-gRO-S-F-A-'],fill:'R---T-F-S-F-W-A-',
  comp:['....D.......D...','....D.......D.u.'],
  kick:['X.....x.X.....x.'],snare:['X...X...X...X...'],hat:[FOUR],tambourine:'....x.......x...',roll:'........x.xxX.XX'},
 'funk':{label:'Funk',meter:4,bass:33,chord:27,blues:true,
  line:['R-.g..R.gO.gB-R.','R-.g..R.gB.g.OA.'],fill:'R-.gR.O.gB.gW-A-',
  comp:['xxDxxxuxxxDxxDxx'],
  kick:['X.....x...x..x..','X.....x...x.....'],snare:['....X..o.o..X..o'],hat:[SIX],roll:'....X..oX.xxX.XX'},
 // The first beat is left open, and everything falls on the third. A song that is
 // written at half that speed (up to 100) has the same bar in half the space.
 'reggae':{label:'Reggae · one drop',meter:4,bass:33,chord:27,stab:true,rim:true,
  line:['....R---R---T---','F---....R---R-A-'],fill:'....R---T---F-A-',
  comp:['....D.......D...'],
  kick:['........X.......'],snare:['........X.......'],hat:['X.x.X.x.X.x.X.x.'],roll:'........X...x.xX',
  slow:{line:['..R-R-T-..F-R-..','..R-R-T-F---R-A-'],fill:'..R-T-F-..R-W-A-',comp:['..D...D...D...D.'],kick:['....X.......X...'],snare:['....X.......X...'],hat:['x.X.x.X.x.X.x.Xo'],roll:'........x.xxX.xX'}},
 'reggae-steppers':{label:'Reggae · steppers (stortromme på alle slag)',meter:4,bass:33,chord:27,stab:true,rim:true,
  line:['R---R---T---F---','R---....R---T-A-'],fill:'R---T---F---W-A-',
  comp:['....D.......D...'],
  kick:['X...X...X...X...'],snare:['........X.......'],hat:['X.x.X.x.X.x.X.x.'],roll:'........X...x.xX',
  slow:{line:['R-R-..T-F-R-....','R-R-..T-R-..T-A-'],fill:'R-R-T-F-..R-W-A-',comp:['..D...D...D...D.'],kick:['X.X.X.X.X.X.X.X.'],snare:['....X.......X...'],hat:['x.X.x.X.x.X.x.Xo'],roll:'........x.xxX.xX'}},
 'latin-pop':{label:'Latin-pop',meter:4,bass:33,chord:24,
  line:['R-....F---R-O-..','R-....F---R-W-A-'],fill:'R-....T---F-W-A-',
  comp:['D--uD-uD-uD-D-u-'],
  kick:['X.....x.X.....x.'],snare:['...x..x....x..x.'],rim:true,hat:['xoxoxoxoxoxoxoxo'],shaker:true,roll:'........x..xx.xx'},
 'pop-waltz':{label:'Popvals 3/4',meter:3,bass:33,chord:0,
  line:['R-------....','R-------W-A-'],fill:'R---T---W-A-',
  comp:['D---d---d---','D---d---d-u-'],
  kick:['X...........','X.........x.'],snare:['........x...'],hat:['x.x.x.x.x.x.'],roll:'........x.xX'},
 'ballad-68':{label:'Ballade 6/8 og 12/8',meter:6,bass:33,chord:0,
  line:['R---------R-','R-----T-W-A-'],fill:'R-----F-W-A-',
  comp:['1-2-3-4-3-2-'],
  kick:['X...........','X.........x.'],snare:['......X.....'],hat:['x.x.x.x.x.x.'],roll:'......X.xxXX'}
};
// The same feel around a camp fire: cajon, egg shaker, steel-string guitar and
// double bass. What is not told is taken from the style it comes from.
function acoustic(from,label,more){return Object.assign({},styles[from],{label:label,kit:'cajon',bass:32,chord:25,power:false},more||{});}
Object.assign(styles,{
 'ak-pop':acoustic('pop-8','Akustisk pop · cajon og rytmeæg',{
  line:['R-----R-R-------','R-----R-R---W-A-'],fill:'R-----R-T---W-A-',
  comp:['D---D-u-.uD-D-u-'],kick:['X.....x.X.......','X.....x.X.x.....'],snare:['....X..o....X.o.'],hat:['x.X.x.X.x.X.x.X.']}),
 'ak-16':acoustic('pop-16','Akustisk pop · sekstendedele',{
  line:['R-----R-..R-R-..','R-----R-..R-W-A-'],fill:'R-----R-T---W-A-',
  comp:['D-duD-dud-duD-du'],kick:['X..x....x.x.....'],snare:['....X..o.o..X..o'],hat:['xoXoxoXoxoXoxoXo']}),
 'ak-ballad':acoustic('pop-ballad','Akustisk ballade · cajon og rytmeæg',{
  comp:['1-3-4-3-5-3-4-3-'],rim:false,kick:['X.......x.......','X.....o.x.......'],snare:['....x.......x..o'],hat:['o.x.o.x.o.x.o.x.']}),
 'ak-rock':acoustic('rock-8','Akustisk rock · cajon og rytmeæg',{
  line:['R-R-R-R-R-R-R-R-','R-R-R-R-R-R-W-A-'],comp:['D-D-DuD-D-D-DuDu'],kick:['X.....x.X.x.....'],snare:['....X..o.o..X.o.'],hat:['X.x.X.x.X.x.X.x.']}),
 'ak-half':acoustic('rock-half','Akustisk half-time · cajon og rytmeæg',{comp:['D---..duD---..du'],kick:['X.....x...x.....'],snare:['....o..oX....o..'],hat:['x.o.x.o.x.o.x.o.']}),
 'ak-shuffle':acoustic('rock-shuffle','Akustisk shuffle · cajon og rytmeæg',{comp:['D---D-u-D---D-u-'],snare:['....X.o.....X.o.'],hat:['x.o.x.o.x.o.x.o.']}),
 'ak-folk':acoustic('country-train','Akustisk folk · tamburin og rytmeæg',{
  line:['R-------T---R-..','R-------F---W-A-'],fill:'R---T---F---W-A-',
  comp:['D---D-u-..u-D-u-'],kick:['X.......X.......'],snare:['....o.......o...'],hat:['x.o.x.o.x.o.x.o.'],tambourine:'....X.......X...',roll:'............x.x.'}),
 'ak-soul':acoustic('soul','Akustisk soul · cajon og rytmeæg',{snare:['....X..o....X..o'],comp:['..d-D-xu..d-D-xu'],hat:['x.x.x.x.x.x.x.x.']}),
 'ak-reggae':acoustic('reggae','Akustisk reggae · cajon og rytmeæg',{rim:false,comp:['....D-..x...D-..'],snare:['....o...X...o...'],hat:['X.x.X.x.X.x.X.x.'],
  slow:Object.assign({},styles.reggae.slow,{comp:['x.D.x.D.x.D.x.D.','x.D.x.D.x.D.x.Du'],snare:['..o.X.o...o.X.oo'],hat:['x.X.x.X.x.X.x.X.']})}),
 'ak-latin':acoustic('latin-pop','Akustisk latin · cajon og rytmeæg',{rim:false,snare:['...o..X....o..Xo']}),
 'ak-waltz':acoustic('pop-waltz','Akustisk vals 3/4 · cajon og rytmeæg',{comp:['D---D-u-D-u-'],kick:['X...........'],snare:['....x...x.o.'],hat:['x.o.x.o.x.o.']}),
 'ak-68':acoustic('ballad-68','Akustisk 6/8 og 12/8 · cajon og rytmeæg',{comp:['D---d-D---du','D---d-D-d-du'],snare:['......X...o.'],hat:['x.o.o.x.o.o.']})
});
// ---- With a banjo ----
// Strings 4 to 1 are the chord from below; z is the short string. At a high
// tempo a quaver is as short as a semiquaver is otherwise, so there are two.
Object.assign(styles,{
 'ak-sync':acoustic('pop-sync','Akustisk pop · synkoperet',{
  line:['R-----R-..R-R-A-','R-----R-..R-W-A-'],fill:'R-----R-T---W-A-',
  comp:['D--uD-uD-uD-D-u-','D--uD-uD-uDuD-u-'],kick:['X.....x...x.....','X.....x...x...o.'],snare:['....X..o....X..o'],hat:['x.X.x.X.x.X.x.X.']}),
 'ak-oldtime':{label:'Appalachian · clawhammer-banjo og kontrabas',meter:4,kit:'cajon',bass:32,chord:105,banjo:true,
  line:['R-......R-......','R-......T-..W-A-'],fill:'R-..T-..F-..W-A-',
  comp:['1-..D-z-3-..D-z-','2-z-D-z-4-..D-z-'],
  layers:[{program:110,rows:['D---d-d-D---d-d-'],lo:55,hi:72,n:2,level:.34,when:'late'},{program:25,rows:['....D-......D-..'],lo:50,hi:69,n:4,level:.4,short:.8}],
  kick:['o.......o.......'],snare:['....o.......o...'],hat:['................'],
  slowAt:0},
 'ak-bluegrass':{label:'Bluegrass · trefingerbanjo og kontrabas',meter:4,kit:'cajon',bass:32,chord:105,banjo:true,slowAt:150,
  line:['R---....L---....','R---....T---W-A-'],fill:'R---T---F---W-A-',
  comp:['2-3-z-4-1-3-z-4-','2-3-4-z-4-3-2-4-'],
  layers:[{program:25,rows:['....x.......x...'],lo:60,hi:76,n:3,level:.62,short:.5}],
  slow:{line:['R-..L-..R-..L-..','R-..T-..R-..W-A-'],fill:'R-..T-..F-..W-A-',comp:['23z413z423z413z4','234z432423z413z4'],
   layers:[{program:25,rows:['..x...x...x...x.'],lo:60,hi:76,n:3,level:.62,short:.5}]}},
 'ak-appwaltz':{label:'Appalachian vals 3/4 · banjo og kontrabas',meter:3,kit:'cajon',bass:32,chord:105,banjo:true,
  line:['R-......R-..','R-..T-..W-A-'],fill:'R-..T-..W-A-',
  comp:['1---D-z-D-z-','2-z-D-z-3-z-'],
  layers:[{program:110,type:'pad',lo:55,hi:74,n:2,level:.36,when:'late'}]}
});

// ---- Classical and film ----
// No drum kit: strings carry the harmony, and the bass is a part of its own.
function classic(label,more){return Object.assign({label:label,kit:'classic',meter:4,ends:true},more);}
var PAD={type:'pad',program:48,lo:55,hi:79,n:4,level:.5,arch:true};
function pad(more){return Object.assign({},PAD,more||{});}
Object.assign(styles,{
 'baroque-continuo':classic('Barok · continuo (cembalo og cello)',{bass:42,chord:6,walk:'baroque',spread:.0045,
  line:['N---N---N---N---'],comp:['D-------d-------','D---....d---d---']}),
 'baroque-allegro':classic('Barok · allegro (strygere og cembalo)',{bass:42,chord:6,walk:'baroque',spread:.0025,double:43,
  line:['N-N-N-N-N-N-N-N-'],comp:['D---....D---....'],layers:[{program:48,rows:['X-x-..x-x-..x-x-','X-x-..x-x-x-x-..'],lo:60,hi:81,n:3,level:.5,short:.62}]}),
 'baroque-largo':classic('Barok · langsom sats (liggende strygere)',{bass:42,chord:19,walk:'baroque',double:43,
  line:['N-N-N-N-N-N-N-N-'],comp:['d---------------'],layers:[pad({suspend:true,level:.56})]}),
 'baroque-minuet':classic('Barok · menuet og sarabande 3/4',{meter:3,bass:42,chord:6,walk:'baroque',spread:.004,
  line:['N---N---N---','N---N-------'],comp:['D---D-------','D-------d---'],layers:[pad({suspend:true,level:.34})]}),
 'baroque-siciliana':classic('Barok · siciliana og gigue 6/8',{meter:6,bass:42,chord:6,walk:'baroque',spread:.004,
  line:['N-----N-----','N---N-N---N-'],comp:['D-----d-----'],layers:[pad({suspend:true,level:.4})]}),
 'classical-alberti':classic('Wienerklassik · albertibas (klaver og strygere)',{bass:42,chord:0,center:57,
  line:['R-------R-------','R-------T---W---'],fill:'R---T---F---W---',comp:['1-3-2-3-1-3-2-3-'],layers:[pad({n:3,level:.34,lo:60})]}),
 'classical-quartet':classic('Wienerklassik · strygekvartet',{bass:42,chord:48,center:62,short:.6,
  line:['R-..R-..R-..R-..','R-..R-..T-..W-..'],fill:'R-..T-..F-..W-A-',comp:['..d-d-d-..d-d-d-','..d-d-d-d-d-d-d-'],layers:[pad({program:40,n:1,lo:67,hi:84,level:.36,when:'late'})]}),
 'classical-waltz':classic('Wienervals · strygere 3/4',{meter:3,bass:43,chord:48,center:63,short:.55,
  line:['R---........','T---........'],fill:'R---T---W---',comp:['....d---d---'],layers:[pad({program:60,n:2,lo:50,hi:67,level:.26,when:'late'})]}),
 'romantic':classic('Romantik · brede brudte akkorder',{bass:42,chord:0,wide:true,ring:6,
  line:['R---------------','R-----------W---'],fill:'R-------T---W---',comp:['1-2-3-4-5-4-3-2-','1-2-3-4-5-6-5-3-'],layers:[pad({n:3,level:.36})]}),
 'romantic-68':classic('Romantik · barcarole 6/8 og 12/8',{meter:6,bass:42,chord:0,wide:true,ring:6,
  line:['R-----------','R---------W-'],comp:['1-3-4-5-4-3-'],layers:[pad({n:3,level:.36})]}),
 'minimal':classic('Moderne klassisk · minimal (klaver-ostinat)',{bass:42,chord:0,center:63,ring:3,
  line:['R---------------'],comp:['1-3-2-1-3-2-1-3-','1-3-2-1-3-2-3-2-'],layers:[pad({n:3,level:.34,when:'late'}),{program:48,rows:['1.1.1.1.1.1.1.1.'],lo:64,hi:79,n:2,level:.3,short:.7,when:'later'}]}),
 'neoclassical':classic('Moderne klassisk · rolig (klaver og cello)',{bass:42,chord:0,wide:true,ring:12,
  line:['R---------------','R-----------W---'],comp:['1---3---4---3---','1---3---5---4---'],layers:[pad({n:2,level:.3,lo:67,hi:84,when:'late'})]}),
 'minimal-34':classic('Moderne klassisk · minimal 3/4',{meter:3,bass:42,chord:0,wide:true,ring:6,
  line:['R-----------'],comp:['1-3-4-5-4-3-'],layers:[pad({n:3,level:.34,when:'late'})]}),
 'film-theme':classic('Filmmusik · varmt tema (strygere og harpe)',{bass:43,chord:46,wide:true,ring:8,double:42,
  line:['R---------------','R-------T---W---'],comp:['1-2-3-4-5-6-5-4-'],layers:[pad({n:4,level:.66}),pad({program:60,n:2,lo:48,hi:65,level:.3,when:'late'})]}),
 'film-tension':classic('Filmmusik · spænding (korte strygere)',{bass:48,chord:48,center:62,short:.42,bassShort:.45,
  line:['R.R.R.R.R.R.R.R.','R.R.R.R.R.R.R.A.'],comp:['1.2.3.1.2.3.1.3.'],layers:[pad({program:44,n:2,lo:72,hi:88,level:.26,when:'late'}),{program:47,rows:['r...............','r.......r...r.r.'],level:.62}],
  toms:true,kick:['X.....x...x.....'],snare:['................','............x.x.'],hat:['................'],roll:'........x.x.xxXX'}),
 'film-epic':classic('Filmmusik · episk (fuldt orkester)',{bass:43,chord:48,center:64,short:.5,double:42,
  line:['R-------R-------','R-------R---W-A-'],comp:['1.1.3.1.2.1.3.2.'],layers:[pad({program:61,n:3,lo:50,hi:69,level:.52,when:'late'}),pad({program:52,n:3,lo:60,hi:77,level:.34,when:'later'}),{program:47,rows:['r.......r.......','r.......r...r.r.'],level:.7}],
  toms:true,swell:true,kick:['X.....x.X.....x.'],snare:['....x.......x...'],hat:['................'],roll:'........X.X.XXXX'}),
 'film-pizz':classic('Filmmusik · let og skælmsk (pizzicato og celeste)',{bass:45,chord:45,center:62,
  line:['R...T...F...T...','R...S...F...A...'],comp:['..d...d...d...d.','..d...d...d.d.d.'],layers:[{program:8,rows:['................','....3.2.1.......'],lo:76,hi:93,n:3,level:.5,ring:4}]}),
 'film-34':classic('Filmmusik · eventyrvals 3/4',{meter:3,bass:43,chord:46,wide:true,ring:8,
  line:['R-----------','R-------W---'],comp:['1-2-3-4-5-4-'],layers:[pad({n:4,level:.6}),{program:8,rows:['............','....3-2-1-..'],lo:76,hi:93,n:3,level:.34,ring:4,when:'late'}]}),
 'film-68':classic('Filmmusik · bølgende 6/8 og 12/8',{meter:6,bass:43,chord:46,wide:true,ring:8,
  line:['R-----------','R---------W-'],comp:['1-3-4-6-5-4-'],layers:[pad({n:4,level:.6})]})
});

// ---- Big band ----
// The saxes ask, long on one and short after two, and the brass answers after
// three and four. Under it four even beats from bass and guitar. The rhythms are
// the common ones of swing arranging.
var SAX={program:65,lo:55,hi:74,n:4,color:'six',level:.46},TRUMPET={program:56,lo:64,hi:82,n:4,color:'six',level:.5},BONE={program:57,lo:48,hi:67,n:4,color:'six',level:.46};
function section(who,rows,more){return Object.assign({},who,{rows:rows},more||{});}
Object.assign(styles,{
 'bigband-basie':{label:'Big band · Basie-swing',meter:4,kit:'bigband',bass:32,chord:26,swing:.64,walk:'swing',shell:true,short:.72,
  line:['N---N---N---N---'],comp:['d---D---d---D---'],ride:true,pedal:'....x.......x...',
  layers:[section(SAX,['X-----x.........','................','X-----x.........','..x.....x...x...']),section(BONE,['................','..........x...x.','................','..........x...x.'],{when:'late'}),section(TRUMPET,['................','..........x...x.'],{when:'late'}),{program:0,rows:['................','................','................','............1-3-'],lo:76,hi:93,n:3,color:'six',level:.4}],
  kick:['o...o...o...o...'],snare:['................','..............o.'],hat:['x...x.x.x...x.x.'],roll:'..........x.x.X.'},
 'bigband-shout':{label:'Big band · shout-kor',meter:4,kit:'bigband',bass:32,chord:26,swing:.64,walk:'swing',shell:true,short:.72,
  line:['N---N---N---N---'],comp:['D---D---D---D---'],ride:true,pedal:'....x.......x...',
  layers:[section(TRUMPET,['..X.....X...X...','X-----X.........','..X.....X...X...','..........X...X-'],{level:.62}),section(BONE,['..X.....X...X...','X-----X.........','..X.....X...X...','..........X...X-'],{level:.56}),section(SAX,['..X.....X...X...','........x-x-x-x-','..X.....X...X...','X-----x.........'],{level:.5})],
  kick:['o...o...o...o...'],snare:['..x.....x...x...','......x.........','..x.....x...x...','..........x...x.'],hat:['X...X.x.X...X.x.'],swell:true,roll:'....x.x.X.x.X.X.'},
 'bigband-ballad':{label:'Big band · ballade',meter:4,kit:'bigband',bass:32,chord:0,swing:.6,shell:true,
  line:['R-------F-------','R-------T---W-A-'],fill:'R---T---F---W-A-',comp:['d-------....d---'],
  layers:[Object.assign({},SAX,{type:'pad',level:.4,arch:true}),section(TRUMPET,['................','..........1---3-'],{program:59,n:3,level:.4,when:'late'}),Object.assign({},BONE,{type:'pad',n:3,level:.28,when:'late'})],
  ride:true,pedal:'....x.......x...',kick:['o...............'],snare:['................'],hat:['o...o.o.o...o.o.']}
});
// Small slips in the notation above are easier to find here than by ear.
Object.keys(styles).forEach(function(key){
 var s=styles[key],size=s.meter===4?16:12;
 ['line','comp','kick','snare','hat'].forEach(function(k){s[k]=(s[k]||['.'.repeat(size)]).map(function(row){if(row.length!==size)throw Error(key+' '+k+': '+row.length);return row;});});
 (s.layers||[]).concat(s.slow&&s.slow.layers||[]).forEach(function(l){(l.rows||[]).forEach(function(row){if(row.length!==size)throw Error(key+' layer: '+row.length);});});
 ['fill','roll','tambourine','pedal'].forEach(function(k){if(s[k]&&s[k].length!==size)throw Error(key+' '+k+': '+s[k].length);});
 if(s.slow)Object.keys(s.slow).filter(function(k){return k!=='layers';}).forEach(function(k){[].concat(s.slow[k]).forEach(function(row){if(row.length!==size)throw Error(key+' slow '+k+': '+row.length);});});
});
// Crotchets a minute, as Q: tells.
function tempo(source){var m=/^Q:\s*(?:"[^"]*"\s*)?(?:(\d+)\/(\d+)\s*=\s*)?(\d+)/m.exec(String(source||''));return m?Number(m[3])*(m[1]?Number(m[1])/Number(m[2])*4:1):120;}
exports.styles=styles;
exports.is=function(name){return Object.prototype.hasOwnProperty.call(styles,name);};
// What the mixer keeps for a style.
exports.presets=function(){var out={};Object.keys(styles).forEach(function(k){var s=styles[k];out[k]={label:s.label,bass:'groove',chords:'groove',drums:'groove',bassInstrument:s.bass,chordInstrument:s.chord};});return out;};
// Bars of four may be mixed with a shorter bar: a song often has half a bar more.
function fits(style,meters){
 if(style.meter===4)return meters.every(function(m){return m.den===4&&m.num>=2&&m.num<=6||m.den===2&&m.num===2;})&&meters.some(function(m){return m.num===4||m.num===2;});
 if(style.meter===3)return meters.every(function(m){return m.den===4&&m.num===3;});
 return meters.every(function(m){return m.den===8&&(m.num===6||m.num===12);});
}
exports.compatible=function(profile){return profile&&profile.parsed.length&&profile.parsed.every(Boolean)?Object.keys(styles).filter(function(k){return fits(styles[k],profile.parsed);}):[];};
// The style that the words of the tune ask for, or null.
exports.infer=function(words,profile){
 words=String(words||'').toLowerCase();var soft=/akust|acoustic|unplugged|cajon|cajón|singer/.test(words),name=null,allowed=exports.compatible(profile);
 [[/basie|big.?band.*(?:swing|jump)|swing.*big.?band/,'bigband-basie'],[/big.?band/,'bigband-basie'],[/bluegrass/,'ak-bluegrass'],[/appalach|old.?time|clawhammer|banjo/,'ak-oldtime'],[/barok|baroque|continuo/,'baroque-continuo'],[/minimal|neo.?klassi|neo.?classi|moderne? (?:klassisk|classical)/,'minimal'],[/wiener.?klassi|classical|klassisk/,'classical-alberti'],[/romanti/,'romantic'],[/film|cinema|soundtrack|orkester|orchestral/,'film-theme'],[/stepper/,'reggae-steppers'],[/reggae|one.?drop|rocksteady/,'reggae'],[/shuffle/,'rock-shuffle'],[/half[ -]?time/,'rock-half'],[/rock.?n.?.?roll|boogie/,'rock-roll'],[/funk/,'funk'],[/motown|soul/,'soul'],[/disco/,'pop-disco'],[/country|americana/,'country-train'],[/latin/,'latin-pop'],[/pop.?ballad/,'pop-ballad'],[/\brock/,'rock-8'],[/folk.?(?:rock|pop)|singer/,'ak-folk'],[/\bpop\b/,'pop-8']].some(function(x){if(x[0].test(words)){name=x[1];return true;}return false;});
 if(soft&&!/^(?:ak-|baroque|classical|romantic|minimal|film|bigband)/.test(name||''))name={reggae:'ak-reggae','reggae-steppers':'ak-reggae','rock-shuffle':'ak-shuffle','rock-half':'ak-half',soul:'ak-soul','latin-pop':'ak-latin','pop-ballad':'ak-ballad','rock-8':'ak-rock','country-train':'ak-folk','ak-folk':'ak-folk'}[name]||'ak-pop';
 if(name&&allowed.indexOf(name)<0){
  var twin={'baroque-continuo':['baroque-minuet','baroque-siciliana'],'classical-alberti':['classical-waltz','romantic-68'],romantic:['minimal-34','romantic-68'],minimal:['minimal-34','romantic-68'],'film-theme':['film-34','film-68'],'ak-oldtime':['ak-appwaltz'],'ak-bluegrass':['ak-appwaltz']}[name];if(twin)return twin.find(function(x){return allowed.indexOf(x)>=0;})||null;name=soft?'ak-':'';name=allowed.indexOf(name+(soft?'waltz':'pop-waltz'))>=0?name+(soft?'waltz':'pop-waltz'):allowed.indexOf(soft?'ak-68':'ballad-68')>=0?soft?'ak-68':'ballad-68':null;}
 return name;
};

// ---- Harmony ----
var PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
function pc(letter,acc){return (PC[letter.toUpperCase()]+(acc==='#'||acc==='♯'?1:acc==='b'||acc==='♭'?-1:0)+12)%12;}
var chord=exports.chord=function(name){
 name=String(name||'').trim();if(/^(?:N\.?\s*C\.?|no\s*chord|tacet|break)$/i.test(name))return {silent:true};
 var m=/^\(?([A-Ha-h])([#b♯♭]?)([^\/]*)(?:\/([A-Ha-h])([#b♯♭]?))?/.exec(name);if(!m)return null;
 var root=pc(m[1],m[2]),t=m[3].replace(/\)$/,''),minor=/^(?:m(?!aj)|min|-)/.test(t),dim=/dim|°|ø|m7b5/.test(t),aug=/aug|^\+/.test(t),sus4=/sus(?!2)/.test(t),sus2=/sus2/.test(t);
 var third=sus4?5:sus2?2:minor||dim?3:4,fifth=dim?6:aug?8:7,seventh=/maj7|maj9|ma7|M7|Δ|△/.test(t)?11:/dim7|°7/.test(t)?9:/7|9|11|13/.test(t)&&!/add/.test(t)?10:null;
 return {root:root,bass:m[4]?pc(m[4],m[5]):root,minor:minor||dim,sus:sus4||sus2,third:third,fifth:fifth,seventh:seventh,sixth:/6/.test(t)?9:null,pcs:[0,third,fifth].concat(seventh===null?/6/.test(t)?[9]:[]:[seventh]).map(function(x){return (root+x)%12;})};
};
var MAJOR=[0,2,4,5,7,9,11],SHARPS={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7},MODES={m:-3,min:-3,aeo:-3,dor:-2,mix:-1,phr:-4,lyd:1,loc:-5,maj:0,ion:0};
// The seven notes of the key.
var scale=exports.scale=function(source){
 var m=/^K:\s*([A-G])([#b]?)\s*([A-Za-z]*)/m.exec(String(source||''));if(!m)return MAJOR.slice();
 var mode=m[3].toLowerCase(),shift=mode==='m'?-3:MODES[mode.slice(0,3)]||0,sharps=(SHARPS[m[1]+m[2]]||0)+shift,tonic=((sharps*7)%12+12)%12;
 return MAJOR.map(function(x){return (x+tonic)%12;});
};
function near(p,target,low,high){var best=null;for(var n=low;n<=high;n++)if(n%12===p){var cost=Math.abs(n-target);if(best===null||cost<best.cost)best={n:n,cost:cost};}return best?best.n:low+(p-low%12+12)%12;}
// A step towards the next root, from the side the bass comes from. Within the
// key when there is a note for it, otherwise by a semitone.
var approach=exports.approach=function(from,to,keyNotes,far){
 var side=from===to?-1:from<to?-1:1,near1=to+side,near2=to+2*side,inKey=function(n){return keyNotes.indexOf((n%12+12)%12)>=0;};
 var one=inKey(near1)?near1:inKey(near2)?near2:near1;if(!far)return one;
 var next=one+side;if(!inKey(next))next+=side;if(!inKey(next))next-=side;return next;
};
function randomFor(text){var h=2166136261;for(var i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return function(){h+=0x6D2B79F5;var n=Math.imul(h^(h>>>15),1|h);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};}
// The columns of a pattern that a bar uses: 2/4 takes the first and last beat,
// so that the backbeat and the lead into the next bar are still there.
exports.columns=columns;
function columns(style,meter){
 var out=[],b,q;
 if(style.meter===6){for(b=0;b<meter.num*2;b++)out.push(b%12);return out;}
 var beats=meter.den===2?4:meter.num,all=style.meter;
 for(b=0;b<beats;b++){var from=b===beats-1?all-1:Math.min(b,all-1)%(all===4&&b>2?2:all);if(beats>all&&b>=all-1&&b<beats-1)from=b%2?1:2;for(q=0;q<4;q++)out.push(from*4+q);}
 return out;
}

// ---- The band ----
// timeline: {bars:[{index,start,end,duration,meter}],chords:[{name,start}]} in
// whole notes, repeats unfolded. form: {sections:[{start,end,id}]}.
exports.generate=function(name,timeline,form,c,source){
 var s=styles[name],out={bass:[],chords:[],drums:[],layers:[]};if(!s||!c.enabled)return out;
 if(s.slow&&tempo(source)<=(s.slowAt===undefined?100:s.slowAt))s=Object.assign({},s,s.slow);
 var harmony=timeline.chords||[],bars=timeline.bars||[],keyNotes=scale(source),random=randomFor(String(source)+'|'+name+'|'+(c.seed||1)),variation=Math.max(0,Math.min(100,c.variation===undefined?35:Number(c.variation)||0));
 var cajon=c.drums==='groove-cajon'||c.drums!=='groove-kit'&&s.kit==='cajon',spot=0;
 function symbolAt(when){while(spot+1<harmony.length&&harmony[spot+1].start<=when+EPS)spot++;while(spot>0&&harmony[spot].start>when+EPS)spot--;return harmony[spot]&&harmony[spot].start<=when+EPS?harmony[spot]:null;}
 function chordAt(when){var h=symbolAt(when);return h?chord(h.name):null;}
 var last=38,aim=null,voicing=null,layers=(s.layers||[]).map(function(l){return {spec:l,notes:[],before:null};}),drone=s.banjo?fifthString(keyNotes[0]):0;
 bars.forEach(function(bar,index){
  var m=bar.meter,unit=1/16,cols=columns(s,m),nominal=m.num/m.den,pickup=index===0&&bar.duration<nominal-EPS?nominal-bar.duration:0;
  var section=form&&form.sections&&form.sections.find(function(x){return bar.index>=x.start&&bar.index<x.end;}),place=bar.index-(section?section.start:0),left=(section?section.end:bars.length)-bar.index;
  var close=!pickup&&index<bars.length-1&&(left===1||place%8===7),phrase=!pickup&&index<bars.length-1&&(close||place%4===3),turn=place%2,part=section&&form.sections.indexOf(section)||0,final=s.ends&&index===bars.length-1&&!pickup;
  function swing(t){if(!s.swing)return t;var beat=Math.floor(t/4)*4,p=(t-beat)/4;return beat+4*(p<.5?p*2*s.swing:s.swing+(p-.5)*2*(1-s.swing));}
  function time(t){var x=swing(t)*unit-pickup;return x<-EPS||x>=bar.duration-EPS?null:bar.start+Math.max(0,x);}
  function row(list){return list[(list.length>2?place:turn)%list.length];}
  var whole='-'.repeat(15);
  function put(target,t,pitch,volume,ticks,more){
   var start=time(t);if(start===null||!Number.isFinite(pitch))return;var end=Math.min(bar.end,time(t+ticks)===null?bar.end:time(t+ticks));
   var note=Object.assign({cmd:'note',start:start,pitch:Math.round(pitch),duration:Math.max(.012,end-start),gap:0,volume:Math.max(1,Math.min(127,Math.round(volume)))},more||{});
   if(note.shift){note.start=Math.min(end-.01,note.start+note.shift);note.duration=Math.max(.01,end-note.start);}delete note.shift;target.push(note);return note;
  }
  // A new chord inside the bar is played, also where the pattern rests.
  var news={};harmony.forEach(function(h){if(h.start>bar.start+EPS&&h.start<bar.end-EPS)news[Math.round((h.start-bar.start+pickup)/unit)]=true;});

  // ---- bass
  if(c.bass==='groove'&&c.bassVolume>0){
   var pattern=final?'R'+whole:(phrase&&variation>0&&s.fill?s.fill:row(s.line)),line=cols.map(function(x){return pattern[x];}),fresh=true,now=null,t,held;
   var following=chordAt(bar.end+EPS*4)||null,path=s.walk&&!final?walkBar():null;
   for(t=0;t<line.length;t++){
    var when=time(t);if(when===null)continue;var h=chordAt(when),mark=line[t];
    if(!h||h.silent){now=null;fresh=true;continue;}
    var changed=!now||now.root!==h.root||now.bass!==h.bass;if(changed){now=h;fresh=true;}
    if(news[t]&&!/[A-Za-z]/.test(mark))mark=path?'N':'R';
    if(!/[A-Za-z]/.test(mark))continue;
    for(held=1;t+held<line.length&&line[t+held]==='-'&&!news[t+held];)held++;
    var root=near(h.bass,last*.6+36*.4,28,43),pitch=root,soft=.9,slash=h.bass!==h.root;
    if(mark==='g'){put(out.bass,t,last,c.bassVolume*.34,.6);continue;}
    if(mark==='N'&&path){pitch=path[t];soft=t%8===0?1:t%4===0?.92:.84;}
    else if(fresh||mark==='R'||mark==='N'){soft=fresh||t%8===0?1:.88;}
    else if(mark==='A'||mark==='W'){
     // Where does the bass go? To the next chord, wherever that comes.
     var goal=following;for(var z=t+1;z<=t+4&&z<line.length;z++)if(news[z]){var x=chordAt(time(z)+EPS);if(x&&!x.silent)goal=x;break;}
     if(goal&&!goal.silent&&(goal.bass!==h.bass)){pitch=approach(last,near(goal.bass,last*.6+36*.4,28,43),keyNotes,mark==='W');soft=.84;}
     // The same chord goes on: stay, and let the octave answer now and then.
     else pitch=mark==='A'&&phrase?root+12:root;
    }else if(slash)pitch=mark==='O'?root+12:root;
    else pitch=root+({O:12,T:h.third,F:h.fifth,L:root+h.fifth-12>=28?h.fifth-12:h.fifth,S:h.minor?10:9,B:h.seventh!==null?h.seventh:s.blues||h.minor?10:9}[mark]||0);
    while(pitch>52)pitch-=12;while(pitch<28)pitch+=12;
    put(out.bass,t,pitch,c.bassVolume*soft*(.97+random()*.05),held*(!final&&s.bassShort||(line[t+1]==='.'?.8:.96)));last=pitch;fresh=false;
   }
  }
  // The line of a bar: from each chord to the next, by way of the scale.
  function walkBar(){
   var ticks=[],at={},t;for(t=0;t<line.length;t++)if((/[A-Za-z]/.test(line[t])||news[t])&&time(t)!==null)ticks.push(t);
   for(var a=0;a<ticks.length;){
    var h=chordAt(time(ticks[a])),b=a+1;while(b<ticks.length&&!news[ticks[b]])b++;
    if(!h||h.silent){a=b;continue;}
    var next=b<ticks.length?chordAt(time(ticks[b])):following,deep=s.walk==='swing'?31:36,top=s.walk==='swing'?48:52,
     // Land where the line before was going.
     from=aim!==null&&aim%12===h.bass?aim:near(h.bass,last*.65+41*.35,deep,top-2),goal=next&&!next.silent?near(next.bass,from*.7+41*.3,deep,top):from;aim=goal;
    walk(from,goal,ticks.slice(a,b),h,keyNotes,s.walk==='swing',(bar.index+a)%2).forEach(function(p,i){at[ticks[a+i]]=p;});
    a=b;
   }
   return at;
  }
  // ---- chords
  if(c.chords==='groove'&&c.chordVolume>0){
   var comp=cols.map(function(x,i){return final?i?'-':/[1-9]/.test(s.comp[0])&&!s.wide?'d':'D':row(s.comp)[x];}),rung=null,q,hold;
   for(q=0;q<comp.length;q++){
    var moment=time(q);if(moment===null)continue;var ch=chordAt(moment),stroke=comp[q];if(!ch||ch.silent){rung=null;continue;}
    var fresh2=!rung||rung.pcs.join()!==ch.pcs.join();
    if((news[q]||q===0)&&fresh2&&!/[A-Za-z1-9]/.test(stroke)&&!s.stab&&!s.kit)stroke='d';
    if(!/[A-Za-z1-9]/.test(stroke))continue;rung=ch;
    for(hold=1;q+hold<comp.length&&comp[q+hold]==='-'&&!news[q+hold];)hold++;
    var voices=s.power?power(ch):s.wide?wide(ch):s.banjo?voicing=closeVoices(ch.pcs,4,48,66,voicing):s.shell?voicing=closeVoices(shell(ch),s.kit==='bigband'&&guitar(c.chordInstrument)?3:4,50,67,voicing):voicing=voice(ch,voicing,guitar(c.chordInstrument),s.center);
    if(stroke==='z'){put(out.chords,q,drone,c.chordVolume*.56,2);continue;}
    var rolled=s.spread||(s.ends&&final&&s.wide?.006:0);
    if(/[1-9]/.test(stroke)){var one=voices[(Number(stroke)-1)%voices.length];put(out.chords,q,one,c.chordVolume*(stroke==='1'?.92:.72),s.short?hold*s.short:Math.min(12,hold+(s.ring||4)));continue;}
    var level={D:.86,d:.62,U:.74,u:.5,x:.24}[stroke],up=/[Uu]/.test(stroke),list=up||stroke==='x'?voices.slice(-3):voices,length=stroke==='x'?.5:s.stab?1.4:hold*(final?1:s.short||.97),spread=rolled||(guitar(c.chordInstrument)?.0022:0);
    (up?list.slice().reverse():list).forEach(function(p,i){put(out.chords,q,p,c.chordVolume*level*(.95+random()*.08),length,{shift:i*spread});});
   }
  }
  // ---- more instruments
  if(c.chords==='groove'&&c.chordVolume>0&&!pickup)layers.forEach(function(layer){
   var l=layer.spec;if(!final&&(l.when==='late'&&!(part>0||bar.index>=8)||l.when==='later'&&!(part>1||bar.index>=16)))return;
   var volume=c.chordVolume*l.level*(l.arch?[.86,.98,1.06,.94][place%4]:1),t,held,h,prior=null;
   function voicesOf(ch){return layer.before=closeVoices(l.color?colour(ch):ch.pcs,l.n||3,l.lo,l.hi,layer.before);}
   if(l.type==='pad'||final&&l.lo){
    // One long note for each harmony, bound to the next.
    for(t=0;t<cols.length;t+=held){
     h=time(t)===null?null:chordAt(time(t));for(held=1;t+held<cols.length&&!news[t+held];)held++;
     if(!h||h.silent){layer.before=null;continue;}
     prior=layer.before;var now2=voicesOf(h);now2.forEach(function(p,i){
      // A suspension: the note is kept from the chord before, and resolves.
      var tied=l.suspend&&prior&&held>=8&&p%12===(h.root+h.third)%12&&prior.indexOf(p+1)>=0&&(p+1)%12===(h.root+5)%12;
      if(tied){put(layer.notes,t,p+1,volume,held/2);put(layer.notes,t+held/2,p,volume*.92,held/2);}
      else put(layer.notes,t,p,volume*(i===now2.length-1?1:.9),held);
     });
    }
    return;
   }
   var marks=cols.map(function(x){return row(l.rows)[x];});
   for(t=0;t<marks.length;t++){
    if(!/[A-Za-z1-9]/.test(marks[t])||time(t)===null)continue;h=chordAt(time(t));if(!h||h.silent)continue;
    for(held=1;t+held<marks.length&&marks[t+held]==='-'&&!news[t+held];)held++;
    // A short stroke just before the bar line belongs to the chord that comes.
    if(l.color&&t>=14&&time(t)!==null){var ahead=chordAt(bar.end+EPS*4);if(ahead&&!ahead.silent)h=ahead;}
    if(marks[t]==='r'){put(layer.notes,t,near(h.root,45,41,52),volume*(t?.8:1),3);continue;}
    var v2=voicesOf(h),force2=/[XD]/.test(marks[t])?1:.8;
    if(/[1-9]/.test(marks[t])){put(layer.notes,t,v2[(Number(marks[t])-1)%v2.length],volume*force2,l.ring||held*(l.short||.95));continue;}
    v2.forEach(function(p){put(layer.notes,t,p,volume*force2*(.96+random()*.06),held===1?1.1:held*(l.short||.92));});
   }
  });
  // ---- drums
  if(/^groove/.test(c.drums)&&c.drumVolume>0&&!final){
   var roll=close&&variation>0&&s.roll,from=roll?roll.search(/[^.]/):99;
   var hit=function(col,t,pitch,strength,sound,ticks){var note=put(out.drums,t,pitch,c.drumVolume*strength*(.94+random()*.1),ticks||1,{instrument:128});if(note&&sound)note.huwabcSound=sound;};
   var force={X:1,x:.78,o:.4};
   cols.forEach(function(col,t){
    // The fill stands on the last beats, whatever the length of the bar.
    var filling=col>=from,k=filling?0:force[row(s.kick)[col]],n=filling?force[roll[col]]:force[row(s.snare)[col]],h=force[row(s.hat)[col]],tb=s.tambourine&&force[s.tambourine[col]];
    if(s.toms){
     if(k)hit(col,t,41,k*.9,null,3);if(n)hit(col,t,n>.9?43:45,n*.74,null,2);return;
    }
    if(s.pedal&&force[s.pedal[col]]&&!filling)hit(col,t,44,.42,null,1);
    if(cajon){
     if(k)hit(col,t,35,k*.98,'cajon-bass',2);
     if(n)hit(col,t,n<.5?62:filling&&col%4===0&&n>.9?35:37,n*(n<.5?.8:.92),n<.5?'cajon-tap':filling&&col%4===0&&n>.9?'cajon-bass':'cajon-slap',1);
     else if(!k&&variation>45&&col%4===3&&random()*100<variation*.4)hit(col,t,62,.2,'cajon-tap',1);
     if(h)hit(col,t,70,h*.5,h>.7?'egg-long':'egg',1);
     if(tb)hit(col,t,54,tb*.42,null,1);
     return;
    }
    if(k)hit(col,t,36,k*.95,null,1);
    if(n)hit(col,t,filling?[47,45,43,38][Math.min(3,Math.max(0,Math.floor((col-from)/2)))]:s.rim?37:38,n*(s.rim?.62:.88),null,1);
    if(h&&!filling)hit(col,t,s.shaker?70:s.ride?51:s.open&&h>.9?46:42,h*(s.shaker?.42:s.open&&h>.9?.42:.5),null,1);
    if(tb)hit(col,t,54,tb*.42,null,1);
   });
   if(!cajon&&place===0&&index>0&&section&&form.sections.length>1&&!s.rim&&(!s.kit||s.swell))hit(0,0,49,.55,null,4);
  }
  if(final&&s.toms&&/^groove/.test(c.drums)&&c.drumVolume>0)put(out.drums,0,49,c.drumVolume*.6,4,{instrument:128});
 });
 out.layers=layers.filter(function(l){return l.notes.length;}).map(function(l){return {instrument:l.spec.program,notes:l.notes};});
 if(s.double&&out.bass.length&&c.bass==='groove')out.layers.push({bass:true,instrument:s.double,notes:out.bass.map(function(n){var p=n.pitch-12;return Object.assign({},n,{pitch:p>=28?p:n.pitch,volume:Math.max(1,Math.round(n.volume*.5))});})});
 return out;
};
function guitar(program){return program>=24&&program<=31||program===105;}
// Root and fifth and octave, low on the neck: distortion turns thirds to mud.
function power(ch){var root=near(ch.root,45,40,51);return [root,root+(ch.fifth||7),root+12];}
// Chord notes in close position, moving as little as possible.
function closeVoices(pcs,count,low,high,before){
 var best=null;for(var from=low;from<=high-3;from++){
  if(pcs.indexOf(from%12)<0)continue;var notes=[],n;for(n=from;n<=high&&notes.length<count;n++)if(pcs.indexOf(n%12)>=0)notes.push(n);if(notes.length<Math.min(count,2))continue;
  var middle=notes.reduce(function(a,b){return a+b;},0)/notes.length,cost=Math.abs(middle-(low+high)/2)*.5+(count-notes.length)*6;
  if(before)notes.forEach(function(x){cost+=Math.min.apply(null,before.map(function(y){return Math.abs(x-y);}));});
  if(!best||cost<best.cost)best={notes:notes,cost:cost};
 }
 return best?best.notes:[near(pcs[0],(low+high)/2,low,high)];
}
// Swing horns seldom play a bare triad: the sixth or the seventh goes along.
function colour(ch){var out=ch.pcs.slice();if(ch.seventh===null&&ch.sixth===null&&!ch.sus)out.push((ch.root+9)%12);return out;}
// Third and seventh first, as a rhythm guitar plays them.
function shell(ch){return [ch.third,ch.seventh===null?9:ch.seventh,ch.fifth].map(function(x){return (ch.root+x)%12;}).concat(ch.root);}
// Open position over two octaves and a half, for harp and romantic piano.
function wide(ch){var root=near(ch.bass,45,40,51),slash=ch.bass!==ch.root,out=[root],from=root+(slash?3:7),order=[ch.fifth,0,ch.third,ch.fifth,ch.seventh===null?0:ch.seventh,ch.third];order.forEach(function(x){var pcx=(ch.root+x)%12,n=from;while(n%12!==pcx)n++;out.push(n);from=n+2;});return out;}
// The short string of the banjo: the tonic or the fifth, whichever lies near G.
function fifthString(tonic){var a=near(tonic,67,63,71),b=near((tonic+7)%12,67,62,72);return a>=63&&a<=71&&Math.abs(a-67)<=Math.abs(b-67)?a:b;}
// From one root to the next in as many notes as there are strokes: by steps,
// with chord notes where it is heavy, and close to the goal at the end.
var walk=exports.walk=function(from,goal,ticks,ch,keyNotes,swing,turn){
 var count=ticks.length;if(count<2)return [from];
 var tones=ch.pcs,scaleHere=keyNotes.slice();
 // A chord note outside the key takes the place of its neighbour: F for F sharp.
 tones.forEach(function(x){
  if(scaleHere.indexOf(x)>=0)return;
  var out=[(x+1)%12,(x+11)%12].filter(function(y){return scaleHere.indexOf(y)>=0&&tones.indexOf(y)<0;}).map(function(y){
   var left=scaleHere.filter(function(z){return z!==y;}).concat(x).sort(function(a,b){return a-b;}),gap=0;left.forEach(function(z,k){gap=Math.max(gap,((left[(k+1)%left.length]-z)%12+12)%12);});return {y:y,gap:gap};
  }).sort(function(a,b){return a.gap-b.gap;})[0];
  if(out)scaleHere=scaleHere.filter(function(z){return z!==out.y;});scaleHere.push(x);
 });
 var low=swing?28:36,high=swing?50:55,ladder=[],n;for(n=low;n<=high;n++)if(scaleHere.indexOf(n%12)>=0||swing&&Math.abs(n-goal)===1||n===from||n===goal)ladder.push(n);
 function move(a,b,d){var gap=Math.abs(a-b),way=Math.sign(b-a),cost=gap===0?2.6:gap<=2?0:gap<=4?.55:gap===5||gap===7?1.05:gap===12?1.1:gap<9?1.6:3;return cost+(d&&way&&way!==d?.3:0);}
 var states=[{path:[from],cost:0,way:0}];
 for(var i=1;i<count;i++){
  var best={};states.forEach(function(st){var a=st.path[i-1];ladder.forEach(function(b){
   var heavy=ticks[i]%8===0,tone=tones.indexOf(b%12)>=0,cost=st.cost+move(a,b,st.way)+(tone?0:heavy?.9:swing&&i<count-1&&scaleHere.indexOf(b%12)<0?2:.12);
   if(i>1&&b===st.path[i-2])cost+=.7;if(b%12===from%12&&i<count-1)cost+=.35;if((b%12)===(ch.root+ch.fifth)%12)cost+=.15;
   if(i===1&&(b>a)===!!turn)cost+=.12;
   if(i===count-1){var gap=Math.abs(b-goal);cost+=gap===0?2.8:gap===1?(swing?-.1:0):gap===2?.05:gap===5||gap===7?.7:1.6;}
   var key=b+'/'+Math.sign(b-a);if(!best[key]||cost<best[key].cost)best[key]={path:st.path.concat(b),cost:cost,way:Math.sign(b-a)||st.way};
  });});
  states=Object.keys(best).map(function(k){return best[k];}).sort(function(x,y){return x.cost-y.cost;}).slice(0,24);
 }
 return states[0].path;
};
// Close to the chord before, so that the inner voices move as little as they can.
function voice(ch,before,strum,middle){
 var want=ch.pcs.slice(),best=null,center=middle||(strum?60:62);
 for(var low=center-10;low<=center+4;low++){
  if(want.indexOf(low%12)<0)continue;var notes=[low],n=low+1;while(notes.length<Math.max(3,want.length)&&n<low+13){if(want.indexOf(n%12)>=0)notes.push(n);n++;}
  if(strum)while(notes.length<5&&n<76){if(want.indexOf(n%12)>=0)notes.push(n);n++;}
  var cost=Math.abs(notes[0]+notes[notes.length-1]-2*center)*.35;if(before)notes.forEach(function(x){cost+=Math.min.apply(null,before.map(function(y){return Math.abs(x-y);}));});
  if(!best||cost<best.cost)best={notes:notes,cost:cost};
 }
 return best.notes;
}
})();
