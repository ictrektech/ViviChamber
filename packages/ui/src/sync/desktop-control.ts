import { invokeDesktop } from '@/lib/desktop';
import { getSyncChildStores, getSyncMessages, getSyncParts, getSyncSessionDirectory } from './sync-refs';

// Only acknowledge calls actually running beneath the current user turn.
// Neither the agent nor a loopback client can post these desktop IPC events.
export function observeDesktopControl(sessionID: string) {
  const stores = getSyncChildStores();
  let previous = '';
  const publish = () => {
    const dir = getSyncSessionDirectory(sessionID) ?? undefined;
    const messages = getSyncMessages(sessionID, dir);
    const calls = [];
    let messageID;
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i];
      if (message.role === 'user' && !message.pending) {
        messageID = message.id;
        break;
      }
      if (message.role !== 'assistant') continue;
      for (const part of getSyncParts(message.id, dir)) {
        if (part.type === 'tool' && part.tool === 'vivi_computer_use' && part.state.status === 'running') {
          calls.push({callID:part.callID, input:part.state.input});
        }
      }
    }
    const fingerprint = JSON.stringify([messageID,calls]);
    if (previous === fingerprint) return;
    previous = fingerprint;
    void invokeDesktop('desktop_computer_use',{action:'running',sessionID,messageID,calls}).catch(() => {});
  };
  const parts = stores.subscribeAllSelected(s => s.part, publish);
  const messages = stores.subscribeAllSelected(s => s.message, publish);
  publish();
  return () => { parts(); messages(); };
}
