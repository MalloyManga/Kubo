# Kubo Decision Log

Updated: 2027-01-01

## Decision Rules

- `Locked`: settled product decision. Do not ask again or request reconfirmation.
- `Superseded`: historical decision replaced by a newer Locked entry.
- Current user instructions and Locked entries override older documents and summaries.
- Implementation details and technical defaults do not become product questions.
- If a current instruction conflicts with a Locked entry, cite the conflict and stop for an explicit decision change.

## Locked Decisions

### D-001 Project and delivery priority

- Status: Qoder Site delivery priority and Android/Electron deferral are Superseded by D-035; product name and email deferral remain.
- Product name: `Kubo`; mascot: `Kubor`.
- Qoder Site is the current delivery priority.
- Electron and Android work are deferred until the web product is accepted.
- Real email delivery is deferred; do not block the Site release on it.

### D-002 Card types

- Formal types: `schedule`, `clock-course`, `todo`, `note`, `link`, `image`, `github`, `handwriting` (see `D-030`; `handwriting` is Tablet-only).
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

- Status: Android hiding rule Superseded by D-038 for per-Kubor canvases; Windows Electron region behavior remains until Windows redesign.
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

- Status: Superseded by D-037 for backend hosting, DeepSeek Secret/API availability, and local model defaults; naming rules remain.
- Public Site name and address use Kubo.
- The public AI demo uses the existing DeepSeek Secret; do not introduce a new key during local LM Studio testing.
- Public demo identity is stateless across Edge instances.
- Local development uses DeepSeek API by default; LM Studio is optional for isolated tests.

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

### D-016 Production exclusions

- Local-only debugging controls, showcase templates, and multi-Agent preview state are excluded from production and remote release history.
- The public Site does not expose save-to-Site controls.

### D-020 Complete Agent workspace understanding

- The Agent receives full Workspace text content, including note bodies, link URLs, summaries, and card metadata.
- Image cards are read through an explicit vision/OCR tool; image data is not injected into the normal text prompt.
- Explicit card reads, image reads, and link monitoring must invoke their corresponding tools.

### D-021 Agent-driven link monitoring

- Link monitoring is performed by an Agent tool call and adds the link to the user's scan sources.
- The single preset account persists sources, hashes, check times, and notifications in Qoder Storage.
- Checks run every two hours. DeepSeek is called only when a source hash changes.
- Detected changes create an in-app notification; the Inbox and Kubor orb display the unread message. (Orb display superseded by D-029.)
- Production scheduling uses GitHub Actions to call `POST /scan` every two hours with `SCAN_CRON_SECRET`.
- Real email login and background Web Push/FCM remain disabled for the competition release.

### D-022 Single Agent reply

- Each Agent turn writes its primary reply exactly once.
- Normal turns and canvas mutations receive only the primary reply; no random follow-ups or completion messages are appended.
- A scan with no changed sources updates scan timestamps only and does not append a conversation message.

### D-024 DeepSeek-first local development

- Local development reads `DEEPSEEK_API_KEY` from `.env.local` or the process environment.
- Qoder Site Secrets remain production-only and are never copied into chat.
- Local Function rate limits may be raised for development; production keeps the default limit.

### D-025 Agent reliability

- DeepSeek image OCR uses `deepseek-flash` and accepts structured JSON or plain-text OCR output.
- Remote state refreshes cannot overwrite newer local messages.
- Window focus does not refresh remote state during an active Agent run.

### D-026 Default user avatar

- The bundled manga avatar is the default user avatar for new and existing identities without a custom avatar.
- Users can still upload a custom avatar or reset to the bundled default.

### D-027 Preset presentation and Workspace controls

- Preset cards and Workspaces always render at 100% original size.
- Preset loading centers by translation only; it never scales or compresses cards.
- Cards may extend beyond the viewport; full visibility is not required.
- The production preset is stored in Qoder Storage and includes cards, settings, and the `kuborWorkspace` region.
- A Workspace shows the active Kubor name and uses the Kubor avatar as its resize handle.
- Picker-created Workspaces start as a small viewport-centered region and are resizable.
- Production preset login restores or recreates the Agent session automatically, and the default theme follows the system.
- Picker blur transitions and safe Markdown chat rendering apply to production.

