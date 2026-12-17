import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { desktopBots } from './bot-desktop.mjs';
import { createBotRuntime } from './im-bots.mjs';

test('local bot can choose a native model and save without a host, without returning credentials', async t => {
  const home = await mkdtemp(join(tmpdir(), 'bots-'));
  t.after(() => rm(home, {recursive:true,force:true}));
  const storage = {isEncryptionAvailable:()=>true, encryptString:s=>Buffer.from(s), decryptString:b=>b.toString()};
  const invoke = await desktopBots({home, storage, start:false, openCode:async()=>({data:[
    {providerID:'native', modelID:'chat', name:'Friendly', secret:'hidden'},
  ]})});
  const page = await invoke({route:'page',locale:'zh'});
  for (const [,source] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(source);
  const {data:[model]} = await invoke({route:'api/model?types=chat'});
  assert.equal(model.modelID,'chat');
  assert.equal(model.secret,undefined);
  const route = 'vos-bot?channel=telegram';
  await invoke({route,method:'PUT',body:{enabled:true,token:'1234:'+'x'.repeat(25),sender:'12',provider:model.providerID,model:model.modelID}});
  const saved = await invoke({route});
  assert.equal(saved.token,undefined);
  assert.equal(saved.model,'chat');
  await assert.rejects(invoke({route:'api/fs/home'}));
});

test('desktop messages create visible local chats, isolate senders and acknowledge WeChat reimbursement',async t=>{
  const home = await mkdtemp(join(tmpdir(),'chats-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const sent=[], sessions=[];
  const transport={send:async(_,chat,text)=>sent.push(text)};
  const runtime=createBotRuntime({home,isCurrent:async()=>true,openCode:async(path,body)=>{
    if(path==='/api/openchamber/sessions'){
      sessions.push(body);
      return {sessionId:'ses_'+sessions.length,directory:home};
    }
    if(path.includes('/message?')) return [{type:'idle'},{role:'assistant',parts:[{type:'text',text:'local reply'}]}];
  }});
  const settings={sender:'user1',provider:'native',model:'chat'};
  const message={sender:settings.sender,text:'hello',chat:1};
  await runtime.reply('telegram',transport,settings,{...message,sender:'other'},'a');
  assert.equal(sessions.length,0);
  await runtime.reply('telegram',transport,settings,message,'a');
  await runtime.reply('telegram',transport,settings,{...message,text:'/会话'},'a');
  await runtime.reply('wechat',transport,settings,{...message,text:'/报销',chat:{id:'user1',context:'private'}},'b');
  assert.deepEqual(sessions.map(s=>s.projectId),['openchamber:chats','openchamber:chats']);
  assert.equal(sent[0],'local reply');
  assert.match(sent[1],/telegram/);
  assert.match(sent[2],/已收到/);
});
