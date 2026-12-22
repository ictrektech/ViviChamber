// The host keeps its navigation and chat mounted. Never pass credentials to this document.
function mountMail(locale, frame) {
  window.viviMailDock?.close()
  const trigger = '[data-nav="mail"],[data-testid="openmail-sidebar-open"],[data-vivi-mail]'
  const side = document.querySelector(trigger)?.closest('aside') || document.querySelector('[data-vivi-sidebar]')
  const panel = document.createElement('section')
  const back = document.createElement('button')
  back.type = 'button'
  back.textContent = locale.startsWith('zh') ? '‹  返回聊天' : '‹  Back to chat'
  panel.style.cssText = 'position:fixed;inset:0 0 0 auto;z-index:1000;background:Canvas;color:CanvasText;display:flex;flex-direction:column;overflow:hidden;border-inline-start:1px solid #8883'
  back.style.cssText = 'align-self:start;font:13px system-ui;cursor:pointer;padding:0 16px;height:44px;flex:none;app-region:no-drag'
  panel.append(back)
  document.body.append(panel)
  function selection(open) {
    document.documentElement.toggleAttribute('data-vivi-mail-open', open)
    window.dispatchEvent(new Event('vivi-mail-change'))
  }
  if (frame) frame.hidden = false
  let next, waiting, closed = false
  function measure() {
    const edge = Math.max(0, Math.round(side?.getBoundingClientRect().right || 0))
    const left = edge < innerWidth - 320 ? edge : 0
    panel.style.left = left + 'px'
    back.style.marginLeft = left ? '0' : '78px'
    const top = Math.round(back.getBoundingClientRect().bottom)
    if (frame) {
      Object.assign(frame.style,{left:left+'px',top:top+'px',width:innerWidth-left+'px',height:innerHeight-top+'px'})
    }
    send({x:left,y:top,width:innerWidth-left,height:innerHeight-top})
  }
  function send(rect) {
    next = rect
    if (waiting) { waiting(next); waiting = next = undefined }
  }
  const observer = new ResizeObserver(measure)
  if (side) observer.observe(side)
  const navigate = event => {
    if (!panel.contains(event.target) && !event.target.closest(trigger) &&
        event.target.closest('button,a,[role="button"],[role="menuitem"],[data-session-id],[data-task-id]')) close()
  }
  function close() {
    if (closed) return
    closed = true
    window.removeEventListener('vivi-mail-dismiss', close)
    observer.disconnect()
    window.removeEventListener('resize', measure)
    document.removeEventListener('click', navigate, true)
    panel.remove()
    if (frame) frame.hidden = true
    selection(false)
    send(null)
  }
  window.addEventListener('vivi-mail-dismiss', close)
  back.onclick = close
  window.addEventListener('resize', measure)
  document.addEventListener('click', navigate, true)
  window.viviMailDock = { close, read() {
    if (closed) return null
    if (next) { const r = next; next = undefined; return r }
    return new Promise(resolve => { waiting = resolve })
  }}
  measure()
  selection(true)
}
  let mailFrame, pendingCalendar;
  window.addEventListener('message', event=>{
    if(event.origin!==location.origin||event.source!==mailFrame?.contentWindow||event.data?.type!=='vivi-mail-ready')return;
    mailFrame.dataset.ready='true';
    if(pendingCalendar)mailFrame.contentWindow.postMessage({type:'vivi-calendar',task:pendingCalendar},location.origin);
    pendingCalendar=null;
  });
  window.viviOpenMail = function (locale) {
    const lang = String(locale).startsWith("zh") ? "zh-CN" : "en";
    if (!mailFrame) {
      mailFrame = document.createElement("iframe");
      mailFrame.title = "Vivi Mail";
      mailFrame.style.cssText = "position:fixed;border:0;z-index:1001;background:Canvas";
      mailFrame.src = base + "_vos/mail/?lang=" + lang;
      document.body.append(mailFrame);
    }
    mountMail(lang,mailFrame);
    mailFrame.contentWindow?.postMessage({type:"vivi-mail-locale",locale:lang},location.origin);
  };

  window.viviImportCalendar = function(locale,task) {

    window.viviOpenMail(locale);
    const post=()=>mailFrame?.contentWindow?.postMessage({type:'vivi-calendar',task},location.origin);
    if(mailFrame.dataset.ready)post();else pendingCalendar=task;
  };
  let mailNotice;
  async function updateMailNotice() {
    if (document.hidden) return;
    const response = await fetch(base + "_vos/mail/status",{cache:"no-store"});
    const phase = response.ok ? (await response.json()).phase : null;
    if ((mailFrame && !mailFrame.hidden) || !["setup","writing","review","approval","credentials","failed"].includes(phase)) {
      mailNotice?.remove();
      mailNotice = undefined;
      return;
    }
    const lang = document.documentElement.lang || navigator.language;
    if (!mailNotice) {
      mailNotice = document.createElement("button");
      mailNotice.type = "button";
      mailNotice.style.cssText = "position:fixed;bottom:24px;right:24px;padding:10px 16px;z-index:9999;background:Canvas;color:CanvasText;border:1px solid #8886;border-radius:12px;box-shadow:0 4px 20px #0002;font:14px system-ui;cursor:pointer";
      mailNotice.onclick = () => window.viviOpenMail(lang);
      document.body.append(mailNotice);
    }
    mailNotice.textContent = lang.startsWith("zh")
      ? (phase==="writing"?"查看邮件草稿":"打开邮箱查看请求")
      : (phase==="writing"?"Review draft":"Open Mail to review");
  }
  setInterval(()=>void updateMailNotice().catch(()=>{}),4000);
