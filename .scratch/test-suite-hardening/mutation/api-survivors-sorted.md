# API surviving mutants, sorted

The survivors in `api-survivors.md`, outside the files with an open ticket, with a call on what
each one is. Like that list it is evidence, not a backlog (ADR-0010). The call is there for
whoever touches the line next. Sorted by hand, so a rerun of the list does not update this file.

| | |
|---|---|
| Date | 2026-10-09 |
| Sorted from | `api-survivors.md` at `ccfdc24` |
| Source read at | `339b00e`, squashed into `fd6e403`. `API/src` is the same at all three commits |
| Kind 1, real gap | 1 |
| Kind 2, harmless | 81 |
| Kind 3, awkward but real | 9 |
| Sorted | 91 |
| Skipped | 0 |
| Total | 91 |

The timed-out mutant (`AvailabilityComputer.php` line 108) is not a survivor and is not sorted.

Ticket 17 closed on 2026-10-10 and its ten skipped rows were sorted then. Seven were real gaps
and are killed, so they left the total: the lock mismatch check and the four day-start rows in
`AppointmentRequestService.php`, and the two zero guards in `SlotGenerationRules.php`. The other
three are in Kind 2.

Ticket 21 closed on 2026-10-15. Its four skipped rows, the `return` after each failed rule in
`PasswordStrengthValidator.php`, are killed: a password breaking two rules now reports only the
first. The Kind 1 `CreateTherapistCommand.php` line 54 row is killed too, since each rule's
message is now checked at the command line. All five left the total. The command's Kind 2
success line, line 65 here, is line 71 after the change.

Ticket 26 closed on 2026-10-29. Its eight Kind 1 rows, the two week filters in
`GetNextAvailableWeekHandler.php`, are killed: the controller test now seeds a Schedule Exception
and a confirmed Appointment and runs the real availability computation. All eight left the
total. The six Kind 2 rows on the same lines stay. They are no longer shared with a Kind 1 row,
but an ignore there would still drop the eight kills.

Ticket 27 closed on 2026-11-17. Its Kind 1 row, the LessThan on the lookahead loop in
`GetNextAvailableWeekHandler.php`, is killed: a unit test closes every week inside the lookahead
with a Schedule Exception, leaves the next one open, and runs the real availability computation.
The row is removed from the counts, and that file has no Kind 1 rows left.

Ticket 28 closed on 2026-11-17. Its ten Kind 1 rows in `TherapistSchedule.php` are killed: create
and update each get a malformed start and end, junk before and after an end, an hour past 23 and
a minute past 59, every case one only the named rule refuses, plus a 23:00 to 23:59 block and an
update with equal start and end. All ten left the total. The two Kind 2 CastInt rows stay. They
are no longer shared with a Kind 1 row, but an ignore on line 213 would still drop the kills.

Ticket 29 closed on 2026-11-17. Its four Kind 1 rows in `AppointmentEmailSender.php` are killed:
the daily agenda, sent with one Appointment, states Verified or Pending in both bodies, and both
bodies say "1 confirmed appointment" for one and "2 confirmed appointments" for two, each
asserted through to the words after the count. All four left the total. The Kind 2 colour row on
line 437 and the Kind 3 href rows stay.

Ticket 30 closed on 2026-11-17. Its eight Kind 1 rows in `Appointment.php` are killed: request()
refuses a whitespace-only city and country, book() refuses a whitespace-only name, city and
country, and book() stores all three trimmed. All eight left the total. The Kind 2 FalseValue row
on reconstitute() stays.

Ticket 31 closed on 2026-11-17. Its two Kind 1 rows in `AvailabilityComputer.php` are killed: a
candidate starting exactly at the window end is not offered, and one starting exactly at `now` is
past, each with the Slot shown offered first. Both left the total. The seven Kind 2 rows stay.

Ticket 32 closed on 2026-11-17. Its two Kind 1 rows in `RedisJwtBlocklist.php` are killed: a
revoked jti and a per-user cutoff each hold one second before their TTL and are gone at exactly
the TTL, for two TTLs, with time moved on a `MockClock` behind the `ArrayAdapter`. Both left the
total. The seven Kind 2 rows stay.

