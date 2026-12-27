// Keep historical notifications usable without treating them as approvals.
export const isInboxUpdate=item=>['run','artifact'].includes(item.kind);
export const needsInboxReview=item=>!isInboxUpdate(item)&&item.status==='pending';
export const unreadInboxUpdate=item=>isInboxUpdate(item)&&['pending','unread'].includes(item.status);
export function inboxCounts(items=[]){
 return {review:items.filter(item=>needsInboxReview(item)&&!item.seenAt).length,updates:items.filter(unreadInboxUpdate).length};
}
