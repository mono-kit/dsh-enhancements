# Selection annotations

**English** · [中文](README.zh.md)

Select text in an assistant reply and write a comment right beside it, like Codex: the **comment pill floats above the selected text**, committed annotations appear as **numbered cards inside the top of the composer**, and the composer's own send arrow or `Enter` sends them with your message.

![20px + directly left of the selected text, next to the untouched native selection actions](docs/screenshots/01-plus-before-selection.png)

## Features

- **`+` left of the selection**: after a settled assistant reply is selected, a neutral 20×20px `+` appears directly left of the first selected character (6px gap), vertically centred on that line. DSH's native **Quote text｜Side conversation** pill stays untouched. Committed annotations are marked **only by their numbered badges** — the plugin draws no blue highlight layer over the text.
- **Floating comment pill above the text**: pressing `+` puts a blue numbered badge just after the selected text's end and opens a compact rounded comment input **floating above the selection**. It is only **294px wide and about 36px tall** (single-line) with a 26px arrow button, and is rendered in the frame overlay, not inside the composer. If there is not enough room above, it flips below; it follows the selection on scroll and resize and stays inside the viewport.
- **One circular arrow button, no Add / Send buttons**: the pill has only an auto-growing comment field and one round up-arrow button. Click the arrow or press `Enter` to commit the annotation; `Shift+Enter` inserts a newline; `Esc` cancels. The committed card appears inside the top of the composer while your draft stays exactly as typed.
- **Hover help on the arrow**: hovering or focusing the arrow reveals a small popup with `Add  Enter` and `Send  ⌘/Ctrl+Enter` for a new annotation (`Save` instead of `Add` when editing a saved card). The popup is rendered only then and is hidden otherwise.
- **Click outside hides the editor**: pointer-down anywhere outside the floating pill closes it. An empty new annotation is discarded; a newly written or edited comment is committed to its card so text is never lost.
- **Badges follow native scrolling and are interactive**: numbered badges live in a zero-size layer attached inside the transcript scroller, positioned in scroll-content coordinates, so the browser moves them with the text instead of chasing scroll events on the main thread. The layer sits above normal transcript content but **below DSH's sticky composer seat**, so a badge whose text has scrolled behind the input box is covered by the composer instead of floating over the placeholder. Clicking a badge opens that annotation's floating editor immediately; hovering or focusing it shows a content popup with `Annotation N`, the quoted text and the comment.
- **Saved cards live at the top of the composer**: committed annotations appear as compact numbered cards inside the top of the input box, while the prompt placeholder, draft and toolbar stay visible below. Clicking a card **first scrolls the transcript to its numbered badge** (an instant, deterministic scroll near the middle of the visible transcript) — layout is allowed to settle and the target is corrected once before the floating comment pill reopens above the original selection with the existing comment prefilled; its arrow then shows `Save` / `Send` help. The scroll never depends on a smooth-scroll animation ending, and rapid repeated clicks only let the latest request open the pill at the final position. The small `×` removes the card and the transcript marker; remaining cards and markers are renumbered.
- **Codex-style sent annotations**: native composer send (send arrow or `Enter`) and `Cmd/Ctrl+Enter` quick send serialize annotations as a structured Codex-style block (`# Response annotations:`, an instruction, and a JSON array inside `<response-annotations>`). A user-text renderer registered through DSH's `conversation.user.text.node` slot parses that block back into compact feedback cards inside the sent user message: bubble icon + comment as the title, quoted excerpt below. The default colored user bubble and native quote/quote-chip styling are removed for those messages; any typed prompt follows below the cards. Raw heading, tags and JSON are not shown. The model still receives readable text plus structured JSON.
- **Native composer send carries annotations without a JSON flash**: pressing `Enter` in the composer or clicking its send arrow intercepts that submit gesture, clears the visible prompt immediately, and sends **one ordinary message** containing the structured annotation block followed by your typed prompt through the Session conversation scope. The structured block never enters the visible composer draft, so the input box never briefly turns into JSON. With no typed prompt, the send arrow stays active and sends the staged annotations alone while the placeholder remains visible.
- **Quick send from the arrow**: `Cmd/Ctrl+Enter` in the floating pill commits the comment and sends all saved annotations immediately through the Session conversation scope (`conversation.send`), using the same structured block, without touching the composer draft or the native send path.
- **Native compatibility**: the plugin does not register into DSH's Quote text pill, read/modify its DOM or open a competing selection interaction. Both **Quote text** and **Side conversation** remain available. Real-runtime checks with `@deepseek-ai/dsh-client-ui-sidechat@0.4.0-alpha.1` and `0.4.0-rc.1` passed.
- **Theme-aware**: the floating pill, saved cards, sent annotation cards, arrow, hover popup and badge preview use DSH theme tokens. Real captures below use DSH's light theme.

