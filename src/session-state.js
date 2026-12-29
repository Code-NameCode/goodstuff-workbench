// Retain a newly created session until a server snapshot acknowledges it.
export function reconcileSessions(snapshot,pending){
 const ids=new Set(snapshot.map(s=>s.id));
 for(const id of pending.keys())if(ids.has(id))pending.delete(id);
 return [...pending.values(),...snapshot];
}
