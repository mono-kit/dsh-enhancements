# Changelog

All notable changes to `@monozx/dsh-selection-annotations` are documented in this file.

## [Unreleased]

- Fix composer sends with attachments (including an attachment-only message with an empty prompt): clicking the send arrow now runs the native annotated fallback instead of sending the attachment without its annotations.
- Respect DSH's busy-Enter steering preference: when the native primary action advertises Steer, annotated prompts stay on the masked native submit path rather than always forcing `conversation.send`'s queue mode.
- Keep focused composer routing scoped to the annotation's own Session, so saving an annotation in an embedded Side chat focuses that Side chat instead of the main conversation.
- Protect all annotation send entry points with a per-Session in-flight gate: duplicate quick sends are rejected with feedback, a busy Enter no longer fails silently, and quick-send failures remain visible beside the mounted editor.
- Strip renderer chrome from the selected quote: code-block language labels, Copy buttons and other excluded descendants no longer offer `+` or enter the serialized feedback.
- Preserve uncommitted editor text across keyboard card switches and Session changes: switching commits the previous draft and promotes a provisional annotation instead of deleting it or orphaning extra `new` entries. Cancel/Esc still discards only the draft.
- Keep saved cards editable when their live Range is gone by anchoring the editor above that Session's visible composer; also stop stale reveal scroll callbacks, reposition the shortcut popup on scroll/resize, and avoid splitting emoji surrogate pairs in excerpts.

### Initial 0.1.0 notes

- Initial release: a 20px neutral `+` directly left of the first selected character in a settled assistant reply, a blue numbered badge at the selection end with a compact floating comment pill above the selection, and DSH's native Quote text / Side conversation actions untouched.
- Floating comment pill: 294px wide, about 36px tall single-line, one circular arrow button; `Enter`/arrow click commits to a saved card, `Cmd/Ctrl+Enter` quick-sends all saved annotations through the Session conversation scope without touching the composer draft; hovering/focusing the first-time arrow shows Add + Send shortcut help only then.
- Blue highlight layers removed: annotated text carries only its numbered badge. Badges render in a layer inside the transcript scroller and move natively with the text; clicking a badge opens its editor, hovering/focusing shows a content popup (number, quote, comment). Clicking outside the editor hides it, committing written comments and discarding empty new annotations.
- Committed annotations appear as compact numbered cards inside the top of the input box; clicking a card smooth-scrolls to its numbered badge first, then reopens the floating pill above that selection; `×` removes the card and badge and remaining numbers renumber.
- Native composer send (send arrow or Enter) carries saved annotations in front of the typed prompt as one ordinary message; with no prompt the send arrow stays active and sends annotations alone while the placeholder remains visible.
- Sent annotations use the Codex-style structured block (`# Response annotations:` + `<response-annotations>` JSON) and a registered DSH user-text node renderer shows them as compact feedback cards (comment title + quoted excerpt) rather than quote/quote-chip styling; the default colored user bubble is removed for those messages and raw markup is hidden.
- Fix badge stacking: the native-scroll badge layer now sits below DSH's sticky composer seat, so a numbered badge whose text has scrolled behind the input box is covered by the composer instead of floating over the placeholder/draft area.
- Fix card-click reveal: scrolling to a saved annotation's badge is now instant and deterministic with a frame-settled target correction instead of an interruptible smooth scroll; rapid repeated clicks no longer cancel each other, and the floating pill re-measures over the next frames so it opens at the revealed selection rather than a stale position.
- Fix send-time JSON flash: plain-text composer sends now clear the visible draft and send the composed structured message directly through the Session conversation scope, so the JSON block never appears in the input box. Attachment drafts keep the native input-machine fallback, with the editor text masked while the composed draft is held for submission.
- Clarify accelerated send and entry scope: `Cmd/Ctrl+Enter` in the composer sends only the staged annotations through the conversation scope and leaves the typed draft and attachments untouched (plain Enter / send arrow still sends annotations with the prompt); selection annotation remains limited to settled assistant/model replies and never offers `+` on user messages.
- Generate the annotation block in the composer immediately on `+`: the optional comment is no longer required to create the card. An empty-comment annotation keeps its quoted block when clicking outside or pressing Esc; clicking outside saves the current comment (even empty), and sending includes the generated annotation.
- Second-time annotation editing uses a wider edit card with an explicit bottom toolbar: trash Delete (removes card, badge and annotation), Cancel (discards uncommitted comment edits and keeps the block), and Save (commits edits); first-time selection keeps the compact single-arrow pill. The edit card retains `Enter`/`Esc`/`Cmd/Ctrl+Enter` shortcuts and the real scenario verifies Save, Cancel and Delete.
- Verified in real DSH Web 0.4.0-alpha.1 and 0.4.0-rc.1, including coexistence with the official Side chat plugin; 17 unit tests.
