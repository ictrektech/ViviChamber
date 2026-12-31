// VOS gateway. Only authenticated UI sessions may answer an Agent prompt.
import { fork } from 'node:child_process';
import { mkdir, chown, chmod, stat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function mailGateway({ distribution, sessionFor, browserOriginAllowed, json }) {
  const root = join(distribution, 'openmail');
  const processes = new Map();
  const base = '/app/com.ictrek.'+(distribution.endsWith('zcode')?'zcode':'openchamber')+'/_vos/mail/';
  async function open(uid) {
    if (!Number.isSafeInteger(uid) || uid < 20000 || uid >= 65536) throw Error('Invalid user');
    const home = join('/data/openmail', String(uid));
    // Tenant agents cannot read the mail service key, mailbox or browser approvals.
    const owner = 65536 + uid;
    // SQLite resolves the absolute path even when the worker starts inside home.
    // Give only the mail group traversal of a private, root-owned VOS volume.
    const mailGroup = 65536;
    const volume = await stat('/data');
    if (volume.uid === 0 && (volume.mode & 0o777) === 0o700) {
      await chown('/data', 0, mailGroup);
      await chmod('/data', 0o710);
    }
    await mkdir('/data/openmail', {recursive:true,mode:0o711});
    await mkdir(home, {recursive:true,mode:0o700});
    await chown(home, owner, owner);
    const child = fork(join(root, 'service.mjs'), [], {
      execPath:join(root,'node'), uid:owner,gid:mailGroup, cwd:home,execArgv:[],
      env:{NUXT_APP_BASE_URL:base,HOME:home,
        VIVI_MAIL_MICROSOFT_CLIENT_ID:process.env.VIVI_MAIL_MICROSOFT_CLIENT_ID,
        LANG:'C.UTF-8',NODE_ENV:'production'},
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
    const endpoint=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{child.kill();reject(Error('startup_timeout'));},45000);
      child.once('exit',()=>{clearTimeout(timeout);reject(Error('startup_failed'));});
      child.once('message',data=>{clearTimeout(timeout);if(data.ready)resolve(data);else reject(Error('invalid_start'));});
    });
    const touch=()=>{
      clearTimeout(idle);
      idle=setTimeout(()=>child.kill(),30*60*1000);
    };
    touch();
    const call=(input)=>new Promise(resolve=>{
      const id = randomUUID();
      if (input.name!=='mail:preview' || !idle) {
        clearTimeout(idle);
        idle = setTimeout(()=>child.kill(), 30*60*1000);
      }
      const timer = setTimeout(()=>pending.get(id)?.({error:'timeout'}),210000);
      pending.set(id,result=>{clearTimeout(timer);pending.delete(id);resolve(result)});
      child.send({id,input},err=>{if(err)pending.get(id)?.({error:'service_unavailable'})});
    });
    return Object.assign(call,{endpoint,touch});
  }
  return async function mail(req,res,path,agentRecord) {
    const record = agentRecord || sessionFor(req)?.record;
    if (!record) return json(res,401,{error:'vos_session_required'});
    // Only the flat, fingerprinted build output is independent of the tenant.
    const asset = !agentRecord && req.method === 'GET' &&
      /^_vos\/mail\/_nuxt\/((?:[\w.-]+\.)?[\w-]{8,}\.(js|css))$/.exec(path);
    if (asset) {
      const file = join(root, 'public', '_nuxt', asset[1]);
      const gzip = (req.headers['accept-encoding'] || '').split(',').some(value =>
        /^gzip$/i.test(value.trim()));
      const read = async file => {
        try { return await readFile(file); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      };
      const compressed = gzip && await read(file + '.gz');
      const bytes = compressed || await read(file);
      if (!bytes) return json(res,404,{error:'not_found'});
      res.writeHead(200, {
        'content-type': asset[2] === 'js' ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
        'cache-control': 'private, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff', 'vary': 'Accept-Encoding',
        ...(compressed ? {'content-encoding':'gzip'} : {}),
      });
      return res.end(bytes);
    }
    if (!agentRecord && req.method==='GET' && path==='_vos/mail/status') {
      const call = await processes.get(record.uid);
      if (!call) return json(res,200,{phase:null});
      const {value} = await call({name:'mail:preview'});
      return json(res,200,{phase:value?.phase??null});
    }
    const {uid}=record;
    if(!agentRecord && !['GET','HEAD'].includes(req.method) && !browserOriginAllowed(req))
      return json(res,403,{error:'denied'});
    const chunks=[];
    let length=0;
    for await(const b of req) {
      if((length+=b.length)>(agentRecord?24117248:41943040))return json(res,413,{error:'too_large'});
      chunks.push(b);
    }
    if(!processes.has(uid))processes.set(uid,open(uid).catch(err=>{processes.delete(uid);throw err}));
    const call=await processes.get(uid);
    const active=()=>agentRecord||sessionFor(req)?.record.uid===uid;
    if(!active())return json(res,401,{error:'vos_session_required'});
    const body=Buffer.concat(chunks)
    if(agentRecord){
      let agent;
      try {agent=JSON.parse(body.toString())}catch{return json(res,400,{error:'invalid_json'})}
      const result=await call({agent});
      return json(res,result.error?400:200,result.error?result:result.value);
    }
    call.touch();
    const {origin,token}=call.endpoint;
    const url=new URL(req.url,origin);
    if(url.origin!==origin||!url.pathname.startsWith(base))return json(res,404,{error:'not_found'});
    const headers={'x-vivi-key':token,origin,'sec-fetch-site':'same-origin',accept:req.headers.accept||'*/*'};
    for(const name of ['content-type','x-timezone','accept-language'])if(req.headers[name])headers[name]=req.headers[name];
    const upstream=await fetch(url,{method:req.method,headers,body:length?body:undefined,redirect:'manual'});
    if(!active())return json(res,401,{error:'vos_session_required'});
    const response={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-frame-options':'SAMEORIGIN'};
    for(const key of ['content-type','content-disposition','content-security-policy','referrer-policy'])
      if(upstream.headers.has(key))response[key]=upstream.headers.get(key);
    res.writeHead(upstream.status,response);
    if(upstream.body)for await(const chunk of upstream.body)res.write(chunk);
    res.end();
  };
}
