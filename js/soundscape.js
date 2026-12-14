export const MUSIC_LOOP_START=14.993, MUSIC_LOOP_END=58.5195625;
export const MUSIC_GAIN=.30, EFFECT_GAIN=.65, MASTER_GAIN=.8;
export const SOUND_KEY='21-cat-romances:sound:1';
export const SOUND_NAMES=Object.freeze(['move','blocked','bite','clear','meet','win','unlock','undo','restart','tap']);
// D05c exact approved PCM payloads; local same-origin assets, no external service.
const musicURL=new URL('../assets/audio/music.wav',import.meta.url);
const effectsURL=new URL('../assets/audio/effects.json',import.meta.url);
let musicBytesPromise,effectsPromise,loadedEffects=null,decodedPromise;
function musicBytes(){return musicBytesPromise??=fetch(musicURL).then(r=>{if(!r.ok)throw Error('Music resource unavailable');return r.arrayBuffer();});}
function effectData(){return effectsPromise??=fetch(effectsURL).then(r=>{if(!r.ok)throw Error('Effects resource unavailable');return r.json();}).then(data=>{for(const name of SOUND_NAMES){if(!Array.isArray(data[name])||!data[name].length||data[name].some(s=>typeof s.pcm!=='string'||!Number.isInteger(s.rate)||s.rate<=0))throw Error('Invalid effects payload');}loadedEffects=data;return data;});}
function decodeMusic(ctx){const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;if(!Offline&&!ctx)return null;return decodedPromise??=musicBytes().then(bytes=>{const decoder=Offline?new Offline(2,1,48000):ctx;return decoder.decodeAudioData(bytes.slice(0));});}
export function prepareMusic(){const ready=decodeMusic(null)??musicBytes();return Promise.all([ready,effectData()]);}
function soundBytes(s){const a=atob(s),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return b;}
export function actionCues(result,wasTogether){if(result.kind==='blocked')return ['blocked'];if(result.kind!=='valid')return [];const names=[];if(result.moved.a||result.moved.b)names.push('move');if(result.hits.length){names.push('bite');if(result.hits.some(h=>h.after===0))names.push('clear');}if(result.meetOffTarget&&!wasTogether)names.push('meet');return names;}
export function readMuted(storage){try{return storage.getItem(SOUND_KEY)==='off';}catch{return false;}}
export function createSoundscape(storage,{factory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),onChange=()=>{},hidden=()=>document.hidden}={}){
 let muted=readMuted(storage),ctx=null,master=null,musicBus=null,fxBus=null,loop=null,musicBuffer=null,musicPromise=null,failed=false,musicFailed=false,activated=false;
 const voices=new Set(),buffers=new Map(),last=new Map(),variants=new Map();
 function state(){return {muted,failed,running:ctx?.state==='running',music:!!loop,voices:voices.size,musicFailed};}
 function notify(){onChange(state());}
 function volume(){if(!ctx)return;const t=ctx.currentTime;master.gain.cancelScheduledValues(t);master.gain.setTargetAtTime(muted||hidden()?0:MASTER_GAIN,t,.012);}
 function buffer(name,variant){const key=name+':'+variant;if(!buffers.has(key)){const spec=loadedEffects[name][variant],bytes=soundBytes(spec.pcm),data=new DataView(bytes.buffer),b=ctx.createBuffer(1,bytes.length/2,spec.rate),out=b.getChannelData(0);for(let i=0;i<out.length;i++)out[i]=data.getInt16(i*2,true)/32768;buffers.set(key,b);}return buffers.get(key);}
 function startMusic(){if(loop||muted||hidden()||!ctx||ctx.state!=='running'||!musicBuffer)return;try{const source=ctx.createBufferSource();source.buffer=musicBuffer;source.loop=true;source.loopStart=MUSIC_LOOP_START;source.loopEnd=Math.min(MUSIC_LOOP_END,musicBuffer.duration);source.connect(musicBus);source.start(0,0);loop=source;notify();}catch{musicFailed=true;notify();}}
 function prime(){if(musicBuffer||musicPromise||musicFailed)return;const decoded=decodeMusic(ctx);if(!decoded)return;musicPromise=decoded.then(b=>{if(b.numberOfChannels!==2||Math.abs(b.duration-MUSIC_LOOP_END)>.01)throw Error('Unexpected music master');musicBuffer=b;startMusic();notify();}).catch(()=>{musicFailed=true;notify();});}
 function prepare(){if(loop||!ctx||muted||hidden()||ctx.state!=='running'||musicFailed)return;if(musicBuffer){startMusic();return;}prime();}
 function activate(){if(muted||hidden()||failed)return;effectData().catch(()=>{});try{if(!ctx){ctx=factory();master=ctx.createGain();musicBus=ctx.createGain();fxBus=ctx.createGain();master.gain.value=0;musicBus.gain.value=MUSIC_GAIN;fxBus.gain.value=EFFECT_GAIN;musicBus.connect(master);fxBus.connect(master);
   // Gentle peak protection only; does not modify the source file or music timing.
   if(typeof ctx.createDynamicsCompressor==='function'){const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-8;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.13;master.connect(limiter);limiter.connect(ctx.destination);}else master.connect(ctx.destination);
   ctx.onstatechange=()=>{if(ctx.state==='running'){volume();prepare();}notify();};}
   activated=true;volume();if(ctx.state==='running')prepare();else Promise.resolve(ctx.resume()).then(()=>{volume();if(hidden())return ctx.suspend();prepare();notify();}).catch(()=>{});
  }catch{failed=true;notify();}}
 function playCue(name){if(muted||hidden()||failed||!ctx||ctx.state!=='running'||!loadedEffects?.[name])return;const now=ctx.currentTime,interval=name==='move'?.065:name==='blocked'?.085:.045;if(now-(last.get(name)??-Infinity)<interval)return;last.set(name,now);try{const variant=(variants.get(name)??0)%loadedEffects[name].length;variants.set(name,variant+1);const source=ctx.createBufferSource();source.buffer=buffer(name,variant);const eventGain=name==='move'?ctx.createGain():null;if(eventGain){eventGain.gain.value=.5;source.connect(eventGain);eventGain.connect(fxBus);}else source.connect(fxBus);if(voices.size>=6){const oldest=voices.values().next().value;voices.delete(oldest);try{oldest.stop();}catch{}}voices.add(source);source.onended=()=>{voices.delete(source);source.disconnect();if(eventGain)eventGain.disconnect();};
   // A final-cookie pop follows the crunch instead of piling onto the same transient.
   const delay=name==='clear'?.095:0;source.start(now+delay);
  }catch{/* Sound is never required to solve a puzzle. */}}
 function stopEffects(){for(const voice of voices)try{voice.stop();}catch{}voices.clear();last.clear();}
 function toggle(){muted=!muted;try{storage.setItem(SOUND_KEY,muted?'off':'on');}catch{}if(muted)stopEffects();volume();if(!muted)activate();notify();return muted;}
 function visibility(){if(!ctx)return;volume();if(hidden()){stopEffects();Promise.resolve(ctx.suspend()).then(()=>{if(!hidden()&&activated&&!muted)activate();}).catch(()=>{});}else if(activated&&!muted)activate();}
 return {state,activate,prime,play:playCue,toggle,visibility};
}
