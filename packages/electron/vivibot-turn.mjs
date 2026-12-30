// Read only the assistant events between our own prompt and its first idle.
export function chamberTurn(call) {
  const turn = async (state,text,signal,model) => {
    const request = async (route,body) => {
      signal.throwIfAborted();
      const data = await call(route,body);
      return data?.data ?? data;
    };
    const id = state.id ?? (await request('/api/openchamber/sessions', {
      projectId:'openchamber:chats', title:'ViviBot', ...model,
    })).sessionId;
    if (!id) throw Error('session');
    const route = '/api/session/' + encodeURIComponent(id);
    const history = async () => (await request(route + '/message?limit=200&order=desc'))
      .map(row=>row.info ? {...row.info,parts:row.parts} : row);
    if (text) {
      if (model) {
        const actual = (await request(route)).model;
        if (actual?.id !== model.modelID || actual.providerID !== model.providerID) throw Error('Model mismatch');
      }
      const rows = state.id ? await history() : [];
      if (rows.length && rows[0].type !== 'idle') throw Error('busy');
      await request(route + '/prompt',{text});
      return {id,seen:rows.map(row=>row.id),prompt:text,pending:true};
    }
    const rows = (await history()).filter(row=>!state.seen.includes(row.id)).reverse();
    const start = rows.findIndex(row=>row.type==='user' && (state.messageId ? row.id===state.messageId : row.text===state.prompt));
    if (start<0) return state;
    const turn = rows.slice(start+1);
    const end = turn.findIndex(row=>row.type==='idle'||row.type==='user');
    if (end<0) return {...state,messageId:rows[start].id};
    if (turn[end].type!=='idle') return {id,failed:true};
    const reply = turn.slice(0,end).flatMap(item=>{
      if (item.role!=='assistant' && item.type!=='assistant') return [];
      return (item.content ?? item.parts ?? []).filter(p=>p.type==='text').map(p=>p.text);
    }).join('\n');
    return {id,reply};
  };
  turn.models = async () => {
    const result = await call('/api/model?types=chat');
    return (result.data ?? result).filter(m=>m.enabled!==false && m.status!=='deprecated' && m.providerID && m.modelID)
      .map(({providerID,modelID})=>({label:providerID+' / '+modelID, value:{providerID,modelID}}));
  };
  return turn;
}
