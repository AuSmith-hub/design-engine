---
name: design-engine
description: Use when designing, evaluating or iterating UI, web pages, graphics or presentations in a project initialized with Design Engine. Does not apply to unrelated backend changes or ordinary conversation.
---

# Design Engine

Use the project's configured engine to retain requirements, steps, candidates, evidence and feedback across conversations. This skill organizes the workflow; specialist skills supply domain knowledge, and tools provide evidence.

## Start or resume

Run `node .agents/skills/design-engine/scripts/run.mjs doctor` and `... list` from the project. Inspect current records before creating a new one. Match the user's task and objective; ask only when multiple plausible records remain. A new conversation, retry or refinement continues the same runId. Create a new record for a distinct design job.

Clarify purpose, audience, medium, constraints and uncertain decisions naturally. Preserve distinctions between confirmed requirements and hypotheses. Do not make the user fill out a fixed questionnaire. Create a brief with title, medium (ui/web/graphic/ppt), objective and nextStep via create. The CLI help describes required options and JSON inputs.

## Report progress in the conversation

Give concise text updates before long work, after meaningful results and when blocked: what was checked, what was learned and what comes next. Persist the corresponding checkpoint, distinguishing reported activity from an observed live executor. An old running checkpoint does not prove work is still executing.

Do not open a floating panel, node graph, dashboard, progress webpage or other progress visualization. This version uses the conversation and project files. Saving state does not start background models.

## Work by stage

Use context (stage, medium, context JSON, maxChars) to load the relevant prompt and review catalogue. Supported stages are discovery, evaluation-plan, direction, boundary, local-design, visual-review, feedback, change-plan and regression. Use skills with medium/stage to discover specialist references; read only the selected actual SKILL.md files. Record which skill and version influenced the work. Missing references must be disclosed; discovery is not execution.

UI/UX Pro Max, brand, design-system and presentation skills are optional supports according to medium and availability. Do not copy third-party skill packages into deliverables without permission/license grounds.

Define task steps with workflow.define, including relevant dependencies and iteration relationships. Report node.start when work begins, node.finish after it completes, and node.block when a concrete blocker occurs. node.retry records a request to repeat work and invalidates affected resource references; the attempt counter increases on the next node.start. Neither command autonomously executes a model.

Attach real candidate and evidence files with resource.attach; the tool records their digest. Use resource to verify file bytes before reusing a reference. Changed files require a new attachment; stale references cannot stand in for current evidence. Inspect the actual files with appropriate rendering and measurement tools.

For diagnosis, consult REVIEW.md and docs/review-playbook.md in engineRoot returned by doctor. Read the applicable review catalogue before scoring. Expand view choice, element value, repetition, hierarchy, typography, geometry, state and interaction conditions. Scores require location, observed evidence, task impact, rating reason, uncertainty and a concrete recommendation. Low scores are valid; consistency does not establish quality. A diagnosis may finish with disclosed defects and unverified items; it does not mean the work passed.

For creation and iteration, compare candidates, obtain or use authorized human selection, preserve valid human edits, make targeted changes, then re-evaluate affected local and global properties. Do not infer convergence from silence or average score. Final work still requires applicable checks, comparison, feedback and convergence. The current core accepts fixture evidence only; never relabel manual notes as accepted engine evidence.

## Feedback and continuity

Persist user comments with feedback.add; read open feedback before further edits and resolve it only when addressed, with a concrete reason. These task notes do not replace the core's version-bound comparison and feedback requirements.

Use a fresh requestId for every new change and current expectedRevision. Retry uncertain writes with the same requestId/payload/revision. On REVISION_CONFLICT, reread and reconcile. Never replace full state or edit journal files to change progress.

Save a concrete nextStep before yielding. Read authoritative status rather than exported snapshot/events files. Keep source artifacts and evidence inside the chosen project and attach only files related to the current task.
