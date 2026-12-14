/** V3 rules; pure, synchronous, DOM-independent. Coordinates: [row,col], bottom-left. */
export const ROWS = 7, COLS = 5;
export const DIRECTIONS = Object.freeze({U:Object.freeze([1,0]),D:Object.freeze([-1,0]),L:Object.freeze([0,-1]),R:Object.freeze([0,1])});
export const equal = (a,b) => !!a && !!b && a[0]===b[0] && a[1]===b[1];
const key = p => p.join(',');
export const inside = p => Array.isArray(p) && p.length===2 && Number.isInteger(p[0]) && Number.isInteger(p[1]) && p[0]>=0 && p[0]<ROWS && p[1]>=0 && p[1]<COLS;
const plus = (p,d) => [p[0]+d[0],p[1]+d[1]];
const freezePoint = p => Object.freeze([...p]);
const stateOf = (a,b,vals) => Object.freeze({a:freezePoint(a),b:freezePoint(b),vals:Object.freeze([...vals])});

// V3 parser syntax, including historical permissive cases (T may overlap a wall;
// arbitrary positive safe integers). Runtime policy is a separate boundary.
export function parse(raw) {
  if (typeof raw !== 'string') throw new TypeError('Level config must be a string');
  const text=raw.replace(/\\\*/g,'*').replace(/\*{2,}/g,'').replace(/["'“”‘’`]/g,'').trim();
  const result={a:null,b:null,t:null,walls:[],numbers:[]};
  let pos=0;
  const pat=/([ABT]|\*|\d+)\s*((?:\(\s*-?\d+\s*,\s*-?\d+\s*\)\s*)+)/iy;
  while(pos<text.length){
    const sep=/[\s;,]*/y;sep.lastIndex=pos;pos+=sep.exec(text)[0].length;
    if(pos===text.length)break;
    pat.lastIndex=pos;const m=pat.exec(text);
    if(!m)throw Error('Unrecognized config near: '+text.slice(pos,pos+35));
    pos=pat.lastIndex;const type=m[1].toUpperCase();
    const coords=[...m[2].matchAll(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g)].map(x=>[Number(x[1]),Number(x[2])]);
    for(const p of coords)if(!inside(p))throw Error('Cell outside board: ('+key(p)+')');
    if('ABT'.includes(type)&&type.length===1){const k=type.toLowerCase();if(coords.length!==1||result[k])throw Error(type+' must occur once');result[k]=coords[0];}
    else if(type==='*')result.walls.push(...coords);
    else{const v=Number(type);if(!Number.isSafeInteger(v)||v<1)throw Error('Cookie values must be positive safe integers');for(const p of coords)result.numbers.push({p,v});}
  }
  if(!result.a||!result.b)throw Error('A and B required');
  const occupied=new Set();
  for(const p of [...result.walls,...result.numbers.map(n=>n.p)]){if(occupied.has(key(p)))throw Error('Overlapping obstacles at '+key(p));occupied.add(key(p));}
  if(occupied.has(key(result.a))||occupied.has(key(result.b)))throw Error('Cats must start on free cells');
  return Object.freeze({a:freezePoint(result.a),b:freezePoint(result.b),t:result.t?freezePoint(result.t):null,walls:Object.freeze(result.walls.map(freezePoint)),numbers:Object.freeze(result.numbers.map(n=>Object.freeze({p:freezePoint(n.p),v:n.v})))});
}
export function initial(level){return stateOf(level.a,level.b,level.numbers.map(n=>n.v));}
export function won(level,state){return equal(state.a,state.b)&&(!level.t||equal(state.a,level.t));}
export function canonical(level){return ['A('+key(level.a)+')','B('+key(level.b)+')',level.walls.length?'*'+level.walls.map(p=>'('+key(p)+')').join(''):'',...level.numbers.map(n=>n.v+'('+key(n.p)+')'),level.t?'T('+key(level.t)+')':''].filter(Boolean).join(' ');}

/** A single atomic attempted action. Effects are derived from the exact same
 * transition, not used to determine it. No mutable input or animation clock. */
export function attempt(level,state,dir){
  if(!Object.hasOwn(DIRECTIONS,dir))throw new RangeError('Direction must be U, D, L or R');
  if(won(level,state))return {kind:'terminal',state};
  const d=DIRECTIONS[dir],x=plus(state.a,d),y=plus(state.b,[-d[0],-d[1]]);
  const reason=p=>!inside(p)?'edge':level.walls.some(w=>equal(w,p))?'wall':null;
  const blocked={a:reason(x),b:reason(y)};
  if(blocked.a||blocked.b)return {kind:'blocked',state,dir,targets:{a:x,b:y},blocked};
  const index=p=>level.numbers.findIndex((n,i)=>state.vals[i]>0&&equal(n.p,p));
  const i=index(x),j=index(y),vals=[...state.vals];let a=x,b=y;
  if(i>=0&&i===j){a=vals[i]===1?x:state.a;b=state.b;vals[i]=Math.max(0,vals[i]-2);}
  else{if(i>=0){vals[i]--;a=state.a;}if(j>=0){vals[j]--;b=state.b;}}
  const next=stateOf(a,b,vals);
  const hits=[...new Set([i,j].filter(k=>k>=0))].map(k=>({index:k,position:[...level.numbers[k].p],cats:[...(i===k?['a']:[]),...(j===k?['b']:[])],before:state.vals[k],after:vals[k],delta:state.vals[k]-vals[k]}));
  return {kind:'valid',state:next,dir,targets:{a:x,b:y},moved:{a:!equal(a,state.a),b:!equal(b,state.b)},hits,won:won(level,next),meetOffTarget:equal(a,b)&&!won(level,next)};
}
/** Compatibility shape: valid next state or null. Terminal lock matches V3 UI. */
export function step(level,state,dir){const result=attempt(level,state,dir);return result.kind==='valid'?result.state:null;}
