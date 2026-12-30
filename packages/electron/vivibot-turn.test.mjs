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
test('the selected model must match the created session before sending',async()=>{
 const model={providerID:'local',modelID:'sample'}
 const turn=chamberTurn(async (path,body)=>{
   if(path.startsWith('/api/model?'))return [model,{...model,enabled:false}]
   if(path.endsWith('/sessions')){
     assert.equal(body.modelID,'sample')
     assert.equal(body.providerID,'local')
     return {sessionId:'test'}
   }
   if(path==='/api/session/test')return {model:{providerID:'other',id:'sample'}}
   assert.fail('should never send')
 })
 const list=await turn.models()
 assert.equal(list.length,1)
 await assert.rejects(turn({},'hi',new AbortController().signal,list[0].value),/mismatch/)
})

test('shows current session text before idle and reconciles history without re-submitting',async()=>{
  const history=[],updates=[]
  let push, sent=0
  const turn=chamberTurn(async(path,body)=>{
    if(path.endsWith('/sessions'))return {sessionId:'ours'}
    if(path.endsWith('/prompt')){
      sent++
      history.push({id:'u',type:'user',text:body.text})
      return
    }
    return history.slice().reverse()
  },async(signal,receive)=>{push=receive})
  const abort=new AbortController()
  const state=await turn({},'hello',abort.signal,undefined,value=>{if(value)updates.push(value)})
  const emit=(sessionID,delta,type='session.text.delta')=>push({payload:{type,data:{sessionID,delta,assistantMessageID:'a'}}})
  emit('other','foreign')
  emit('ours','private','session.reasoning.delta')
  emit('ours','first')
  emit('ours',' second')
  assert.deepEqual(updates,['first','first second'])
  history.push({type:'assistant',id:'a',content:[{type:'text',text:'first second third'}]})
  const pending=await turn(state,undefined,abort.signal)
  assert.ok(pending.pending)
  assert.equal(pending.reply,'first second third')
  history.push({type:'idle',id:'i'})
  assert.equal((await turn(pending,undefined,abort.signal)).reply,'first second third')
  abort.abort()
  emit('ours','late')
  assert.equal(updates.length,2)
  assert.equal(sent,1)
})
