# Concrete Design Review Implementation Plan

> **For agentic workers:** Apply the steps inline; user authorized the existing workflow/configuration revision. No new agent or approval handoff is required.

**Goal:** Make actual evaluation inspect representation, element purpose, repetition, hierarchy, typography, spacing, interaction and changing content explicitly, with evidence-bound scoring including justified low scores.

**Architecture:** Add a versioned task-adaptable review catalog, load only its medium profile in relevant stages, and connect its coverage and per-check criteria to the existing plan/evidence validators. Retain current version, fixture-only provenance and non-compensating delivery gates.

**Tech Stack:** Node.js >=24; ESM; JSON/Markdown; node:test; no third-party packages.

**Spec:** docs/design.md R15 and the December 1 user feedback (to be recorded as R16/R17).

## Global Constraints

- No production TaskOS UI changes; original audit evidence and scores remain historical.
- Explicitly distinguish requirements from proposed catalog and score anchors; consistency is not a proxy for quality.
- Preserve fixture-only evidence rejection at delivery. Configuration completeness does not prove a visual judgment is true.
- Dimensions and weights remain task-specific. The catalog is an extensible checklist, not one universal scoring rubric.

## Task 1: Reject shallow plans and scored observations

Files: tests/review-policy.test.mjs; tests/context.test.mjs; tests/fixtures/two-page.mjs; contracts/validate.mjs; evaluation/evidence.mjs.

Interfaces: createRun(input) must validate plan.review and check.criterion; recordEvidence(run, observation) must validate assessment when score is numeric. Existing signatures are unchanged.

- [x] Add negative tests: missing review coverage; missing criterion; aspect omitted; unknown criterion; final phase coverage omitted; condition omitted or linked to unknown scenario; no concrete conditions; scored observation missing location/anchor/impact/action.
- [x] Add tests for legitimate exclusion reasons, custom checks, evidence null remaining unverified, low scores staying low, and high other scores not compensating for a failed check.
- [x] Run the new tests against v1 and observe failures from missing validation.
- [x] Add validators and update the synthetic fixture with explicit synthetic criteria; do not fabricate real visual evidence.

## Task 2: Route concrete checks by medium and phase

Files: evaluation/review-catalog.json; evaluation/review-profile.mjs; orchestration/context.mjs; prompts/manifest.json; prompts/core.md; prompts/stages/*.md.

Interfaces: getReviewProfile(medium) returns id/version/aspects/conditions/calibration; formatReviewProfile(profile) returns the selected checklist text. compileContext returns the extra versioned fragment only for configured stages.

- [x] Add UI/web, graphic and presentation examples; common checks explicitly cover representation, element purpose, redundancy, hierarchy, typography, spacing, semantic truth and consistency.
- [x] Add content and use-condition recipes with concrete inputs, risks and observation targets; require disposition rather than claiming one word covers all.
- [x] Route only the selected profile in evaluation-plan, direction, boundary, local-design, visual-review, change-plan and regression. Keep discovery/feedback light; preserve hard context-budget rejection.
- [x] Test medium isolation, profile versioning and rejection when a loaded profile exceeds the budget.

## Task 3: Document cause, calibration and verify

Files: docs/design.md; docs/contracts.md; docs/review-calibration-2026-12-01.md; AGENTS.md; README.md; prompts/README.md; evaluation/README.md.

- [x] Record the actual manual audit's omissions separately from the unexecuted engine; catalog gaps are contributing risks, not proof an automatic prompt caused the original error.
- [x] Record R16/R17; define low/medium/high anchors by observable outcomes, separate consistency from usefulness, retain unknown as null and show weak items alongside totals.
- [x] Test a synthetic counterexample where high consistency coexists with low task suitability; verify gates still fail.
- [x] Run npm test, npm run check, npm run experiment; record results and limitations. Re-read changed docs and profile outputs.

## Verification result

2026-12-01: npm test passed 51/51; npm run check passed 18 modules; npm run experiment returned fixture-checks-passed and formalDeliveryAllowed=false with FIXTURE_EVIDENCE/FIXTURE_FEEDBACK. Four initial negative tests failed against v1 because incomplete records were accepted; the later routing/quality-summary checks exposed three expected missing behaviors before implementation. No TaskOS production UI or historical audit score changed.
