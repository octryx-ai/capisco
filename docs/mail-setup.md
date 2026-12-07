# Mail setup

Mail is not part of the core. It comes with the **mail module** (`capisco-mail-<version>.jar` from the
[capisco-modules](https://github.com/octryx-ai/capisco-modules) repository), which builds on the core's generic
contracts: [conversations](conversations.md), [attachments](attachments.md), the [outbox](outbox.md) and the
[module SPI](modules.md). This page is the how-to for administrators; the module's README describes its settings in
full.

What you get:

- **Inbound** mailboxes over IMAP (TLS or STARTTLS, certificate and host name checked), with a password or with
  OAuth 2.0 (XOAUTH2) for Microsoft 365, Google or another provider. There is no POP3.
- **Threading** of received mail into conversations, with a review queue for unclear cases.
- **Outbound** mail through SMTP profiles and sender identities, with signatures and the conversation reference in
  the subject, sent by the workflow node **Send mail** through the outbox.
- The workflow trigger **Mail received**.

## 1. Install the module

Put the jar into the plugins folder and start Capisco with `-Dloader.path=plugins/` (see the modules README). The
log says `'imap' registered`, `'mail' registered` and `'mail.send' registered`. Administration → **Messaging** now
has a **Mail** tab.

Only for a local trial: the module ships a GreenMail compose file (`mail/demo/compose.yml`, Apache 2.0) that runs a
local SMTP and IMAP server on loopback.

## 2. Allow the mail servers

Every connection goes through the installation's egress policy (`app.connectors.policy-json`, see
[connectors.md](connectors.md)): public hosts are allowed by default, private and loopback hosts only when listed,
metadata addresses never. Connections use TLS; a host without TLS must be listed in
`app.messaging.mail.plain-hosts` (meant for a local test server only). An internal certificate authority goes into
`app.messaging.mail.trust-store` (PEM or PKCS12); there is no switch that trusts every certificate.

## 3. Put secrets into variables

Passwords and client secrets are never typed into a form. Store them under **Environment values** (for example
`MAIL_PASSWORD`) and enter the reference `${MAIL_PASSWORD}`. The value is resolved on every use, so changing it needs
no restart.

## 4. Connect a mailbox

Messaging → **Inbound accounts** → **New account**, adapter **Mailbox (IMAP)**:

| Field | Meaning |
|---|---|
| IMAP server, Port, Encryption | e.g. `outlook.office365.com`, `993`, `tls` |
| User name, Login, Password | the mailbox login; Password is a variable reference |
| OAuth connection | instead of a password: a connected OAuth connection (step 5) |
| Folder | the folder this account reads (one folder per account) |
| Seconds between polls | at least 10 |
| After intake | `keep` (default), `seen` or `move` to another folder, once a mail is stored |
| New conversations | whether unknown mail starts a conversation (otherwise it waits in review) |
| Domains that may answer | sender domains that may answer without being a participant |
| Default target mailbox | the mailbox id that gets new conversations when no routing rule applies (section 10) |
| Trusted authentication server | the host name your own mail server writes into `Authentication-Results`; only its SPF and DMARC results count |

The workspace owns the account's conversations; the tenant is the one they belong to. **Test** connects, logs in
and lists the folders, without reading mail.

![The connection test lists the folders](images/mail-account-test.png)

![The IMAP account form](images/mail-account-form.png)

## 5. OAuth for Microsoft 365 and Google

Register an application with the provider and add the redirect address
`https://<your Capisco>/system/messaging/return/mail.oauth-connections` (or set
`app.messaging.mail.oauth.redirect-uri`). Then Messaging → **Mail** → **OAuth connections** → **New**:

| Provider | Scopes requested | Revocation |
|---|---|---|
| `microsoft` | IMAP and SMTP for Outlook, `offline_access`; set the tenant (directory id or domain) | tokens are forgotten; revoke the consent in Entra ID |
| `google` | `https://mail.google.com/` (offline, with consent) | revoked at Google, then forgotten |
| `custom` | your authorisation, token and revocation URLs and scopes | at the revocation URL, if given |

**Connect** sends you to the provider; after the consent the browser returns to Capisco, which exchanges the code
(with PKCE) and keeps the tokens encrypted with the installation's secret encryption. Access tokens are renewed
before they expire; a refused renewal shows **needs consent**. **Disconnect** revokes and forgets the tokens.

![OAuth connections](images/mail-oauth-connected.png)

## 6. Sending: profiles, identities, signatures

- **SMTP profiles**: the server (TLS or STARTTLS), login (password, OAuth or none), or the **test transport**, which
  keeps mail in the module instead of delivering it. **Test connection** logs in; **Send test mail** sends through
  an identity that uses the profile.
- **Identities**: what a workspace (or one team in it) sends as: From, Reply-To, the profile, the allowed domains
  for these addresses, and **Reference in the subject** (on by default) which adds `[C-7KQ2M4XD]`.
- **Signatures**: one default per workspace, and team rules for members of a group. Personal signatures (each user on
  their profile page) win, unless the workspace default **locks** them. Placeholders: `{{user.name}}`,
  `{{user.email}}`, `{{user.username}}`, `{{identity.name}}`, `{{identity.from}}`, `{{conversation.reference}}`,
  `{{date}}`; **Preview** shows the result and the placeholders without a value.
- **Record fields**: when a conversation is about a record (an ontology object, for example a ticket), mail texts,
  signatures and layouts may name its fields as `{{record.<field>}}`, such as `{{record.priority}}`. They are read
  as the sender may read them; a field the sender may not read stays empty. Routing decides only for new mail, before
  a record exists; decisions on a record's fields belong in the workflow the mail starts.

![SMTP profiles](images/mail-smtp-profiles.png)

![Signatures with preview](images/mail-signatures.png)

![A personal signature on the profile page](images/mail-personal-signature.png)

## 7. Layouts and HTML mail

Mail can go out as plain text or as HTML with a plain-text alternative, so every mail program shows it.

- **Layouts** (Messaging > Mail > Layouts): one per workspace, optionally for one identity. The HTML template uses
  `{{message}}`, `{{signature}}`, `{{conversation.reference}}`, `{{identity.name}}`, `{{user.name}}` and `{{date}}`;
  accent colour, logo URL and footer text fill the default template. Use inline styles; the template is checked when
  you save it.
- **Preview** shows the layout at desktop and phone width in a sandboxed view; **Send test mail** sends it through an
  identity.
- **Signatures** may be Markdown or simple HTML. They are cleaned with an allow-list (no scripts, no event handlers,
  links https and mailto only, images https from allowed hosts or attached), and the plain-text part is generated.
- The **Send mail** node chooses the layout (`auto`, `none` or a named layout) and the format (HTML and text, or text
  only).

![Layout preview](images/mail/layout-preview.webp)

### Extend outgoing mail before it is sent

A workflow subscribed to the trigger **mail.before-send** runs before each mail of its workspace, within two seconds.
It may return `prepend` and `append` blocks (`{"format": "text" | "markdown", "content": "..."}`, at most 8) and
`variables` that the layout can use as `{{hook.<name>}}`, for example a survey link or a list of open tickets. When
the workflow fails, takes too long or returns something invalid, the mail goes out unchanged and the reason is logged.

## 8. Workflows

Messaging → **Triggers**: subscribe a workflow to **Mail received** (for all accounts or one). It starts for personal
mail only, after the mail is stored, with `conversation`, `entryId`, `from`, `fromName`, `subject`, `messageId`,
`newConversation` and `attachments` as input. Automatic mail (absence notices, bulk and list mail, delivery reports)
never starts it, so it never reopens or answers anything.

The node **Send mail** answers a conversation: conversation (`${input.conversation}`), identity, signature (`auto`,
`none` or a signature id), To and Cc (empty: the external participants), subject (empty: `Re:` and the
conversation's subject), text, files (ids of files of the conversation) and **Automatic mail** (on by default). An
automatic mail carries `Auto-Submitted` and is limited per recipient
(`app.messaging.mail.automatic-per-recipient-hour`, default 3); none goes to an address whose last mail was itself
automatic, until that address writes in person again.

![The Send mail node](images/mail-workflow-node.png)

## 9. How a received mail finds its conversation

1. The mail is stored durably first (one record per mailbox, folder, UIDVALIDITY and UID) and only then the read
   position moves; a restart finishes stored mail without a second entry.
2. It is parsed under limits (size, parts, nesting). Folded headers, encoded words split inside a character, wrong
   or missing charsets and damaged parts are read as well as possible; a mail without structure or sender, or one
   that is too large, goes to **Quarantine** (section 11). HTML is cleaned and external content removed; files go to
   the attachment store of the entry.
3. It is classified: delivery reports (RFC 3464), automatic answers and other automatic mail (RFC 3834), mailing
   lists and bulk mail. Our own mail coming back is ignored; the same message received twice in a tenant (by two
   mailboxes, or again after the server rebuilt the folder) is placed once.
4. A delivery report updates each named recipient of the sent message and is noted as an internal event.
5. The danger check holds mail that passed too many relays, failed DMARC or SPF according to the mailbox's trusted
   authentication server, or carries a program or a file whose name hides its type.
6. Matching: a signed reply token in our own Message-ID, then In-Reply-To, then References from right to left, and
   the bracketed reference in the subject last. It searches the mailbox and the mailboxes its routing places into,
   always within the tenant. The sender must be a participant or from a domain that may answer.
7. Mail that answers nothing is **routed** (section 10).
8. Conflicting matches, an unknown sender, an unmatched delivery report or a reused Message-ID go to **Review**,
   where an administrator places it into a conversation, into a new one, or discards it.

Workflows on `mail.received` start for personal mail only. A sender who sends more than
`app.messaging.mail.loop.sender-per-hour` (20) mails to one mailbox within an hour still lands, but workflows pause
for `loop.cooldown-minutes` (60) and the conversation's history says why. Automatic answers are never sent to an
address whose last mail was automatic, at most `automatic-per-recipient-hour` (3) go to one address, and one identity
sends at most `loop.identity-per-hour` (100); a tripped limit pauses that address for the cool-down.

Answers get one new Message-ID that stays the same over every retry, In-Reply-To with the parent and References with
the parent's chain plus the parent. If the connection breaks while a mail is handed to the server, the Outbox marks it
**uncertain**: an administrator decides to send it again, mark it sent, or cancel it.

![Review](images/mail-review.png)

## 10. Routing between mailboxes

Messaging → **Mail** → **Routing** decides where mail that answers no conversation goes. Rules run by priority,
lowest number first; the first that applies decides. A rule combines the receiving mailbox, the address the mail was
sent to (an alias such as `billing@`), the sender, a text in subject, body or a header, and the mail class, and then
starts a conversation in a target mailbox, sends the mail to review or ignores it. Without a rule, the mailbox's
default target (an account setting) or the mailbox itself gets the conversation.

- **Simulate** lets a new rule run alongside for a while: it only notes in the history what it would have done.
- **Try rules** shows for a sample mail which rule decides and why each other rule does not.
- Every routed conversation notes the rule, its version and the reason in its history, as an internal event.
- A target must be a mailbox of the same tenant; otherwise the mail goes to review.

![Routing rules](images/mail/routing.webp)

![Try rules](images/mail/routing-try.webp)

## 11. Quarantine

Messaging → **Mail** → **Quarantine** lists mail that was held instead of placed: too large, unreadable, or
suspicious, with mailbox, sender, subject and reason. **Release** offers what the reason allows: suspicious mail as it
is or without its files, too large or unreadable mail as plain text. Released mail runs through intake again
without the danger check. **Discard** drops it. The sender is never told. Held file types are set with
`app.messaging.mail.quarantine.extensions`; the relay limit with `app.messaging.mail.max-hops` (30).

![Quarantine](images/mail/quarantine.webp)

## 12. Diagnostics

Messaging → **Mail** → **Diagnostics** lists polls that fetched mail, parsing, thread and routing decisions,
delivery reports, paused workflows, send attempts and OAuth events, newest first, for `app.messaging.mail.diagnostics-days` (30). It never shows bodies
or secrets. Account health and the last error are on the Inbound accounts list; send outcomes per recipient are in
the Outbox.

![Diagnostics](images/mail-diagnostics.png)

## Permissions

Mail administration (accounts, profiles, identities, signatures, layouts, OAuth, routing, review, quarantine,
diagnostics) is for administrators.
Every user manages only their own personal signature. Who reads a conversation and its files follows the
[conversation rules](conversations.md).
