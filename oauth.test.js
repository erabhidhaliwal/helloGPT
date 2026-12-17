import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
test("browser consent, PKCE, two MCP identities and disconnect", async (t) => {
  delete process.env.VERCEL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  process.env.DATA_FILE = "test-oauth-" + process.pid + ".json";
  const s = (await import("node:http")).createServer().listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => {
    s.close();
    fs.rmSync(process.env.DATA_FILE, { force: true });
  });
  const url = "http://127.0.0.1:" + s.address().port;
  process.env.PUBLIC_ORIGIN = url;
  s.on("request", (await import("./server.js")).default);
  const resource = process.env.PUBLIC_ORIGIN + "/mcp";
  const post = (path, data, cookie = "") =>
    fetch(url + path, {
      method: "POST",
      headers: {
        cookie,
        "X-HelloGPT": "web",
        "content-type": "application/json",
      },
      body: JSON.stringify(data),
    });
  const challenge = await post("/mcp", {});
  assert.equal(challenge.status, 401);
  assert.match(challenge.headers.get("www-authenticate"), /resource_metadata/);
  const redirect_uri = "https://chatgpt.com/connector_platform_oauth_redirect";
  const { client_id } = await (
    await post("/register", { redirect_uris: [redirect_uri] })
  ).json();
  assert.equal(
    (await post("/register", { redirect_uris: ["https://example.com"] }))
      .status,
    400,
  );
  async function account(name) {
    const signup = await post("/web/register", { name });
    const cookie = signup.headers.get("set-cookie").split(";")[0];
    const code_verifier = randomBytes(32).toString("base64url");
    const q = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope: "messages",
      state: "test",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256")
        .update(code_verifier)
        .digest("base64url"),
      resource,
    });
    const route = url + "/authorize?" + q;
    assert.match(
      await (await fetch(route, { headers: { cookie } })).text(),
      new RegExp("@" + name),
    );
    const response = await fetch(route, {
      method: "POST",
      headers: { cookie, origin: process.env.PUBLIC_ORIGIN },
      body: new URLSearchParams({ choice: "allow", account: name }),
      redirect: "manual",
    });
    assert.equal(response.status, 303);
    const code = new URL(response.headers.get("location")).searchParams.get(
      "code",
    );
    const params = {
      grant_type: "authorization_code",
      code,
      client_id,
      redirect_uri,
      resource,
      code_verifier,
    };
    const token = (p) =>
      fetch(url + "/token", { method: "POST", body: new URLSearchParams(p) });
    assert.equal(
      (await token({ ...params, code_verifier: "x".repeat(43) })).status,
      400,
    );
    const first = await (await token(params)).json();
    assert.equal((await token(params)).status, 400);
    const refresh = {
      grant_type: "refresh_token",
      client_id,
      refresh_token: first.refresh_token,
      resource,
    };
    const { access_token } = await (await token(refresh)).json();
    assert.equal((await token(refresh)).status, 400);
    const client = new Client({ name: "oauth-test", version: "1" });
    const headers = { authorization: "Bearer " + access_token };
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
        requestInit: { headers },
      }),
    );
    t.after(() => client.close());
    assert.equal((await client.listTools()).tools.length, 4);
    return {
      cookie,
      headers,
      call: async (name, args = {}) =>
        JSON.parse(
          (await client.callTool({ name, arguments: args })).content[0].text,
        ),
    };
  }
  const a = await account("amy"),
    b = await account("bob");
  await post("/web/connect", { to: "bob" }, a.cookie);
  await post("/web/connect", { to: "amy" }, b.cookie);
  assert.equal(
    (await a.call("send", { to: "bob", text: "Hello" })).status,
    "Sent",
  );
  const inbox = await b.call("inbox");
  assert.equal(inbox.me, "bob");
  assert.equal(inbox.items[0].from, "amy");
  await post("/web/disconnect", {}, a.cookie);
  assert.equal(
    (await fetch(url + "/mcp", { method: "POST", headers: a.headers })).status,
    401,
  );
  assert.equal((await b.call("inbox")).me, "bob");
});
