import {parse, canonical, initial, won, equal} from './engine.js';
/** Product data boundary, not a modification of V3. T on a cookie is allowed. */
export function loadLevel(record){
  if(!record || typeof record.id!=='string' || !/^[A-Za-z0-9_-]+$/.test(record.id) || !((Number.isSafeInteger(record.version)&&record.version>=1)||(typeof record.version==='string'&&/^(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})$/.test(record.version))))throw Error('Invalid level ID/version');
  const layout=parse(record.config);
  if(equal(layout.a,layout.b)||won(layout,initial(layout)))throw Error('Cats must start apart');
  if(layout.t&&layout.walls.some(w=>equal(w,layout.t)))throw Error('Target cannot be a hole');
  if(layout.numbers.some(n=>n.v>6))throw Error('Only 1–6 cookies fit approved art');
  return Object.freeze({id:record.id,version:record.version,config:canonical(layout),layout});
}
export function loadCatalog(records){
  if(!Array.isArray(records))throw Error('Catalog must be an array');
  const levels=records.map(loadLevel);
  if(new Set(levels.map(l=>l.id)).size!==levels.length)throw Error('Duplicate level ID');
  if(new Set(levels.map(l=>l.config)).size!==levels.length)throw Error('Duplicate canonical configuration');
  return Object.freeze(levels);
}
