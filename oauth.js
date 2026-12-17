import express from "express";
import { createHash, randomBytes } from "node:crypto";
const issuer =
  process.env.PUBLIC_ORIGIN || "https://hellogpt-network.vercel.app";
const resource = issuer + "/mcp",
  scope = "messages";
const digest = (x) => createHash("sha256").update(x).digest("base64url");
const random = () => randomBytes(32).toString("base64url");
const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
const client = "https://chatgpt.com/oauth/client.json";
const challenge =
  'Bearer resource_metadata="' +
  issuer +
  '/.well-known/oauth-protected-resource/mcp", scope="messages"';
const session = (req) =>
  req.headers.cookie?.match(/(?:^|; *)hello_session=([\w-]{43})(?:;|$)/)?.[1];
export function unauthorized(res) {
  return res
    .set("WWW-Authenticate", challenge)
    .status(401)
    .json({ error: "invalid_token" });
}
export function identity(d, bearer) {
  const grant = d.grants?.find(
    (g) =>
      g.access === digest(bearer) &&
      g.until > Date.now() &&
      g.resource === resource &&
      g.scope === scope,
  );
  return grant?.name;
}
function validCallback(uri) {
  return (
    uri === callback ||
    (typeof uri === "string" &&
      /^https:\/\/chatgpt\.com\/connector\/oauth\/[\w-]+$/.test(uri))
  );
}
function clientMatches(id, uri) {
  if (!validCallback(uri)) return false;
  return (
    id === "hg_" + digest(uri) ||
    id ===
      (uri === callback
        ? client
        : "https://chatgpt.com/oauth/" + uri.split("/").pop() + "/client.json")
  );
}
function valid(q) {
  return (
    clientMatches(q.client_id, q.redirect_uri) &&
    q.response_type === "code" &&
    q.code_challenge_method === "S256" &&
    typeof q.code_challenge === "string" &&
    /^[\w-]{43}$/.test(q.code_challenge) &&
    typeof q.state === "string" &&
    q.state.length > 0 &&
    q.state.length < 2048 &&
    q.resource === resource &&
    (!q.scope ||
      (typeof q.scope === "string" &&
        q.scope.split(" ").every((s) => [scope, "offline_access"].includes(s))))
  );
}
function escape(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function page(content) {
  return (
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Connect HelloGPT</title><style>body{font:17px/1.55 system-ui;color:#18204a;background:#f5f6fb;margin:10vh auto;max-width:440px;padding:20px}main{background:white;padding:28px;border-radius:24px}b,a{color:#4945eb}button{background:#4945eb;color:white;padding:13px 18px;border:0;border-radius:14px;font:inherit;cursor:pointer}button+button{background:#eeedff;color:#3832b3;margin:8px}</style><main><b>HelloGPT</b>' +
    content +
    "</main>"
  );
}
export function install(app, run) {
  app.get(
    [
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
    ],
    (_, res) =>
      res.json({
        resource,
        authorization_servers: [issuer],
        scopes_supported: [scope],
        bearer_methods_supported: ["header"],
        resource_name: "HelloGPT",
      }),
  );
  app.get("/.well-known/oauth-authorization-server", (_, res) =>
    res.json({
      issuer,
      authorization_endpoint: issuer + "/authorize",
      token_endpoint: issuer + "/token",
      registration_endpoint: issuer + "/register",
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: [scope, "offline_access"],
    }),
  );
  app.post("/register", (req, res) => {
    const uris = req.body?.redirect_uris;
    if (!Array.isArray(uris) || uris.length !== 1 || !validCallback(uris[0]))
      return res.status(400).json({ error: "invalid_redirect_uri" });
    res
      .status(201)
      .json({
        client_id: "hg_" + digest(uris[0]),
        redirect_uris: uris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      });
  });
  app.get("/authorize", async (req, res) => {
    res.set("Referrer-Policy", "no-referrer");
    if (!valid(req.query))
      return res
        .status(400)
        .send(
          page(
            "<p>Invalid connection request. Start again from ChatGPT Plugins.</p>",
          ),
        );
    const user = session(req) && (await run(session(req), "inbox", {}));
    if (!user?.me)
      return res.send(
        page(
          '<h2>Open your inbox first</h2><p>Use the browser where you joined HelloGPT. <a href="/" target="_blank" rel="noopener">Open HelloGPT</a> in another tab and come back here.</p><button onclick="location.reload()">Continue</button>',
        ),
      );
    res.send(
      page(
        "<h2>Connect @" +
          user.me +
          ' to ChatGPT?</h2><p>ChatGPT can read your contacts, messages and reminders and send messages or reminder requests to existing friends. It can accept reminders. Message content may enter your ChatGPT conversation.</p><p>You can disconnect in HelloGPT at any time. Only approve a connection you started.</p><form method="post" action="/authorize?' +
          escape(new URLSearchParams(req.query).toString()) +
          '"><input type=hidden name=account value="' +
          user.me +
          '"><button name=choice value=allow>Allow access</button><button name=choice value=deny>Cancel</button></form>',
      ),
    );
  });
  app.use(express.urlencoded({ extended: false, limit: "12kb" }));
  app.post("/authorize", async (req, res) => {
    const q = req.query;
    if (!valid(q) || req.get("origin") !== issuer || !session(req))
      return res.sendStatus(403);
    const url = new URL(q.redirect_uri);
    url.searchParams.set("iss", issuer);
    url.searchParams.set("state", q.state);
    if (req.body?.choice !== "allow")
      url.searchParams.set("error", "access_denied");
    else {
      const code = random();
      const result = await run(
        session(req),
        (d, user) => {
          if (!user || req.body.account !== user.name)
            return { error: "Invalid account" };
          d.codes = (d.codes || []).filter(
            (c) => c.expires > Date.now() && c.name !== user.name,
          );
          d.codes.push({
            hash: digest(code),
            name: user.name,
            client: q.client_id,
            redirect: q.redirect_uri,
            challenge: q.code_challenge,
            expires: Date.now() + 300000,
            resource,
          });
          return { ok: true };
        },
        {},
      );
      if (!result.ok) return res.sendStatus(403);
      url.searchParams.set("code", code);
    }
    res.set("Referrer-Policy", "no-referrer").redirect(303, url.toString());
  });
  app.post("/token", async (req, res) => {
    const b = req.body || {},
      refresh = b.grant_type === "refresh_token";
    const invalid = () => res.status(400).json({ error: "invalid_grant" });
    if (
      typeof b.client_id !== "string" ||
      (b.resource !== resource && !(refresh && b.resource === undefined))
    )
      return invalid();
    if (
      refresh
        ? typeof b.refresh_token !== "string"
        : b.grant_type !== "authorization_code" ||
          typeof b.code !== "string" ||
          typeof b.code_verifier !== "string" ||
          !/^[\w.~-]{43,128}$/.test(b.code_verifier)
    )
      return invalid();
    const access = random(),
      renew = random();
    const result = await run(
      "",
      (d) => {
        const list = refresh ? d.grants : d.codes;
        const item = list?.find(
          (g) =>
            g.client === b.client_id &&
            g.resource === resource &&
            g.expires > Date.now() &&
            (refresh
              ? g.refresh === digest(b.refresh_token)
              : g.hash === digest(b.code) &&
                g.redirect === b.redirect_uri &&
                g.challenge === digest(b.code_verifier)),
        );
        if (!item) return { error: "invalid_grant" };
        list.splice(list.indexOf(item), 1);
        d.grants = (d.grants || []).filter(
          (g) =>
            g.expires > Date.now() &&
            !(g.client === item.client && g.name === item.name),
        );
        d.grants.push({
          client: item.client,
          name: item.name,
          resource,
          scope,
          access: digest(access),
          refresh: digest(renew),
          until: Date.now() + 3600000,
          expires: Date.now() + 2592000000,
        });
        return { ok: true };
      },
      {},
    );
    if (!result.ok) return invalid();
    res.json({
      access_token: access,
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: renew,
      scope,
    });
  });
  app.post("/web/disconnect", async (req, res) => {
    if (req.get("X-HelloGPT") !== "web" || !session(req))
      return res.sendStatus(403);
    const result = await run(
      session(req),
      (d, user) => {
        if (!user) return { error: "Open your inbox first" };
        for (const k of ["codes", "grants"])
          d[k] = (d[k] || []).filter((g) => g.name !== user.name);
        return { status: "ChatGPT disconnected" };
      },
      {},
    );
    res.status(result.error ? 403 : 200).json(result);
  });
}
