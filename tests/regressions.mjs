import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

globalThis.window = { currentFrameInterval: 16 };
globalThis.AudioContext = class { state = 'running'; };
const { default: setPlayerActions } = await import('../src/game/input.js');
const { default: Osu } = await import('../src/game/beatmap.js');
const { default: Storyboard } = await import('../src/game/storyboard.js');

function inputFixture(overrides = {}) {
  const listeners = new Map();
  const win = {
    addEventListener(type, handler) { if (!listeners.has(type)) listeners.set(type,new Set()); listeners.get(type).add(handler); },
    removeEventListener(type, handler) { listeners.get(type)?.delete(handler); }
  };
  const hits = [];
  const game = { window: win, mouseX: 256, mouseY: 192, K1keycode: 90, K2keycode: 88, allowMouseButton: false, paused: false };
  const pb = { game, audioReady: true, started: true, osu: { audio: { getPosition: () => 1 } },
    upcomingHits: [{ x:256, y:192, time:1000, type:'spinner', score:-1 }, { x:256, y:192, time:1000, type:'circle', score:-1 }],
    circleRadius:30, GreatTime:50, GoodTime:100, MehTime:150,
    hitSuccess: (...args) => hits.push(args), pause() { game.paused = true; }, resume() { game.paused = false; }, ...overrides };
  setPlayerActions(pb);
  const key = code => { for (const callback of listeners.get('keydown') || []) callback({keyCode:code,preventDefault(){},stopPropagation(){}}); };
  return { pb, game, key, hits, listeners };
}
test('paused, failed, ended and not-yet-started sessions cannot award hits', () => {
  for (const state of ['paused','failed','ended','loading','unstarted']) {
    const fixture = inputFixture();
    if (state === 'paused') fixture.game.paused = true;
    if (state === 'failed') fixture.pb.failed = true;
    if (state === 'ended') fixture.pb.ended = true;
    if (state === 'loading') fixture.pb.audioReady = false;
    if (state === 'unstarted') fixture.pb.started = false;
    fixture.key(90);
    assert.equal(fixture.hits.length,0,state);
  }
});
test('a spinner cannot swallow an overlapping circle click', () => {
  const fixture = inputFixture(); fixture.key(90);
  assert.equal(fixture.hits.length,1); assert.equal(fixture.hits[0][0].type,'circle'); assert.equal(fixture.hits[0][1],300);
});
test('input handlers detach completely and key state resets on retry', () => {
  const fixture = inputFixture(); fixture.key(90); fixture.game.cleanupPlayerActions();
  assert.equal([...fixture.listeners.values()].reduce((sum,set)=>sum+set.size,0),0);
  setPlayerActions(fixture.pb); assert.equal(fixture.game.K1down,false); assert.equal(fixture.game.down,false);
});
function mapText({ mode = 0, difficulty = '', objects = '256,192,1000,1,0,0:0:0:0:' } = {}) {
  return `osu file format v14\n[General]\nAudioFilename: audio.mp3\nMode: ${mode}\n[Metadata]\nTitle: Fixture\nVersion: Test\nBeatmapID: 1\n[Difficulty]\nOverallDifficulty: 0\nHPDrainRate: 0\nApproachRate: 0\nCircleSize: 0\n${difficulty}\n[TimingPoints]\n0,500,4,1,0,100,1,0\n[HitObjects]\n${objects}\n`;
}
function parse(texts) {
  const zip = {children:texts.map((text,index)=>({name:`${index}.osu`,getText:callback=>callback(text)}))};
  const osu = new Osu(zip); let decoded = 0, error;
  osu.ondecoded = () => decoded++; osu.onerror = value => { error = value; }; osu.load();
  return { osu, decoded, error };
}
test('zero difficulty values survive parsing', () => {
  const {osu,decoded,error} = parse([mapText()]); assert.equal(error,undefined); assert.equal(decoded,1);
  const diff=osu.tracks[0].difficulty;
  for (const key of ['OverallDifficulty','HPDrainRate','ApproachRate','CircleSize']) assert.equal(diff[key],0,key);
});
test('mixed archives exclude non-standard difficulties without hanging decode', () => {
  const {osu,decoded} = parse([mapText(),mapText({mode:3})]); assert.equal(decoded,1); assert.equal(osu.tracks.length,1);
});
test('empty difficulties return a useful parser error', () => {
  const {error} = parse([mapText({objects:''})]); assert.match(error,/no playable objects/i);
});
test('ZIP reader reports truncated archives rather than hanging', async () => {
  const context = {window:{},Blob,Response,DecompressionStream,DataView,Uint8Array,TextDecoder,console};
  vm.runInNewContext(fs.readFileSync(new URL('../src/library/zip.js',import.meta.url),'utf8'),context);
  const zip = new context.window.zip.fs.FS();
  await assert.rejects(new Promise((resolve,reject)=>zip.root.importBlob(new Blob(['not a zip']),resolve,reject)),/EOCD/);
});

