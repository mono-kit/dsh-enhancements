# Direction record

**Prototype phase decision:** **B — composer-docked editor** (input dock above the composer), with a **20px neutral circular `+` in the left gutter of the first selected line**. The entry was iterated with the user from a Quote text pill, to a separate comment pill, to a paragraph-hover plus, to a selection-adjacent plus, then to this left-gutter design. The native Quote text｜Side conversation pill was to stay untouched above the selection. The HTML prototypes and their notes are an early record of this phase only.

**Correction after seeing the live plugin (first round):** the user redefined placement: `+` must not be in the column gutter but immediately left of the first selected character, and the comment editor was changed from the dock to a Codex-style popup floating above the selected text. That version was built and verified.

**Intermediate mistake:** the plugin was then changed to put the comment editor inside the composer top with a single checkmark. The user rejected that: it misread which Codex element lives at the top of the input box.

**Final shipped design (user's corrected Codex reference):**

- the `+` stays immediately left of the first selected character; pressing it puts a blue numbered badge just after the selection end and opens a rounded **comment pill floating above the selected text** — the comment editor is not inside the composer;
- the floating pill has one rounded input and **one circular up-arrow button**, with no Add/Send/Cancel/Delete buttons; hovering or focusing the arrow shows `Enter` Add/Save and `Cmd/Ctrl+Enter` Send help, hidden otherwise;
- the pill was then polished to Codex's compact scale: **294px wide, about 36px tall single-line, 26px arrow**, with a neutral primary arrow rather than a large blue button;
- clicking the arrow or pressing `Enter` commits the comment and closes the pill; `Cmd/Ctrl+Enter` quick-sends all saved annotations immediately without touching the composer draft;
- **committed annotation cards** appear as compact numbered cards **inside the top of the composer card**; clicking a card reopens the same floating comment pill above its original selection, and `×` removes it;
- only the **numbered badges** remain on annotated reply text — the blue transparent highlight layer was removed;
- clicking a saved card first scrolls the transcript to that annotation's badge near the middle of the visible transcript, then opens the floating pill above the revealed selection; the shipped fix uses an instant deterministic scroll with a layout-settled target correction instead of an interruptible smooth scroll;
- final badge polish: an earlier per-frame alignment still lagged in the user's dark-theme page, so badges are now portalled into a zero-size layer **inside the transcript scroller** and positioned in scroll-content coordinates, scrolling natively with the text instead of chasing scroll events; hovering/focusing a badge shows a content popup (number, quote, comment), clicking a badge opens its editor immediately, and clicking anywhere outside the floating editor hides it (committing written comments, discarding empty new ones);
- sent annotations switched from Markdown blockquotes to a Codex-style structured block (`# Response annotations:` + `<response-annotations>` JSON) and a registered DSH user-text node renderer, so sent messages display as compact feedback cards (comment title + quoted excerpt) with the default colored bubble/quote styling removed;
- selecting with `+` generates the annotation block (number + quoted excerpt) inside the composer immediately, without requiring an optional comment; the comment pill only edits that comment, and closing it (Enter, arrow, outside click or Esc) keeps the already-generated block;
- reopening an already-generated annotation uses a second-time edit card (wider, textarea + bottom toolbar) with trash Delete, Cancel and Save, instead of the first-time arrow-only pill; Save/Enter commits edits, Cancel/Esc discards uncommitted comment edits while keeping the block, Delete removes the card and badge;
- there is no separate batch-send button: the composer's own send arrow or `Enter` sends saved annotations in front of the typed prompt as one ordinary message, keeps the placeholder visible when the prompt is empty, and sends annotations alone from the active arrow in that case;
- native Quote text / Side conversation stay untouched.

The real plugin is implemented and verified in DSH 0.4.0-alpha.1 and 0.4.0-rc.1 (including coexistence with the official Side chat plugin). The HTML prototypes still depict earlier left-gutter/B placement and do not show the final floating pill, saved-card tray or single-arrow hover help.

Implementation: [`@monozx/dsh-selection-annotations`](../../packages/dsh-selection-annotations/README.zh.md), version 0.1.0.

Prototype notes that differ from the shipped v1:

- The prototypes stage saved annotations as cards in the input area; v1 puts only committed cards inside the top of the composer card, writes comments in a floating pill above the selection with one arrow button and hover-only shortcut help, and sends saved annotations through the composer's own send arrow or `Enter` together with the typed prompt (plus `Cmd/Ctrl+Enter` quick-send on the arrow).
- Prototype number badges were 24px during the last visual pass and are 20px in the final design and plugin.
- The prototypes show a simulated Quote text / Side conversation bar; the real plugin leaves DSH's native bar untouched and does not render it.
- The prototypes place `+` in the left gutter and dock the editor above the composer; the shipped plugin places `+` immediately left of the first selected character and floats the comment pill above the selection.
- The prototypes have no final numbered badge at the selection end, single-arrow hover help, composer-top saved-card tray, or native composer send bridge; those are only in the shipped plugin.
