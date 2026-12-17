# Feature Specification: Codebase Review and Hardening

**Feature Branch**: `008-codebase-review-hardening`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Делаем полный ревью кодовой базы, исправляем техдолги, оптимизируем, улучшаем надежность."

## Clarifications

### Session 2026-12-17

- Q: Допускает ли цель «ноль предупреждений» задокументированные обоснованные подавления? → A: Буквальный ноль: любое предупреждение устраняется в коде (включая декларации внешнего контракта); подавления запрещены.
- Q: Какой минимальный измеримый выигрыш делает оптимизацию заслуживающей принятия? → A: ≥10% относительного улучшения измеренной метрики, воспроизводимого при повторном замере.
- Q: Нижняя граница «≥3 оценённых кандидата» в SC-005 — квота или полнота? → A: Полнота: оценены 100% кандидатов, найденных ревью, каждый с замером и исходом adopted/rejected; числового пола нет.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Full review with a dispositioned findings register (Priority: P1)

The maintainer reviews every module of the plugin's codebase — core, provider adapters, server half, window half, shared contracts, build and check scripts, test helpers — and records the outcome in a findings register: for each finding, its location, category (defect, tech debt, reliability gap, optimization candidate), severity, description, and evidence. A module with no findings is recorded as reviewed-clean. At the end of the feature, every recorded finding carries exactly one explicit disposition — fixed in this feature, justified as-is (with rationale), or deferred to a named follow-up — so nothing is silently forgotten. The register is the shared, verifiable truth about the codebase's weak spots; without it, "fix tech debt" has no verifiable scope.

**Why this priority**: The review is the foundation: it discovers what to harden, clean, and optimize. Every later story consumes its output.

**Independent Test**: Open the findings register and verify it covers 100% of source modules (each marked clean or carrying at least one finding with a disposition); sample three findings against the code — each must exist, be correctly categorized, and carry a disposition with evidence.

**Acceptance Scenarios**:

1. **Given** the completed review, **When** the findings register is checked against the module list, **Then** every source module has a recorded verdict (clean or findings) and no recorded finding lacks a disposition.
2. **Given** a finding marked "fixed", **When** the referenced code location is inspected, **Then** the code no longer exhibits the finding, and the fix has regression coverage or gate evidence.
3. **Given** a finding marked "justified", **When** its rationale is read, **Then** the rationale states why the current state is acceptable and which documented contract or project principle it upholds, so a future reviewer does not re-litigate it.

---

### User Story 2 - Reliability hardened without behavior change (Priority: P2)

An end user of the plugin gets exactly the same documented behavior as today — pill states and labels, dialog titles and bodies, failure messages, refresh cadence — while adverse situations the review uncovered (a request still in flight during a target switch, a credential rotated between retrievals, a provider response that violates its documented shape in a way not currently caught, timer drift around the refresh boundary, the dialog open during a refresh) are verified and, where a gap is found, hardened. The pill never shows a wrong or invented figure and never leaks a secret; every documented failure condition keeps its exact documented message and code.

**Why this priority**: Reliability is the end-user-facing value of this feature. The pill is a trust surface: a wrong figure or a leaked key is the worst outcome, so it outranks cleanliness and speed.

**Independent Test**: For each documented failure condition and each adverse condition in the register, run the automated coverage: the observable outcome matches the documented contract, and an adversarial secret-bearing response never reaches any user-visible surface. Delivers trust without behavior change.

**Acceptance Scenarios**:

1. **Given** each documented failure condition, **When** it is triggered in automated coverage, **Then** the user-visible outcome (label, dialog message, failure code) matches the documented failure tables exactly.
2. **Given** an adverse condition found by the review, **When** it occurs, **Then** the plugin stays in a documented state — never a crash, hang, wrong figure, or secret leak — and the behavior is locked by regression coverage.
3. **Given** all hardening changes, **When** the full regression suite runs, **Then** every previously passing externally documented expectation still passes unchanged.

---

### User Story 3 - Tech debt resolved, documentation in sync (Priority: P2)

The maintainer works through the register's debt findings: dead code, duplication across the provider adapters that has drifted, stale or missing module documentation, type-unsafe boundaries, and warnings from static checks. Debt that is fixed changes no documented behavior; debt that stays is recorded as justified with a rationale. After this story, the project's full quality gate suite (type checking, linting, dependency rules, tests, build, package contents guard) completes in one run with zero warnings, and every module's documentation matches its code.

**Why this priority**: Debt multiplies the cost of every future change; it is developer-facing value that ranks behind user-facing reliability but ahead of speed polish.

**Independent Test**: Run the full quality gate suite in a single run and get zero warnings and zero failures; pick two debt findings and verify each is either fixed (code inspected) or justified (rationale read).

**Acceptance Scenarios**:

1. **Given** the debt findings in the register, **When** the feature concludes, **Then** each is fixed or justified, and static analysis reports zero warnings.
2. **Given** any module whose behavior or extension points changed during fixes, **When** its documentation is compared to the code, **Then** they match — documentation is updated in the same change and no stale documentation remains.
3. **Given** duplicated logic across provider adapters flagged by the review, **When** the disposition is "fixed", **Then** the shared logic has one home with identical semantics for all consumers, or the duplication is justified as intentional platform isolation.

---

### User Story 4 - Measured optimizations, no behavior change (Priority: P3)

The maintainer evaluates the optimization candidates the review surfaced (for example, slower-than-necessary verification runs, oversized shipped package contents, avoidable repeated work at startup or on each retrieval). Every adopted optimization carries recorded before/after measurements and changes no observable behavior; a candidate that shows no measurable benefit is rejected and recorded as such. At the end, the maintainer can point to concrete numbers: what was measured, what improved, and what was deliberately left alone.

