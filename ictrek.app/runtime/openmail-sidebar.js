  // The host owns this dialog so closing Mail keeps the current chat intact.
  let mailDialog, mailFrame, pendingCalendar;
  window.addEventListener('message', event=>{
    if(event.origin!==location.origin||event.source!==mailFrame?.contentWindow||event.data?.type!=='vivi-mail-ready')return;
    mailFrame.dataset.ready='true';
    if(pendingCalendar)mailFrame.contentWindow.postMessage({type:'vivi-calendar',task:pendingCalendar},location.origin);
    pendingCalendar=null;
  });
  window.viviOpenMail = function (locale) {
    const lang = String(locale).startsWith("zh") ? "zh-CN" : "en";
    if (!mailDialog) {
      mailDialog = document.createElement("dialog");
      mailDialog.style.cssText = "margin:auto;padding:0;border:0;border-radius:14px;width:96vw;height:94vh;max-width:none;max-height:none;overflow:hidden;background:Canvas;color:CanvasText;box-shadow:0 8px 80px #0004";
      const close = document.createElement("button");
      close.type = "button";
      close.style.cssText = "display:block;text-align:left;padding:0 14px;height:36px;cursor:pointer;width:100%;font:14px system-ui";
      close.onclick = () => mailDialog.close();
      mailFrame = document.createElement("iframe");
      mailFrame.title = "Vivi Mail";
      mailFrame.style.cssText = "display:block;border:0;width:100%;height:calc(100% - 36px)";
      mailDialog.append(close,mailFrame);
      document.body.append(mailDialog);
      mailDialog.onclose = () => { pendingCalendar=null; mailDialog.remove(); mailDialog = mailFrame = null; };
      mailFrame.src = base + "_vos/mail/?lang=" + lang;
    }
    mailDialog.firstChild.textContent = lang==="zh-CN"?"← 返回聊天":"← Back to chat";
    mailFrame.contentWindow?.postMessage({type:"vivi-mail-locale",locale:lang},location.origin);
    if (!mailDialog.open) mailDialog.showModal();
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
    if (mailDialog || !["setup","writing","review","approval","credentials","failed"].includes(phase)) {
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
