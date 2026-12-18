import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startAgentSkills } from './vivi-vos-skills.mjs';

test('local skills stay available without VOS and host access is isolated and revocable',async t=>{
  const root=await mkdtemp(join(tmpdir(),'agent-'));
  const appId='com.ictrek.hybrag';
  const hosts=[];
  let approved=false;
  const repairs=[];
  let confirm=false;
  const bridge=await startAgentSkills({
    computerUse:{request:async (input,source)=>({status:200,tool:input.tool,source})},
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
  const localGuide=await readFile(join(bridge.dir,'computer-use','SKILL.md'),'utf8');
  const url=localGuide.match(/http:\/\/127\.0\.0\.1:\d+\/computer-use/)[0];
  const authorization=(await readFile(join(root,'computer-use.curl'),'utf8')).match(/Bearer [a-f0-9]+/)[0];
  const body=JSON.stringify({tool:'list_windows'});
  assert.equal((await fetch(url,{method:'POST',body})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{authorization,origin:'https://example.test'},body})).status,403);
  assert.deepEqual(await (await fetch(url,{method:'POST',headers:{authorization},body})).json(),{tool:'list_windows'});
  const plugin=(await import(pathToFileURL(join(bridge.pluginDir,'index.js')).href)).default;
  let prompt, tool;
  await plugin.setup({session:{hook:(name,fn)=>{prompt=fn;}},tool:{transform:fn=>fn({add:t=>{tool=t;}})}});
  const local={sessionID:'local',messageID:'123'};
  prompt(local);
  const reply=await tool.execute({tool:'list_windows',sessionID:'fake'}, {sessionID:'local'});
  assert.deepEqual(JSON.parse(reply.content).source,local);
  assert.equal((await fetch(url.replace('computer-use','desktop-tool'),{method:'POST',headers:{authorization},body})).status,403);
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
  const sshDir=join(bridge.dir,bridge.nameFor('ssh',null).replace('vivi-vos-host-','vivi-ssh-'));
  const sshGuide=await readFile(join(sshDir,'SKILL.md'),'utf8');
  assert.match(sshGuide,/SSH 运维 Maintenance · user@lab.test:2222/);
  assert.ok(sshGuide.includes(only.url+'/ssh'));
  const restart=()=>fetch(only.url+'/ssh',{method:'POST',headers:{...only.headers,'x-ssh-action':'restart-container','x-ssh-name':'demo'}});
  approved=false;
  assert.equal((await restart()).status,403);
  approved=true;
  assert.deepEqual(await (await restart()).json(),{output:'ssh docker restart demo'});
  assert.equal((await fetch(only.url+'/ssh',{headers:only.headers})).status,200);
  hosts.at(-1).sshUser='';
  await bridge.refresh();
  await assert.rejects(readFile(join(sshDir,'SKILL.md')), {code:'ENOENT'});
  assert.equal((await restart()).status,403);
});
