import { join } from 'node:path'
import { initDb, closeDb } from './db'
import { initSettings, setUiLanguage } from './settings-store'
import { registerIpcHandlers } from './ipc'
import { initPermissionConsent } from './permission-gate'
import { initPendingArchive } from './pending-archive'
import { startScheduler, stopScheduler } from './sync-scheduler'
import { dispatch, bindPreview, translatePreview } from './agent'
import { handlers, events, win, wc } from './vivi-shell'

process.umask(0o077)
let language = 'en'
async function start() {
  initDb()
  await initSettings()
  initPermissionConsent(join(process.env.HOME!, 'permission-consent.json'))
  registerIpcHandlers()
  initPendingArchive()
  bindPreview(win)
  startScheduler()
}
const ready = start()
const allowed = /^(?:mail:(preview|answer)|app:(info|locale|getAccentColor|getSystemColorScheme|getUpdateState)|permissions:(getSnapshot|respond)|(?:accounts|messages|contacts|mailboxes|settings|smartBoards|sync|ai):[a-zA-Z]+)$/
async function handle({name,args=[],agent}) {
  await ready
  if (agent) return dispatch(agent,win,language==='zh-CN',handlers)
  if (name==='events') return events.filter(e=>e.seq>args[0])
  if (name==='language') {
    language = args[0]==='zh-CN'?'zh-CN':'en'
    await setUiLanguage(language)
    translatePreview(win, language==='zh-CN')
    wc.send('app:preferencesChanged')
    return true
  }
  if (name==='deviceSync:get') return {enabled:false,configured:false}
  if (!allowed.test(name) || !handlers.has(name) || !Array.isArray(args)) throw Error('unsupported')
  return handlers.get(name)({sender:wc,senderFrame:wc.mainFrame},...args)
}
process.on('message',async ({id,input})=>{
  try {
    const value = await handle(input)
    process.send?.({id,value:value??null})
  } catch (error) {
    const known=['busy','invalid_request','invalid_draft','missing_recipient','unknown_account','invalid_address','encrypted_servers_required','unsupported','send_unconfirmed']
    process.send?.({id,error:known.includes(error.message)?error.message:'operation_failed'})
  }
})
process.once('disconnect',()=>{stopScheduler();closeDb();process.exit(0)})
