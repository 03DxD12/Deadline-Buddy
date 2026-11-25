# Agent Skill Routing Rules

Use the following skill routing rules sequentially across future sessions without skipping phases or letting overlapping skills conflict.
Available skills (expected in `.agents/skills/`): `understand-anything`, `superpowers`, `frontend-design`, `ponytail`, `emil-design-eng`, `make-interfaces-feel-better`, and `web-design-guidelines`.

## Routing Rules

- `understand-anything`: Use only when mapping unfamiliar modules or analyzing diff impact on shared core files.
- `superpowers`: Use for multi-file features, complex logic, or architecture to lock down a plan and verification criteria before coding.
- `frontend-design`: Use only when designing new pages, views, or visual layouts from scratch.
- `ponytail`: Apply to all coding tasks (full mode) to enforce minimal diffs, native APIs, and reuse of existing helpers without adding bloat.
- `emil-design-eng`: Apply whenever adding or modifying transitions, modals, drawers, tooltips, or interactive feedback.
- `make-interfaces-feel-better`: Apply during CSS/styling passes for concentric radii, optical alignment, hit-target sizing, and typography rules.
- `web-design-guidelines`: Run on modified frontend files before finishing any UI task to audit accessibility, focus states, and semantic HTML.

## Standard Execution Phases

1. **Map (`understand-anything`)**: Check existing repository dependencies, components, and styling tokens relevant to the task so nothing breaks and existing code is reused.
2. **Plan (`superpowers`)**: Outline a concise implementation plan covering architecture, edge cases, and verification steps before modifying application code.
3. **Visuals (`frontend-design`)**: If creating a new layout or view, define a clean visual hierarchy, intentional typography, and a restrained color palette matching the design system. (Skip if only editing backend logic or polishing existing UI.)
4. **Build (`ponytail` - full mode)**: Implement changes with surgical, minimal diffs. Reuse existing project utilities and native browser APIs, avoid unnecessary abstractions or new dependencies, and preserve all validation, error handling, and security.
5. **Motion (`emil-design-eng`)**: Tune interactive transitions and micro-interactions: keep UI animations under 300ms, use GPU-composited properties (`transform`, `opacity`), avoid `ease-in` on entrances, never scale from `0`, and never animate high-frequency actions.
6. **Polish (`make-interfaces-feel-better`)**: Run a targeted CSS pass for concentric border radii (`outer = inner + padding`), optical icon centering, `tabular-nums` on dynamic numbers, `text-wrap: balance` on headings, minimum `40x40px` interactive hit areas, and zero instances of `transition: all`.
7. **Audit (`web-design-guidelines`)**: Perform a final compliance check on all touched frontend files for keyboard navigation, visible focus rings, form semantics, and WCAG/ARIA standards, fixing any issues found.

