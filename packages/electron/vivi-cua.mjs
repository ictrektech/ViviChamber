// Only the local desktop process loads the native driver. Never accept a raw tool name or arbitrary arguments.
export function macPermissions(prefs) {
  let accessibility = false;
  let screen = false;
  try { accessibility = prefs.isTrustedAccessibilityClient(false) === true; } catch {}
  try { screen = prefs.getMediaAccessStatus('screen') === 'granted'; } catch {}
  return {accessibility,screen};
}

export function permissionUrl(kind) {
  if (kind === 'screen') return 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';
  if (kind === 'accessibility') return 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';
  throw new Error('Unknown permission');
}

function operation(input) {
  const {tool,pid,window_id,x,y,text,key} = input ?? {};
  if (tool === 'list_windows') return [tool,{}];
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid || !Number.isSafeInteger(window_id) || window_id < 0) return;
  const target = {pid,window_id};
  if (tool === 'get_window_state') return [tool,{...target,include_accessibility_tree:true,include_screenshot:input.include_screenshot === true,max_elements:150}];
  if (tool === 'click' && [x,y].every(v=>Number.isInteger(v) && v >= 0 && v < 65536)) return [tool,{...target,x,y}];
  if (tool === 'type_text' && typeof text === 'string' && text.length && text.length <= 500 && !/[\p{Cc}\p{Cf}]/u.test(text)) return [tool,{...target,text}];
  if (tool === 'press_key' && typeof key === 'string' && /^[a-zA-Z0-9_]{1,24}$/.test(key)) return [tool,{...target,key}];
}

export function createComputerUse({load,permissions,approve}) {
  let controller;
  let driver;
  let busy = false;
  async function enable() {
    if (controller) return;
    driver ??= await load();
    controller = new AbortController();
  }
  function disable() {
    controller?.abort();
    controller = undefined;
  }
  const allowed = (args) => {
    const state = permissions();
    return state.accessibility && (!args.include_screenshot || state.screen);
  };
  async function request(input) {
    const session = controller;
    if (!session) return {status:403,error:'disabled'};
    const op = operation(input);
    if (!op) return {status:400,error:'invalid_operation'};
    const [tool,args] = op;
    if (busy) return {status:409,error:'busy'};
    busy = true;
    try {
      if (!allowed(args)) return {status:403,error:'permission_required'};
      if (!await approve(tool,args) || session.signal.aborted || !allowed(args)) return {status:403,error:'cancelled'};
      const signal = AbortSignal.any([session.signal,AbortSignal.timeout(30000)]);
      const raw = await driver.callTool(tool,JSON.stringify(args),{signal});
      const result = JSON.parse(raw.rawJson);
      if (signal.aborted) return {status:403,error:'cancelled'};
      return {status:result.isError || result.structuredContent?.refusal ? 422 : 200,result};
    } catch {
      return {status:502,error:'driver_failed'};
    } finally { busy = false; }
  }
  return {enable,disable,request,enabled:()=>Boolean(controller)};
}
