# Outbox

The outbox makes sending reliable. A message is queued in the **same transaction** as the business write that
causes it (e.g. a sent conversation entry), and a worker hands it to its **channel** afterwards. Channels come from
modules; mail is one of them (see [modules.md](modules.md)).

![Outbox tab of the Messaging page](images/messaging-outbox.png)

## How a message moves

| Status | Meaning |
|---|---|
| `PENDING` | waiting for its next attempt |
| `SENDING` | claimed by one worker under a lease |
| `SENT` | every recipient accepted |
| `PARTIAL` | some accepted, the rest refused permanently |
| `FAILED` | refused, or the attempts ran out |
| `UNCERTAIN` | the channel may have taken it; waits for a person |
| `CANCELLED` | stopped by a person |

- **Idempotency.** The key is unique per channel: queuing the same key again returns the message already queued. A
  conversation entry uses its entry id, so a repeated workflow step never sends twice.
- **Per recipient.** The channel reports each recipient as accepted, deferred (temporary), rejected (permanent) or
  uncertain. Only deferred recipients are tried again.
- **Backoff.** A failed attempt waits `backoff-seconds` doubled per attempt, at most `max-backoff-seconds`, until
  `max-attempts`. All of it is stored, so retries continue after a restart, on any instance.
- **Leases.** A worker claims a message with one conditional update, so two instances never send the same message.
  When the lease runs out while sending (the process died after handing the message over), the outcome is unknown:
  the message turns `UNCERTAIN` and is not resent by itself. A channel that deduplicates by the key may declare a
  resend safe; then such a message goes back to `PENDING`.
- **Events.** Every status change is published after commit (`OutboxStatusChanged`). The delivery status of the
  conversation entry follows it.

## Deciding on uncertain and failed messages

Administration → **Messaging** → **Outbox** lists open, uncertain and failed messages with their recipients.

| Decision | Allowed for | Effect |
|---|---|---|
| Send again | uncertain, failed | open and uncertain recipients are tried again, with a fresh set of attempts |
| Mark as sent | uncertain | uncertain recipients count as accepted |
| Cancel | pending, uncertain, failed | nothing more is sent |

Each decision is recorded on the message with the user's name. The same is available as
`POST /api/outbox/{id}/decision` with `{"decision": "RESEND" | "MARK_SENT" | "CANCEL"}` (administrators).

## Settings

| Property | Default | Meaning |
|---|---|---|
| `app.outbox.max-attempts` | `8` | attempts before a message fails |
| `app.outbox.backoff-seconds` | `30` | wait after the first failed attempt |
| `app.outbox.max-backoff-seconds` | `3600` | longest wait |
| `app.outbox.lease-seconds` | `120` | how long one send may take before it counts as interrupted |
| `app.outbox.batch-size` | `20` | messages per worker pass |
| `app.outbox.poll-ms` | `5000` | gap between worker passes |

The worker runs on instances that run jobs (`APP_INSTANCE_ROLE` `BOTH` or `WORKER`).