function serviceFixture(fetchImpl) {
  const stored = new Map(), events = [];
  const context = {
    window: { osuMapStore: { getMap: async id => stored.get(id) }, osuImportOsz: async (file,{metadata}) => {
      const map = { id:String(metadata.id), oszBlob:file }; stored.set(map.id,map); return map;
    } }, document: { dispatchEvent(event) { events.push(event.detail); } },
    fetch:fetchImpl, AbortController, DOMException, CustomEvent, File, Response, Uint8Array, URL, URLSearchParams, setTimeout, clearTimeout, console
  };
  vm.runInNewContext(fs.readFileSync(new URL('../src/library/mirrors.js',import.meta.url),'utf8'),context);
  return {service:context.window.osuDownloads,beatmaps:context.window.osuBeatmaps,stored,events};
}
const archiveResponse = () => new Response(new Uint8Array([80,75,3,4,...Array(18).fill(0)]),{headers:{'content-length':'22'}});
test('concurrent requests for the same map share one download and save', async () => {
  let requests=0;
  const {service,stored}=serviceFixture(async()=>{requests++;return archiveResponse();});
  const first=service.install('1',{metadata:{id:1}}),second=service.install('1',{metadata:{id:1}});
  assert.equal(first,second); await first; assert.equal(requests,1); assert.equal(stored.size,1);
  await service.install('1',{metadata:{id:1}}); assert.equal(requests,1,'installed maps do not download again');
});
test('cancelling a queued map prevents download and installation', async () => {
  let release,requests=0;
  const {service,stored}=serviceFixture(async()=>{requests++;return new Promise(resolve=>{release=()=>resolve(archiveResponse());});});
  const first=service.install('1',{metadata:{id:1}});
  const second=service.install('2',{metadata:{id:2}});
  const cancelled=assert.rejects(second,error=>error.name==='AbortError');
  service.cancel('2');
  await new Promise(resolve=>setImmediate(resolve)); release();
  await first; await cancelled;
  assert.equal(requests,1); assert.equal(stored.has('2'),false);
});
test('provider errors leave downloads retryable', async () => {
  let available=false;
  const {service}=serviceFixture(async()=>available?archiveResponse():new Response('',{status:503}));
  await assert.rejects(service.install('3',{metadata:{id:3}}),/503/);
  assert.equal(service.isActive('3'),false);
  available=true;
  assert.equal((await service.install('3',{metadata:{id:3}})).id,'3');
});

test('no-video downloads retain their mode when a provider fails',async()=>{
  const urls=[];
  const {service}=serviceFixture(async url=>{urls.push(url);return urls.length===1?new Response('',{status:503}):archiveResponse();});
  await service.install('1627313',{metadata:{id:1627313},includeVideo:false});
  assert.deepEqual(urls,['https://mirror.hinamizawa.ai/api/v1/hinai/d/1627313n','https://dl.sayobot.cn/beatmaps/download/novideo/1627313']);
});

test('tutorial/full downloads and CORS-enabled preview URLs retain the set ID',async()=>{
  const urls=[];
  const {service,beatmaps}=serviceFixture(async url=>{urls.push(url);return archiveResponse();});
  await service.install('1011011',{metadata:{id:1011011},includeVideo:true});
  assert.equal(urls[0],'https://mirror.hinamizawa.ai/api/v1/hinai/d/1011011');
  const set=beatmaps.normalize({id:1011011,preview_url:'//b.ppy.sh/preview/1011011.mp3'});
  assert.equal(set.preview_url,'https://mirror.hinamizawa.ai/v3/osu/music/preview/1011011');
  assert.equal(set.preview_fallback,'https://b.ppy.sh/preview/1011011.mp3');
});

