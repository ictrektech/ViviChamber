// VOS gateway. Only authenticated UI sessions may answer an Agent prompt.
import { fork } from 'node:child_process';
import { mkdir, chown, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function mailGateway({ distribution, sessionFor, browserOriginAllowed, json }) {
  const root = join(distribution, 'openmail');
  const processes = new Map();
  async function open(uid) {
    if (!Number.isSafeInteger(uid) || uid < 20000 || uid >= 65536) throw Error('Invalid user');
    const home = join('/data/openmail', String(uid));
    // Tenant agents cannot read the mail service key, mailbox or browser approvals.
    const owner = 65536 + uid;
    await mkdir('/data/openmail', {recursive:true,mode:0o711});
    await mkdir(home, {recursive:true,mode:0o700});
    await chown(home, owner, owner);
    const child = fork(join(root, 'out/main/index.js'), [], {
      execPath:join(root,'node'), uid:owner,gid:owner, cwd:home,execArgv:[],
      env:{HOME:home,LANG:'C.UTF-8',NODE_ENV:'production'},
      stdio:['ignore','ignore','ignore','ipc'],
    });
    const pending = new Map();
    let idle;
    function finish() {
      clearTimeout(idle);
      processes.delete(uid);
      for (const reject of pending.values()) reject({error:'service_unavailable'});
    }
    child.on('error', finish);
    child.once('exit',finish);
    child.on('message',({id,...result})=>pending.get(id)?.(result));
    return (input)=>new Promise(resolve=>{
      const id = randomUUID();
      if (input.name!=='mail:preview' || !idle) {
        clearTimeout(idle);
        idle = setTimeout(()=>child.kill(), 30*60*1000);
      }
      const timer = setTimeout(()=>pending.get(id)?.({error:'timeout'}),210000);
      pending.set(id,result=>{clearTimeout(timer);pending.delete(id);resolve(result)});
      child.send({id,input},err=>{if(err)pending.get(id)?.({error:'service_unavailable'})});
    });
  }
  return async function mail(req,res,path,agentRecord) {
    const record = agentRecord || sessionFor(req)?.record;
    if (!record) return json(res,401,{error:'vos_session_required'});
    if (!agentRecord && req.method==='GET' && path==='_vos/mail/status') {
      const call = await processes.get(record.uid);
      if (!call) return json(res,200,{phase:null});
      const {value} = await call({name:'mail:preview'});
      return json(res,200,{phase:value?.phase??null});
    }
    if (!agentRecord && req.method==='GET') {
      const file = path.slice('_vos/mail/'.length) || 'index.html';
      const type={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf'}[file.split('.').at(-1)];
      if (!type || !/^(?:assets\/)?[a-zA-Z0-9._-]+$/.test(file)) return json(res,404,{error:'not_found'});
      const bytes = await readFile(join(root,'out/renderer',file)).catch(()=>null);
      if (!bytes) return json(res,404,{error:'not_found'});
      res.writeHead(200,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"frame-ancestors 'self'; object-src 'none'; base-uri 'none'"});
      return res.end(bytes);
    }
    if (req.method!=='POST' || path!=='_vos/mail/rpc') return json(res,405,{error:'post_required'});
    if (req.headers['content-type']!=='application/json' || (!agentRecord && !browserOriginAllowed(req)))
      return json(res,403,{error:'denied'});
    const chunks=[];
    let length=0;
    for await (const b of req) {
      if ((length+=b.length)>1048576) return json(res,413,{error:'too_large'});
      chunks.push(b);
    }
    let value;
    try {value=JSON.parse(Buffer.concat(chunks).toString())}
    catch {return json(res,400,{error:'invalid_json'})}
    if (!value || typeof value!=='object' || (!agentRecord && typeof value.name!=='string'))
      return json(res,400,{error:'invalid_request'});
    const {uid}=record;
    if (!processes.has(uid)) processes.set(uid,open(uid).catch(err=>{processes.delete(uid);throw err}));
    const request = await processes.get(uid);
    const active = ()=>agentRecord || sessionFor(req)?.record.uid===uid;
    if (!active()) return json(res,401,{error:'vos_session_required'});
    const result=await request(agentRecord ? {agent:value} : {name:value.name,args:value.args});
    if (!active()) return json(res,401,{error:'vos_session_required'});
    if (result.error) return json(res, ['timeout','operation_failed','service_unavailable'].includes(result.error)?502:400,result);
    return json(res,200,agentRecord?result.value:result);
  };
}
