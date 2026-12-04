# 0005: Visitor scope

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): the drill quota counts Azure scoring tokens, answers and repeats alike (O4, Review A R8); drill and mock limits are separate.

## Context

Anyone can sign in to try the public demo (decided earlier). Visitor-created question sets add storage abuse and prompt-injection surface. The app is mainly for Mariya; visitor features should stay minimal.

## Options

- (a) Visitors own and edit sets (as in spec v3).
- (b) Visitors use the public demo set read-only; editing only for Mariya.

## Decision

(b). In v1 visitors can: practice drills and topics on the demo set, run a short mock call, see their own progress and reports. They cannot create or edit sets, and their recordings are never stored.

- Visitor limits (config), counted separately per mode, while the visitor pool lasts (0004):
  - Drill and topic: 6 Azure scoring tokens per day. Every token counts, for an answer or a sentence repeat (each token reserves 10 minutes, about $0.22). For example, 3 answers with one repeat each.
  - Mock: one 3-minute call per day on the `standard` tier (its Azure token is part of the call allowance).
  - Using up one mode does not block the other; `/api/limits` reports both.
- Owner identity: `OWNER_CLERK_USER_ID` env var, checked on the server.
- Abuse controls: Clerk captcha and brute-force protection (Hobby), waitlist mode as an emergency switch, per-IP rate limit in Phase 5.
- The data model still supports per-user sets (`QuestionSet.ownerId`), so this can be opened later behind a per-user cap.

## Consequences

- No visitor storage or injection surface from user-written questions.
- Editing stays fully demoable on Mariya's account.
- The UI hides editing for visitors; the server refuses it regardless.

## Sources

- Review sections 2.8 and 4 (D3, D4); Review A R8
- https://clerk.com/pricing
