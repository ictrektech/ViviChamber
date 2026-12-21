const listeners = new Map()
const endpoint = new URL('rpc',document.baseURI)
async function invoke(name,...args) {
  if (name==='app:openExternal') {
    if (/^https?:\/\//i.test(args[0])) window.open(args[0],'_blank','noopener,noreferrer')
    return
  }
  if (name==='app:copyText') return navigator.clipboard.writeText(args[0])
  const res = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,args})})
  if (res.status===401) { document.body.replaceChildren(); throw Error('Session expired') }
  const result=await res.json()
  if (!res.ok) throw Error(result.error)
  return result.value
}
export const ipcRenderer={
  invoke,
  on(name,fn){if(!listeners.has(name)) listeners.set(name,new Set());listeners.get(name).add(fn)},
  removeListener(name,fn){listeners.get(name)?.delete(fn)}
}
export const contextBridge={exposeInMainWorld(name,value){window[name]=value}}
export const hostLanguage = new URLSearchParams(location.search).get('lang')==='zh-CN'?'zh-CN':'en'
let seq=0
async function poll() {
  try {
    for (const entry of await invoke('events',seq)) {
      seq=entry.seq
      for(const fn of listeners.get(entry.name)??[]) fn({},...entry.args)
    }
  } finally {setTimeout(()=>void poll().catch(()=>{}), document.hidden?4000:850)}
}
window.addEventListener('message',e=>{
  if (e.source===window.parent && e.origin===location.origin && e.data?.type==='vivi-mail-locale')
    void invoke('language',e.data.locale)
})
window.addEventListener('DOMContentLoaded',()=>void invoke('language',hostLanguage).then(poll).catch(()=>{}))