### D-028 StudyLens remnant purge

- Status: Locked on 2026-12-01.
- All StudyLens-era artifacts are removed: `qa/`, `demo/`, `demo-fixtures/`, unused legacy components, and the old private Agent Site (`agent-site/` plus its cloud project).
- Android and Electron identity is `com.kubo.app`; the new APK is a separate app identity from the old `com.studylens.app` build.
- Internal storage keys, agent event name, auth session key, and refresh cookie use the `kubo` prefix without migration. Local sessions and preferences reset; the canvas template remains under `kubo.workspace.v1`.
- The production Kubo Site URL `https://kubo-i68p2x8jx2u.qoder.zone` and its protected root descriptor are unchanged; cleanup alone does not republish the Site.
- Historical JOURNAL entries and the protected descriptor filename keep the old name as factual records, not product branding.

### D-029 Unread model and QQ-style chat

- Status: Locked on 2026-12-01.
- Inbox holds action notifications such as card creation, card updates, and link monitoring; its unread count is separate.
- The Kubor orb unread badge counts unread Agent chat messages only.
- No bottom-right message preview bubble is shown; the orb shows only its unread badge.
- Opening the chat or the standalone Agent window marks Agent chat messages read, so the red dot clears after reading.
- Chat streams contain conversation messages only; Inbox notifications are not rendered as cards inside the chat.

### D-030 Tablet handwriting note card

- Status: Locked on 2026-12-01.
- Added formal card type `handwriting` alongside the existing seven types (`D-002`).
- Creation and handwriting editing are exclusive to Tablet mode (`deviceKind === 'tablet'`); hidden from Widget Picker in Electron/Desktop and Phone modes.
- V1 tools: ballpoint (default), fountain, pencil, eraser, undo/redo, camera/gallery image layer (editable underneath strokes: move, scale, crop), and rectangular marquee circle-select.
- No manual pressure toggle or pen/finger mode toggle: stylus (`pen`) draws with palm rejection blocking `touch`, while `touch` pans/zooms (or 1-finger draws when no stylus is detected).
- Marquee recognition composites image layers + strokes into PNG via the existing image analysis endpoint and displays a lightweight non-fullscreen Kubor overlay with `摘录保存` and `关闭` (never auto-overwriting strokes).

### D-031 UI baseline authority

- Status: Locked on 2026-12-08. Supersedes the Gemini UI baseline rule in `AGENTS.md` §2 and the baseline directive recorded in the KuboGemini reference.
- Malloy explicitly authorized UI changes to this project and stated the Gemini baseline no longer constrains it.
- `AGENTS.md` §2 still describes the Gemini baseline as authoritative and must be updated to match this entry.

### D-032 StudyLens residue removal

- Status: Locked on 2026-12-08. Extends D-028, which only removed `qa/`, `demo/`, `demo-fixtures/` and the old private Agent Site.
- All remaining StudyLens artifacts are removed: `CaptureOverlay.vue`, `ImageCropOverlay.vue`, `ResultPanel.vue`, the capture state machine in `App.vue`, `capture-types.ts`, `image-crop.ts`, `result-position.ts`, `use-capture-controller.ts`, the Electron capture IPC, and the Japanese learning model (`JapaneseLevel`, `ReviewItem`, `WordAnalysis`, `GrammarAnalysis`, `UserProfile`, `profile.ts`, `filter.ts`).
- The settings-page analysis-depth selector (`N5 / N4 / N3`) is removed.
- The capture flow had no reachable entry point before removal: the `canScreenCapture` prop was passed but never read in any template, and `electron/preload.cjs` listened for `capture:triggered` while `electron/main.cjs` never emitted it.

### D-033 Handwriting recognition endpoint

- Status: Locked on 2026-12-08.
- The backend `analyze` route is retained because the handwriting card marquee recognition depends on it end to end.
- It is narrowed to handwriting recognition: transcription, summary and translation. `words` and `grammarPoints` are removed from the request prompt, the response schema and `AnalysisResult`.
- The Agent's separate `read_card_image` vision tool is unaffected.

