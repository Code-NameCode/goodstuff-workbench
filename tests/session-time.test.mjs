import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionAge,byActivity} from '../src/session-time.mjs';

test('recent sessions use last activity and full week boundaries',()=>{
 const clock=Date.parse('2026-12-27T12:00:00Z');
 const ago=minutes=>new Date(clock-minutes*60_000).toISOString();
 assert.equal(sessionAge(ago(10080-1),clock).includes('week'),false);
 assert.equal(sessionAge(ago(10080),clock),'1 week ago');
 assert.equal(sessionAge(ago(20160),clock),'2 weeks ago');
 assert.equal(sessionAge(ago(30240),clock),'3 weeks ago');
 const sessions=[{id:'older',created:ago(100),updated:ago(30)},{id:'newer',created:ago(20),updated:ago(10)}];
 assert.deepEqual(byActivity(sessions).map(session=>session.id),['newer','older']);
});