function starterFixture() {
  const elements=new Map(),events=[],messages=[],installed=new Map(),calls=[];
  const element=id=>{
    if(!elements.has(id))elements.set(id,{hidden:true,textContent:'',value:0,dataset:{},setAttribute(){},classList:{contains:()=>false},querySelector:()=>({textContent:''})});
    return elements.get(id);
  };
  const context={window:{osuLibrary:{ready:Promise.resolve(),maps:installed},osuToast:(message,error)=>messages.push({message,error})},
    document:{getElementById:element,addEventListener(){},dispatchEvent:event=>events.push(event.detail)},
    navigator:{onLine:true},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(fs.readFileSync(new URL('../src/library/starter-maps.js',import.meta.url),'utf8'),context);
  context.window.osuDownloads={install:async(id,options)=>{
    calls.push({id,...options});options.onProgress({state:'downloading',fraction:.5});options.onProgress({state:'importing'});installed.set(id,{});
  }};
  return {context,elements,events,messages,installed,calls,starters:context.window.osuStarterMaps};
}

test('starter progress covers download and import, completing only after all missing maps install',async()=>{
  const f=starterFixture();
  for(const [id]of f.starters.maps.slice(0,-2))f.installed.set(id,{});
  await f.starters.retry();
  assert.equal(f.starters.maps.length,31);
  assert.equal(new Set(f.starters.maps.map(([id])=>id)).size,31);
  assert.equal(f.calls.length,2,'already installed maps are skipped');
  assert.ok(f.calls.every(call=>call.includeVideo===false));
  assert.match(f.events[0].message,/29\/31 downloaded/);
  assert.ok(f.events.some(event=>event.active&&event.fraction>29/31&&event.fraction<30/31));
  assert.ok(f.events.some(event=>event.state==='importing'));
  assert.equal(f.events.at(-1).active,false);assert.equal(f.events.at(-1).fraction,1);
  assert.match(f.messages.at(-1).message,/All 31 default beatmaps are downloaded/);
  const eventCount=f.events.length,messageCount=f.messages.length;
  await f.starters.retry();
  assert.equal(f.events.length,eventCount);assert.equal(f.messages.length,messageCount,'returning to a fully installed library stays quiet');
});

test('failed starter downloads keep retry available and never announce pack completion',async()=>{
  const f=starterFixture();
  for(const [id]of f.starters.maps.slice(0,-2))f.installed.set(id,{});
  f.context.window.osuDownloads.install=async()=>{throw new Error('Offline mirror');};
  await f.starters.retry();
  assert.equal(f.events.at(-1).active,false);assert.equal(f.events.at(-1).fraction,29/31);
  assert.equal(f.elements.get('starterRetry').hidden,false);
  assert.equal(f.messages.at(-1).error,true);
  assert.ok(f.messages.every(note=>!note.message.startsWith('All 31')));
});

test('two failing old starters do not prevent the newly added maps from being attempted',async()=>{
  const f=starterFixture(),install=f.context.window.osuDownloads.install;
  let failures=0;
  f.context.window.osuDownloads.install=async(id,options)=>{
    if(failures<2){failures++;throw new Error('Missing old archive');}
    return install(id,options);
  };
  await f.starters.retry();
  assert.equal(f.installed.size,29);
  assert.ok(f.calls.some(call=>call.id==='1207609'));
  assert.ok(f.calls.some(call=>call.id==='1079970'));
  assert.equal(f.elements.get('starterText').textContent,'29/31 downloaded');
  assert.equal(f.elements.get('starterStatus').dataset.state,'error');
  assert.equal(f.elements.get('starterRetry').hidden,false);
  f.context.window.osuDownloads.install=install;
  await f.starters.retry();
  assert.equal(f.installed.size,31);
  assert.equal(f.calls.length,31,'retry installs only the two missing maps');
});

test('pausing the starter popup stops the pack and allows missing-only resume',async()=>{
  const f=starterFixture();
  f.context.window.osuDownloads.cancel=()=>{};
  const install=f.context.window.osuDownloads.install;
  f.context.window.osuDownloads.install=async(id,options)=>{
    await install(id,options);f.elements.get('starterDismiss').onclick();
  };
  await f.starters.retry();
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].includeVideo,true,'tutorial retains its full archive');
  assert.match(f.messages.at(-1).message,/paused/);
  assert.equal(f.events.at(-1).active,false);
  f.context.window.osuDownloads.install=install;
  await f.starters.retry();
  assert.equal(f.installed.size,31);assert.equal(f.calls.length,31);
  assert.match(f.messages.at(-1).message,/All 31/);
});

