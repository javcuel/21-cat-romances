import {equal} from './engine.js';
export const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const cell=(board,p)=>board.querySelector(`[data-r="${p[0]}"][data-c="${p[1]}"]`);
const center=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];};
const base='translate(-50%,-50%)';
function play(el,frames,duration){if(!el||reduced()||typeof el.animate!=='function')return;el.animate(frames,{duration,easing:'ease-out'});}
export const EATING_MS=300, HEART_GROW_MS=920, HEART_FADE_MS=420;
const eating=new WeakMap();
const catAsset=(k,pose)=>new URL(`../assets/characters/${k==='a'?'white':'black'}_${pose}.png`,import.meta.url).href;
export function clearEating(board){eating.delete(board);board.querySelectorAll('.crumb').forEach(el=>el.remove());}
// Sample the visual position before replacing DOM: rapid input continues from the displayed position.
export function captureVisual(board,state){return Object.fromEntries(['a','b'].map(k=>{const el=cell(board,state[k])?.querySelector('.cat');return [k,el?center(el):null];}));}
function crumbs(board,hit){if(reduced())return;const el=cell(board,hit.position);if(!el)return;const r=el.getBoundingClientRect(),b=board.getBoundingClientRect();for(let i=0;i<Math.min(6,hit.delta*3);i++){if(board.querySelectorAll('.crumb').length>=30)break;const node=document.createElement('i');node.className='crumb';node.setAttribute('aria-hidden','true');node.style.left=(r.left-b.left+r.width/2)+'px';node.style.top=(r.top-b.top+r.height/2)+'px';board.append(node);if(typeof node.animate!=='function'){node.remove();continue;}const angle=(i*2.399+hit.index)*1.0,dx=Math.cos(angle)*r.width*.27,dy=Math.sin(angle)*r.width*.22;const a=node.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:.95},{transform:`translate(${dx}px,${dy}px) scale(.5)`,opacity:0}],{duration:230+i*9,easing:'ease-out'});a.finished.catch(()=>{}).finally(()=>node.remove());}}

export function applyEating(board,state){const deadlines=eating.get(board);if(!deadlines||equal(state.a,state.b))return;for(const k of ['a','b']){const cat=cell(board,state[k])?.querySelector('.cat');if(cat&&deadlines[k]>performance.now()){cat.src=catAsset(k,'eating');cat.dataset.eating=k;}}}
function startEating(board,k,state){let deadlines=eating.get(board);if(!deadlines){deadlines={};eating.set(board,deadlines);}const until=performance.now()+EATING_MS;deadlines[k]=until;applyEating(board,state);const expire=()=>{if(eating.get(board)!==deadlines||deadlines[k]!==until)return;const remaining=until-performance.now();if(remaining>0){setTimeout(expire,remaining);return;}delete deadlines[k];const cat=board.querySelector(`[data-eating="${k}"]`);if(cat){cat.src=catAsset(k,'idle');delete cat.dataset.eating;}};setTimeout(expire,EATING_MS);}
export function feedback(board,prev,result,visual={}){
  const offset=(cat,k)=>{const now=center(cat),old=visual[k]??now;return `translate(${old[0]-now[0]}px,${old[1]-now[1]}px)`;};
  if(result.kind==='blocked'){for(const k of ['a','b']){if(k==='b'&&equal(prev.a,prev.b))continue;const cat=cell(board,prev[k])?.querySelector('.cat');const d=result.targets[k].map((v,i)=>v-prev[k][i]);if(cat&&!cat.dataset.eating&&result.blocked[k]&&!equal(prev.a,prev.b)&&!reduced()){const original=cat.src;cat.src=catAsset(k,'surprised');setTimeout(()=>{if(cat.isConnected&&!cat.dataset.eating)cat.src=original;},130);}if(cat)play(cat,[{transform:`${base} ${offset(cat,k)}`},{transform:`${base} translate(${d[1]*9}px,${-d[0]*9}px)`},{transform:base}],130);}return;}
  if(result.kind!=='valid')return;
  const next=result.state;
  for(const k of ['a','b'])if(result.hits.some(h=>h.cats.includes(k)))startEating(board,k,next);
  if(equal(next.a,next.b)){play(cell(board,next.a)?.querySelector('.cat'),[{transform:`${base} scale(.72)`},{transform:`${base} scale(1.06)`},{transform:base}],140);}
  else for(const k of ['a','b']){const cat=cell(board,next[k])?.querySelector('.cat');if(!cat)continue;const old=visual[k]??center(cell(board,prev[k])),now=center(cat);
    if(result.moved[k]||Math.hypot(old[0]-now[0],old[1]-now[1])>1)play(cat,[{transform:`${base} translate(${old[0]-now[0]}px,${old[1]-now[1]}px)`},{transform:base}],115);
    if(result.hits.some(h=>h.cats.includes(k))){const d=result.targets[k].map((v,i)=>v-prev[k][i]);if(!result.moved[k])play(cat,[{transform:`${base} ${offset(cat,k)}`},{transform:`${base} translate(${d[1]*8}px,${-d[0]*8}px) scale(.93,1.04)`},{transform:base}],140);}}
  for(const hit of result.hits){crumbs(board,hit);const c=cell(board,hit.position);for(const cookie of c.querySelectorAll('.cookie'))play(cookie,[{transform:`${base} scale(.85)`},{transform:base}],125);}
}
export function finalHeartSize(x,y,w,h){return Math.max(x,w-x,y,h-y)*192/43*1.03;}
// All game mutations happen before this presentation-only animation.
export function heartWipe(overlay,cell,reveal,done){if(reduced()){reveal();done();return;}overlay.style.opacity='1';overlay.hidden=false;let start=null;let x,y,first;
  const paint=(p)=>{const last=finalHeartSize(x,y,innerWidth,innerHeight);overlay.style.setProperty('--heart-x',`${x}px`);overlay.style.setProperty('--heart-y',`${y}px`);overlay.style.setProperty('--heart-size',`${first+(last-first)*p*p}px`);overlay.style.setProperty('--heart-opacity',String(Math.max(0,1-4*p)));};
  let fadeStart=null;const fade=now=>{fadeStart??=now;paint(1);const p=Math.min(1,(now-fadeStart)/HEART_FADE_MS);overlay.style.opacity=String(1-p*p*(3-2*p));if(p<1)requestAnimationFrame(fade);else{overlay.hidden=true;overlay.style.opacity='1';done();}};
  const frame=now=>{start??=now;const p=Math.min(1,(now-start)/HEART_GROW_MS),r=cell.getBoundingClientRect();x=r.left+r.width/2;y=r.top+r.height/2;first=.88*r.width;paint(p);if(p<1)requestAnimationFrame(frame);else requestAnimationFrame(()=>{reveal();requestAnimationFrame(fade);});};requestAnimationFrame(frame);}