### D-034 AI provider settings

- Status: Locked on 2026-12-08.
- The settings-page AI provider configuration (provider, modelId, baseUrl, apiKey) is removed, along with `use-provider-preferences.ts`, `deepseek-provider.ts`, `lm-studio-provider.ts`, `openai-compatible-provider.ts` and `provider-types.ts`.
- Production analysis runs only through the hosted backend; the model key stays server-side.

### D-035 Initial competition goal and deliverables

- Status: Locked on 2027-01-01. Supersedes the delivery-priority part of D-001.
- Registration and work submission close at 2027-01-15 18:00; the initial round is online review with no on-site demo, so the initial submission needs a cloud-accessible entry point.
- Initial deliverables: Android APK, video, PPT, and project plan document.
- Goal: win the initial round and continue advancing; if the initial round is not passed, the project stops.
- Core principle: minimum investment for the initial award; work that does not serve the initial review is deprioritized.

### D-036 Kotlin client and backend migration

- Status: Locked on 2027-01-01.
- The client migrates to native Android Kotlin using KMP + Compose Multiplatform; Android is the main target.
- The backend also migrates to Kotlin.
- The existing Vue + Capacitor + Electron implementation is retained as the fallback until the Kotlin version is usable.
- Windows is not a required initial deliverable; its current implementation is left unchanged for now and redesigned later.

### D-037 Initial hosting, budget, and model use

- Status: Locked on 2027-01-01. Supersedes the Qoder Site and DeepSeek operational assumptions in D-010.
- There is no budget now; no VPS for the initial round. The initial backend uses Serverless, prioritizing free or low-cost options; the exact platform, quota, and deployment are left to the teammates for evaluation. If a better option exists, the teammates may propose it and record the change.
- If the team reaches the national finals in April, rent a China Hong Kong VPS through April; the on-site demo uses the DeepSeek API at that time.
- The Qoder Site backend is unavailable because its quota stopped and must not be relied on. The DeepSeek Key is currently unavailable.
- Local development and testing use local small models: Malloy on a 32GB MacBook; teammates choose their own local setup. Cloud AI services are avoided in development and testing for cost reasons.
- The model service and key source for the initial online-review runtime are still undecided and must be resolved by the teammates.

### D-038 Mobile per-Kubor canvases and management rights

- Status: Locked on 2027-01-01. Supersedes the Android hiding rule in D-008 for the per-Kubor canvas model; existing Windows region behavior remains until redesign.
- On mobile, each Kubor has its own independent canvas.
- The user's own canvas/workspace is retained and must not be deleted or merged.
- The user has final management authority; a Kubor may create, edit, and organize content on its own canvas through tools within the authorized scope.
- Windows currently uses a self-drawn Kubor workspace region; it is not part of the initial change and must be redesigned later to resolve the conflict with mobile per-Kubor canvases.

### D-039 Deferred product scope

- Status: Locked on 2027-01-01.
- Real payment is not built now.
- Art, motion, and image quality are known unfinished issues; per-Kubor unlock AI-generated-image animation and similar work are deferred beyond the initial round.
- A per-Kubor cloud computer is considered only if the team reaches the national finals; reference open-source projects instead of building from scratch.

### D-040 Multi-Kubor collaboration

- Status: Locked on 2027-01-01.
- Multi-Kubor collaboration, group chat, private chat, and debate among Kubors are a required long-term direction.
- Whether and when these enter the initial scope is left to the teammates to decide; until decided they are not an initial commitment.

## Superseded Decisions

### D-013 Public demo layout — Superseded

- Superseded by D-016: production does not expose save-to-Site or local debugging controls.

### S-001 Six card types only

- Superseded by D-002 and D-003: `github` is now the seventh formal type.

### S-002 Mobile-only Widget Picker

- Superseded by D-006: the Picker is unified across all device classes.

### S-003 Transparent Picker or Dock while dragging

- Superseded by D-007: no transparency state; Picker slides down and Dock springs up.

### S-004 Public username or fake GitHub connection

- Superseded by D-004: real owner-only OAuth for `MalloyManga`.
