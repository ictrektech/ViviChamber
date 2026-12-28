import { createHash } from 'node:crypto';

export const workspaceApp = 'com.ictrek.openchamber';
const callback = 'https://app.vos-platform.internal/callback';

function port(value, fallback) {
  const raw = String(value ?? '').trim() || String(fallback);
  if (!/^[1-9]\d{0,4}$/.test(raw) || Number(raw) > 65535) throw new Error('Invalid VOS port.');
  return Number(raw);
}

export function vosAccount(items, origin, username, password, editId) {
  const match = items.find(h => h.origin === origin && h.username === username);
  const existing = editId ? items.find(h => h.id === editId) : match;
  if (!username.trim() || (!password && !(editId && existing?.username === username && existing?.password)) ||
      (editId && (!existing || existing.origin !== origin ||
        (match && match !== existing)))) throw new Error('Enter valid VOS credentials.');
  return existing;
}

export function vosAccess({sshPort, debugPort, sshUser}) {
  const user = String(sshUser ?? '').trim();
  if (user && !/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(user)) throw new Error('Invalid SSH user.');
  return {sshPort: port(sshPort,22), debugPort: port(debugPort,1182), sshUser:user};
}

export function sshTarget(host) {
  const {sshPort,sshUser} = vosAccess(host);
  if (!sshUser) throw new Error('Invalid SSH user.');
  const hostname = new URL(host.origin).hostname.replace(/^\[|\]$/g,'');
  if (!/^[a-z0-9:][a-z0-9.:-]*$/i.test(hostname)) throw new Error('Invalid SSH host.');
  return ['-p', String(sshPort), sshUser + '@' + hostname];
}

export function vosOrigin(input, webPort) {
  const address = String(input ?? '').trim();
  const supplied = address.includes('://');
  const url = new URL(supplied ? address : 'https://' + address);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Enter a VOS IP address or HTTPS origin.');
  }
  if (webPort) url.port = String(port(webPort,1180));
  else if (!supplied && !url.port && !/:443$/.test(address)) url.port = '1180';
  if (url.port === '0') throw new Error('Invalid VOS port.');
  return url.origin;
}

export function certFingerprint(pem) {
  const bytes = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64');
  return createHash('sha256').update(bytes).digest('hex');
}

export async function vosRequest(transport, origin, route, { token, json, form, expectJson = true } = {}) {
  if (!route.startsWith('/') || route.startsWith('//')) throw new Error('Invalid VOS API route.');
  const url = new URL(route, origin);
  if (url.origin !== origin) throw new Error('Invalid VOS API origin.');
  const headers = new Headers({ Accept: 'application/json' });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (json !== undefined) headers.set('Content-Type', 'application/json');
  const response = await transport(url.href, {
    method: json !== undefined || form ? 'POST' : 'GET',
    redirect: 'error',
    headers,
    body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('VOS HTTP ' + response.status);
  if (!expectJson) return true;
  const body = await response.json();
  if (body?.code !== undefined && body.code !== 0) throw new Error('VOS error ' + String(body.code).slice(0, 40));
  return body;
}

export function vosOAuthRequest(request, kind) {
  const text = (name, pattern) => {
    const value = request?.[name];
    if (typeof value !== 'string' || !pattern.test(value)) throw new Error('Invalid VOS OAuth request.');
    return value;
  };
  if (request?.client_id !== workspaceApp) throw new Error('Invalid VOS OAuth client.');
  const identifier = /^[A-Za-z0-9._~-]{16,2048}$/;
  if (kind === 'authorize') return {
    client_id: workspaceApp, response_type: 'code', redirect_uri: callback, scope: 'openid profile email',
    state: text('state', identifier), nonce: text('nonce', identifier),
    code_challenge: text('code_challenge', /^[A-Za-z0-9_-]{43}$/), code_challenge_method: 'S256',
  };
  if (kind === 'token') return new URLSearchParams({
    grant_type: 'authorization_code', client_id: workspaceApp, redirect_uri: callback,
    code: text('code', /^[A-Za-z0-9._~-]{8,2048}$/), code_verifier: text('code_verifier', /^[A-Za-z0-9._~-]{43,128}$/),
  });
  throw new Error('Invalid VOS OAuth operation.');
}

// Run only in the verified VOS top frame. Let VOS manage its encrypted
// storage, route permissions and token refresh. Never embed a saved password.
export function sidebarSignIn(origin, username, { access_token, refresh_token, expires_in }) {
  if (!access_token || !username) throw new Error('VOS_LOGIN_REQUIRED');
  const args = JSON.stringify([origin, username, access_token, refresh_token, expires_in]);
  return `(async ([origin, username, token, refresh, expires]) => {
    const loginPage = () => window === top && location.origin === origin &&
      location.pathname === '/' && !location.search && /^#\\/auth\\/login(?:[?]|$)/.test(location.hash);
    for (let i = 0; i < 160; i++) {
      const globals = document.querySelector('#app')?.__vue_app__?.config.globalProperties;
      const stores = globals?.$pinia?._s;
      const access = stores?.get('core-access');
      if (loginPage() && access?.setTokenSet && globals.$router) {
        await globals.$router.isReady();
        if (!loginPage()) return false;
        access.setTokenSet(token, refresh, expires);
        await globals.$router.replace('/');
        return location.origin === origin && !location.hash.startsWith('#/auth/') &&
          stores.get('core-user')?.userInfo?.username === username;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
  })(${args})`;
}
