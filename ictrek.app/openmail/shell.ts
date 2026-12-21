import { EventEmitter } from 'node:events'
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const home = process.env.HOME!
const file = join(home, 'mail.key')
try { writeFileSync(file, randomBytes(32), {mode:0o600,flag:'wx'}) }
catch (e) { if (e.code !== 'EEXIST') throw e }
const key = readFileSync(file)
if (key.length !== 32) throw Error('Invalid key')
export const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString(text) {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm',key,iv)
    const body = Buffer.concat([cipher.update(text,'utf8'),cipher.final()])
    return Buffer.concat([iv,cipher.getAuthTag(),body])
  },
  decryptString(data) {
    const decipher = createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
    decipher.setAuthTag(data.subarray(12,28))
    return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString('utf8')
  }
}
export const handlers = new Map()
export const ipcMain = {handle:(name,fn)=>handlers.set(name,fn)}
export const events = []
let seq = 0
export const wc = {
  ipc:ipcMain, mainFrame:{}, isDestroyed:()=>false,
  send(name,...args) {
    events.push({seq:++seq,name,args})
    if (events.length>128) events.shift()
  }
}
export const win = Object.assign(new EventEmitter(),{
  webContents:wc,isDestroyed:()=>false,isVisible:()=>true,isFocused:()=>true
})
export const BrowserWindow = {getAllWindows:()=>[win],fromWebContents:()=>win,getFocusedWindow:()=>win}
export const app = Object.assign(new EventEmitter(),{
  getPath:()=>home, getName:()=>'OpenMail',getVersion:()=>'2.2.0',
  getAppPath:()=>home,getLocale:()=>process.env.LANG,isPackaged:false,
  setBadgeCount:()=>false
})
export const systemPreferences = new EventEmitter()
export const nativeTheme = Object.assign(new EventEmitter(),{shouldUseDarkColors:false})
export const net = {isOnline:()=>true,fetch}
export const session = {}, shell = {}, clipboard = {}, nativeImage = {}, dialog = {}
export function checkNetwork() {}
