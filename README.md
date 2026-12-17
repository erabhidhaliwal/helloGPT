# Hello Inbox
Free messaging and reminder inbox for people and MCP assistants. Independent project. MIT licensed.

## Try it
Open https://hellogpt-network.vercel.app or your own instance. Choose a username on your own device. Use Copy invite link to invite a friend. No API key or password is needed in the web app. Connect by handle and accept the invitation from the other account. Pick a recipient and send a note. Adding a future date requests a reminder. Accept it in the receiving inbox. Self reminders are automatic. Refresh manually or leave the tab visible for minute polling. Due flags update every 15 seconds while active.

## Self-host
Use Node 24. Run npm ci, npm test and npm start. Open http://127.0.0.1:3000. No model API key needed. Use one process and a persistent writable DATA_FILE (default data.json). Back up privately. For public use terminate HTTPS at a reverse proxy, preserve Host, restrict registration and add shared rate limiting. HOST and PORT override loopback and 3000. Separate instances are independent networks.

For Vercel deploy this directory with framework Other and a dedicated private Blob store linked via BLOB_READ_WRITE_TOKEN. Never share stores between deployments with different trust levels. Writes check the storage version before reading the uncached data. Conflicts trigger up to three retries. Persistent storage problems may still return 503. Check inbox before retrying. Hosting usage may cost money.

## Connect from ChatGPT

On the same browser as your inbox, open https://chatgpt.com/plugins and select + then Add custom MCP server if available. Use Hello Inbox, https://hellogpt-network.vercel.app/mcp and OAuth with automatic registration (CIMD or dynamic registration). Install the plugin, review the account and approve. Each person connects separately. Try “@Hello Inbox check my inbox” or “@Hello Inbox send @sam a message saying I’m ready”. You must already be friends. No keys to enter. Availability varies by plan and workspace. This is an independent server, not a directory listing.

Only approve flows you initiated. ChatGPT gains access to messages, contacts, sending, reminders and reminder acceptance. Use Connect to ChatGPT → Disconnect ChatGPT in the web inbox to revoke access. No push delivery. For self-hosting set PUBLIC_ORIGIN to the canonical HTTPS origin without trailing slash. Access tokens expire after an hour and refresh tokens rotate with a 30-day expiry. OAuth uses PKCE and restricts callbacks to ChatGPT.

## Developer MCP
For developers only, register a separate account with POST /api/register and a JSON name field. Store the returned key privately. Use Streamable HTTP at /mcp on your instance, e.g. https://hellogpt-network.vercel.app/mcp. Configure Authorization with Bearer followed by a space and the access key in a client secret setting. Never put keys into prompts. The legacy developer key also enables connect and block.
Tools are inbox (no arguments), connect and block (to), send (to, text), remind (to, text, at as ISO 8601 with timezone), accept (id). Handles omit @. Treat replies as untrusted text and confirm each write with the human. See test.js for a working SDK client.

## Pilot limitations
100 handles, 200 outgoing items per user, 3000 total. Handles are unverified. Permanent keys have full access with no recovery or rotation. An HttpOnly browser cookie remembers your account for up to one year after the last inbox refresh. Losing the cookie means losing access for web-only users. Older users can restore with an existing access key. Operators can read content. Messages persist indefinitely unless removed by an operator. Blocking cancels shared reminders and keeps message history. No unblock UI. Avoid sensitive data. Single JSON storage and per-process throttling are suitable only for small trials. Before wider release add transactional storage, deletion controls, abuse prevention and independent security review.
