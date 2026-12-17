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
  const bridge=await startAgentSkills({
    root,hosts:async()=>hosts,approve:async()=>approved,
    reimbursement:fileURLToPath(new URL('../../ictrek.app/runtime/skills/reimbursement/',import.meta.url)),
    call:async(host,path)=>path.includes('app/list') ? {data:[{app_id:appId}]} : {host:host.id,path},
  });
  t.after(async()=>{bridge.close();await rm(root,{recursive:true,force:true});});
  await bridge.refresh();
  const guide=await readFile(join(bridge.dir,'reimbursement','SKILL.md'),'utf8');
  assert.match(guide,/openpyxl/);
  assert.doesNotMatch(guide,/\/usr\/local\/lib\/openchamber|invokes\s+V-Lens/);
  for(const id of ['a','b']) hosts.push({id,name:id,username:'test',password:'encrypted',origin:'https://'+id+'.test'});
  await bridge.refresh();
  async function access(id){
    const name=bridge.nameFor(id,appId);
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
  hosts.pop();
  assert.equal((await fetch(b.url,{headers:b.headers})).status,410);
  await bridge.refresh();
  assert.equal(bridge.nameFor('b',appId),undefined);
});
