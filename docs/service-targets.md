# Service targets

Service targets say how fast a team answers and solves: "first response within 1 hour, resolution within 8 working
hours". A workspace keeps them as **policies**; workflows start a policy's **clocks** on an object (a ticket, an
order, an asset) and pause, resume, meet or reopen them. Capisco counts working time, warns, and announces a breach
once, so escalations are ordinary workflows.

## Business calendars

Administration > Business calendars. Besides the non-working weekdays and holidays a calendar has:

- **Time zone** - an IANA zone such as `Asia/Bangkok`; empty means UTC.
- **Working hours** per weekday, e.g. `09:00-12:00, 13:00-18:00`. A day left empty works all day; a calendar without
  hours counts whole working days as before. Hours must be in order, not overlap and stay within the day; a wrong
  zone or span is refused on save.

![Time zone and working hours of a calendar](images/service-targets/calendar-hours.webp)

A target counted in a calendar only uses working minutes: a 4-hour target opened on Friday at 17:30 with a holiday on
Monday is due on Tuesday at 13:30. Without a calendar every minute counts. Calendars travel with staging, hours and
zone included.

## Policies

Workspace settings > Content > Service targets, for the workspace's owners and builders (and administrators).

- A policy has a name, the calendar its targets count in, and up to 20 **targets**: a key (`response`, `resolution`),
  a label, working minutes, the share after which it warns (default 80 %) and what reopening does to it:
  - `KEEP` - a met target stays met (a first response is answered once),
  - `CONTINUE` - it runs on with the time that was left,
  - `RESTART` - it starts again with its full time.
- Every save is a new **version** with a note on what changed; the versions stay listed, and each save is written to
  the audit trail (`SERVICE_TARGET_POLICY`). Saving the same definition again changes nothing.
- A clock keeps the version it was started with, so changing a policy never moves the due time of running work.
- **Retire** stops a policy from starting new clocks; running ones go on.

## Clocks

The workflow node **Service targets** (`targets.clock`) works on one object, named by `objectType` and `objectId`
(an object action or a field save passes both):

| Operation | What happens |
| --- | --- |
| Start | starts every target of the policy that has no clock on the object yet; starting again changes nothing |
| Pause | stops the time of running clocks, with a reason such as "Waiting for customer"; a paused clock never warns or breaches |
| Resume | runs paused clocks again; the due time moves on by what was left |
| Meet | meets the named targets (`response`), or all; a breached target is met late |
| Reopen | applies each met target's reopen rule |
| Change policy | moves the object to another policy (e.g. after a priority change): running and paused clocks keep the working minutes they used and count the new target's time and calendar from now, targets without a clock start, met ones stay met; the history shows `moved to another policy` |
| Read | changes nothing; only returns the clocks |

The node returns `changed` and `breached` (the target keys the step touched) and `clocks`: every clock of the object
after the step, by target key, with `state` (running, paused, breached, met, met-late), `label`, `policy`, `dueAt`
(empty while paused or met) and `remaining` (working minutes, negative once overdue). A workflow can so keep a due time
in its own table, e.g. `${clock.clocks.resolution.dueAt}` after a node named `clock`.

With a user behind the run the object must be visible to them; a run without a user (started by an event, say) acts
for its workflow's workspace. Every step is kept as a clock event (who, when, why) and shown as the clocks' history.

Every 30 seconds (`app.service-targets.tick-ms`) Capisco checks the running clocks:

- **Warning** - when the warning share is used up, the workspace event `target.warning` fires.
- **Breach** - when the working time ran out, the clock is marked breached, the audit trail gets `TARGET_BREACHED`
  and the workspace event `target.breached` fires.

Both happen once per clock and cycle: the mark is guarded by the clock's row version, so two instances never announce
the same breach, and the event's key (`clock:<id>:<cycle>:<event>`) is delivered once. Both events carry `objectType`,
`objectId`, `target`, `label`, `policy` and `dueAt`. An escalation is a workflow subscribed to them (Messaging >
Trigger): notify the team lead, raise the priority with **Set object fields**, or wait and escalate further.

A typical service desk wiring:

1. A new ticket - **Start** the policy that matches its priority.
2. An answer to the customer - **Meet** `response`; a status "waiting for customer" - **Pause**.
3. The customer writes back (`conversation.entry-added`) - **Resume**; solved - **Meet**; reopened - **Reopen**.

## Where clocks show up

![Service targets and record fields of a ticket, with their history](images/service-targets/object-page.webp)

- **Object page** and the App Builder widget **Service targets** (`servicetargets`, object type and id such as
  `${param.id}`; the title is the widget's own): each target with its state (running, at risk, paused, breached, met, met late), the due time, the
  working time left and the history.
- **Lists** - the page data provider `ontology.objects` adds per target `target.<key>.state`, `target.<key>.due` and
  `target.<key>.remaining` (working minutes, negative once overdue), next to the record fields.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/service-targets/policies?workspace=<key>` | the workspace's policies (builders) |
| PUT | `/api/service-targets/policies/{name}?workspace=<key>` | `{definition, note}`: save a new version |
| GET | `/api/service-targets/policies/{name}/versions?workspace=<key>` | every version with its note |
| DELETE | `/api/service-targets/policies/{name}?workspace=<key>` | retire |
| GET | `/api/ontology/runtime/objects/{type}/{id}/targets` | the object's clocks and their history |

Tables: `service_target_policy`, `service_target_policy_version`, `service_clock`, `service_clock_event`. Policies
travel with a workspace's staging export (current version, retired ones as retired); an import saves a new version
only when the definition differs. Clocks and their history stay with each installation.