test('logo beat phase stays aligned to the audio clock and tempo changes', () => {
  const node=()=>({setAttribute(){},append(){}});
  const context={window:{},document:{getElementById:node,createElementNS:node,addEventListener(){}},matchMedia:()=>({matches:false}),Float32Array};
  vm.runInNewContext(fs.readFileSync(new URL('../src/audio/visualizer.js',import.meta.url),'utf8'),context);
  const beatAt=context.window.osuVisualizer.beatAt;
  const points=[{offset:15,beatLength:375},{offset:750015,beatLength:500}];
  for(const index of [0,1,100,1999]){
    const time=15+index*375;
    assert.equal(beatAt(points,time).strength,1);
    assert.equal(beatAt(points,time).time,time);
    assert.ok(beatAt(points,time+100).strength<1);
    assert.ok(beatAt(points,time-30).strength<beatAt(points,time-60).strength,'recovery continues until the next beat, without an early pulse');
  }
  assert.equal(beatAt(points,751015).time,751015);
  assert.equal(beatAt(points,751015).length,500);
  assert.equal(beatAt([],1000),null);
});

test('saved input preferences are validated and applied to gameplay',()=>{
  const stored=new Map();
  const context={window:{dispatchEvent(){}},localStorage:{getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)},CustomEvent:class{}};
  vm.runInNewContext(fs.readFileSync(new URL('../src/app/settings.js',import.meta.url),'utf8'),context);
  const settings=context.window.osuSettings;
  settings.update({key1:'KeyA',key1KeyCode:65,disableMouseButtons:true,cursorSize:50,cursorSensitivity:.01});
  const game={};settings.applyToGame(game);
  assert.equal(game.K1code,'KeyA');assert.equal(game.K1keycode,65);assert.equal(game.allowMouseButton,false);assert.equal(game.cursorSize,2);assert.equal(game.cursorSensitivity,.4);
  const saved=JSON.parse(stored.get('osu:settings'));assert.equal(saved.key1,'KeyA');
  settings.update({key2:'KeyA',key2KeyCode:65});assert.notEqual(settings.value.key1,settings.value.key2);
});

test('audio preferences persist, clamp, apply live and restore their defaults',()=>{
  const storage=new Map([['osu:settings',JSON.stringify({hitSoundVolume:.12,effectVolume:.34})]]);
  const ui={volume:1},sampleGain={value:1};
  const game={scene:{storyboard:{sources:new Set([{sample:{volume:.8},gain:{gain:sampleGain}}])}},sampleComboBreak:{volume:1}};
  const context={window:{game,dispatchEvent(){}},document:{querySelectorAll:()=>[ui]},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},CustomEvent};
  vm.runInNewContext(fs.readFileSync(new URL('../src/app/settings.js',import.meta.url),'utf8'),context);
  const settings=context.window.osuSettings;
  assert.equal(game.hitSoundVolume,.12);assert.equal(game.effectVolume,.34);assert.equal(ui.volume,.34);
  settings.update({hitSoundVolume:2,effectVolume:0});assert.equal(game.hitSoundVolume,1);assert.equal(game.effectVolume,0);assert.equal(ui.volume,0);assert.equal(sampleGain.value,0);assert.equal(game.sampleComboBreak.volume,0);
  const nextGame={};settings.applyToGame(nextGame);assert.equal(nextGame.hitSoundVolume,1);assert.equal(nextGame.effectVolume,0);
  assert.equal(JSON.parse(storage.get('osu:settings')).effectVolume,0);
  settings.reset();assert.equal(game.hitSoundVolume,.3);assert.equal(game.effectVolume,.3);assert.equal(ui.volume,.3);assert.equal(+sampleGain.value.toFixed(2),.24);
});

