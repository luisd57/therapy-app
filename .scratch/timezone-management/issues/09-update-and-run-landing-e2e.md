# 09 - Update and run the landing end-to-end suite

> Moved to #158 on 2026-12-08 (ADR-0011).

**What to build:** The public reservation flow is verified end to end against the
timezone-aware browser - and confirmed green rather than assumed.

**A green suite says nothing about zones.** It was expected to break when the Slot
grid gained 30-minute Start Increments and the response stopped grouping Slots by
date. It did not, because it is coupled to the flow rather than to times: it
asserts that a Slot button exists (matched on the text "min", which matches any
duration) and that a reservation completes. The day-dependent failures it used to
show were tickets 05 and 12, both fixed.

There is **no assertion anywhere** that the zone banner names both
zones, or that the selected Slot and the confirmation show the Practice time
alongside the Requester's. Those are the behaviours a Requester abroad actually
depends on, and they are the substance of this ticket. Adding them is not
optional cleanup on top of a green suite; it is the reason the suite being green
does not yet mean anything about timezones.

The suite depends on seeded schedule data, which is why it is blocked by ticket
08, and on the Slot grid, which is why it is blocked by ticket 04 - until both
land it exercises a grid the practice will never run on.

**Blocked by:** 04, 05, 08

**Status:** ready-for-agent

- [ ] The zone banner is asserted to name the Viewer Zone and the Practice Timezone
- [ ] The selected Slot screen is asserted to show both times
- [ ] The confirmation screen is asserted to show both times
- [ ] At least one spec asserts a rendered Slot time, so a zone regression can fail the suite
- [x] Existing specs updated for the Modality flow that ticket 05 reshapes (done in PR #39, which updated `slot-browser.spec.ts`, `next-available-week.spec.ts` and `fixtures/helpers.ts` for it)
- [ ] A Requester can complete a reservation end to end
- [ ] The suite runs green against the real seeded schedule and 90-minute sessions
- [ ] Any failure traced to this work is fixed, not skipped or retried around

## Comments

**2026-09-28** - A gap left by `test-suite-hardening/12` (PR #98), recorded here because it is a
landing e2e check and small enough to fold in.

Since that PR the e2e helpers take `PRACTICE_ZONE` from `PRACTICE_TIMEZONE_FALLBACK` in
`landing/src/config.ts`, not from the API's `PRACTICE_TIMEZONE`. Ticket 05 accepted the fallback
because every slots response overwrites it. But `AppointmentFlow.svelte` computes the first
Modality preselection from the fallback before any fetch. If the API zone changes and the
fallback does not, a Requester gets the wrong preselection, and both `Preselection` groups stay
green because they read the same fallback.

The fix is one assertion. `landing/e2e/global-setup.ts` already fetches `next-available-week`,
and that response carries `practice_timezone`. Fail the setup when it differs from
`PRACTICE_TIMEZONE_FALLBACK`.

Not worth doing: the stubbed Slot instants in `modality-first.spec.ts` and
`next-available-week.spec.ts` hardcode the Caracas offset ("08:00 practice-local"). A zone change
turns them red with a wrong rendered time, which is the failure you want.
