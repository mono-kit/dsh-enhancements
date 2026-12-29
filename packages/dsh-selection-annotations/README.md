# Selection annotations

**English** · [中文](README.zh.md)

Select text in an assistant reply and write a comment right beside it, like Codex: the **comment pill floats above the selected text**, committed annotations appear as **numbered cards inside the top of the composer**, and the composer's own send arrow or `Enter` sends them with your message.

![20px + directly left of the selected text, next to the untouched native selection actions](docs/screenshots/01-plus-before-selection.png)

## Features

- **`+` left of the selection — assistant replies only**: after a settled assistant reply is selected, a neutral 20×20px `+` appears directly left of the first selected character (6px gap), vertically centred on that line. **User messages never get the `+`**; the controller rejects any selection whose source/row is not an assistant reply. DSH's native **Quote text｜Side conversation** pill stays untouched. Committed annotations are marked **only by their numbered badges** — the plugin draws no blue highlight layer over the text.
- **Floating comment pill above the text**: pressing `+` puts a blue numbered badge just after the selected text's end and opens a compact rounded comment input **floating above the selection**. It is only **294px wide and about 36px tall** (single-line) with a 26px arrow button, and is rendered in the frame overlay, not inside the composer. If there is not enough room above, it flips below; it follows the selection on scroll and resize and stays inside the viewport.
- **One circular arrow button, no Add / Send buttons — and the block is generated immediately**: pressing `+` generates the annotation block (number + quoted excerpt) inside the top of the composer **right away**, even before any comment is typed. The pill has only an optional comment field and one round up-arrow button; click the arrow or press `Enter` to save the optional comment. `Shift+Enter` inserts a newline; `Esc` discards uncommitted comment text but keeps the already-generated block. The composer draft stays exactly as typed.
- **Hover help on the new-annotation arrow**: for the first-time pill opened by `+`, hovering or focusing the arrow reveals a small popup with `Add  Enter` and `Send  ⌘/Ctrl+Enter`. The popup is rendered only then and is hidden otherwise. Reopening an already-generated annotation switches to the second-time **edit card** with explicit Delete / Cancel / Save controls instead of the arrow.
- **Click outside hides the editor**: pointer-down anywhere outside the floating pill closes it. The annotation block already exists; a newly written or edited comment is saved to its card so text is never lost, and an annotation left without a comment keeps its quoted block.
- **Badges follow native scrolling and are interactive**: numbered badges live in a zero-size layer attached inside the transcript scroller, positioned in scroll-content coordinates, so the browser moves them with the text instead of chasing scroll events on the main thread. The layer sits above normal transcript content but **below DSH's sticky composer seat**, so a badge whose text has scrolled behind the input box is covered by the composer instead of floating over the placeholder. Clicking a badge opens that annotation's floating editor immediately; hovering or focusing it shows a content popup with `Annotation N`, the quoted text and the comment.
- **Saved cards live at the top of the composer**: committed annotations appear as compact numbered cards inside the top of the input box, while the prompt placeholder, draft and toolbar stay visible below. Clicking a card **first scrolls the transcript to its numbered badge** (an instant, deterministic scroll near the middle of the visible transcript) — layout is allowed to settle and the target is corrected once before the annotation reopens above the original selection. The second-time UI is a wider **edit card** with the existing comment prefilled and a bottom toolbar: trash **Delete**, **Cancel**, and **Save**. Save (or `Enter`) commits edits and closes; Cancel or `Esc` discards uncommitted comment edits and keeps the block unchanged; Delete removes the annotation card, badge and composer entry. `Cmd/Ctrl+Enter` still quick-sends all saved annotations without touching the composer draft. The scroll never depends on a smooth-scroll animation ending, and rapid repeated clicks only let the latest reveal open the edit card at the final position. The small `×` on a compact card also removes it; remaining cards and markers are renumbered.
- **Codex-style sent annotations**: native composer send (send arrow or `Enter`) and `Cmd/Ctrl+Enter` quick send serialize annotations as a structured Codex-style block (`# Response annotations:`, an instruction, and a JSON array inside `<response-annotations>`). A user-text renderer registered through DSH's `conversation.user.text.node` slot parses that block back into compact feedback cards inside the sent user message: bubble icon + comment as the title, quoted excerpt below. The default colored user bubble and native quote/quote-chip styling are removed for those messages; any typed prompt follows below the cards. Raw heading, tags and JSON are not shown. The model still receives readable text plus structured JSON.
- **Native composer send carries annotations without a JSON flash**: pressing plain `Enter` in the composer or clicking its send arrow intercepts that submit gesture, clears the visible prompt immediately, and sends **one ordinary message** containing the structured annotation block followed by your typed prompt through the Session conversation scope. The structured block never enters the visible composer draft, so the input box never briefly turns into JSON. With no typed prompt, the send arrow stays active and sends the staged annotations alone while the placeholder remains visible.
- **`Cmd/Ctrl+Enter` sends only the annotations**: in the floating comment pill it commits the comment and sends all saved annotations immediately; in the composer it intercepts the accelerated submit and sends the staged annotations alone. In both places it uses `conversation.send` with the structured block and leaves the typed composer draft (and any attachments) completely untouched — the prompt's text is never included in that message and never cleared.
- **Native compatibility**: the plugin does not register into DSH's Quote text pill, read/modify its DOM or open a competing selection interaction. Both **Quote text** and **Side conversation** remain available. Real-runtime checks with `@deepseek-ai/dsh-client-ui-sidechat@0.4.0-alpha.1` and `0.4.0-rc.1` passed.
- **Theme-aware**: the floating pill, saved cards, sent annotation cards, arrow, hover popup and badge preview use DSH theme tokens. Real captures below use DSH's light theme.

