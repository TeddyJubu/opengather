# State machines, concurrency, and failure handling

These rules are normative. Implement transitions in domain services with table-driven and concurrent integration tests. UI labels are projections of these states, not alternative sources of truth.

## 1. Event lifecycle

`draft -> published -> ended -> archived`

`published -> canceled -> archived`

Deletion is a separate visibility/retention state and may be requested from appropriate states. Ending follows the event clock or an explicit authorized action. A TBD event does not end because of a fabricated timestamp. Canceling a draft simply removes the draft; it does not notify people who were never invited.

Publishing is idempotent. Canceling twice creates one logical cancellation and one eligible refund per item. Cancellation invalidates admission, reminder, broadcast, and offer work through a resource/schedule version. Do not allow an ordinary edit to reactivate a canceled event. Cloning creates a new event and explains that guests must respond again.

Changing date, time zone, or venue creates a new revision and a notification decision. Existing admitted guests remain admitted until an explicit reconfirmation policy says otherwise. A host may not lower capacity below current confirmed plus held inventory. Reduce reservations or cancel admissions explicitly first.

## 2. Participation dimensions

| Dimension | Values |
|---|---|
| Intent | `undecided`, `going`, `maybe`, `declined` |
| Moderation | `not_required`, `pending`, `approved`, `rejected`, `removed` |
| Allocation | `none`, `waiting`, `held`, `confirmed`, `released` |
| Check-in | Derived from attendee/ticket check-in records, not an RSVP label. |
| Financial state | Belongs to an order/payment, not the RSVP enum. |

Only `going` plus permitted moderation plus a successful allocation can show Confirmed. `going/pending/none` shows Awaiting approval. `going/approved/waiting` shows Waitlisted. A paid reservation at `held` shows Checkout reserved, not Ticket purchased.

A declined participant may retain a buyer-receipt grant without retaining venue or conversation access. A previously removed participant cannot restore access by submitting a new RSVP using the same principal.

## 3. Free-event RSVP command

Preconditions: current actor owns the participation or has an explicit host-assist capability; event access requirements satisfied; input validated; expected revision/idempotency key valid.

Transaction order:

1. Lock the event's capacity row. Every allocation writer uses the same row.
2. Lock or create the participation under its uniqueness constraint, then the active queue entry if relevant.
3. Recheck event lifecycle, deadline, RSVP-open state, moderation, block/removal, and current party size inside the transaction.
4. For decline or a reduction, release the appropriate confirmed/held seats exactly once and update attendee records.
5. For Maybe, release any confirmed reservation and set no allocation. Reject a new Maybe if that option is disabled, except that withdrawal is always possible.
6. For Going requiring approval, store pending moderation and no capacity allocation. Do not grant the exact venue.
7. For eligible Going, admit only if enough seats exist and no eligible waiting party is bypassed. Otherwise enqueue if allowed, or return a conflict while preserving the prior reservation.
8. Write the new revision, audit evidence as needed, and an outbox event in the same transaction. Commit before any external notification.

For an already admitted party requesting extra seats, preserve its original seats if the increase fails. Do not evict the whole group into the waitlist unless the participant explicitly accepts that change. Additional seats cannot jump an existing waiting queue.

Deadlines block new admission and increases, not withdrawal. Changing Going to Declined remains available after deadline; post-event historical corrections require explicit host capability and never silently rewrite financial history.

## 4. Waitlist ordering and promotion

Use `eligible_at` plus a stable sequence/ID. A request becomes eligible when verified, approved if required, and requesting Going. A guest who withdraws and later rejoins receives a new queue position. This deliberately differs from preserving the first RSVP forever.

The worker locks the same event capacity row, checks registration remains open, and selects the first eligible queue entry. The whole party must fit. If it does not fit, stop; do not silently skip it. The host may explicitly reprioritize with a reason. Reprioritization cannot increase capacity.

For free events, promote and allocate in one transaction, then notify through the outbox. Duplicate promotion jobs observe the committed state and do nothing. For paid events, create an expiring offer/hold rather than charging a stored card. Pending approval requests are not eligible merely because a seat opened.

## 5. Poll finalization and recurrence

Poll votes are availability, not automatically attendance consent. By default, finalization sets the selected time and asks participants to confirm. A user may explicitly opt into automatic conversion before voting. That conversion still follows approval/capacity rules and can produce a waitlist rather than confirmed attendance.

Finalization locks the poll and event revision. Two concurrent finalizations cannot select two different times. A later change uses the event-edit path and notifies appropriately.

Recurrence stores local time plus IANA zone and creates occurrences through a bounded materialization horizon, initially 12 weeks. A unique occurrence key makes regeneration idempotent. Changing a series affects only the explicitly selected future occurrences. Handle nonexistent or ambiguous DST wall times with an explicit saved policy; do not silently add/subtract an hour based on a server's timezone.

## 6. Checkout and reservation lifecycle

Suggested order lifecycle: `draft -> reserved -> checkout_pending -> paid -> fulfilled`, with separate `expired`, `canceled`, `failed`, and `reconciliation_required` outcomes. Refund/dispute status remains a separate dimension so an order can be partially refunded.

Reservation lifecycle: `active -> committed` or `active -> release_pending -> released`. The local expiry timestamp triggers reconciliation; it is not universal proof that the provider can no longer charge.

Checkout process:

