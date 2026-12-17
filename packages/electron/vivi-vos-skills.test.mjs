import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startAgentSkills } from './vivi-vos-skills.mjs';

test('local skills stay available without VOS and host access is isolated and revocable',async t=>{
  const root=await mkdtemp(join(tmpdir(),'agent-'));
  const appId='com.ictrek.hybrag';
  const hosts=[];
  let approved=false;
  const repairs=[];
  let confirm=false;
  const bridge=await startAgentSkills({
    root,hosts:async()=>hosts,approve:async()=>approved,
    ssh:{request:async(host,command,confirm)=>await confirm()?{status:200,output:host.id+' '+command}:{status:403}},
    approveSsh:async()=>approved,
    reimbursement:fileURLToPath(new URL('../../ictrek.app/runtime/skills/reimbursement/',import.meta.url)),
    approveRepair:async(host,target,operation)=>confirm && host.id==='b' && ['p2p:sample:user','other',appId].includes(target) && Boolean(operation),
    call:async(host,path,options)=>{
      if(options?.json && path.startsWith('/v1000/')) {
        repairs.push([host.id,path,options.json]);
        return {data:{task_id:'task',actions_failed:1,actions_applied:2}};
      }
      if(path.includes('p2p_access')) return {data:{sessions:[{session_id:'p2p:sample:user',secret:'private'}]}};
      return path.includes('app/list') ? {data:[{app_id:appId}]} : {host:host.id,path};
    },
  });
  t.after(async()=>{bridge.close();await rm(root,{recursive:true,force:true});});
  await bridge.refresh();
  const guide=await readFile(join(bridge.dir,'reimbursement','SKILL.md'),'utf8');
  assert.match(guide,/openpyxl/);
  assert.doesNotMatch(guide,/\/usr\/local\/lib\/openchamber|invokes\s+V-Lens/);
  for(const id of ['a','b']) hosts.push({id,name:id,username:'test',password:'encrypted',origin:'https://'+id+'.test'});
  await bridge.refresh();
  async function access(id,app=appId){
    const name=bridge.nameFor(id,app);
    const config=await readFile(join(root,name+'.curl'),'utf8');
    const skill=await readFile(join(bridge.dir,name,'SKILL.md'),'utf8');
    return {url:skill.match(/http:\/\/127\.0\.0\.1:\d+\/vivi-[\w-]+/)[0],headers:{authorization:config.match(/Bearer \w+/)[0]}};
  }
  const a=await access('a'),b=await access('b');
  assert.equal((await fetch(a.url,{headers:b.headers})).status,403);
  assert.equal((await fetch(a.url,{headers:a.headers})).status,403);
  approved=true;
  const result=await fetch(b.url,{headers:b.headers,method:'POST',body:JSON.stringify({query:'sample',knowledge_base_ids:['test']})});
  assert.deepEqual(await result.json(),{host:'b',path:'/app/com.ictrek.hybrag/api/v1/knowledge-search'});
  const diag=await access('b',null);
  const snapshot=await (await fetch(diag.url+'/status',{headers:diag.headers})).json();
  assert.deepEqual(snapshot.p2p.sessions,[{session_id:'p2p:sample:user'}]);
  const post=(target,path,session='p2p:sample:user')=>fetch(target.url+'/'+path,{method:'POST',headers:{...target.headers,'x-session-id':session}});
  assert.equal((await post(b,'restart')).status,403);
  confirm=true;
  assert.equal((await post(a,'restart')).status,403);
  assert.equal((await post(diag,'restart-p2p','other')).status,404);
  assert.equal((await post(diag,'restart-p2p')).status,200);
  assert.equal((await post(b,'restart')).status,200);
  assert.equal((await (await post(b,'reconcile')).json()).actions_failed,1);
  assert.deepEqual(repairs,[
    ['b','/v1000/system/p2p_access/restart',{session_id:'p2p:sample:user'}],
    ['b','/v1000/app/restart_async',{app_id:appId}],
    ['b','/v1000/app/exposed_path/reconcile',{app_id:appId,full:false}],
  ]);
  hosts.pop();
  assert.equal((await post(b,'restart')).status,410);
  assert.equal((await fetch(b.url,{headers:b.headers})).status,410);
  await bridge.refresh();
  assert.equal(bridge.nameFor('b',appId),undefined);
  hosts.push({id:'ssh',name:'lab',origin:'https://lab.test:8443',sshUser:'user',sshPort:2222});
  await bridge.refresh();
  assert.equal(bridge.nameFor('ssh',null),undefined);
  Object.assign(hosts.at(-1),{username:'admin',password:'encrypted'});
  await bridge.refresh();
  const only=await access('ssh',null);
  const restart=()=>fetch(only.url+'/ssh',{method:'POST',headers:{...only.headers,'x-ssh-action':'restart-container','x-ssh-name':'demo'}});
  approved=false;
  assert.equal((await restart()).status,403);
  approved=true;
  assert.deepEqual(await (await restart()).json(),{output:'ssh docker restart demo'});
  assert.equal((await fetch(only.url+'/ssh',{headers:only.headers})).status,200);
});
