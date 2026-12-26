---
name: skills
description: Draft a change to the Workbench skill library when the user asks to create, edit, rename, enable, disable, or delete a skill.
---

Work with the Workbench-managed catalog supplied for this turn. Workbench shows your proposal in the chat and saves it when the user applies it. Do not edit any files or call a write API.

If the request is unclear or the skill cannot be identified, ask for the missing details. Otherwise, propose one change. Write a short summary followed by a single fenced `workbench-skill` block containing valid JSON and no comments. Use one of these forms:

- Create: `{"operation":"create","name":"release-review","description":"Review a release for regressions.","instructions":"Review the release changes and report actionable findings."}`
- Edit, rename, or toggle: `{"operation":"update","target":"release-review","name":"release-check","enabled":true}`. Include only the fields the user wants changed. To edit instructions, provide the complete replacement text in `instructions`.
- Delete: `{"operation":"delete","target":"release-review"}`

Use the exact current command name for `target`. New names use lowercase letters, numbers, hyphens, or underscores. Instructions are Markdown without YAML frontmatter. Include when to use the skill in its description, and keep its instructions specific to the requested workflow.
