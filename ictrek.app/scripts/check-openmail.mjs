// Run with a disposable /data volume in a built VOS image.
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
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
const base='/app/com.ictrek.'+(distribution.endsWith('zcode')?'zcode':'openchamber')+'/_vos/mail/'
async function request(user,input,{agent=false,trusted=true,encoding='',path='rpc',method='POST'}={}) {
  const req = Object.assign(Readable.from(input?[Buffer.from(JSON.stringify(input))]:[]),{
    user,trusted,method,url:base+path,headers:{'accept-encoding':encoding,'content-type':'application/json'}
  })
  const res = {body:'',writeHead(status,headers){this.status=status;this.headers=headers},write(b){this.body+=Buffer.from(b).toString()},end(bytes){this.bytes=bytes}}
  await mail(req,res,'_vos/mail/'+path,agent?user:null)
  return res
}
assert.equal((await request(null,{})).status,401)
assert.equal((await request(alice,{},{trusted:false})).status,403)
const tools=(await request(alice,{action:'help'},{agent:true})).data
for(const tool of ['contacts:create','calendars:list','events:update','draft:send','messages:get'])assert(tools.includes(tool))
const home=await request(alice,null,{method:'GET',path:''})
assert.equal(home.status,200)
assert.match(home.headers['cache-control'], /no-store/)
const files = [...home.body.matchAll(/(?:src|href)="[^"]*?(_nuxt\/[\w.-]+\.js)"/g)].map(match=>match[1])
assert(files.length)
let zipped = false
for (const path of new Set(files)) {
  const opts={method:'GET',path}
  assert.equal((await request(null,null,opts)).status,401)
  const plain=await request(alice,null,opts)
  assert.equal(plain.status,200)
  assert.match(plain.headers['cache-control'], /private, .*immutable/)
  assert(plain.bytes.length)
  const packed=await request(alice,null,{...opts,encoding:'gzip, br'})
  if (packed.headers['content-encoding']==='gzip') {
    assert.deepEqual(gunzipSync(packed.bytes),plain.bytes)
    zipped=true
    break
  }
}
assert(zipped)
assert.match(home.body,/_nuxt/)
const provider=await request(alice,{email:'qa@ictrek.com'},{path:'api/discover'})
assert.equal(provider.status,200)
assert.equal(JSON.parse(provider.body).incoming.host,'imap.qiye.aliyun.com')
assert.deepEqual((await request(alice,{action:'accounts:prepareSend'},{agent:true})).data,
  {status:'configuration_required',step:'add_account'})
const status=user=>request(user,null,{path:'status',method:'GET'})
assert.equal((await status(alice)).data.phase,'setup')
assert.equal((await status(bob)).data.phase,null)
const calendars=await request(bob,{name:'calendar:accounts'},{path:'vivi-review'})
assert.deepEqual(JSON.parse(calendars.body),[])
const workspace=async(user,action,input={})=>{
  const response=await request(user,{name:'workspace',args:[action,input]},{path:'vivi-review'})
  assert.equal(response.status,200)
  return JSON.parse(response.body)
}
assert.equal(await workspace(alice,'microsoft:status'),true)
await workspace(alice,'tasks:create',{sourceId:'local',body:{title:'Private task'}})
assert.equal((await workspace(alice,'tasks:list',{sourceId:'local'})).length,1)
assert.deepEqual(await workspace(bob,'tasks:list',{sourceId:'local'}),[])
await access('vos-skills/openmail/SKILL.md')
for(const path of ['miniskydive','freefall','scripts/miniskydive']) await assert.rejects(access(path),{code:'ENOENT'})
console.log('Vivi Mail: accounts, tenant boundaries, calendar, provider and VOS packaging passed')
process.exit(0)