1. Validate provider capability, event, actor, tier sale window, quantities, and promotion rules.
2. Calculate an immutable quote. Lock event capacity, then all involved tier rows in sorted order, then promotion counters.
3. Reserve all requested seats and any capped promo uses atomically. An order is all-or-nothing; do not sell half the party unintentionally.
4. Commit the order/reservation and a checkout-creation intent with a stable provider idempotency key.
5. Create the provider checkout session outside the database transaction, persisting its identity on success. Retry with the same key if the response is lost.
6. Only verified provider success or a committed zero-price order may issue tickets. Use one unique issuance key per order seat.

Default reservation duration is a configurable 30 minutes, subject to the provider's actual allowed session lifetime verified during implementation. Synchronize application and provider expirations; do not create a 10-minute local hold with a provider checkout that remains payable for 24 hours.

On timeout with uncertain provider state, mark reconciliation required and retain inventory until safely released. Alert on excessive uncertainty. Do not optimistically sell those seats twice. If a late verified payment arrives after capacity has been irreversibly reallocated, do not oversell: mark fulfillment failed, create a clearly tracked compensating refund, and tell the buyer what is happening. A compensating refund is not complete until the provider confirms it.

For an event canceled during checkout, forbid fulfillment even if the browser returns success. Reconcile payment and issue the required refund workflow. A failed email does not roll back a paid ticket; the buyer can retrieve it after verification.

## 7. Approval and payment

Default: apply -> approve -> checkout offer -> pay -> fulfill. The offer expires and releases its reservation if not accepted. A new offer requires a new valid allocation. No charge occurs merely because a host clicked Approve.

Optional authorization-before-approval is a separate adapter capability. Record `capture_before`, handle expiry before host approval, cancel authorization on rejection, and prevent fulfillment until capture succeeds. If the provider cannot safely support the sequence, hide the option. Never make an indefinite authorization promise.

## 8. Webhooks and reconciliation

Read and verify the raw request body using the provider SDK and endpoint secret. Validate mode and connected-account scope. Insert a receipt with a unique provider event/account/mode key and acknowledge only after it is durable. Process asynchronously.

Duplicate events are normal input, not exceptional corruption. Out-of-order events cannot regress canonical payment state; retrieve the authoritative provider object when necessary. Do not equate every `checkout completed` notification with settled funds for every payment method. Initial checkout should enable only methods whose settlement lifecycle has been implemented.

Reconciliation compares stale reservations, unknown attempts, pending refunds, and unfulfilled successful payments with provider state. Log contradictions and surface operator action. A malicious webhook, another connected account's payment, or a test-mode event cannot create a live ticket.

## 9. Refunds and cancellation

Refunds use immutable line allocations so discounts and fees are not recomputed at today's price. Whole-ticket refund is the required initial action. Any monetary adjustment that keeps admission valid is a separately modeled adjustment, not an ambiguous partial ticket refund.

Before requesting a refund, lock relevant order items, compute remaining refundable amount, create a pending refund with a stable idempotency key, and prevent duplicate requests. On confirmed refund, revoke the affected ticket and update reporting. For event cancellation or a host-requested ticket cancellation, admission is invalidated immediately even while money is returning.

Define a disclosed policy for already-used tickets; do not accidentally invalidate an unrelated ticket because two items share an order. An insufficient provider balance or API outage leaves refund pending/failed, with retry and operator visibility.

External contribution links never enter the verified payment state machine. A guest's 'I paid' checkbox is recorded as `self_reported`, not `paid`.

## 10. Check-in

Require an authenticated event-scoped staff actor and online authorization. Hash the opaque scanned credential, find a ticket within the correct event, and validate ticket/event state. Perform an atomic conditional insert/update protected by a uniqueness constraint for current admission.

Exactly one of two simultaneous scans succeeds. The loser receives Already checked in plus safe time/staff information if policy permits. Invalid, refunded, revoked, wrong-event, and already-used are distinct staff-visible outcomes, without enabling public ticket enumeration.

A group order contains separate tickets. Staff can select the attendees currently present. Manual name lookup runs the same check-in command. Undo appends a reversal with a reason and releases the unique current check-in state; it never deletes the audit history.

Offline global duplicate prevention is explicitly out of scope. Native clients must not silently accept offline scans as confirmed admission. A future offline mode would require a separate risk model and conflict protocol.

## 11. Notification states

Logical notification: `planned -> eligible -> dispatched` or `canceled/suppressed`.

Channel attempt: `queued -> sending -> accepted -> delivered` where supported, with `retryable_failure`, `permanent_failure`, `unknown`, and `suppressed`.

Provider accepted is not delivered; delivered is not read. Polling provider status must not invent a read receipt. A recipient who opts out between queueing and sending is suppressed according to message category. Material security notices and requested receipts follow the disclosed transactional policy, not marketing preferences.

Use logical deduplication keys such as `(event_id, recipient_id, category, schedule_version, offset, channel)`. A canceled or rescheduled event invalidates old versions. Each worker rechecks current state before a send. Do not hold a database transaction open while an SMTP server responds.

## 12. Deletion and revocation

Revocation immediately changes server authorization and invalidates application caches. Existing short-lived signed asset links may remain valid for a documented maximum of 60 seconds; use an authenticated proxy for particularly sensitive downloads that require immediate enforcement. Previously downloaded data cannot be recalled.

Deletion transitions through requested, blocked-by-obligation if relevant, processing, and completed. Purge source media, derivatives, generated exports, indexes, and derived social edges. Backups age out according to retention and must reapply a deletion ledger on restore. Financial retention decisions are explicit operator policy, not arbitrary cascading deletion.