test('custom physical hit keys work and disabled mouse buttons have no click handler',()=>{
  const fixture=inputFixture();fixture.game.K1code='KeyA';fixture.game.K2code='KeyS';
  fixture.key(90);assert.equal(fixture.hits.length,0);
  for(const handler of fixture.listeners.get('keydown'))handler({code:'KeyA',keyCode:65,preventDefault(){},stopPropagation(){}});
  assert.equal(fixture.hits.length,1);assert.equal(fixture.listeners.has('mousedown'),false);
});

test('captured mouse deltas apply sensitivity consistently to aim coordinates',()=>{
  const fixture=inputFixture();fixture.game.cursorSensitivity=2;
  const previousDocument=globalThis.document,previousGfx=globalThis.gfx;
  globalThis.document={pointerLockElement:{}};globalThis.gfx={width:512,height:384,xoffset:0,yoffset:0};
  try{
    for(const handler of fixture.listeners.get('mousemove'))handler({type:'mousemove',movementX:10,movementY:-15});
    assert.equal(fixture.game.mouseX,276);assert.equal(fixture.game.mouseY,162);
  }finally{globalThis.document=previousDocument;globalThis.gfx=previousGfx;}
});

function volumeFixture(saved={}){
  const storage=new Map(Object.entries(saved)),effect={volume:.6},video={volume:.8},gain={value:.15};
  const game={musicVolume:.15,effectVolume:.7,scene:{osu:{audio:{gain:{gain}}}}};
  const context={window:{game,dispatchEvent(){}},document:{getElementById:()=>null,querySelectorAll:()=>[effect,video]},localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},CustomEvent};
  vm.runInNewContext(fs.readFileSync(new URL('../src/app/volume.js',import.meta.url),'utf8'),context);
  return{volume:context.window.osuVolume,game,gain,effect,video,storage};
}

test('music defaults to 15 percent and muting leaves effects and video unchanged',()=>{
  const {volume,game,gain,effect,video,storage}=volumeFixture({'osu:masterVolume':'.9'});
  assert.equal(volume.value,.15,'the former combined master setting does not override the new music default');
  volume.set(0);assert.equal(game.musicVolume,0);assert.equal(gain.value,0);assert.equal(game.effectVolume,.7);assert.equal(effect.volume,.6);assert.equal(video.volume,.8);
  volume.toggleMute();assert.equal(volume.value,.15);assert.equal(gain.value,.15);assert.equal(storage.get('osu:musicVolume'),'0.15');
});

test('music volume preserves saved choices including mute',()=>{
  assert.equal(volumeFixture({'osu:musicVolume':'.27'}).volume.value,.27);
  const {volume}=volumeFixture({'osu:musicVolume':'0'});assert.equal(volume.value,0);volume.toggleMute();assert.equal(volume.value,.15);
});

test('tutorial samples use effect volume regardless of the music setting',()=>{
  for(const musicVolume of[0,1]){
    const gain={gain:{value:0},connect(){}},source={connect:node=>node,start(){}};
    const storyboard={destroyed:false,sprites:[],samples:[{time:0,volume:.8,buffer:{duration:1}}],sources:new Set(),pb:{game:{musicVolume,effectVolume:.4},osu:{audio:{audio:{createBufferSource:()=>source,createGain:()=>gain,destination:{}}}}}};
    Storyboard.prototype.update.call(storyboard,0);
    assert.ok(Math.abs(gain.gain.value-.32)<.00001);
  }
});

