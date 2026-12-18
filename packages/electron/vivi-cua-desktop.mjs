import {localChatPolicy} from './vivi-cua-plugin.mjs';
import {app,dialog,shell,systemPreferences} from 'electron';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createComputerUse,macPermissions,permissionUrl} from './vivi-cua.mjs';

export const chatPolicy = localChatPolicy();
const mac = process.platform === 'darwin';
const nativeModule = file => pathToFileURL(join(process.resourcesPath,'vivi-cua','node_modules','@trycua','cua-driver','dist',file)).href;
const permissions = () => mac ? macPermissions(systemPreferences) : {accessibility:true,screen:true};
export const computerUse = createComputerUse({
  permissions, claim: chatPolicy.claim,
  openSafari: mac ? () => promisify(execFile)('/usr/bin/open', ['-b', 'com.apple.Safari'], {timeout:10000}) : undefined,
  async load() {
    const {CuaDriver} = await import(nativeModule('index.js'));
    return CuaDriver.create(undefined);
  },
  async approve(tool,args) {
    const zh = app.getLocale().startsWith('zh');
    const message = {
      open_safari:zh?'允许打开 Safari？':'Open Safari?',
      list_windows:zh?'允许列出本机窗口和标题？':'List local windows and titles?',
      get_window_state:args.include_screenshot ? (zh?'允许读取窗口内容并截图？':'Read and capture this window?') : (zh?'允许读取窗口内容？':'Read this window?'),
      click:zh?'允许点击？':'Allow click?',
      type_text:zh?'允许输入以下文字？':'Type the following text?',
      press_key:zh?'允许按键？':'Allow key press?',
    }[tool];
    const {response} = await dialog.showMessageBox({
      type:'warning',message,detail:JSON.stringify(args)+'\n\n'+(zh?'请求可能来自本机、IM 或远程会话，无法核实来源。结果会发给请求方及模型。请只允许你刚发起的操作。':'The source is unverified and may be a local, IM or remote session. The requester and model will receive the result. Only allow actions you just requested.'),
      buttons:zh?['拒绝','仅允许一次','停止控制']:['Deny','Allow once','Stop control'],defaultId:0,cancelId:0,
    });
    if (response === 2) computerUse.disable();
    return response === 1;
  },
});

export async function computerUseSettings(action) {
  switch (action) {
    case 'status': break;
    case 'enable': await computerUse.enable(); break;
    case 'disable': computerUse.disable(); break;
    default:
      if (!mac) throw new Error('Unsupported platform');
      if (action === 'request') {
        const {requestMacOSPermissions} = await import(nativeModule('electron.js'));
        await requestMacOSPermissions();
      } else {
        await shell.openExternal(permissionUrl(action));
      }
  }
  return {enabled:computerUse.enabled(),mac,...permissions()};
}