| Floating comment pill above the selection | Hovering the single arrow | Saved card inside the composer top |
| --- | --- | --- |
| ![Compact floating comment pill above the selection with its numbered badge at the end](docs/screenshots/02-floating-comment-pill.png) | ![Hover help above the arrow: Add Enter, Send Cmd/Ctrl+Enter](docs/screenshots/03-arrow-hover-help.png) | ![One saved annotation card inside the top of the composer](docs/screenshots/05-saved-card-in-composer.png) |

| Two saved cards in the composer | Reopening a saved card: Delete / Cancel / Save edit card | Annotations only — placeholder and active arrow stay |
| --- | --- | --- |
| ![Two numbered saved annotation cards inside the composer top](docs/screenshots/06-two-cards-in-composer.png) | ![Second-time edit card above the selection with Delete, Cancel and Save controls](docs/screenshots/07-saved-card-edit-controls.png) | ![Annotations only with the composer placeholder and active send arrow](docs/screenshots/09-annotations-only-ready.png) |

![Native composer send produced a message containing the annotation and typed draft](docs/screenshots/08-native-send-with-annotations.png)

![Clicking a saved card scrolls to its numbered badge first, then opens the comment pill above that selection](docs/screenshots/10-reveal-before-edit.png)

![Hovering a numbered badge shows a content popup with the annotation number, quote and comment](docs/screenshots/12-badge-hover-content.png)

![Quick-sending two annotations renders two Codex-style feedback cards in the sent user message](docs/screenshots/13-quick-send-two-cards.png)

![Cmd/Ctrl+Enter in the composer sends only the staged annotation while Keep this draft stays in the input](docs/screenshots/14-composer-cmd-enter-annotations-only.png)

## Install

Requires DSH `^0.4.0-alpha.1` (verified against `0.4.0-alpha.1` and `0.4.0-rc.1`).

In DSH Web open **Plugins → Add plugin** and enter `@monozx/dsh-selection-annotations`, or run:

```sh
dsh plugin --profile web add @monozx/dsh-selection-annotations
```

From this repository:

```sh
dsh plugin --profile web add ./packages/dsh-selection-annotations
```

Enable **Selection annotations** in Plugins if it is not enabled automatically. The Client half registers a frame-wide overlay entry (the `+`, numbered badges and the floating comment pill) and one `conversation.input.overlay` entry (saved cards inside the resident composer card). The Host half is an intentional no-op.

## Use

1. In a settled assistant reply, select text inside one markdown source block — mid-line is fine. The native Quote text / Side conversation actions can appear at the same time; the `+` is a separate control directly left of the first selected character.
2. Press `+`. A blue numbered marker appears at the end of the selected text and a rounded comment pill floats above the selection.
3. Pressing `+` already produced the annotation block inside the top of the composer. Type an optional comment; click the single arrow or press `Enter` (or click outside) to save it and close the pill. `Shift+Enter` inserts a newline; `Esc` closes without the comment text but keeps the block; `Cmd/Ctrl+Enter` sends immediately. Hover the arrow to see `Add` on `Enter` and `Send` on `Cmd/Ctrl+Enter`.
4. With saved cards staged, type your prompt as usual and press `Enter` or click the composer's send arrow. The outgoing message starts with the structured Codex-style annotation block and then your prompt; in the transcript it is rendered as feedback cards (comment title + quoted excerpt), not as quote blocks. Annotation-only sending works too: leave the prompt empty and click the active send arrow or press `Enter`, or press `Cmd/Ctrl+Enter` with any draft in the composer — that accelerated shortcut sends only the staged annotations and leaves your draft untouched.
5. Click a saved card or its badge to edit it again: the transcript scrolls to the annotation's numbered badge first, then the wider edit card reopens above that original selection with Delete, Cancel and Save. Save (or `Enter`) commits edits; Cancel or `Esc` discards uncommitted comment edits and keeps the block; the trash button deletes the annotation and its badge.

