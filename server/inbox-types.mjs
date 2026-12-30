// Keep historical notifications usable without treating them as approvals.
export const isInboxUpdate=item=>['run','artifact'].includes(item.kind);
export const needsInboxReview=item=>!item.dismissedAt&&!isInboxUpdate(item)&&item.status==='pending';
export const unreadInboxUpdate=item=>!item.dismissedAt&&isInboxUpdate(item)&&['pending','unread'].includes(item.status);
export const canClearInboxItem=item=>!item.dismissedAt&&(item.kind==='failure'||!needsInboxReview(item));
export function inboxCounts(items=[]){
 return {review:items.filter(item=>needsInboxReview(item)&&!item.seenAt).length,updates:items.filter(unreadInboxUpdate).length};
}
