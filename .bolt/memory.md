# Project memory

## Product intent & audience

- Web app for making short videos: user writes a story, characters, previews, then downloads the video.
- Simple, single-flow experience: write story → make video → download. Extras (games, questions, source code links) removed as clutter.

## Brand personality & voice

- Minimal, calm, uncluttered — explicitly avoids an "AI slop" look.
- Favors substance over decoration.

## Visual design & UX direction

- Near-black minimal theme, flat panels with hairline borders; avoid blue/purple gradients.
- Single warm gold accent color reserved for primary CTA and highlights.
- Slim header with blur backdrop; gentle hover transitions; generous, tight-balanced spacing.
- Responsive-friendly card/input styling; keep class names used by scripts when restyling.

## Decisions, constraints & rationale

- Site is fully static (plain HTML/CSS/JS, no framework, no dependencies, no build step). Deployment pipeline runs npm before publishing, so a minimal `package.json` with a simple collect-to-output `build` script was added to satisfy it; build skips tests/internal folders.
- `config.js` has `export const VIDEOS` controlling how many videos a user can make (0 = unlimited); user wants it at `0`.
- Removed UI: Subscribe button (header), post-video subscribe popup, "Make a game", "Questions", "Source code" buttons; also removed their dead code/imports and the game link in news updates.
- Questions section hidden entirely; header reduced to "Make a video", "Characters", "Story guide".
- Preserve existing script behavior/classes when redesigning styles.

## Open questions & assumptions

- Accent color and spacing not yet confirmed by user — may need tuning after they view the redesign.
- Deployment retry pending; if it fails again, expect a different error further along in the pipeline.