| Floating comment pill above the selection | Hovering the single arrow | Saved card inside the composer top |
| --- | --- | --- |
| ![Compact floating comment pill above the selection with its numbered badge at the end](docs/screenshots/02-floating-comment-pill.png) | ![Hover help above the arrow: Add Enter, Send Cmd/Ctrl+Enter](docs/screenshots/03-arrow-hover-help.png) | ![One saved annotation card inside the top of the composer](docs/screenshots/05-saved-card-in-composer.png) |

| Two saved cards in the composer | Editing a saved card: Save / Send help | Annotations only — placeholder and active arrow stay |
| --- | --- | --- |
| ![Two numbered saved annotation cards inside the composer top](docs/screenshots/06-two-cards-in-composer.png) | ![Saved card reopens the pill above its selection; arrow hover offers Save Enter and Send Cmd/Ctrl+Enter](docs/screenshots/07-saved-card-edit-hover-help.png) | ![Annotations only with the composer placeholder and active send arrow](docs/screenshots/09-annotations-only-ready.png) |

![Native composer send produced a message containing the annotation and typed draft](docs/screenshots/08-native-send-with-annotations.png)

![Clicking a saved card scrolls to its numbered badge first, then opens the comment pill above that selection](docs/screenshots/10-reveal-before-edit.png)

![Hovering a numbered badge shows a content popup with the annotation number, quote and comment](docs/screenshots/12-badge-hover-content.png)

![Quick-sending two annotations renders two Codex-style feedback cards in the sent user message](docs/screenshots/13-quick-send-two-cards.png)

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
3. Type an optional comment. Click the single arrow or press `Enter` to add it; the pill closes and a compact numbered card appears inside the top of the composer. `Shift+Enter` inserts a newline; `Esc` cancels; `Cmd/Ctrl+Enter` sends immediately. Hover the arrow to see `Add`/`Save` on `Enter` and `Send` on `Cmd/Ctrl+Enter`.
4. With saved cards staged, type your prompt as usual and press `Enter` or click the composer's send arrow. The outgoing message starts with the structured Codex-style annotation block and then your prompt; in the transcript it is rendered as feedback cards (comment title + quoted excerpt), not as quote blocks. Annotation-only sending works too: leave the prompt empty and click the active send arrow or press `Enter`.
5. Click a saved card to edit it again: the transcript scrolls to the annotation's numbered badge first, then the same floating pill reopens above that original selection. Its `×` removes the annotation; clicking the arrow or pressing `Enter` saves edits.

## Behaviors and limits

- **Plain composer drafts only are merged automatically.** Just before a submit the tray checks that the composer draft is plain text without native quote chips or `@` reference chips, does not start with `/`, is not composing, and has no open mention/command menu. For plain-text drafts without attachments it clears the visible draft with `InputActions.setDraft('')`, sends the composed structured message directly through the Session conversation scope, and removes the annotations once accepted. If sending fails, the original prompt is restored (unless the user already started typing something new) and the annotations stay staged. For slash commands, drafts containing inline reference chips, or drafts with a native Quote chip, the tray is left visible and the annotation is **not** merged; use the arrow's `Cmd/Ctrl+Enter` quick-send (draft stays untouched) or remove the chip/command and send again. This is a deliberate safety limit of integrating with DSH's public composer without replacing its semantic draft.
- **How composer send is integrated**: the tray uses the public `conversation.input.overlay` slot, the Session conversation scope (`send`) and `InputActions.setDraft`, plus DSH 0.4.0's composer DOM markers (`[data-composer-card]`, `[data-composer-input]`, `[data-composer-quote]`, and the primary send button's `aria-busy`/`aria-haspopup` attributes). It captures the send-arrow click / Enter gesture at the window capture phase and prevents the native handler from also submitting; `Cmd/Ctrl+Enter`-style gestures don't leak through. The structured JSON block is never written into the visible draft. **Attachments** still require the native input machine (it serializes image/file attachments): only for that fallback the tray temporarily supplies the composed draft while marking the card `data-dsh-sa-injecting`, and CSS makes the editor text transparent until submission settles, so even this path cannot flash JSON. The tray reserves top padding for saved cards and keeps the empty-draft send arrow active through a scoped attribute/style. These were verified in real DSH 0.4.0-alpha.1 and 0.4.0-rc.1; re-run the real-DSH scenario after updating DSH.
- **Quick send is different by design**: `Cmd/Ctrl+Enter` on the floating arrow commits/saves the comment and sends all saved annotations immediately as their own message through `ctx.sessions.scope(sessionId).get('conversation').send(text)`, without reading or changing the composer draft. Normal composer send combines them with the typed prompt in one message instead.
- **Sent rendering**: the client renderer matches the exact structured block emitted by this plugin (`# Response annotations:` + instruction + `<response-annotations>[…]</response-annotations>`), registers a rule through `uiConversation.userText` and a keyed renderer on `conversation.user.text.node`. The default colored user-message bubble is neutralized with a scoped `:has(.dsh-sa-sent)` style so the cards are the message surface. Messages sent before installing/re-enabling the plugin, or whose block was manually edited away from this format, simply fall back to the ordinary raw user text. This uses public DSH text-rule and slot APIs verified on 0.4.0-alpha.1 / rc.1.
- **Markers**: the `+` can overlap part of the preceding unselected character when a selection starts mid-line, and the numbered badge just after the selection end can overlap following text; both placements are the requested Codex-like geometry. No blue transparent overlay is drawn over the reply text. Badges are portalled into a zero-size layer appended **inside the transcript scroller** and positioned in scroll-content coordinates, so native/compositor scrolling moves them with the text without main-thread lag. A per-frame/ResizeObserver pass only follows layout reflow and reattaches the layer if React replaces the scroller. Clicking a badge opens its editor immediately; hovering/focusing shows the content popup; clicking elsewhere hides the editor (committing text, discarding empty new annotations). The floating pill prefers the space above the selection and stays viewport-clamped.
- **In-memory browser state only.** Annotations/cards are not written to the Session log or storage. Sent and removed annotations disappear; reload or plugin unload clears the rest. Badges anchor to live DOM `Range` objects: if transcript nodes are replaced, saved cards remain usable but their numbered badge is skipped until removed.
- **Scope of selectable text**: settled markdown inside assistant replies only (`data-chat-flow-kind="assistant"` in newer DSH and `assistant-step` in 0.4.0-alpha.1 / rc.1). User bubbles, reasoning rows, tool output, streaming text, and selections crossing two text-interaction sources do not get a `+`.
- No voice input button is included in v1. The `+` has a 28px hit area around its 20px visual circle; the floating arrow is a 26px circular button inside the compact pill.

