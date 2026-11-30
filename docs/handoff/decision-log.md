# Kubo Decision Log

Updated: 2026-11-30

## Decision Rules

- `Locked`: settled product decision. Do not ask again or request reconfirmation.
- `Superseded`: historical decision replaced by a newer Locked entry.
- Current user instructions and Locked entries override older documents and summaries.
- Implementation details and technical defaults do not become product questions.
- If a current instruction conflicts with a Locked entry, cite the conflict and stop for an explicit decision change.

## Locked Decisions

### D-001 Project and delivery priority

- Product name: `Kubo`; mascot: `Kubor`.
- Qoder Site is the current delivery priority.
- Electron and Android work are deferred until the web product is accepted.
- Real email delivery is deferred; do not block the Site release on it.

### D-002 Card types

- Formal types: `schedule`, `clock-course`, `todo`, `note`, `link`, `image`, `github`.
- No backward-compatibility migration for removed historical types.
- Card previews and pickers must reuse production types and components.

### D-003 GitHub card

- `github` is the seventh formal type.
- It does not use the six legacy size presets.
- Approved variants: contribution wall small, contribution wall large, PR count, PR list medium, PR list large.
- GitHub cards do not display a Title.
- PR display uses a no-reask implementation default: show available PR data; do not stop to ask for a narrower metric definition.

### D-004 GitHub access

- Use real GitHub OAuth; no fake login.
- Owner-only connection: only `MalloyManga` may complete authorization.
- Other GitHub accounts are rejected before credentials are stored.
- OAuth Client Secret and access token stay server-side.
- Token is stored in Qoder private Storage, never in frontend bundles, localStorage, APK, or EXE.
- First authorization may trigger GitHub's security email; subsequent visits reuse the stored token.

### D-005 Card creation position

- New cards spawn at the visible viewport center with automatic collision avoidance.
- Cards may spawn outside the viewport only when the visible viewport is already occupied.

### D-006 Unified Widget Picker

- All device classes use the same Apple Widgets-style bottom Picker.
- Trigger: the plus button.
- Left side: card types and a search field.
- Right side: presets for the selected type.
- GitHub shows its five dedicated variants.
- The Picker is functional product UI, not a simplified preview taxonomy.

### D-007 Edit Widgets and Dock

- Unified term for the editing mode: `Edit Widgets`.
- The existing Dock remains.
- Clicking the bottom-right resize Bar slides the large Picker down and quickly springs the Dock up.
- Dragging the resize Bar adjusts card size.
- There is no transparent Picker or transparent Dock state.
- Existing card content editing remains intact.
- Click the top-left horizontal line to delete a card.
- Drag other card areas to move cards; do not add long-press behavior to the delete line.

### D-008 Kubor Workspace

- Unified label: `Kubor Workspace` in both languages.
- Available on every Site browser platform: Windows, macOS, and Linux.
- Available in Windows Electron only.
- Hidden in Android APK, macOS Electron, and all other native shells.
- The toggle lives in the Picker's left card-type list.
- Clicking the card's bottom-right resize Bar opens the Dock on both click and drag.
- Active state: soft blue background plus the blue workspace region.
- Clicking again removes the region.
- No `Create Workspace`, `Delete Workspace`, red destructive state, or extra confirmation.

### D-009 Mobile login

- Full-screen illustration background.
- Centered floating glass Modal contains the title, form, agreement, submit button, and local-session notice.
- The page itself does not scroll; the Modal may scroll internally only when needed.
- Login success plays a fade-and-scale exit transition instead of disappearing instantly.
- Desktop login layout remains intact.

### D-010 Public AI Site

- Public Site name and address use Kubo.
- The public AI demo uses the existing DeepSeek Secret; do not introduce a new key during local LM Studio testing.
- Public demo identity is stateless across Edge instances.
- Local development uses DeepSeek API by default; LM Studio is optional for isolated tool-calling tests and its model is unloaded afterward.

### D-011 Communication and questions

- Do not ask about Locked decisions.
- Do not reopen settled choices through new option lists.
- When told to stop or not ask, stop immediately without follow-up confirmation.
- Before asking, check the current message, `AGENTS.md`, and this file.
- Only a genuine unresolved product fork may be asked; technical implementation choices are made by the Agent.

### D-012 Note Markdown and Link Bookmark

- Note cards render safe Markdown; raw HTML is disabled.
- Link cards use a Bookmark presentation with favicon, hostname, optional description, and fetched page preview metadata.
- Both reuse the existing `note` and `link` types; no new card type is introduced.

### D-014 Canvas creation and branding

- Double-clicking the canvas does not create cards.
- Published Site content and the Qoder workbench use the Kubo name only.

### D-015 Agent canvas tools

