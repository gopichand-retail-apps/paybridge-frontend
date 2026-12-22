# PayBridge Frontend Architecture

Maintained in this independent Git repository at **docs/architecture.md**. Updated **2026-11-09**. The guide covers the implemented stack, interfaces, data model, operational limits, and release requirements.

## Contents

1. [Scope, users, and repository boundary](#1-scope-users-and-repository-boundary)
2. [Context, containers, and trust boundaries](#2-context-containers-and-trust-boundaries)
3. [Source ownership and module map](#3-source-ownership-and-module-map)
4. [Screens, navigation, and lifecycle](#4-screens-navigation-and-lifecycle)
5. [Primary workflows and recovery](#5-primary-workflows-and-recovery)
6. [Domain, persistence, and data ownership](#6-domain-persistence-and-data-ownership)
7. [API and internal contracts](#7-api-and-internal-contracts)
8. [Security, privacy, and egress](#8-security-privacy-and-egress)
9. [Design, accessibility, and platform adapters](#9-design-accessibility-and-platform-adapters)
10. [Build, checks, and deployment](#10-build-checks-and-deployment)
11. [Architecture decisions and tradeoffs](#11-architecture-decisions-and-tradeoffs)
12. [Requirements traceability](#12-requirements-traceability)
13. [Dated verification and limitations](#13-dated-verification-and-limitations)
14. [Extension rules and companion repository](#14-extension-rules-and-companion-repository)

## 1. Scope, users, and repository boundary

A payment lifecycle simulator for synthetic merchants, operators, and auditors.

Simulated authorization/capture/refund flows, payment lookup, webhook delivery/retry, and reconciliation.

This repository owns the React/Vite web interface, public content, interaction state, and API adapter. The API owns authoritative domain records and permission decisions.

There are two independent Git roots for this application, each with its own README and architecture guide. A parent app/workspace folder is a checkout convenience. Use synthetic records; current local services remain on loopback.

### Boundaries

```mermaid
flowchart LR
  Merchant[Merchant, operator, auditor] --> Browser[React console :5601]
  Browser -->|mock default: same-origin Vite proxy| Vite[Vite proxy :5601]
  Vite -->|session cookie, CSRF, request ID| API[Spring Boot API :5602]
  Browser -.->|explicit API origin: credentialed CORS| API
  API --> Store[(H2 local or PostgreSQL profile)]
  API --> Simulator[Deterministic payment simulator]
  API --> Outbox[Transactional webhook outbox]
  Outbox --> Delivery[Signed in-process delivery adapter]
  Delivery --> Receiver[Webhook receiver and deduplication]
  API --> Audit[Audit event records]
  API --> Logs[Structured stdout logs]
  Browser -->|Minimal ui.error event| API
```

The payment simulator is an in-process adapter. There is no external processor, live payment, analytics collector, or card-data store in this prototype.

The build-time `VITE_IS_MOCK` switch defaults to `true` and selects the API origin only. Local
mock mode uses the same-origin Vite proxy; a deployed mock build requires an explicit
`VITE_MOCK_API_BASE_URL`. Live mode requires `VITE_REAL_API_BASE_URL`; neither mode falls back
to the other. Both modes load allowed profiles from `/api/v1/auth/profiles` and establish
server-managed sessions through `/api/v1/auth/profile-login`. The content model supplies
presentation labels only. The mode never creates identity, account/payment state, or idempotency
values in the browser; payment and tender flows remain sandbox-only.

## 2. Context, containers, and trust boundaries

```mermaid
flowchart LR
  U["PayBridge user"] --> F["React and Vite frontend - port 5601"]
  F -->|"API requests across an untrusted browser boundary"| A["Spring Boot / Java 17 API - port 5602"]
  A --> D["H2 - app-owned local persistence"]
  M["Validated public content model"] --> F
```

The browser must not grant roles or confirm prices, balances, payments, stock, or workflow completion based only on local state.

### Containers

- **Frontend:** React 19, TypeScript, Vite, Zod response validation, cookie-based API calls. `VITE_IS_MOCK` defaults to true at build time. Both modes fetch profile choices from the selected API and use server-managed sessions and API-owned payment data. Local mock development uses Vite's `/api` and `/actuator` proxy to port 5602 unless a mock API origin is explicitly configured.
- **API:** Spring Boot controllers, validation, exact-origin credentialed CORS, Spring Security session/CSRF, application service, payment simulator, webhook signer/receiver, JDBC repository, Flyway migrations, structured logging, and health endpoint.
- **Database:** file-backed H2 for local development and tests; PostgreSQL profile for a separately provisioned database.

## 3. Source ownership and module map

| Owner/path                                                                                                     | Responsibility                                                     |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [src/main.tsx](../src/main.tsx)                                                                                | Web entry and composition                                          |
| [src/api.ts](../src/api.ts)                                                                                    | API transport and response boundary                                |
| [src/config.ts](../src/config.ts)                                                                              | Build-time API mode selection                                      |
| [src/content.tsx](../src/content.tsx)<br>[src/content-bundled.ts](../src/content-bundled.ts)                                                                          | Content loading/provider contract                                  |
| [src/content-schema.ts](../src/content-schema.ts)                                                              | Runtime boundary validation                                        |
| [src/App.tsx](../src/App.tsx)<br>[src/pages/WorkspaceRoutes.tsx](../src/pages/WorkspaceRoutes.tsx)<br>[src/pages](../src/pages)<br>[src/hooks/useWorkspace.ts](../src/hooks/useWorkspace.ts)<br>[src/hooks/usePaymentActions.ts](../src/hooks/usePaymentActions.ts)<br>[src/workspace.ts](../src/workspace.ts)<br>[src/components/WorkspaceShell.tsx](../src/components/WorkspaceShell.tsx)<br>[src/components/NewPaymentDialog.tsx](../src/components/NewPaymentDialog.tsx) | Screens, route switch, shell, and interaction owners; see screen inventory |
| [src/domain/money.ts](../src/domain/money.ts)<br>[src/hooks/useDialogFocus.ts](../src/hooks/useDialogFocus.ts) | Client hooks, presentation state, and domain adapters              |
| [src/domain/intentKeys.ts](../src/domain/intentKeys.ts)<br>[src/hooks/useIntentAttempts.ts](../src/hooks/useIntentAttempts.ts) | Stable intent key store and the awaiting-confirmation lifecycle (PB-01) |
| [src/components/PaymentDetailsDrawer.tsx](../src/components/PaymentDetailsDrawer.tsx)<br>[src/components/PaymentWorkflowSection.tsx](../src/components/PaymentWorkflowSection.tsx)<br>[src/components/PaymentActionsSection.tsx](../src/components/PaymentActionsSection.tsx)<br>[src/components/PaymentRefundForm.tsx](../src/components/PaymentRefundForm.tsx)<br>[src/hooks/useRefundHistory.ts](../src/hooks/useRefundHistory.ts)<br>[src/components/RefundHistoryList.tsx](../src/components/RefundHistoryList.tsx)<br>[src/components/AwaitingConfirmation.tsx](../src/components/AwaitingConfirmation.tsx)<br>[src/hooks/useWebhookDeliveries.ts](../src/hooks/useWebhookDeliveries.ts)<br>[src/components/WebhookDeliveryList.tsx](../src/components/WebhookDeliveryList.tsx) | Payment details drawer sections, refund history, webhook delivery receipts, and unconfirmed-write notice (PB-02, PB-03, PB-D1) |
| [src/App.css](../src/App.css)<br>[src/index.css](../src/index.css)                                             | Authored styling and adaptation rules                              |
| [public/paybridge-model.json](../public/paybridge-model.json)                                                  | Active public content/locale contract; no private credentials      |
| [e2e](../e2e)                                                                                                  | Existing test/support directory; configured does not mean rerun    |
| [src/test](../src/test)                                                                                        | Existing test/support directory; configured does not mean rerun    |
| [.github/workflows](../.github/workflows)                                                                      | Configured CI; hosted outcomes require separate verification       |
| [src/api.test.ts](../src/api.test.ts)<br>[src/App.flows.test.tsx](../src/App.flows.test.tsx)                   | Examples of existing colocated tests                               |

The source map follows the existing framework directories and test placement.

## 4. Screens, navigation, and lifecycle

UI entry and interaction owners:

- [src/App.tsx](../src/App.tsx)
- [src/components/NewPaymentDialog.tsx](../src/components/NewPaymentDialog.tsx)

The active model is [public/paybridge-model.json](../public/paybridge-model.json). Preserve existing loading, empty, validation, permission, success, and failure states; model text does not provide server identity. This is a web SPA; the current source owns view/tab selection and component lifecycle. The Vercel rewrite is hosting configuration, not an additional UI router. Follow the authored source for request cancellation, retry, focus cleanup, and local preference behavior; do not infer an offline queue where none exists.

## 5. Primary workflows and recovery

### User scenarios

#### Merchant completes an approved payment

**Actor and precondition:** A merchant is signed into a local workspace profile and owns the target merchant account. The selected processor outcome is synthetic.

1. The merchant creates an intent with an amount in minor units, currency, description, and idempotency key.
2. The API validates the request, checks merchant ownership, and persists the intent and audit event.
3. The merchant requests authorization. The processor adapter returns its configured synthetic outcome; approval moves the intent to `AUTHORIZED`, while a decline moves it to `DECLINED`.
4. An authorized intent can be captured. The API updates captured amounts and writes a webhook outbox event in the same transaction.
5. The merchant delivers the pending event. The in-process adapter signs the exact payload, and the receiver verifies and deduplicates it.
6. An operator reconciles expected captures/refunds against received signed events. A matching ledger produces `MATCHED`; missing events produce `PENDING`, and differences produce `MISMATCH`.

The flow is idempotent for state-changing commands. A retry with the same key and payload returns the prior result; reuse with a different payload is rejected. No processor network call or transfer of funds occurs.

#### Merchant handles a declined authorization

**Actor and precondition:** A merchant creates an intent with the decline outcome selected in the processor simulator.

The API records a declined attempt and leaves the intent in `DECLINED`. Capture is rejected as an invalid state transition. The merchant can inspect the failure reason/state and create a new intent for a later attempt; this workflow does not claim that a real issuer or processor declined a payment.

#### Operator reviews an authorization and refund

**Actor and precondition:** An operator is signed in and the intent is within the operator's allowed portfolio scope.

The operator can void an authorized intent or record a refund up to the captured, unrefunded amount. Each command requires an idempotency key, is checked against the state machine, and creates an audit record. Refunds update the internal ledger only; no external funds are moved. A captured payment shows its refund history from the API (PB-02): reference, amount with currency, reason, who recorded it, when, and the refundable balance left after it. Refunds recorded before the API stored an actor show "Actor not recorded" and no balance rather than invented values.

#### Merchant or operator retries a write whose reply was lost (PB-01)

**Actor and precondition:** A signed-in merchant or operator confirms authorize, capture, void, reconcile or a refund, and the request may or may not have reached the server (network failure, abort, timeout, a 5xx reply or an unreadable reply).

The client creates one `Idempotency-Key` when the user confirms the action and keeps it in memory only (decision D-11: nothing in browser storage). It shows **Awaiting confirmation** and never reports success before the server confirms. **Retry safely** (or the ordinary action button) re-sends on the same key with a new `X-Request-ID`; the API replays the original result or rejects it, so the write cannot be applied twice. A 4xx reply is a definite answer: the key is discarded, the error is shown, and a 409 reloads the payment so the drawer shows what the server holds. The key is also discarded after a confirmed result and on sign-out, and a changed payload (a different refund amount or reason) gets a new key. While a refund is unconfirmed its form is disabled, so a second, different refund cannot be started by accident. The notice survives closing and reopening the drawer.

#### Auditor inspects payment history

**Actor and precondition:** An auditor is signed in with read-only permissions.

The auditor can search intents and inspect intent details, webhook verification, reconciliation results, and audit history. Create, authorize, capture, void, refund, delivery, and reconciliation mutations are denied server-side.

### Critical sequence

```mermaid
sequenceDiagram
  actor Merchant
  participant UI as React console
  participant API as Spring Boot API
  participant DB as H2 or PostgreSQL
  participant Sim as Payment simulator
  participant Hook as Signed webhook receiver
  actor Operator

  Merchant->>UI: Create synthetic intent
  UI->>API: POST /api/v1/payment-intents + idempotency key
  API->>DB: Insert intent and audit event
  API-->>UI: CREATED intent
  Merchant->>UI: Simulate authorization and capture
  UI->>API: POST authorize, then capture
  API->>Sim: Deterministic approve/decline
  Sim-->>API: Synthetic result
  API->>DB: Update state and enqueue outbox event
  API-->>UI: Updated intent
  Merchant->>UI: Deliver pending webhook
  UI->>API: POST webhook-deliveries
  API->>Hook: HMAC-sign exact serialized payload and receive
  Hook->>DB: Verify signature and replay window, then apply the event once
  Operator->>UI: Reconcile intent
  UI->>API: POST reconcile + idempotency key
  API->>DB: Compare amounts and save reconciliation/audit record
  API-->>UI: MATCHED, PENDING, or MISMATCH
```

## 6. Domain, persistence, and data ownership

The frontend consumes server-owned domain records; its model supplies presentation and synthetic display content. Local UI state cannot replace backend transaction or authorization decisions.

### Data model

```mermaid
erDiagram
  MERCHANT ||--o{ PAYMENT_INTENT : owns
  PAYMENT_INTENT ||--o{ PAYMENT_ATTEMPT : authorizes
  PAYMENT_INTENT ||--o{ PAYMENT_CAPTURE : captures
  PAYMENT_INTENT ||--o{ PAYMENT_REFUND : refunds
  PAYMENT_INTENT ||--o{ WEBHOOK_OUTBOX : publishes
  PAYMENT_INTENT ||--o{ WEBHOOK_EVENT : receives
  PAYMENT_INTENT ||--o{ RECONCILIATION : reconciles
  PAYMENT_INTENT ||--o{ IDEMPOTENCY_RECORD : protects
  MERCHANT ||--o{ AUDIT_EVENT : scopes
```

Money is represented as integer minor units with USD enforced by validation and database constraints. Payment intent transitions and captured/refunded amount invariants are enforced by the application service and database constraints.

## 7. API and internal contracts

The companion API contract is in [paybridge-backend](https://github.com/gopichand-retail-apps/paybridge-backend). It remains the authority for request/response shapes; the local typed/validated adapter is in the source map. Keep public paths, status/error envelopes, headers, payload validation, and compatibility tied to that source.

Requests must use the implemented routes and validation; The API and event contracts are unchanged.

## 8. Security, privacy, and egress

Current release limitation: **No processor is contacted and no funds move. Durable webhook secrets, identity, and hosting still need work. The additional responsive check that failed at baseline passed on 2026-11-24 after PB-04.**

Only the local simulator controls in the current source are implemented. CORS, a role label, and mode selection do not provide a new production identity boundary.

Keep private credentials out of public models, browser bundles, logs, URLs, and source archives. No additional runtime network destination or external service is configured. Keep logs limited to the source-defined request/trace and safe aggregate fields. Backups, retention, deletion, and real-user ownership need explicit product/operations decisions before external exposure.

## 9. Design, accessibility, and platform adapters

The existing product styling is authored in [src/App.css](../src/App.css), [src/index.css](../src/index.css), [src/paybridge.css](../src/paybridge.css). Preserve its tokens, layout density, fonts/assets, breakpoints, and component states. User-facing strings/locale rules follow the active validated model. WCAG 2.2 AA is a target, not a verified conformance claim: keyboard/focus/dialog behavior, zoom/reflow, contrast, reduced motion, and screen readers require their applicable checks. PB-04 (2026-11-24) fixed two causes of horizontal page overflow without changing the design: absolutely positioned screen-reader labels in table headers escaped their `overflow-x: auto` wrapper because it was not a containing block (`.table-scroll` is now `position: relative`; this was the recorded 707px at a 320px viewport), and the top bar did not fit at 320px on pages with a longer title, so it now wraps. The unconfirmed-write notice is a polite live region and the refund list is a labelled ordered list. No redesign or new visual measurements were performed here. Native/mobile packaging and device adapters are **not implemented by this web repository**.

## 10. Build, checks, and deployment

Configured npm scripts, from this repository with Node **24.15.0**; use `npm.cmd` in PowerShell:

| Command                     | Actual manifest definition                       |
| --------------------------- | ------------------------------------------------ |
| `npm.cmd run dev`           | `vite --host 127.0.0.1 --port 5601 --strictPort` |
| `npm.cmd run build`         | `tsc -b && vite build`                           |
| `npm.cmd run lint`          | `eslint . --max-warnings=0`                      |
| `npm.cmd run preview`       | `vite preview --host 127.0.0.1`                  |
| `npm.cmd run test`          | `vitest run`                                     |
| `npm.cmd run test:coverage` | `vitest run --coverage`                          |
| `npm.cmd run test:e2e`      | `playwright test`                                |
| `npm.cmd run typecheck`     | `tsc -b`                                         |

Install with `npm.cmd ci` and retain [package-lock.json](../package-lock.json). Registry access is required for a clean dependency installation. These commands describe the configured checks; execution results are listed in section 13.

Frontend address: http://127.0.0.1:5601. API health: http://127.0.0.1:5602/actuator/health. Vercel uses [vercel.json](../vercel.json) and the documented keys in [.env.vercel.example](../.env.vercel.example). The static output is dist; SPA fallback excludes API/socket paths. The environment example is not automatically loaded under that filename. Public endpoints and mode selectors are build inputs; rebuild/redeploy after changes. A hosted frontend still requires an independently verified API.

CI configuration is listed in section 3. Run the configured checks before merging or releasing. Deployment requires separate verification of the selected hosting environment.

## 11. Architecture decisions and tradeoffs

### Implemented Design Patterns and Invariants

- **Layered modular monolith:** versioned Spring controllers validate requests; application/domain services own payment transitions; repositories persist within explicit transaction boundaries.
- **Ports/adapters for simulated processing:** authorization delegates to a deterministic local simulator. No PAN/CVV, external processor credentials, live payment call, or real funds are part of the adapter.
- **State machine and money invariants:** only permitted transitions are accepted; captured/refunded totals remain bounded; all money uses integer minor units and USD.
- **Idempotent commands:** create/authorize/capture/void/refund/reconcile bind keys to request hashes. Same-payload retries return prior results; conflicting key reuse does not repeat the operation.
- **Stable intent key (PB-01):** `useIntentAttempts` owns one in-memory key per payment and action. It is reused on every retry after an unknown outcome, replaced when the payload changes, and discarded after a resolved attempt or sign-out. `isOutcomeUnknown` treats a missing reply or a 5xx as unknown and any 4xx as definite.
- **Transactional outbox and receiver dedupe:** capture/refund state and outbox records commit atomically; signed in-process delivery is verified and event IDs are deduplicated before reconciliation reads them.
- **Authorization and audit:** the API derives role/principal from the server session, scopes merchants, rejects auditor mutations, and records allowlisted audit events. The UI is not an authorization boundary.

The two Git repositories remain separate. Each owns one maintained README and this repository-local architecture guide. Shared application behavior may be described here for contract context, but implementation changes belong to the owning source module.

## 12. Requirements traceability

| Capability                      | Acceptance                                                        | Owner/path                         | Current status                                                | Evidence                               | Risk                                                                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository-local architecture   | Guide available in this checkout and linked from README           | docs/architecture.md; README.md    | Documented and validated                                      | File, link, and diagram checks         | Keep documentation consistent with source changes                                                                                                                                        |
| UI composition and API boundary | Preserve existing workflows and failure states                    | src/api.ts and source map          | Implemented; application verification limits are listed below | Current source and existing app design | No processor is contacted and no funds move. Durable webhook secrets, identity, and hosting still need work. The additional responsive check that failed at baseline passed on 2026-11-24 after PB-04. |
| PB-01 intent keys (UI)          | A lost reply is retried on the same key; a changed payload, a definite rejection and sign-out get a new key; no success shown before confirmation | src/domain/intentKeys.ts, src/hooks/useIntentAttempts.ts, src/App.tsx | Implemented 2026-11-24 | Unit tests and e2e/payment-keys.spec.ts against the real API | Keys are in memory only, so a reload loses a pending intent (decision D-11) |
| PB-02 refund history (UI)       | Actor, reason, reference, currency, amount and remaining balance visible; a stale or rejected refund changes nothing and the balance reloads | RefundHistoryList, useRefundHistory | Implemented 2026-11-24 | Unit tests and e2e/payment-keys.spec.ts | Older refunds have no actor or balance |
| PB-03 webhook deliveries (UI)   | Status, attempts, next retry and last error visible per event; only an operator sees Redeliver and Resolve, only on Pending or Failed events; loading, error and conflict states are announced and every string comes from the content model | WebhookDeliveryList, useWebhookDeliveries, src/api.ts, public/paybridge-model.json | Implemented; unit (api, hook, list, drawer, App flow) and Playwright e2e in both modes | src/components/WebhookDeliveryList.test.tsx, e2e/webhook-deliveries.spec.ts | The UI reads server state only. A FAILED event is not reachable in the e2e backend, so that status is covered by unit tests. |
| PB-R1 content model fallback    | A failed, invalid or unreachable served model renders from the bundled copy with a polite banner and Retry; the fetch stays no-store; the bundled copy passes the same schema | src/content.tsx, src/content-bundled.ts, content.fallback.* in public/paybridge-model.json | Implemented; unit tests for 500, invalid schema, non-JSON and network error, Retry success and failure, and Playwright e2e | src/content.test.tsx, e2e/content-fallback.spec.ts | The bundled copy is as old as the build. If it is invalid too the boot screen alerts. |
| PB-R3 strict TypeScript         | tsconfig.app.json has strict true and typecheck passes | tsconfig.app.json, src/hooks/useDialogFocus.ts | Implemented | npm run typecheck | None known. |
| PB-R4 App split                 | App.tsx keeps routing and composition only; behavior and tests unchanged | src/App.tsx, src/pages, src/hooks/useWorkspace.ts, src/hooks/usePaymentActions.ts, src/workspace.ts | Implemented; no test files changed | Existing 154 unit tests and 13 e2e | Hooks share state through arguments, not context. |
| PB-R5 formatting                | npm run format:check passes and runs in CI | .prettierrc.json, .prettierignore, .github/workflows/ci.yml | Implemented | npm run format:check | AGENTS.md is excluded. |
| DEP-01 dev-tooling audit        | `npm audit` reports 0 vulnerabilities within current major versions | package.json, package-lock.json | Implemented 2026-12-06 | `npm.cmd audit` (0 findings, down from 1 critical + 9 high) | Dev tooling only (`minimatch` 11.0.10 override, `cross-spawn` 7.1.2). |
| PB-D1 file size splits          | Changed Round C files split under the 300/400-line guideline with no behavior change | src/App.tsx, src/components/WorkspaceShell.tsx, src/pages/WorkspaceRoutes.tsx, src/workspace.ts, src/components/PaymentDetailsDrawer.tsx, src/components/PaymentWorkflowSection.tsx, src/components/PaymentActionsSection.tsx, src/components/PaymentRefundForm.tsx | Implemented 2026-12-06 | 154 unit tests, 13/13 e2e in both modes, 3/3 workspace acceptance | None known. |
| PB-04 layout and keyboard       | No horizontal overflow at 320, 390, 620 and desktop widths; every payment action reachable by keyboard; the drawer returns focus to its opener | src/paybridge.css, e2e/responsive-keyboard.spec.ts | Implemented 2026-11-24 | Browser specs and the workspace acceptance adapter | Automated checks only; no screen-reader or real-device pass |
| Public deployment               | Verified identity, data durability, recovery, and hosted behavior | Existing deployment/API boundaries | Needs separate hardening/verification                         | No new hosted evidence                 | Local checks do not establish production readiness                                                                                                                                       |

## 13. Dated verification and limitations

Last documentation review: **2026-11-09**. The checks below distinguish documentation validation from application and deployment testing.

- Repository-local guide, README link, source-path references, section/contents anchors, and Mermaid syntax: passed documentation validation.
- New application tests/builds, coverage, dependency audits, browser/device accessibility/performance, hosted CI, and Vercel deployment: **not rerun for the documentation updates**.
- Frontend production builds passed on 2026-11-09 with Node 24.15.0. Build success does not establish that all application quality gates pass.
- Outstanding baseline limit: No processor is contacted and no funds move. Durable webhook secrets, identity, and hosting still need work. The additional responsive check that failed at baseline passed on 2026-11-24 after PB-04.

### Round D follow-up DEP-01, PB-D1 (2026-12-06)

Branch `feature/pb-03-delivery-receipts` (continuing from `07d5614`), workspace Node 24.15.0, isolated ports 5603/5604 against the in-memory H2 API.

- **DEP-01:** Bumped `"overrides": { "minimatch": "11.0.10" }` in `package.json` and ran `npm.cmd install` + `npm.cmd audit fix` (updating `cross-spawn` 7.0.6 to 7.1.2, `minimatch` 11.0.1 to 11.0.10, and `@isaacs/nonrecursive-glob-match` 1.0.3 to 1.1.0 within existing majors). `npm.cmd audit` dropped from 10 vulnerabilities (1 critical, 9 high) to **0 vulnerabilities** (`--omit=dev` was already 0).
- **PB-D1:** Extracted `WorkspaceShell` (`src/components/WorkspaceShell.tsx`, 186 lines) and `WorkspaceRoutes` (`src/pages/WorkspaceRoutes.tsx`, 92 lines, with route metadata in `src/workspace.ts`, 60 lines) from `src/App.tsx` (391 lines after PB-R5 / 432 after PB-R4, now 203 lines), and extracted `PaymentWorkflowSection` (57 lines), `PaymentActionsSection` (157 lines), and `PaymentRefundForm` (105 lines) from `src/components/PaymentDetailsDrawer.tsx` (414 lines, now 192 lines), with no behavior change.
- `npm.cmd run lint`, `typecheck`, `format:check`, `build`, and `npm.cmd audit`: passed (exit 0).
- `npm.cmd run test:coverage`: **154 tests passed in 23 files**; 96.78% statements, 92.98% branches, 95.14% functions, 98.03% lines. (An earlier concurrent run hit the 5000 ms timeout on one multi-step `userEvent.type` test under CPU contention; rerun passed cleanly.)
- Browser: **13/13** with `PAYBRIDGE_E2E_MODE=true` and **13/13** with `false`, including responsive checks at 320, 390, 620, and desktop; workspace acceptance **3/3**.

### Round C slice PB-03 UI, PB-R1, PB-R3, PB-R4, PB-R5 (2026-12-06)

Branch `feature/pb-03-delivery-receipts` from `main` at `d1bccdf`, workspace Node 24.15.0.

- `npm.cmd run lint`, `typecheck`, `build` and `format:check`: passed. `npm.cmd audit` reports 10 vulnerabilities (9 high, 1 critical) in the existing eslint and typescript-eslint tree (`cross-spawn`, `minimatch`, `@typescript-eslint/*`); none involve the new prettier dependency, and they were not addressed here.
- `npm.cmd run test:coverage`: **154 tests passed in 23 files**; 96.48% statements, 93.06% branches, 94.26% functions, 97.72% lines.
- Browser: 13/13 with `PAYBRIDGE_E2E_MODE=true` and 13/13 with `false`, including the responsive checks at 320, 390, 620 and desktop, and the delivery list with its resolve form open.
- Not run: screen readers, real devices, hosted CI.

### Stage B slice PB-01, PB-02, PB-04 (2026-11-24)

Branch `feature/pb-01-payment-intent-keys` from `main` at `4a8f345`, workspace Node 24.15.0, Chromium through Playwright, isolated ports 5603/5604 with an in-memory API.

- `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`: passed. `npm.cmd audit`: 0 vulnerabilities.
- `node node_modules/vitest/vitest.mjs run --coverage --maxWorkers=2`: **118 tests passed** (72 at baseline); **96.12% statements, 92.72% branches, 93.30% functions, 97.17% lines**. Every new module is 100% line-covered; all changed lines in `App.tsx`, `api.ts` and the drawer are covered.
- Browser: `node node_modules/@playwright/test/cli.js test` passed 8/8 with `PAYBRIDGE_E2E_MODE` unset (mock) and 8/8 with `PAYBRIDGE_E2E_MODE=false` (real-API setting on the same loopback API). The workspace acceptance adapter passed 3/3; at baseline it was 2 passed and 1 failed (718px at 620 and 390, 707px at 320).
- The lost-reply specs let the request reach the API, then abort or replace the reply, so the write really commits; the retry reuses the same `Idempotency-Key` with a new `X-Request-ID`.
- Screenshots at 1280 and 320 pixels were reviewed by eye for the new drawer states. Not run: screen readers, real devices, p75 web-vitals field data, hosted CI.

The baseline results below record earlier validation. Re-run the listed commands against the current revision before release.

Previously recorded application verification:

### Verification status

The 2026-11-01 local run passed 72 frontend tests with **95.72% statements, 92.13% branches,
91.71% functions, and 96.88% lines**, and 60 backend tests with **100% JaCoCo instructions,
99.54% branches, 100% methods, and 100% lines**. The API client, mode configuration, and money
module have frontend 95% per-file thresholds. The backend enforces 95% class-level thresholds for
payment application/state transitions, the simulator, webhook processing/signatures, profile
catalog/auth, persistence, and security.

The Playwright payment workflow passed 1/1 in each mode on isolated ports with in-memory H2. The
backend CI enforces Java line length and Maven coverage gates; frontend CI currently does not run
the cross-repository E2E workflow. Neither CI nor local tests validate production PostgreSQL,
identity, or a real processor.

## 14. Extension rules and companion repository

Start with [README.md](../README.md) and this guide. The companion repository is [paybridge-backend](https://github.com/gopichand-retail-apps/paybridge-backend); clone the pair as siblings when using the existing local integration/model contract. This guide is inside the current repository and does not depend on a parent-folder architecture file to exist.

Update this guide when owned source, routes, persistence, identity, UI states, egress, or deployment behavior changes. Coordinate public contract changes with the companion repository and tests. Preserve existing data, run isolated checks with synthetic records, record failures, and review release and infrastructure changes before publication.

## Refund confirmation

The refund form treated a failed overview read as a failed write. Apply the confirmed payment to the list and drawer first. Retry stale workspace reads separately. Only an ambiguous write retains its payload and key.