## Verification

- Unit suite: `pnpm --filter @monozx/dsh-selection-annotations test` — 17 tests for structured annotation serialization/parsing, the user-text rule, composer-message composition and the Session annotation store.
- Typecheck/build: `pnpm --filter @monozx/dsh-selection-annotations run typecheck && pnpm --filter @monozx/dsh-selection-annotations run build`.
- Real DSH Web: `pnpm run test:dsh-compat -- --package @monozx/dsh-selection-annotations --dsh 0.4.0-alpha.1 --scenario selection-annotations --skip-build` (also passes with `--dsh 0.4.0-rc.1`).
  The scenario boots an isolated DSH Web client with the deterministic mock model and verifies, on real assistant markdown and a mid-line selection: the `+` is directly left of the first selected character; after clicking it the numbered badge sits at the selection end and the compact rounded comment pill (294px wide, ≤48px tall single-line) floats above the selected text (not inside the composer card), with focus in its textarea and exactly one 26px arrow button; no `.dsh-sa-mark` blue highlight layer exists; the shortcut popup is absent until the arrow is hovered, then shows Add/Save + Send/Enter above it and hides again; Enter or the arrow click closes the pill and adds a numbered card inside `[data-composer-card]` while the draft stays untouched; clicking outside hides the pill, commits a newly written comment and discards an empty new annotation; clicking a saved card first scrolls a transcript that was scrolled away from its badge back to the visible selection and then reopens the floating pill above that selection with its saved comment and Save/Send help; **three synchronous rapid card clicks** still scroll to the badge and open the pill once at the settled position; clicking the visible badge opens the editor immediately without scrolling; hovering the badge shows a content popup with the annotation number, quote and comment, and moving away hides it; a same-task scroll check confirms the badge (inside a `[data-dsh-sa-layer]` child of the scroller) moves natively with its source text; a `MutationObserver` records every composer text change during the **send arrow**, **Enter** and **annotation-only arrow** sends plus quick-send, and asserts the structured header/tag/JSON never appears in the composer; sent messages render through `[data-dsh-sa-sent]` cards with the quote/comment, without raw JSON or the default colored user bubble — one card for a single native send and two cards for a quick-sent batch; the composer **send arrow** and **Enter** each send saved annotations together with the typed draft as one message and clear the tray; with annotations only the placeholder stays visible, the send arrow stays active, and clicking it sends the annotations alone; `Cmd/Ctrl+Enter` on the arrow sends annotations immediately while a typed draft remains intact. A second run with the official Side chat plugin installed on each DSH version confirmed native Quote text / Side conversation coexisting with the `+`; the bundle has no runtime dependency on Side chat.

## Layout

```
src/index.ts                         Host no-op entry
src/client/index.tsx                 Client entry, actions, slot registration
src/client/selection-controller.ts   Selection tracking (no native toolbar mutation)
src/client/dom.ts                    Assistant-source validation, marker and end-badge geometry
src/client/Overlay.tsx               shell.overlay: +, badge portals into the transcript scroller, floating editor
src/client/BadgeHoverCard.tsx        Hover/focus content popup for numbered badges
src/client/FloatingEditor.tsx        Codex-style comment pill above the selection, arrow hover help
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