Ticket 33 closed on 2026-11-21. Its seven Kind 1 rows in `DoctrineAppointmentRepository.php` are
killed: the confirmed lookup for one practice day returns Appointments at the day's midnight and
in its last minute, and leaves out the last minute of the day before and the next midnight. All
seven left the total, and that file has no rows left.

Ticket 34 closed on 2026-11-24. Its six Kind 1 rows, three in `SetTherapistScheduleHandler.php`
and three in `UpdateTherapistScheduleHandler.php`, are killed: creating a block that starts when
another on that day ends, or ends when it starts, succeeds, and so does updating a block to touch
another on either side. All six left the total, and neither file has rows left.

Ticket 35 closed on 2026-11-24. Its three Kind 1 UnwrapRtrim rows, one each in
`InvitePatientHandler.php`, `RequestPasswordResetHandler.php` and `ResendInvitationHandler.php`,
are killed: with a frontend URL ending in a slash, each link handed to the email sender has one
slash before its path. All three left the total. The two Kind 2 log-context rows on each file stay.

Ticket 36 closed on 2026-12-01. Its Kind 1 UnwrapTrim row in `ScheduleException.php` is killed: a
Schedule Exception created with a padded reason returns it without the padding, and one created
with a whitespace-only reason returns an empty one. The row left the total. The Kind 1 LessThan
row on that file stays for ticket 37.

Ticket 37 closed on 2026-12-05. Its Kind 1 LessThan row in `ScheduleException.php` is killed: a
Schedule Exception starting at the Instant a Slot ends does not overlap it, and one starting a
minute earlier does. The row left the total, and that file has no rows left.

Ticket 38 closed on 2026-12-05. Its two Kind 1 UnwrapTrim rows in `Address.php` are killed: an
Address created with a padded postal code or a padded state returns it without the padding. Both
left the total, and that file has no rows left. A whitespace-only postal code or state used to be
stored as an empty string and is now stored as null, the same as an empty one.

Ticket 39 closed on 2026-12-06. Its two Kind 1 TrueValue rows in `DoctrineUserRepository.php` are
killed: with two active Patients and one inactive one stored, the Therapist's Patient list holds
the two active ones only and reports a total of 2. Both left the total, and that file has no rows
left.

Ticket 40 closed on 2026-12-06. Its Kind 1 Coalesce row in `PatientRequestAppointmentHandler.php`
is killed: a Patient whose profile holds Europe/Madrid requests with Asia/Tokyo, and the stored
Appointment reads back Asia/Tokyo through the Therapist's appointment view. The row left the total,
and that file has no rows left.

Ticket 41 closed on 2026-12-06. Its Kind 1 MethodCallRemoval row in
`InvalidLockTokenException.php` is killed: a public Appointment request with a lock token no Slot
Lock holds gets a 400 with code `INVALID_LOCK_TOKEN` and its message, and a Patient's gets the
same status and code. The row left the total, and that file has no rows left.

Ticket 42 closed on 2026-12-06. Its Kind 1 NotIdentical row in `User.php` is killed: a profile
update carrying Asia/Tokyo stores it, and a phone-only update leaves a stored Europe/Madrid in
place. The row left the total, and that file has no rows left.

Ticket 43 closed on 2026-12-06. Its Kind 1 UnwrapStrReplace row in `RenderedTime.php` is killed:
a request acknowledgment to a Requester in America/New_York labels the time "New York", with no
underscore. The row left the total, and that file has no rows left.

- **1, real gap**: output or stored state changes through a public seam, on input the system can
  really receive, and an existing test seam can see it.
- **2, harmless**: equivalent mutant, or it only changes diagnostics or narration (log context,
  console success text, exception int code, inline colour).
- **3, awkward but real**: a true difference that needs input the system does not produce today
  (a second therapist, a race, a config value with a quote in it).

## Kind 1, real gap (1)