function musicFixture(){
  class Events{
    listeners=new Map();
    addEventListener(type,handler,options={}){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add({handler,once:options.once});}
    removeEventListener(type,handler){for(const item of this.listeners.get(type)||[])if(item.handler===handler)this.listeners.get(type).delete(item);}
    fire(type,values={}){for(const item of [...this.listeners.get(type)||[]]){if(item.once)this.listeners.get(type).delete(item);item.handler({type,...values});}}
    dispatchEvent(event){this.fire(event.type,event);}
  }
  const media=[];
  class Media extends Events{
    constructor(){super();media.push(this);}
    paused=true;currentTime=0;duration=120;readyState=0;played=[];
    set src(value){this._src=value;this.currentTime=0;this.readyState=0;queueMicrotask(()=>{this.readyState=1;this.fire('loadedmetadata');});}
    get src(){return this._src;}
    getAttribute(){return this._src;}
    async play(){await Promise.resolve();this.paused=false;this.played.push(this.src);this.fire('play');}
    pause(){this.paused=true;this.fire('pause');}
  }
  class Context{
    state='running';currentTime=0;closed=0;
    createGain(){return {gain:{value:1,cancelAndHoldAtTime(){},linearRampToValueAtTime(value){this.value=value;}},connect(){}};}
    createAnalyser(){return{connect(){}};}createMediaElementSource(){return{connect(){}};}
    async resume(){this.state='running';}close(){this.closed++;this.state='closed';}
  }
  const audio=new Media(),win=new Events(),doc=new Events(),changes=[];
  win.AudioContext=Context;win.osuVolume={value:.15};
  doc.getElementById=id=>id==='bgm'?audio:{classList:{toggle(){}},setAttribute(){}};
  doc.addEventListener('osu:track-changed',event=>changes.push(event.detail));
  const context={window:win,document:doc,Audio:Media,CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},setTimeout:callback=>setTimeout(callback,0)};
  vm.runInNewContext(fs.readFileSync(new URL('../src/audio/music.js',import.meta.url),'utf8'),context);
  const music=win.osuMenuAudio;
  for(const id of ['a','b','c'])music.registerTrack(id,{src:id+'.mp3',title:id,previewTime:42,timingPoints:[{offset:0,beatLength:500}]});
  return {music,audio,preview:media[1],directPreview:media[2],win,doc,changes};
}
test('intro music never re-enters the library playlist and menu tracks start at zero',async()=>{
  const {music,audio}=musicFixture();await music.playTrack(music.defaultTrack,{seek:false});
  await music.next(1);assert.equal(music.current.mapId,'a');assert.equal(audio.currentTime,0);assert.equal(music.introRetired,true);
  await music.playTrack(music.defaultTrack,{seek:false});assert.equal(music.current.mapId,'a');
  await music.next(1);await music.next(1);await music.next(1);assert.equal(music.current.mapId,'a');assert.equal(audio.played.filter(src=>src.includes('triangles.mp3')).length,1);
});
test('selection controls announce the matching map and selection looping uses its preview',async()=>{
  const {music,audio,changes}=musicFixture();music.setMode('selection');await music.playMap('b');
  assert.equal(audio.currentTime,42);await music.next(1);assert.equal(music.current.mapId,'c');assert.equal(changes.at(-1).mapId,'c');
  await music.next(1,{automatic:true});assert.equal(music.current.mapId,'c');assert.equal(audio.currentTime,42);
  music.setMode('menu');await music.next(1,{automatic:true});assert.equal(music.current.mapId,'a');assert.equal(audio.currentTime,0);
});
test('rapid song changes only commit the newest request',async()=>{
  const {music,audio}=musicFixture();await music.playMap('a');
  const previous=music.playMap('b'),latest=music.playMap('c');await Promise.all([previous,latest]);
  assert.equal(music.current.mapId,'c');assert.equal(audio.played.includes('b.mp3'),false);
});
test('gameplay handoff cancels queued previews and page restoration keeps the audio graph',async()=>{
  const {music,audio,preview,win}=musicFixture();await music.playMap('a');
  const pending=music.playPreview({id:'online',preview_url:'online.mp3'});music.suspend();await pending;
  assert.equal(audio.paused,true);assert.equal(preview.paused,true);assert.equal(music.mode,'gameplay');
  audio.fire('ended');await new Promise(resolve=>setTimeout(resolve,5));assert.equal(music.current.mapId,'a');
  const graph=music.context;win.fire('pagehide',{persisted:true});win.fire('pageshow',{persisted:true});assert.equal(graph.closed,0);
  music.setMode('selection');await music.playMap('a');assert.equal(music.context,graph);assert.equal(audio.paused,false);
});

test('a failed CORS preview falls back to native playback and honors master volume',async()=>{
  const {music,audio,preview,directPreview,win}=musicFixture();await music.playMap('a');
  preview.play=async()=>{throw new Error('CORS preview unavailable');};
  await music.playPreview({id:'123',preview_url:'proxy.ogg',preview_fallback:'official.ogg'});
  assert.equal(directPreview.src,'official.ogg');assert.equal(directPreview.paused,false);assert.equal(audio.paused,true);assert.equal(music.playing,true);assert.equal(directPreview.volume,.15);
  win.fire('osu:volume-changed',{detail:{value:.2}});assert.equal(directPreview.volume,.2);
  music.suspend();assert.equal(directPreview.paused,true);assert.equal(music.playing,false);
});

