"""Build the upstream renderer against the authenticated VOS gateway."""
from pathlib import Path
import shutil
vos = Path(__file__).resolve().parent
def prepare(root,patch):
    main = root/'src/main'
    shutil.copy(vos/'shell.ts',main/'vivi-shell.ts')
    shutil.copy(vos/'main.ts',main/'index.ts')
    shutil.copy(vos/'web.ts',root/'src/preload/web.ts')
    patch('src/preload/index.ts',"import { contextBridge, ipcRenderer } from 'electron'", "import { contextBridge, ipcRenderer, hostLanguage } from './web'")
    patch('src/preload/index.ts',"process.argv.find(arg => arg.startsWith('--mail-lang='))?.split('=')[1]",'hostLanguage')
    patch('src/renderer/src/pages/settings/appearance.tsx', '本机 openmail 技能通过带令牌的 POST /openmail 提交 JSON。','VOS 上的 openmail 技能使用当前用户的内部 POST /openmail 接口。网页使用当前应用下的 POST _vos/mail/rpc。')
    patch('src/renderer/src/pages/settings/appearance.tsx','The local openmail skill posts JSON to POST /openmail with a bearer token.', 'The VOS openmail skill uses internal POST /openmail for this user. The web client uses POST _vos/mail/rpc under its app path.')
    patch('src/renderer/src/main.tsx',"import './assets/main.css'", "import '../../preload/index'\nimport './assets/main.css'")
    patch('src/main/agent.ts',"from 'electron'", "from './vivi-shell'")
    patch('src/main/agent.ts','await dialog.showMessageBox(win,{','await ask(win,{zh,phase:"approval",')
    patch('src/main/agent.ts','decision.response !== 1','decision !== true')
    patch('src/preload/index.ts','const labels = {setup:',"const labels = {approval:['允许一次邮箱操作？','Allow this mail operation once?'],setup:")
    patch('src/preload/index.ts','  if (mail) {',"""  if (phase === 'approval') {
    add('pre',item.detail)
  } else if (mail) {""")
    patch('src/preload/index.ts',"password?(zh?'继续':'Continue')", "(password || phase==='approval')?(zh?'允许一次':'Allow once')")
    (main/'menu-bar.ts').write_text("""export const updateMenuBarUnreadBadge=()=>{}, applyMenuBarSettings=()=>{}, composeFromMenuBar=()=>{}, hideMenuBarPopover=()=>{}, isMenuBarWindow=()=>false, openMenuBarTarget=()=>{}, refreshMenuBarLanguage=()=>{}""")
    (main/'logger.ts').write_text("export const getLogFilePath=()=>'', readLogFiles=()=>[]")
    (main/'auto-updater.ts').write_text("export const getUpdateState=()=>({status:'idle'}), checkForUpdatesManually=getUpdateState, quitAndInstallUpdate=()=>{}")
