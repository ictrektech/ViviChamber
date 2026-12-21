import test from "node:test";
import assert from "node:assert/strict";
import { botConnection } from "./bot-settings.mjs";
import { createDesktopInbox } from "./vivipi.mjs";

const channel = "telegram";
const config = { enabled:true, sender:"allowed" };
const message = { channel, sender:config.sender, connection:botConnection(config), text:"Hello" };
const settings = async (_, name) => name === channel ? config : {};
test("one authorized reader, no credential transfer, one response per request", async () => {
  const inbox = createDesktopInbox(settings, () => false, 5);
  const send = (op, data) => inbox.desktop("alice",{ channel,op,...data });
  assert.deepEqual(await send("list"),{ channels:[channel] });
  const bind = await send("bind");
  try {
    assert.equal((await send("bind")).error,"busy");
    assert.equal((await inbox.desktop("bob",{ channel,op:"poll",...bind })).error,"expired");
    assert.equal(await inbox.incoming("alice",{ ...message,sender:"other" }),"ViviPI unavailable");
    const reply = inbox.incoming("alice",message);
    const { message:job } = await send("poll",bind);
    assert.equal(job.text,"Hello");
    assert.equal((await send("poll",bind)).message,null);
    const response = { ...bind, id:job.id, text:"OK" };
    assert.equal((await send("reply",response)).accepted,true);
    assert.equal(await reply,"OK");
    assert.equal((await send("reply",response)).error,"invalid_reply");
  } finally { inbox.invalidate("alice",channel); }
});
test("policy and changing a bot close pending reads", async () => {
  let blocked = true;
  const inbox = createDesktopInbox(settings, () => blocked);
  assert.equal((await inbox.desktop("alice",{op:"list"})).error,"enterprise_mode");
  blocked = false;
  const bind = await inbox.desktop("alice",{op:"bind",channel});
  const pending = inbox.desktop("alice",{op:"poll",channel,...bind});
  await new Promise(resolve => setImmediate(resolve));
  const reply = inbox.incoming("alice",message);
  inbox.invalidate("alice",channel);
  assert.equal((await pending).error,"expired");
  assert.equal(await reply,"ViviPI offline");
});