### `src/Infrastructure/Persistence/Doctrine/Appointment/Repository/DoctrineSlotLockRepository.php`

| Line | Mutator | Reason |
|---|---|---|
| 70 | IncrementInteger | With 50-minute sessions on a 30-minute increment, two active locks can overlap one candidate. The limit keeps that from being a NonUniqueResultException. No test has two matching locks. |

## Kind 2, harmless (81)

An ignore covers the whole statement. A row marked (shared) sits on a statement that also has
kind 1 rows, so an ignore there would hide those.

The classes that repeat (log `message` key, Doctrine type fast path, console narration) are
`infection.json5` material per ADR-0010, not a comment per line. The first two are grouped below,
with the reason stated once and a File column.

### `src/Application/Appointment/Handler/GetNextAvailableWeekHandler.php`

| Line | Mutator | Reason |
|---|---|---|
| 78 | LessThan | Equivalent. The computer re-checks every slot and no slot crosses the week's midnight edge, so a Schedule Exception touching the edge blocks nothing. |
| 78 | LogicalAnd | Equivalent. It passes a superset and the computer re-checks. |
| 79 | GreaterThan | Equivalent, as 78 LessThan. |
| 83 | LessThan | Equivalent, same for appointments. |
| 83 | LogicalAnd | Equivalent, superset. |
| 84 | GreaterThan | Equivalent, as 83 LessThan. |

### `src/Infrastructure/Console/Appointment/SeedScheduleCommand.php`

| Line | Mutator | Reason |
|---|---|---|
| 65 | MethodCallRemoval | Doctrine flushes the managed block on the next save, so the deactivation still lands. Only a call-count assertion could see this. |
| 67 | MethodCallRemoval | Console narration of a dev seed command. |
| 81 | DecrementInteger | The counter only feeds the success line. |
| 94 | Increment | Same. |
| 97 | MethodCallRemoval | Success line of a dev seed command. Exit code and rows are pinned. |
| 99 | ArrayItemRemoval | Summary table header, narration. |
| 100 | ArrayItemRemoval | Summary table cell, narration. |
| 102 | IncrementInteger | Same. |
| 103 | IncrementInteger | Same. |
| 103 | DecrementInteger | Same. |
| 104 | Ternary | Same. |
| 104 | IncrementInteger | Same. |
| 105 | DecrementInteger | Same. |
| 105 | Ternary | Same. |
| 107 | MethodCallRemoval | The table itself, narration. |

### `src/Domain/Appointment/Entity/TherapistSchedule.php`

| Line | Mutator | Reason |
|---|---|---|
| 213 | CastInt | `$hours > 23`. Equivalent. The regex already guarantees two digits and PHP compares a numeric string with an int as numbers. |
| 213 | CastInt | `$minutes > 59`. Same. |

### `src/Infrastructure/Email/Appointment/AppointmentEmailSender.php`

| Line | Mutator | Reason |
|---|---|---|
| 77 | BitwiseOr | The name goes into element text. `<`, `>` and `&` are still escaped and a quote needs no escaping there. |
| 147 | BitwiseOr | Same, requester name. |
| 229 | BitwiseOr | Same as line 77. |
| 298 | BitwiseOr | Same as line 77. |
| 437 | Ternary | Inline colour next to the payment label. Presentation only, the label is the kind 1 row. |

### `src/Domain/Appointment/Entity/Appointment.php`

| Line | Mutator | Reason |
|---|---|---|
| 288 | FalseValue | Default on reconstitute(), which only tests call. Dropping the default would remove the mutant. |

### `src/Domain/Appointment/Service/AvailabilityComputer.php`

