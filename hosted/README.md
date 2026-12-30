# Client Scout — hosted outreach beta
A standalone individual workspace for qualified cold outreach and prospect management. ChatGPT sign-in supplies a stable account identity via Sites dispatch; server-owned D1 records are isolated by that identity. No user data is seeded.
- Pipeline: add/edit/delete contacts, qualify need, disclose paid scope, track quote/receipt, search/filter and export.
- Email studio: write, save and copy drafts; users record emails they actually send manually. No sending integration.
- Call desk: prepare calls and record actual outcome; no dialing integration.
- Follow-ups: due/overdue queue based on dates; declined/do-not-contact entries excluded.
- Revenue: quote and actual receipts separated (not profit).
- Contact refusal: declines close follow-ups and block further logged outreach until intentional manual changes.
- Server validation, same-origin mutation checks, per-account scoping on all queries, parameterized SQL, no shared seed data.
Run `npm run build && npm test` on Node 24. The worker relies on trusted Cloudflare Sites dispatch for authenticated identity headers; never deploy it directly without equivalent secure identity injection. The hosted beta uses ChatGPT accounts, not Django local accounts. The original Django version is a separate local learning implementation.

## Agent plugin (v0.2)
The Sites-hosted MCP endpoint exposes seven account-scoped tools for listing leads, reading history, due follow-ups, adding/updating prospects, logging outreach, and recording verified Gmail replies with deduplication by message ID. No SMTP, dialer, or bulk outreach tool is provided. Account identity is supplied by authenticated Sites dispatch, never by tool arguments. Tool discovery may list schemas without identity; all data calls require it. Automation can use the plugin plus an independently consented Gmail connector, and must only inspect matching business threads and never send without the user's review.

For local build, copy `.openai/hosting.example.json` to `.openai/hosting.json` and set your own Sites project ID. The example does not expose deployment credentials or live application IDs.
