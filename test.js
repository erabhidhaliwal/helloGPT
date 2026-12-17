import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
test("private messaging and reminder consent", async (t) => {
  delete process.env.VERCEL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  process.env.DATA_FILE = "test-" + process.pid + ".json";
  const app = (await import("./server.js")).default;
  const s = app.listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => {
    s.close();
    fs.rmSync(process.env.DATA_FILE, { force: true });
  });
  const url = "http://127.0.0.1:" + s.address().port;
  const web = (op, cookie = "") =>
    fetch(url + "/web/" + op, {
      method: "POST",
      headers: {
        "X-HelloGPT": "web",
        "content-type": "application/json",
        cookie,
      },
      body: JSON.stringify({ name: "sunny" }),
    });
  const signup = await web("register");
  assert.deepEqual(await signup.json(), { me: "sunny" });
  const cookie = signup.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.equal((await web("inbox")).status, 401);
  assert.equal(
    (await (await web("inbox", cookie.split(";")[0])).json()).me,
    "sunny",
  );
  const call = async (k, op, data = {}) =>
    (
      await fetch(url + "/api/" + op, {
        method: "POST",
        headers: {
          authorization: "Bearer " + k,
          "content-type": "application/json",
        },
        body: JSON.stringify(data),
      })
    ).json();
  const [a, b, c] = await Promise.all(
    ["alice", "bob", "eve"].map(
      async (name) => (await call("", "register", { name })).key,
    ),
  );
  assert.ok((await call("", "inbox")).error);
  const msg = { to: "bob", text: "Call tomorrow" };
  await call(a, "connect", msg);
  assert.ok((await call(a, "send", msg)).error);
  await call(b, "connect", { to: "alice" });
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
      requestInit: { headers: { authorization: "Bearer " + a } },
    }),
  );
  assert.equal((await client.listTools()).tools.length, 6);
  assert.equal(
    (await client.callTool({ name: "send", arguments: msg })).isError,
    false,
  );
  await client.close();
  assert.equal((await call(b, "inbox")).items[0].text, msg.text);
  assert.equal((await call(c, "inbox")).items.length, 0);
  const { id } = await call(a, "remind", {
    ...msg,
    at: new Date(Date.now() + 60000).toISOString(),
  });
  assert.ok((await call(c, "accept", { id })).error);
  await call(b, "accept", { id });
  assert.equal((await call(a, "inbox")).items[0].accepted, true);
  await call(b, "block", { to: "alice" });
  assert.ok((await call(a, "send", msg)).error);
});
test("retry conflicts with fresh state and stop after four attempts", async () => {
  const { retryStorage } = await import("./server.js");
  const { BlobPreconditionFailedError } = await import("@vercel/blob");
  let attempts = 0;
  const fail = () => {
    attempts++;
    throw new BlobPreconditionFailedError();
  };
  assert.equal(
    await retryStorage(
      () => (attempts === 2 ? "ok" : fail()),
      async () => {},
    ),
    "ok",
  );
  attempts = 0;
  await assert.rejects(
    retryStorage(fail, async () => {}),
    BlobPreconditionFailedError,
  );
  assert.equal(attempts, 4);
});
test("conditional writes use the opaque storage version", async () => {
  const { versionOf } = await import("./server.js");
  assert.equal(versionOf('"abc123"'), "abc123");
  assert.equal(versionOf("abc123"), "abc123");
  for (const tag of [undefined, "", 'W/"stale"', "*"])
    assert.throws(() => versionOf(tag));
});