| Line | Mutator | Reason |
|---|---|---|
| 30 | LessThanOrEqualTo | Equivalent. An empty window yields nothing either way, the early return is a shortcut. |
| 39 | DecrementInteger | `setTime(-1, 0)`. Equivalent. Only the cursor's day is read. This adds one earlier day whose slots all fall before `from`. |
| 39 | IncrementInteger | `setTime(1, 0)`. Equivalent. Same day, the hour and minute are never read. |
| 39 | DecrementInteger | `setTime(0, -1)`. Equivalent, as `setTime(-1, 0)`. |
| 39 | IncrementInteger | `setTime(0, 1)`. Equivalent, as `setTime(1, 0)`. |
| 96 | LessThanOrEqualTo | Equivalent. A zero-length block fits no session, so the loop leaves on its first check. |
| 138 | ConcatOperandRemoval | Equivalent. A space in a createFromFormat pattern also matches no space, so the string parses the same. |

### `src/Infrastructure/Security/RedisJwtBlocklist.php`

| Line | Mutator | Reason |
|---|---|---|
| 19 | TrueValue | Equivalent. isRevoked() reads only whether the key exists. |
| 19 | MethodCallRemoval | Same, the stored value is never read. |
| 43 | LogicalAnd | Differs only when a hit holds a non-int, and the one writer stores an int. A miss fails is_int either way. |
| 48 | Concat | Key text is internal. Read and write build it with the same function. |
| 48 | ConcatOperandRemoval | Same. |
| 54 | Concat | Same for the cutoff key. |
| 54 | ConcatOperandRemoval | Same. |

### `src/Infrastructure/Email/User/SymfonyEmailSender.php`

| Line | Mutator | Reason |
|---|---|---|
| 62 | BitwiseOr | Patient name in element text, as AppointmentEmailSender line 77. |
| 159 | BitwiseOr | Same, user name. |

### `src/Infrastructure/Http/EventSubscriber/RateLimitSubscriber.php`

| Line | Mutator | Reason |
|---|---|---|
| 22 | ArrayItemRemoval | Cold-cache artefact, see the note in api-survivors.md. The compiled container already holds the subscription, so no test can see the mutant. Not generated on a warm cache. |
| 23 | DecrementInteger | Same. |
| 23 | IncrementInteger | Same. |
| 23 | ArrayItemRemoval | Same. |

### Log context `message` key (14)

The case ADR-0010 names. `exception` still carries the message.

| File | Line | Mutator |
|---|---|---|
| `src/Application/User/Handler/InvitePatientHandler.php` | 79 | ArrayItemRemoval |
| `src/Application/User/Handler/InvitePatientHandler.php` | 80 | ArrayItem |
| `src/Application/User/Handler/RequestPasswordResetHandler.php` | 73 | ArrayItemRemoval |
| `src/Application/User/Handler/RequestPasswordResetHandler.php` | 74 | ArrayItem |
| `src/Application/User/Handler/ResendInvitationHandler.php` | 80 | ArrayItemRemoval |
| `src/Application/User/Handler/ResendInvitationHandler.php` | 81 | ArrayItem |
| `src/Application/Appointment/Handler/CancelAppointmentHandler.php` | 48 | ArrayItemRemoval |
| `src/Application/Appointment/Handler/CancelAppointmentHandler.php` | 49 | ArrayItem |
| `src/Application/Appointment/Handler/ConfirmAppointmentHandler.php` | 48 | ArrayItemRemoval |
| `src/Application/Appointment/Handler/ConfirmAppointmentHandler.php` | 49 | ArrayItem |
| `src/Application/User/Handler/ActivatePatientHandler.php` | 77 | ArrayItemRemoval |
| `src/Application/User/Handler/ActivatePatientHandler.php` | 78 | ArrayItem |
| `src/Application/Appointment/Service/AppointmentRequestService.php` | 131 | ArrayItemRemoval |
| `src/Application/Appointment/Service/AppointmentRequestService.php` | 132 | ArrayItem |

### `src/Domain/Exception/DomainException.php`

| Line | Mutator | Reason |
|---|---|---|
| 14 | DecrementInteger | The int code is never read, there is no getCode() call in src. Errors are keyed by getErrorCode(). |
| 14 | IncrementInteger | Same. |

### `src/Infrastructure/Console/User/CreateTherapistCommand.php`

| Line | Mutator | Reason |
|---|---|---|
| 65 | MethodCallRemoval | Success line. Exit code and the stored therapist are pinned. |