## Behaviors and limits

- **Plain composer drafts only are merged automatically.** Just before a submit the tray checks that the composer draft is plain text without native quote chips or `@` reference chips, does not start with `/`, is not composing, and has no open mention/command menu. For plain-text drafts without attachments it clears the visible draft with `InputActions.setDraft('')`, sends the composed structured message directly through the Session conversation scope, and removes the annotations once accepted. If sending fails, the original prompt is restored (unless the user already started typing something new) and the annotations stay staged. For slash commands, drafts containing inline reference chips, or drafts with a native Quote chip, the tray is left visible and the annotation is **not** merged; use the arrow's `Cmd/Ctrl+Enter` quick-send (draft stays untouched) or remove the chip/command and send again. This is a deliberate safety limit of integrating with DSH's public composer without replacing its semantic draft.
- **How composer send is integrated**: the tray uses the public `conversation.input.overlay` slot, the Session conversation scope (`send`) and `InputActions.setDraft`, plus DSH 0.4.0's composer DOM markers (`[data-composer-card]`, `[data-composer-input]`, `[data-composer-quote]`, and the primary send button's `aria-busy`/`aria-haspopup` attributes). It captures the send-arrow click / Enter gesture at the window capture phase and prevents the native handler from also submitting; `Cmd/Ctrl+Enter`-style gestures don't leak through. The structured JSON block is never written into the visible draft. **Attachments** still require the native input machine (it serializes image/file attachments): only for that fallback the tray temporarily supplies the composed draft while marking the card `data-dsh-sa-injecting`, and CSS makes the editor text transparent until submission settles, so even this path cannot flash JSON. The tray reserves top padding for saved cards and keeps the empty-draft send arrow active through a scoped attribute/style. These were verified in real DSH 0.4.0-alpha.1 and 0.4.0-rc.1; re-run the real-DSH scenario after updating DSH.
- **Quick send is different by design**: `Cmd/Ctrl+Enter` — on the floating arrow or in the composer — sends **only the saved annotations** as their own structured message through `ctx.sessions.scope(sessionId).get('conversation').send(text)`, without reading or changing the composer draft or its attachments. On the floating arrow it commits/saves the current comment first. Normal composer send (plain `Enter` or the send arrow) combines annotations with the typed prompt in one message instead.
- **Sent rendering**: the client renderer matches the exact structured block emitted by this plugin (`# Response annotations:` + instruction + `<response-annotations>[…]</response-annotations>`), registers a rule through `uiConversation.userText` and a keyed renderer on `conversation.user.text.node`. The default colored user-message bubble is neutralized with a scoped `:has(.dsh-sa-sent)` style so the cards are the message surface. Messages sent before installing/re-enabling the plugin, or whose block was manually edited away from this format, simply fall back to the ordinary raw user text. This uses public DSH text-rule and slot APIs verified on 0.4.0-alpha.1 / rc.1.
- **Markers**: the `+` can overlap part of the preceding unselected character when a selection starts mid-line, and the numbered badge just after the selection end can overlap following text; both placements are the requested Codex-like geometry. No blue transparent overlay is drawn over the reply text. Badges are portalled into a zero-size layer appended **inside the transcript scroller** and positioned in scroll-content coordinates, so native/compositor scrolling moves them with the text without main-thread lag. A per-frame/ResizeObserver pass only follows layout reflow and reattaches the layer if React replaces the scroller. Clicking a badge opens its editor immediately; hovering/focusing shows the content popup; clicking elsewhere hides the editor (committing text, discarding empty new annotations). The floating pill prefers the space above the selection and stays viewport-clamped.
- **In-memory browser state only.** Annotations/cards are not written to the Session log or storage. Sent and removed annotations disappear; reload or plugin unload clears the rest. Badges anchor to live DOM `Range` objects: if transcript nodes are replaced, saved cards remain usable but their numbered badge is skipped until removed.
- **Scope of selectable text**: settled markdown inside assistant replies only (`data-chat-flow-kind="assistant"` in newer DSH and `assistant-step` in 0.4.0-alpha.1 / rc.1). User bubbles, reasoning rows, tool output, streaming text, and selections crossing two text-interaction sources do not get a `+`.
- No voice input button is included in v1. The `+` has a 28px hit area around its 20px visual circle; the floating arrow is a 26px circular button inside the compact pill.

