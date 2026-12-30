# Client Scout

**A privacy-first outreach CRM for freelancers, independent salespeople, engineers, consultants and early-stage service businesses.**

## Hosted outreach beta

The `hosted/` implementation extends the concept into an individual workspace for cold email and cold calling. It uses ChatGPT sign-in and account-scoped D1 storage, with an Email Studio, Call Desk, prospect pipeline, follow-up queue, revenue tracking and no-contact preferences. Users write/copy their own emails and log calls; there is no automatic sending, dialing, scraping or guaranteed lead conversion. See [hosted README](hosted/README.md). The Django MVP below remains available for local learning.

Finding prospects is easy. Learning which people actually need your service, following through responsibly, and turning signed work into real revenue is harder. Client Scout helps independent professionals manage that process without mixing up prospect interest, proposals and cash received.

> v0.1 · Working local MVP. Standalone project; not an automated scraping or mass-messaging tool. The Django implementation is a local MVP; the hosted implementation is a separate private beta.

## What works

- Individual account registration, sign-in and sign-out using Django's built-in authentication.
- A separate, server-enforced workspace for each account.
- Add, edit, search, filter and delete prospects; attach public source URLs and notes.
- Pipeline stages: Research → Contacted → Replied → Qualified → Proposal → Won; Declined and Dormant close a conversation.
- Explicit paid-service disclosure field, needs and qualification notes.
- Due/overdue follow-up queue; decline or dormant status clears the scheduled follow-up.
- INR quotes and actual receipts tracked separately; dashboard aggregates only the signed-in user's cash received.
- CSV export of your own records, with formula-injection mitigation.
- Responsive dashboard and account forms. No real contacts or credentials are supplied.

## The product principle

A positive reply is not a buyer. Confirm the problem, expected outcome, interest in paid work and budget before investing heavily in a custom preview. Contact only with appropriate permission and context; respect declines and platform terms. Never promise a job, referral, outcome or access in exchange for payment.

## Architecture

```text
Browser (Django templates + CSS)
  -> Django views / forms (session auth, CSRF, validated input)
    -> user-scoped ORM queries
      -> SQLite (users, sessions, leads)
```

The user identifier is set by the server on creation; it is never an editable form field. Every lead read, update, deletion, dashboard aggregate and CSV export is scoped to the current authenticated user. PostgreSQL and migrations for a deployed service are future work.

## Local development

Requires Python 3.12+ and Git.

```bash
git clone https://github.com/JAYAVARSHAN7/Client-Scout-v0.1.git
cd Client-Scout-v0.1
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows Powershell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
# macOS/Linux
export SCOUT_DEBUG=1
# Windows Powershell: $env:SCOUT_DEBUG = "1"
python manage.py migrate
python manage.py runserver
```

Open http://127.0.0.1:8000, create an account and add a fictional lead. Open a second private browsing session to create another account and confirm its workspace is empty. Do not use the development server in production.

## Tests

```bash
# Set SCOUT_DEBUG=1 as above first
python manage.py test
python manage.py check
```

Automated tests cover registration, sign-in/out, unauthenticated access, tenant isolation in dashboard/edits/deletion/CSV, owner spoofing, form validation, CSRF, search and follow-up behavior. CI runs these tests for each push/PR.

## Privacy and security

Django password hashing, password validators, sessions, CSRF protection, escaped HTML and server-side authorization are enabled. SQLite database files, local environment files and credentials are gitignored. The application fails closed when no secret key is supplied outside explicit development mode; session/CSRF secure cookies and HTTPS redirects are enabled in non-debug mode.

**Before production:** use a managed PostgreSQL service, durable backups, HTTPS, production WSGI/ASGI server, static file hosting, trusted host/origin settings, strong secret key, signup/login abuse protection and rate limits, email verification and recovery, privacy/deletion policies, account management, dependency audits and security review. No automatic outbound messages, email scraping, private LinkedIn scraping, or background monitoring is implemented. Production security and capacity have not been validated.

## Roadmap

| Phase | Scope |
|---|---|
| 1 — MVP (implemented) | Accounts, private pipeline, qualification, follow-ups, receipts, export |
| 2 — Discovery | Interview freelancers; prove time saved and paid conversions; industry-specific service templates |
| 3 — Assisted outreach | Evidence-backed public lead research, user-reviewed personalized drafts, contact permissions and unsubscribe handling |
| 4 — Growth | Activity log, reminders, quote and payment references, recurring service revenue, expense tracking, analytics |
| 5 — SaaS readiness | Managed auth/recovery, PostgreSQL, secure deployment, billing, observability and retention policies |

## Success measures

- Qualified prospects / contacted prospects
- Proposals / qualified prospects
- Won projects / proposals
- Cash received minus actual expenses
- Follow-ups completed on time
- Hours spent per qualified lead

Measure actual results, not inflated engagement or predicted earnings. Build for genuine, consensual business relationships.

## Project structure

- `config/` — settings, routing, WSGI/ASGI
- `scout/` — data model, forms, protected views, templates, style, migrations, automated tests
- `.github/workflows/ci.yml` — verification on GitHub Actions
