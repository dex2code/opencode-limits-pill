<!--
Sync Impact Report
- Version change: none (unratified template) -> 1.0.0
- Modified principles:
  - PRINCIPLE_1_NAME placeholder -> I. SOLID Design
  - PRINCIPLE_2_NAME placeholder -> II. Modular Architecture
  - PRINCIPLE_3_NAME placeholder -> III. Extensibility and Reuse
  - PRINCIPLE_4_NAME placeholder -> IV. Self-Documenting Code
  - PRINCIPLE_5_NAME placeholder -> V. Simplicity and Readability
- Added sections:
  - Architecture Standards
  - Development Workflow & Quality Gates
- Removed sections: none
- Deferred TODOs: none
-->

# opencode-limits-pill Constitution

## Core Principles

### I. SOLID Design

Every module, class, and function MUST have a single reason to change. UI rendering,
data access, business rules, and side effects MUST NOT be mixed in one unit.

- New behavior MUST be introduced through explicit extension points; adding a
  capability MUST NOT require modifying unrelated modules or existing consumers.
- Implementations MUST honor their interface contracts: preconditions are not
  strengthened, postconditions and invariants are not weakened, and replacing an
  implementation MUST NOT break consumers.
- Interfaces MUST be narrow and owned by their consumer. No consumer may be forced
  to depend on methods it does not use.
- Business logic MUST depend on abstractions, not on UI, frameworks, network, or
  storage. External effects MUST sit behind explicit ports.

**Rationale**: changes stay local, modules remain independently testable, and
implementations can be replaced without cascading edits.

### II. Modular Architecture

Code MUST be organized into modules by capability or domain concept, not by file
type. Each module MUST expose one public entry point and a documented public API;
importing another module's internal files is forbidden.

- Dependencies MUST be acyclic and directed inward: adapters and UI depend on the
  application and domain layers, never the reverse. The domain layer MUST NOT
  import frameworks, UI, network, or storage libraries.
- Cross-module communication MUST use typed contracts, events, or explicit
  function calls. Global mutable state and hidden coupling are forbidden.
- Every module MUST be independently testable and reusable in another context
  without changes to the module itself.
- External systems (OpenCode APIs, network, storage, clock, configuration) MUST be
  accessed through adapter modules behind interfaces.

**Rationale**: explicit boundaries keep changes local and make modules verifiable
and reusable in isolation.

### III. Extensibility and Reuse

Variation points MUST be designed as explicit extension points: interfaces,
registries, strategies, or hooks. The stable core MUST NOT branch on concrete
extension types.

- Adding a capability MUST be possible by adding a module and registering it,
  without editing the stable core or existing consumers.
- Reuse MUST happen through a stable public contract. Shared abstractions MUST be
  introduced only after a second real consumer with identical semantics exists;
  speculative generalization is forbidden.
- Public contracts that cross a package or plugin boundary MUST be versioned. A
  breaking change requires a migration path and updated documentation.
- A module MUST NOT reach into another module's internals to reuse code.

**Rationale**: extension without cascading edits and reuse without coupling.

### IV. Self-Documenting Code

Names of modules, types, functions, and variables MUST reveal intent and domain
meaning. Non-standard abbreviations are forbidden.

- Every exported API MUST document its purpose and contract, including parameters,
  return value, errors, and invariants where applicable. Internal code MUST be
  documented wherever intent is not obvious from the code.
- Comments MUST explain why, not what. Commented-out code and comments that
  restate the code are forbidden.
- Module boundaries MUST be explicitly typed. Unsafe escape hatches (for example,
  `any` in TypeScript) MUST NOT cross a public boundary.
- Documentation MUST be updated in the same change as the code it describes.
  Stale documentation is a defect.

**Rationale**: the code is read without oral context, and public contracts are
unambiguous to their consumers.

### V. Simplicity and Readability

The simplest design that satisfies current requirements MUST be chosen. Unused
configurability, speculative abstractions, and "for the future" code are forbidden
(YAGNI).

- Complexity MUST be justified in the feature plan and review. Metaprogramming,
  deep inheritance, extra layers, and clever one-liners are rejected unless the
  justification is recorded and approved.
- Functions MUST do one job. Nesting MUST NOT exceed three levels; early returns
  SHOULD replace nested conditionals.
- The public API surface MUST be minimal: only intended contracts are exported.
- Readability MUST take precedence over cleverness. A reviewer MAY require
  simplification before merge.

**Rationale**: simplicity lowers maintenance cost and the probability of defects.

## Architecture Standards

- The repository MUST mirror module boundaries: each module has its own directory,
  a public entry point, tests, and a README when its behavior or extension points
  are not obvious.
- The dependency graph MUST be checked automatically; circular dependencies and
  forbidden cross-module imports MUST fail the build.
- Type checking, linting, and formatting MUST pass before merge once the
  corresponding tooling is configured in the repository.
- Runtime dependencies MUST be minimal and justified; the standard library and
  existing project utilities are preferred over new packages.
- Configuration MUST be explicit, typed, and injected at composition time.
  Modules MUST NOT read process environment or global configuration directly.
- Side effects (I/O, timers, subscriptions) MUST be started at the composition
  root, not at import time.

## Development Workflow & Quality Gates

- Every feature MUST have a specification and an implementation plan before code
  is written. The plan MUST include a Constitution Check mapping design decisions
  to Principles I-V.
- The plan MUST declare module boundaries, public contracts, extension points, and
  dependency direction before implementation starts.
- Every module MUST have automated tests for its public contract. External adapters
  MUST be tested against a test double or sandbox. When automation is impossible,
  the plan MUST document the manual verification performed.
- Reviews MUST verify compliance with this constitution. A violation MUST be fixed
  or recorded in the plan's Complexity Tracking with an explicit justification and
  maintainer approval.
- A change MUST NOT merge with an unresolved MUST violation, failing type check,
  failing lint, or failing tests.
- `AGENTS.md` holds runtime development guidance. Where it conflicts with this
  constitution, the constitution wins.

## Governance

This constitution supersedes other project practices and conventions. When
guidance conflicts, this document wins.

**Amendments**: amendments MUST be proposed through `/speckit.constitution`, state
the motivation and impact on existing plans and code, and be approved by the
project maintainers. A breaking amendment MUST include a migration plan. The
amended constitution MUST be committed separately from feature work.

**Versioning**: semantic versioning applies. MAJOR: removal or incompatible
redefinition of a principle or governance rule. MINOR: new principle or section,
or materially expanded mandatory guidance. PATCH: wording clarifications, typo
fixes, and non-semantic refinements.

**Compliance**: every plan and review MUST verify compliance with this
constitution. Unjustified violations block merge. Compliance is recorded in the
plan's Constitution Check section. The Sync Impact Report at the top of this file
is temporary review material and MUST be removed before the amendment is
committed.

**Version**: 1.0.0 | **Ratified**: 2026-12-13 | **Last Amended**: 2026-12-13