/* ---- Skins, combo colours and storyboard gating ---- */
function loadSkinEngine() {
  const context = { window: {}, CustomEvent: class {}, Blob, TextDecoder, DataView, Uint8Array, URL, setTimeout, console, encodeURIComponent };
  context.window.dispatchEvent = () => {};
  vm.runInNewContext(fs.readFileSync(new URL('../src/game/skin.js', import.meta.url), 'utf8'), context);
  return context.window.osuSkin;
}
test('beatmap [Colours] keep mapper order and slider colours', () => {
  const { osu } = parse([mapText({ difficulty: '[Colours]\nCombo2 : 10,20,30\nCombo1 : 1,2,3\nSliderBorder: 9,9,9\nSliderTrackOverride : 0,0,0' })]);
  const colours = osu.tracks[0].colours;
  assert.deepEqual(JSON.parse(JSON.stringify(colours.combo)), [[1,2,3],[10,20,30]]);
  assert.deepEqual([...colours.sliderBorder], [9,9,9]); assert.deepEqual([...colours.sliderTrack], [0,0,0]);
});
test('skin.ini parsing tolerates BOM, comments, casing and the Colors spelling', () => {
  const skin = loadSkinEngine();
  const ini = skin.parseIni('﻿[General]\nName: Test // comment\nCursorRotate: 0\nAllowSliderBallTint: 1\n[Colors]\ncombo1: 255, 0, 0\nCombo2:0,255,0,255\nSliderBorder: 1,2,3\n[Fonts]\nHitCirclePrefix: Fonts\\Num\nHitCircleOverlap: 4\n');
  assert.equal(ini.name, 'Test'); assert.equal(ini.cursorRotate, false); assert.equal(ini.allowSliderBallTint, true);
  assert.deepEqual(JSON.parse(JSON.stringify(ini.combo)), [[255,0,0],[0,255,0]]);
  assert.deepEqual([...ini.sliderBorder], [1,2,3]); assert.equal(ini.hitCirclePrefix, 'fonts/num'); assert.equal(ini.hitCircleOverlap, 4);
  const empty = skin.parseIni('');
  assert.equal(empty.overlayAboveNumber, true); assert.equal(empty.hitCirclePrefix, 'default'); assert.equal(empty.hitCircleOverlap, -2);
});
test('combo colours: beatmap (when allowed) > skin > defaults, with wrap-around', () => {
  const skin = loadSkinEngine();
  const map = [[1,1,1]], own = [[2,2,2],[3,3,3]];
  assert.equal(skin.comboColours(map, own, true), map);
  assert.equal(skin.comboColours(map, own, false), own);
  assert.equal(skin.comboColours([], [], true), skin.DEFAULT_COMBO);
  assert.equal(skin.comboIndex(5, 4), 1); assert.equal(skin.comboIndex(-1, 4), 3);
});
test('PNG size is read from the header and skin files are filtered to gameplay and HUD assets', () => {
  const skin = loadSkinEngine();
  const header = new Uint8Array(24); const view = new DataView(header.buffer);
  view.setUint32(0, 0x89504e47); view.setUint32(12, 0x49484452); view.setUint32(16, 256); view.setUint32(20, 128);
  assert.deepEqual({ ...skin.pngSize(header) }, { w: 256, h: 128 });
  assert.equal(skin.pngSize(new Uint8Array(24)), null);
  for (const keep of ['skin.ini','Folder/Skin.ini','hitcircle@2x.png','sliderb0.png','followpoint-3.png','spinner-top.png','default-4.png','fonts/num-3@2x.png','normal-hitclap.wav','combobreak.ogg','score-1.png','score-percent@2x.png','scorebar-bg.png','scorebar-colour-2@2x.png','inputoverlay-key.png','scoreentry-7.png']) assert.equal(skin.isSkinFile(keep), true, keep);
  for (const drop of ['mania-key1.png','taiko-drum-inner.png','menu-back.png','ranking-panel.png','readme.txt']) assert.equal(skin.isSkinFile(drop), false, drop);
});
function storedZip(files) {
  const enc = new TextEncoder(), locals = [], central = []; let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = enc.encode(name), data = enc.encode(text);
    const local = new Uint8Array(30 + nameBytes.length + data.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30); local.set(data, 30 + nameBytes.length);
    const cen = new Uint8Array(46 + nameBytes.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true);
    cen.set(nameBytes, 46);
    locals.push(local); central.push(cen); offset += local.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, central.length, true); ev.setUint16(10, central.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...central, end]);
}
test('selective ZIP extraction keeps only filtered entries and range merging joins near blocks', async () => {
  const context = { window: {}, Blob, Response, DecompressionStream, DataView, Uint8Array, TextDecoder, console, Map };
  vm.runInNewContext(fs.readFileSync(new URL('../src/library/zip.js', import.meta.url), 'utf8'), context);
  const { local, mergeRanges } = context.window.zip.extract;
  const files = await local(storedZip({ 'skin.ini': '[General]', 'hitcircle.png': 'png', 'mania-key1.png': 'x' }), name => name !== 'mania-key1.png');
  assert.deepEqual([...files.keys()].sort(), ['hitcircle.png', 'skin.ini']);
  assert.equal(await files.get('skin.ini').text(), '[General]');
  const merged = mergeRanges([{ start: 0, end: 10 }, { start: 5000, end: 6000 }, { start: 900000, end: 900010 }], 256 * 1024);
  assert.deepEqual(JSON.parse(JSON.stringify(merged.map(r => [r.start, r.end, r.items.length]))), [[0, 6000, 2], [900000, 900010, 1]]);
});
test('skin and gameplay settings validate, apply to the game and survive a reset', () => {
  const stored = new Map();
  const context = { window: { dispatchEvent() {} }, localStorage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) }, CustomEvent: class {} };
  vm.runInNewContext(fs.readFileSync(new URL('../src/app/settings.js', import.meta.url), 'utf8'), context);
  const settings = context.window.osuSettings;
  assert.equal(settings.value.storyboard, false); assert.equal(settings.value.video, false); assert.equal(settings.value.backgroundDim, .85);
  settings.update({ skinId: 'ordr:rafis', cursorTrail: 'bogus', sliderBallTint: 'on', backgroundDim: 4, storyboard: 'yes', beatmapColours: false });
  const v = settings.value;
  assert.equal(v.skinId, 'ordr:rafis'); assert.equal(v.cursorTrail, 'high'); assert.equal(v.sliderBallTint, 'on'); assert.equal(v.backgroundDim, 1); assert.equal(v.storyboard, false); assert.equal(v.beatmapColours, false);
  const game = {}; settings.applyToGame(game);
  assert.equal(game.backgroundDimRate, 1); assert.equal(game.storyboardEnabled, false); assert.equal(game.skinId, 'ordr:rafis');
  settings.reset();
  assert.equal(settings.value.skinId, 'ordr:rafis', 'restoring defaults keeps the chosen skin'); assert.equal(settings.value.backgroundDim, .85);
});
test('beatmap storyboards and videos stay off unless enabled or in the tutorial', async () => {
  const run = async (pb) => {
    const calls = { parse: 0, video: 0 };
    const fake = { pb, sprites: [], samples: [], parse() { calls.parse++; }, async loadVideo() { calls.video++; } };
    await Storyboard.prototype.load.call(fake);
    return calls;
  };
  const base = { track: { track: '[Events]\nSprite,Foreground,Centre,"a.png",320,240\n F,0,0,100,1,0\n', events: [['Video', '0', '"v.mp4"']] }, osu: { zip: { children: [] } } };
  assert.deepEqual(await run({ ...base, tutorial: false, game: {} }), { parse: 0, video: 0 });
  assert.deepEqual(await run({ ...base, tutorial: false, game: { storyboardEnabled: true, videoEnabled: true } }), { parse: 1, video: 1 });
  assert.deepEqual(await run({ ...base, tutorial: true, game: {} }), { parse: 1, video: 1 });
});

test('every file the service worker precaches exists in the repo', () => {
  const source = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const paths = [...source.matchAll(/^\s+"([^"]+)",?$/gm)].map(match => match[1]);
  assert.ok(paths.length > 50, 'precache list was parsed');
  for (const path of paths) assert.ok(fs.existsSync(new URL('../' + path, import.meta.url)), path);
  assert.ok(paths.includes('assets/lazer/intro-logo.svg') && paths.includes('music/triangles.mp3'));
});
