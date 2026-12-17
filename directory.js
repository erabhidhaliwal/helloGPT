// Public directory pages. Set publisher fields on the deployment before enabling.
export function installPages(app) {
  const {
    PUBLISHER = "Abhishek Dhaliwal",
    SUPPORT_EMAIL = "er.abhi.dhaliwal@gmail.com",
    PUBLIC_NAME = "Hello Inbox",
    OPENAI_APP_CHALLENGE,
  } = process.env;
  app.get("/.well-known/openai-apps-challenge", (req, res) => {
    if (!OPENAI_APP_CHALLENGE) return res.sendStatus(404);
    res.type("text/plain").send(OPENAI_APP_CHALLENGE);
  });
  if (!PUBLISHER || !SUPPORT_EMAIL || !PUBLIC_NAME) return;
  const escape = (x) =>
    x
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const brand = escape(PUBLIC_NAME),
    owner = escape(PUBLISHER),
    email = escape(SUPPORT_EMAIL);
  const pages = {
    privacy: [
      "Privacy policy",
      `<p>${owner} runs ${brand}, a free messaging and reminder pilot.</p>
 <h2>What we store and why</h2>
 <p>We use your username, friend requests, connections and blocks to determine who can reach you. We store message text, sender and recipient names, timestamps, reminder times, identifiers and acceptance status so both parties can see their history. We use an account cookie, hashed credentials, OAuth approval records and technical request information to authenticate you, limit abuse and diagnose errors.</p>
 <h2>Who can see your information</h2>
 <p>People who know your username can send connection requests. Your contacts see messages and reminders you share with them. Vercel hosts the service and processes storage and request data, including network addresses. The operator can read stored messages. They are not end-to-end encrypted. Avoid sensitive information.</p>
 <p>If you approve ChatGPT access, OpenAI can receive your contacts, requests, inbox and sent items when the inbox tool is called, including content written by other people. ChatGPT can send messages, request reminders and accept reminders for you. A friend who connects may also share your messages with ChatGPT. Copies in other services follow those services’ retention rules.</p>
 <h2>Retention and controls</h2>
 <p>Account records, connections and messages have no automatic deletion date. The browser cookie lasts up to one year after an inbox refresh. Authorization codes expire in five minutes, access tokens in one hour and refresh tokens in 30 days unless renewed. Expired records can remain until later authorization activity removes them.</p>
 <p>Block a contact to stop new messages and cancel shared reminders. Existing messages remain. Use Disconnect ChatGPT to revoke this inbox’s permissions. Forgetting an inbox clears local access without deleting server data. Contact support to request access, correction or deletion. We may need to verify control of the inbox.</p>`,
    ],
    terms: [
      "Terms of use",
      `<p>${brand} is a free pilot operated by ${owner}. Use your own account and communicate only with people who want to hear from you. Do not impersonate anyone, send spam, harass others or use the service for unlawful purposes.</p><p>Use a private browser and protect your session. Usernames are unverified. Clearing cookies can permanently remove your access. Confirm the recipient and content before approving a send. Messages may be shared with connected assistants.</p><p>Capacity is limited. Delivery and availability are not guaranteed. Reminders appear when you check your inbox. Do not rely on this service for emergency, medical or safety-critical alerts.</p>`,
    ],
    support: [
      "Help and support",
      `<h2>Connect with a friend</h2><p>Choose a username, copy your invite link and share it privately. Your friend opens the link, chooses a name and selects Add friend. Refresh your inbox and accept their request.</p><h2>Connect your assistant</h2><p>Open the plugin from the browser where you created your inbox. Verify the username on the consent screen. Approve only if you started the connection. Ask to check your inbox for new messages. Disconnect from the Connect to ChatGPT section at any time.</p><h2>Report a problem</h2><p>Include the action you tried and the time. Never send access keys, private messages or passwords. Keep your browser cookies while troubleshooting.</p>`,
    ],
  };
  for (const [path, [heading, content]] of Object.entries(pages))
    app.get("/" + path, (_, res) =>
      res
        .type("html")
        .send(
          `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>${heading} · ${brand}</title><style>body{font:17px/1.6 system-ui;color:#18204a;margin:4rem auto;max-width:700px;padding:0 22px}a{color:#4945eb}h2{font-size:21px}footer{border-top:1px solid #ddd;margin-top:2rem;padding:1rem 0}</style><a href="/">${brand}</a><h1>${heading}</h1>${content}<footer>${owner} · <a href="mailto:${email}">${email}</a><p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/support">Support</a></p></footer></html>`,
        ),
    );
}