## Verification

- Unit suite: `pnpm --filter @monozx/dsh-selection-annotations test` — 17 tests for structured annotation serialization/parsing, the user-text rule, composer-message composition and the Session annotation store.
- Typecheck/build: `pnpm --filter @monozx/dsh-selection-annotations run typecheck && pnpm --filter @monozx/dsh-selection-annotations run build`.
- Real DSH Web: `pnpm run test:dsh-compat -- --package @monozx/dsh-selection-annotations --dsh 0.4.0-alpha.1 --scenario selection-annotations --skip-build` (also passes with `--dsh 0.4.0-rc.1`).
  The scenario boots an isolated DSH Web client with the deterministic mock model and verifies, on real assistant markdown and a mid-line selection: selecting text in a **user message** never shows `.dsh-sa-plus` — only assistant replies are annotatable; the `+` is directly left of the first selected character; after clicking it the numbered badge sits at the selection end, the compact rounded comment pill (294px wide, ≤48px tall single-line) floats above the selected text (not inside the composer card), and **the annotation block already appears in `[data-composer-card]` quoting the selection before any comment is typed**; the pill has focus in its textarea and exactly one 26px arrow button; no `.dsh-sa-mark` blue highlight layer exists; the shortcut popup is absent until the arrow is hovered, then shows Add + Send/Enter above it and hides again; Enter or the arrow click closes the pill and saves a numbered card inside `[data-composer-card]` while the draft stays untouched; clicking outside hides the pill, saves a newly written comment, and keeps the already-generated quoted block when no comment was typed; clicking a saved card first scrolls a transcript that was scrolled away from its badge back to the visible selection and then reopens the second-time edit card above that selection with its saved comment prefilled and exactly three controls: Delete (trash), Cancel and Save; Save closes while keeping the comment, Cancel discards a modified comment while keeping the saved block, and the trash button deletes both the composer card and transcript badge; **three synchronous rapid card clicks** still scroll to the badge and open the edit card once at the settled position; clicking the visible badge opens the editor immediately without scrolling; hovering the badge shows a content popup with the annotation number, quote and comment, and moving away hides it; a same-task scroll check confirms the badge (inside a `[data-dsh-sa-layer]` child of the scroller) moves natively with its source text; a `MutationObserver` records every composer text change during the **send arrow**, **Enter** and **annotation-only arrow** sends plus quick-send, and asserts the structured header/tag/JSON never appears in the composer; sent messages render through `[data-dsh-sa-sent]` cards with the quote/comment, without raw JSON or the default colored user bubble — one card for a single native send and two cards for a quick-sent batch; the composer **send arrow** and plain **Enter** each send saved annotations together with the typed draft as one message and clear the tray; with annotations only the placeholder stays visible, the send arrow stays active, and clicking it sends the annotations alone; `Cmd/Ctrl+Enter` on the saved edit card sends annotations immediately while a typed draft remains intact; finally **Cmd/Ctrl+Enter in the composer** sends only the staged annotation (`annotation seven`) as its own message, leaves `Keep this draft` unsent and still in the composer, clears the tray/badges, and never flashes JSON. A second run with the official Side chat plugin installed on each DSH version confirmed native Quote text / Side conversation coexisting with the `+`; the bundle has no runtime dependency on Side chat.

## Layout

```
src/index.ts                         Host no-op entry
src/client/index.tsx                 Client entry, actions, slot registration
src/client/selection-controller.ts   Selection tracking (no native toolbar mutation)
src/client/dom.ts                    Assistant-source validation, marker and end-badge geometry
src/client/Overlay.tsx               shell.overlay: +, badge portals into the transcript scroller, floating editor
src/client/BadgeHoverCard.tsx        Hover/focus content popup for numbered badges
src/client/FloatingEditor.tsx        First-time compact comment pill + second-time edit card with Delete/Cancel/Save
src/client/ComposerTray.tsx          conversation.input.overlay: saved cards + native-send bridge
src/client/reveal.ts                 Instant reveal scroll + layout correction before reopening the editor
src/client/SentAnnotations.tsx       conversation.user.text.node: Codex-style cards for sent annotations
src/client/sent-rule.ts              User-text rule that parses structured sent annotation blocks
src/client/store.ts                  In-memory per-Session annotation state
src/client/model.ts                  Structured annotation block serialize/parse, Markdown helpers, composition
src/client/styles.ts                 Theme-token CSS injected by the plugin
tests/model-store.spec.ts            Vitest unit suite (17 tests)
tests/dsh/selection-annotations.spec.mjs  Real DSH compatibility scenario
```

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