**Why this priority**: Speed and size improvements are real but secondary: the plugin already meets its documented cadence and timeout budgets, so optimization is polish, not repair.

**Independent Test**: Read the optimization record: each adopted change lists a before/after measurement; re-measuring reproduces the improvement; running the regression suite confirms unchanged behavior.

**Acceptance Scenarios**:

1. **Given** an adopted optimization, **When** the recorded measurement is repeated, **Then** the improvement reproduces (the after value is measurably better than the before value).
2. **Given** an optimization candidate with no measurable benefit, **When** it is evaluated, **Then** it is rejected and the rejection with its measurement is recorded — nothing is merged "because it should be faster".
3. **Given** all adopted optimizations, **When** the full regression suite runs, **Then** all documented behaviors still pass unchanged.

---

### Edge Cases

- What happens when a review finding contradicts documented behavior (the code does something the documentation says it must not, or vice versa)? The documented behavior is the contract: the code is fixed to match it, and the documentation is not quietly rewritten to match the code.
- What happens when a hardening or debt fix would require changing user-visible behavior (a different message, state, or timing constant)? It is not smuggled into this feature: it becomes a deferred finding for a future specification that changes the contract openly.
- What happens when a provider response is malformed in a way no current validation catches? The retrieval fails safely as an unexpected response — a failed state, never invented or partial figures.
- What happens when an optimization changes timing measurably (faster startup, quicker verification) but not behavior? Timing changes are acceptable; observable outcomes (labels, messages, states, cadence defaults) are not.
- What happens when the review finds a defect that only manifests against a live provider (real network, real credentials)? It is verified with deterministic doubles; live validation remains a documented manual step, not an automated gate.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The project MUST produce a findings register covering 100% of source modules (core, provider adapters, server half, window half, shared contracts, build and check scripts, test helpers), where each module is recorded as reviewed-clean or carries one or more findings.
- **FR-002**: Each finding MUST record its location, category (defect, tech debt, reliability gap, optimization candidate), severity, description, evidence, and exactly one disposition: fixed, justified (with rationale), or deferred (to a named follow-up specification).
- **FR-003**: All fixes MUST preserve documented behavior: pill states and labels, dialog titles and bodies, failure messages and codes, response validation outcomes, the default refresh cadence and its accepted bounds, and the hard retrieval timeout MUST remain exactly as documented.
- **FR-004**: Each fixed defect or reliability gap MUST have automated regression coverage that fails without the fix and passes with it.
- **FR-005**: The full quality gate suite (type checking, linting, dependency rules, tests, build, package contents guard) MUST pass in a single run with a literal zero warnings after all changes — every warning is eliminated in code, including in external contract declarations; suppressions are forbidden.
- **FR-006**: Documentation MUST be updated in the same change as the code it describes; at the end of the feature, no module documentation may contradict its code — stale documentation is a defect.
- **FR-007**: Each adopted optimization MUST have a recorded before/after measurement showing at least a 10% relative improvement on the measured metric, reproducible on re-run; an optimization that does not reach this threshold MUST NOT be kept.
- **FR-008**: Every documented failure condition of every supported provider (credential missing, credential rejected, rate limited, unavailable, unexpected response, and the loaded insufficient-balance states) MUST have automated coverage asserting the exact documented user-visible outcome; at the end of the feature the coverage gap count is zero.
- **FR-009**: New runtime dependencies MUST NOT be introduced; existing dependencies MUST each be reviewed and justified or removed. Secrets (API keys, credential headers, raw provider response bodies) MUST remain confined to the retrieval path and never reach any user-visible surface in any hardened path.
- **FR-010**: Fixes that would change documented user-visible behavior MUST NOT be implemented in this feature; they MUST be recorded as deferred findings instead.

### Key Entities *(include if feature involves data)*

- **Finding**: one recorded review outcome; attributes: identifier, module location, category (defect / tech debt / reliability gap / optimization candidate), severity, description, evidence, and disposition (fixed / justified with rationale / deferred with follow-up reference).
- **Findings Register**: the aggregate of all findings plus per-module review verdicts; the authoritative record of the review's completeness and outcomes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of source modules have a recorded review verdict in the findings register (clean or at least one finding).
- **SC-002**: 100% of recorded findings carry exactly one disposition with evidence; zero findings are left without a disposition.
- **SC-003**: The full quality gate suite completes in a single run with zero warnings and zero failures, with no suppressed or waived warnings (baseline at spec time: all gates pass with exactly one static-analysis warning, which must be eliminated in code).
- **SC-004**: Every documented failure condition across all supported providers has automated coverage asserting the exact documented outcome; zero coverage gaps remain.
- **SC-005**: 100% of the optimization candidates identified by the review are evaluated with recorded measurements; every adopted one shows a reproducible improvement of at least 10% on its metric, and every rejected one records why.
- **SC-006**: The full externally documented regression suite passes unchanged after all changes — no previously passing documented expectation regresses.

## Assumptions

- Scope is behavior-preserving hardening: documented behavior (README and specifications 001–007) is the contract; code is brought in line with it, not the other way around.
- No new features, no new provider adapters, and no interface changes are part of this feature.
- Baseline observed at spec time: all quality gates pass (481 automated checks across 43 suites), the dependency graph is clean (52 modules, no cycles), and exactly one static-analysis warning exists (a permissive default in the host interface declarations).
- Reliability is verified with deterministic doubles; live provider validation remains a documented manual step and is out of scope here.
- Deferred findings may become future feature specifications; this feature only records them.
