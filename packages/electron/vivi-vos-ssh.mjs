import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, isAbsolute} from 'node:path';
import {sshTarget} from './vivi-vos-client.mjs';

const health = 'uptime && df -Pk / && free -m';
export function sshCommand(action, name) {
  if (action === 'health') return health;
  if (action === 'containers') return 'docker ps -a --format "{{.Names}} {{.Status}}"';
  if (action === 'failed') return 'systemctl --failed --no-pager --plain';
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/.test(name)) return;
  if (action === 'restart-container') return 'docker restart ' + name;
  if (action === 'start-container') return 'docker start ' + name;
  if (action === 'restart-service' && name.endsWith('.service')) return 'systemctl --no-ask-password restart ' + name;
}

export function createSshSessions({askpass, blocked, run=promisify(execFile), ttl=1800000}) {
  const sessions = new Map();
  function disconnect(id) {
    const entry = sessions.get(id);
    if (!entry) return;
    sessions.delete(id);
    clearTimeout(entry.timer);
    entry.controller.abort();
    entry.password = '';
  }
  async function execute(entry, command) {
    const {key, controller} = entry;
    const args = ['-F','none','-T','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=8',
      '-o','ClearAllForwardings=yes','-o','ForwardAgent=no','-o','NumberOfPasswordPrompts=1',
      '-o','PreferredAuthentications='+(entry.password && !key ? 'password' : 'publickey')];
    if (key) args.push('-i',key,'-o','IdentitiesOnly=yes');
    const env = Object.fromEntries(['PATH','HOME','SSH_AUTH_SOCK','USERPROFILE','SystemRoot','SYSTEMROOT','TEMP','TMP','ComSpec','PATHEXT']
      .filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
    let dir;
    try {
      if (entry.password) {
        dir = await mkdtemp(join(tmpdir(),'vivi-ssh-'));
        const {askpassPath} = await askpass(dir);
        Object.assign(env,{SSH_ASKPASS:askpassPath,SSH_ASKPASS_REQUIRE:'force',DISPLAY:':0',OPENCHAMBER_SSH_ASKPASS_VALUE:entry.password});
      } else args.push('-o','BatchMode=yes');
      if (blocked() || controller.signal.aborted) throw new Error('SSH unavailable');
      const {stdout} = await run('ssh',[...args,...entry.target,command],{
        env,timeout:45000,signal:controller.signal,windowsHide:true,maxBuffer:65536,
      });
      return stdout;
    } finally {
      if (dir) await rm(dir,{recursive:true,force:true});
    }
  }
  return {
    disconnect,
    async connect(host,{key='',password=''}) {
      const target = sshTarget(host);
      if (typeof key !== 'string' || (key && !isAbsolute(key)) || typeof password !== 'string' || /[\0\r\n]/.test(password)) return false;
      disconnect(host.id);
      const entry = {target,key,password,controller:new AbortController()};
      sessions.set(host.id,entry);
      entry.timer = setTimeout(()=>disconnect(host.id),ttl);
      entry.timer.unref();
      try {
        await execute(entry,'true');
        if (sessions.get(host.id) !== entry) return false;
        entry.ready = true;
        return true;
      } catch {
        if (sessions.get(host.id) === entry) disconnect(host.id);
        return false;
      }
    },
    async request(host, command, confirm) {
      const entry = sessions.get(host.id);
      if (!entry?.ready || blocked() || entry.target.join(' ') !== sshTarget(host).join(' ')) return {status:409,error:'ssh_login_required'};
      if (!await confirm() || entry !== sessions.get(host.id)) return {status:403,error:'cancelled'};
      try { return {status:200,output:await execute(entry,command)}; }
      catch { return {status:502,error:'ssh_failed_check_status_before_retry'}; }
    },
  };
}
