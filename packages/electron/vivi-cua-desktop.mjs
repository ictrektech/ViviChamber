import {app,dialog,shell,systemPreferences} from 'electron';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createComputerUse,macPermissions,permissionUrl} from './vivi-cua.mjs';

const mac = process.platform === 'darwin';
const nativeModule = file => pathToFileURL(join(process.resourcesPath,'vivi-cua','node_modules','@trycua','cua-driver','dist',file)).href;
const permissions = () => mac ? macPermissions(systemPreferences) : {accessibility:true,screen:true};
export const computerUse = createComputerUse({
  permissions,
  async load() {
    const {CuaDriver} = await import(nativeModule('index.js'));
    return CuaDriver.create(undefined);
  },
  async approve(tool,args) {
    const zh = app.getLocale().startsWith('zh');
    const message = {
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

let showing = false;
export async function showComputerUse(locale) {
  if (showing) return;
  showing = true;
  const zh = locale.startsWith('zh');
  const t = (en,cn)=>zh?cn:en;
  try {
    while (true) {
      const state = permissions();
      const enabled = computerUse.enabled();
      const status = granted => granted?t('Granted','已授权'):t('Not confirmed','未确认授权');
      const detail = [t('Type @computer-use in a local chat. Each request requires approval. Control stops when you quit.','在本机聊天输入 @computer-use。每次请求都需确认，退出应用后自动关闭。')];
      if (mac) detail.push(t('Accessibility','辅助功能')+' · '+status(state.accessibility),t('Screen recording','屏幕录制')+' · '+status(state.screen),
        t('Allow ViviChamber in System Settings. Reopen this menu to check. Restart the app if macOS asks.','在系统设置中允许 ViviChamber。重新打开此菜单可检查授权，若系统提示请重启应用。'));
      const {response} = await dialog.showMessageBox({
        message:'Computer Use · '+(enabled?t('On','已开启'):t('Off','已关闭')), detail:detail.join('\n\n'),
        buttons:[t('Close','关闭'),enabled?t('Stop control','停止控制'):t('Enable','开启'),...(mac?[t('Open Accessibility','打开辅助功能'),t('Open Screen Recording','打开屏幕录制'),t('Request permissions','请求系统授权')]:[])],
        defaultId:0,cancelId:0,noLink:true,
      });
      if (response === 0) return;
      if (mac && response === 4) {
        const {requestMacOSPermissions} = await import(nativeModule('electron.js'));
        await requestMacOSPermissions();
        return;
      }
      if (mac && response >= 2) {
        await shell.openExternal(permissionUrl(response === 2?'accessibility':'screen'));
        return;
      }
      if (enabled) computerUse.disable();
      else await computerUse.enable();
    }
  } catch {
    dialog.showErrorBox('Computer Use',t('Could not load the driver or open System Settings. Check the installation and permissions.','无法加载驱动或打开系统设置，请检查安装和权限。'));
  } finally { showing = false; }
}