- The Agent can read visible workspace card IDs, create cards, and update existing card fields through real tool calls.
- Tool activity is shown in the conversation and resulting card changes are applied to the canvas.
- Workspace visibility boundaries remain enforced; cards outside the active workspace are not exposed to the Agent.

### D-016 Local multi-agent showcase

- The public Site does not expose a save-to-Site button or local debugging controls.
- A development-only floating control can create multiple colored Kubor Workspaces that overlap the same cards.
- Cards have three Agent states: idle, working, and attention. Working uses the active Kubor color wave; attention uses a continuous outward highlight ripple.
- Attention ripples fade while the card is hovered or interacted with and resume after interaction ends.
- Only one Agent may operate on a card at a time.
- Completing a canvas operation leaves a message in the right-side conversation.
- Showcase templates are saved locally and published only through an explicit manual sync action.
- Development-only showcase controls are excluded from production builds.

### D-017 Local-only Picker and schedule fixes

- Picker card previews are inert and must never navigate to an external site.
- Link previews must not use the developer's GitHub URL as sample content.
- The `tall` schedule preset shows up to 7 courses and `lg` shows up to 12, using compact rows.
- These fixes currently live only on `feat/local-multi-agent-showcase` and require a later explicit sync to the Site.

### D-018 Local image card presentation

- Image cards use `图片` as their default title and display the normal title header; the invalid default `卡片标题` is never used.
- Image cards render `imageDataUrl` with `object-contain` so the complete PNG or other uploaded image is visible.
- This fix currently lives only on `feat/local-multi-agent-showcase` and requires a later explicit sync to the Site.

### D-019 Local Kubo Bookmark metadata

- Kubo's entry document includes Open Graph and Twitter metadata using `icon-512.png` and a concise product description.
- Local development can preview the Kubo Site Bookmark before those metadata changes are published.
- This fix currently lives only on `feat/local-multi-agent-showcase` and requires a later explicit sync to the Site.

### D-020 Complete Agent workspace understanding

- The Agent receives the full active Workspace card content, including note text, link URLs, summaries, and card metadata.
- Image cards are read through an explicit vision/OCR tool rather than injecting large image data URLs into the normal prompt.
- The Agent can read card content, create cards, update card fields, and invoke link monitoring through real tools.
- Existing Workspace boundary and single-Agent-per-card rules remain enforced.

### D-021 Agent-driven link monitoring

- Link following is performed by an Agent tool call, not by a separate UI-only action.
- Monitoring adds the link to the user's scan sources and marks the card active.
- Detected changes create an in-app notification and use Web Push when the user has granted permission.
- Production scheduling must be completed or explicitly reported as unavailable; do not claim proactive delivery without it.
- Production scheduling uses the repository's GitHub Actions workflow to call `POST /scan` every 15 minutes with `SCAN_CRON_SECRET`; the Secret value stays in GitHub Secrets.

### D-022 Single Agent reply

- Each Agent turn writes its primary reply exactly once.
- Normal conversational turns and real canvas tool mutations receive only the primary reply.
- Random personality follow-ups and canvas-completion messages are not appended.

### D-023 Saved template sync

- Save template stores an immutable local snapshot.
- Sync to Site publishes the saved snapshot, not the current unsaved Workspace.
- Local development sync uses the production demo Workspace endpoint and owner Cookie; no GitHub Secret is stored locally.

### D-024 DeepSeek-first local development

- Local development reads `DEEPSEEK_API_KEY` from `.env.local` or the process environment.
- Qoder Site Secrets remain production-only and are never copied into chat.
- Local Function rate limits may be raised for development; production keeps the default limit.

### D-025 Agent reply and scan reliability

- Explicit card reads must call `read_card_content`; image reads must call `read_card_image`; link monitoring must call `monitor_link`.
- DeepSeek image OCR uses `deepseek-flash` and accepts either structured JSON or plain-text OCR output.
- Stopping or failing an Agent run restores the cards' previous activity states.
- Remote state refreshes cannot overwrite newer local messages, and window focus does not refresh state during an active Agent run.
- A scan with no changed sources updates scan timestamps only; it does not append a conversation message.

## Superseded Decisions

### D-013 Public demo layout — Superseded

- Superseded by D-016: the public Site no longer exposes save-to-Site controls.
- The previous flow allowed new visitors to load a shared demo workspace snapshot and required GitHub owner authorization to save it.
- Local browser edits remained local until an explicit save action.

### S-001 Six card types only

- Superseded by D-002 and D-003: `github` is now the seventh formal type.

### S-002 Mobile-only Widget Picker

- Superseded by D-006: the Picker is unified across all device classes.

### S-003 Transparent Picker or Dock while dragging

- Superseded by D-007: no transparency state; Picker slides down and Dock springs up.

### S-004 Public username or fake GitHub connection

- Superseded by D-004: real owner-only OAuth for `MalloyManga`.
