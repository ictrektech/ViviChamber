import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chamberTurn} from './vivibot-turn.mjs';
test('only the idle belonging to our prompt completes a ViviBot turn', async () => {
  const history = [];
  const turn = chamberTurn(async (url, body) => {
    if (url.endsWith('/sessions')) return {sessionId:'ses_test'};
    if (url.endsWith('/prompt')) { assert.equal(body.text,'Hello');return; }
    return [...history].reverse();
  });
  const signal = new AbortController().signal;
  const first = await turn({}, 'Hello',signal);
  history.push({id:'1',type:'idle'}, {id:'2',type:'user',text:'Hello'});
  const poll = await turn(first,undefined,signal);
  assert.equal(poll.messageId,'2');
  assert.ok(poll.pending);
  history.push({id:'3',type:'assistant',content:[{type:'text',text:'ours'}]},{id:'4',type:'idle'},
    {id:'5',type:'user',text:'Other'},{id:'6',type:'assistant',content:[{type:'text',text:'not ours'}]});
  assert.equal((await turn(poll,undefined,signal)).reply,'ours');
  await assert.rejects(turn({id:'ses_test'},'Hello',signal),/busy/);
});
