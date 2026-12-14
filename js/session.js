import {initial, attempt, won} from './engine.js';
export const SESSION_SCHEMA=1;
/** Holds an immutable state history. A blocked input never creates undo history.
 * Saving stores the valid path only; restore deterministically replays it.
 * Telemetry of all attempts is a separate concern (D06). */
export function createSession(level, snapshot=null){
  const {layout}=level;
  let history=[initial(layout)], path=[];
  const current=()=>history.at(-1);
  const move=dir=>{
    const result=attempt(layout,current(),dir);
    if(result.kind==='valid'){history.push(result.state);path.push(dir);}
    return result;
  };
  const undo=()=>{if(path.length===0)return false;history.pop();path.pop();return true;};
  const restart=()=>{history=[initial(layout)];path=[];return current();};
  const serialize=()=>({schema:SESSION_SCHEMA,levelId:level.id,levelVersion:level.version,config:level.config,path:[...path]});
  if(snapshot!==null){
    if(!snapshot||snapshot.schema!==SESSION_SCHEMA||snapshot.levelId!==level.id||snapshot.levelVersion!==level.version||snapshot.config!==level.config||!Array.isArray(snapshot.path))throw Error('Incompatible session snapshot');
    for(const dir of snapshot.path){if(move(dir).kind!=='valid')throw Error('Invalid saved action');}
  }
  return Object.freeze({get state(){return current();},get canUndo(){return path.length>0;},get completed(){return won(layout,current());},move,undo,restart,serialize});
}