### `src/Infrastructure/Http/EventSubscriber/SecurityHeadersSubscriber.php`

| Line | Mutator | Reason |
|---|---|---|
| 15 | ArrayItemRemoval | Cold-cache artefact, same as RateLimitSubscriber. |

### Doctrine type fast path (9)

Equivalent. The value object is Stringable and `__toString()` returns the same value, so the
fall-through to stringValue() gives the same string.

| File | Line | Mutator |
|---|---|---|
| `src/Infrastructure/Persistence/Doctrine/Type/AppointmentIdType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/EmailType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/ExceptionIdType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/PhoneType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/ScheduleIdType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/SlotLockIdType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/TimezoneType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/TokenIdType.php` | 39 | ReturnRemoval |
| `src/Infrastructure/Persistence/Doctrine/Type/UserIdType.php` | 39 | ReturnRemoval |

### `src/Infrastructure/Persistence/Doctrine/Type/ReadsStringValueTrait.php`

| Line | Mutator | Reason |
|---|---|---|
| 18 | ArrayItemRemoval | Only changes the expected-types list in a developer-facing exception message. |

### `src/Infrastructure/Persistence/Doctrine/Type/UtcDateTimeImmutableType.php`

| Line | Mutator | Reason |
|---|---|---|
| 48 | ArrayItemRemoval | Only changes the expected-types list in a developer-facing exception message, as ReadsStringValueTrait line 18. |

### `src/Infrastructure/Security/JwtCookieManager.php`

| Line | Mutator | Reason |
|---|---|---|
| 24 | ConcatOperandRemoval | Equivalent. PHP reads "3600 seconds" as a positive offset, and the expiry-window test still passes. |

### `src/Infrastructure/Security/SecureTokenGenerator.php`

| Line | Mutator | Reason |
|---|---|---|
| 14 | IncrementInteger | Equivalent. intdiv(65, 2) and intdiv(64, 2) are both 32 bytes. |

### `src/Application/Appointment/Handler/LockSlotHandler.php`

| Line | Mutator | Reason |
|---|---|---|
| 51 | IncrementInteger | Equivalent, same intdiv. generate(33) and generate(32) are both 16 bytes. Line 50 in `api-survivors.md`. |

## Kind 3, awkward but real (9)

### `src/Infrastructure/Email/Appointment/AppointmentEmailSender.php`

| Line | Mutator | Reason |
|---|---|---|
| 148 | BitwiseOr | The URL goes into an href, where quote escaping does matter, but it is APP_FRONTEND_URL plus a fixed path, never user input. Pin it if the templates are reworked. |
| 420 | BitwiseOr | Same, the agenda's dashboard link. |

### `src/Infrastructure/Email/User/SymfonyEmailSender.php`

| Line | Mutator | Reason |
|---|---|---|
| 63 | BitwiseOr | Registration URL in an href. APP_FRONTEND_URL plus a hex token, never user input. Pin it if the templates are reworked. |
| 111 | BitwiseOr | Same, reset URL. |
| 160 | BitwiseOr | Same, login URL. |

### `src/Infrastructure/Persistence/Doctrine/Appointment/Repository/DoctrineTherapistScheduleRepository.php`

| Line | Mutator | Reason |
|---|---|---|
| 46 | ArrayItemRemoval | The therapist filter only shows with a second therapist, which the system refuses to create. Test it if that rule ever changes. |
| 57 | ArrayItemRemoval | Same. |

### `src/Infrastructure/Persistence/Doctrine/User/Repository/DoctrineInvitationTokenRepository.php`

| Line | Mutator | Reason |
|---|---|---|
| 59 | IncrementInteger | Needs two valid invitations for one email. Invite returns the existing one and resend revokes the old one, so only a race gets there. |

### `src/Infrastructure/Persistence/Doctrine/User/Repository/DoctrinePasswordResetTokenRepository.php`

| Line | Mutator | Reason |
|---|---|---|
| 57 | IncrementInteger | findValidByUserId() has no caller in src, and it needs two valid tokens for one user. Decide on the method before testing it. |
