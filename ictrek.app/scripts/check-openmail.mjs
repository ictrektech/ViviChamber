// Run with a disposable /data volume in a built VOS image.
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { access } from 'node:fs/promises'
import { mailGateway } from './openmail.mjs'
const distribution = process.cwd()
const alice = {uid:20001}, bob = {uid:20002}
const mail = mailGateway({
  distribution,
  sessionFor:req=>req.user && {record:req.user},
  browserOriginAllowed:req=>req.trusted,
  json(res,status,data){res.status=status;res.data=data},
})
async function request(user,input,{agent=false,trusted=true}={}) {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(input))]),{
    user,trusted,method:'POST',headers:{'content-type':'application/json'}
  })
  const res = {}
  await mail(req,res,'_vos/mail/rpc',agent?user:null)
  return res
}
const list = {name:'accounts:list'}
assert.equal((await request(null,list)).status,401)
assert.equal((await request(alice,list,{trusted:false})).status,403)
assert.deepEqual((await request(alice,list)).data.value,[])
const tools=(await request(alice,{action:'help'},{agent:true})).data
assert(tools.includes('draft:send') && tools.includes('messages:get'))
assert.deepEqual((await request(alice,{action:'accounts:prepareSend'},{agent:true})).data,
  {status:'configuration_required',step:'add_account'})
const decision=request(alice,{action:'accounts:test',args:[{email:'test@ictrek.com'}]},{agent:true})
const preview = {name:'mail:preview'}
let prompt
for(let n=0;n<50 && !prompt;n++) {
  await new Promise(r=>setTimeout(r,60))
  prompt=(await request(alice,preview)).data.value
}
assert.equal(prompt.imap.host,'imap.qiye.aliyun.com')
assert.equal(prompt.smtp.port,465)
assert.equal((await request(bob,preview)).data.value,null)
await request(alice,{name:'mail:answer',args:[prompt.id,null]})
assert.equal((await decision).data.status,'cancelled')
await access('vos-skills/openmail/SKILL.md')
for(const path of ['miniskydive','freefall','scripts/miniskydive']) await assert.rejects(access(path),{code:'ENOENT'})
console.log('OpenMail: accounts, tenant boundaries, approval, provider and VOS packaging passed')
process.exit(0)
