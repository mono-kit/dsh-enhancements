/** Theme-aware CSS injected once by the plugin (removed on unload). */

export const STYLES = `
.dsh-sa-overlay-root {
  position: fixed;
  inset: 0;
  z-index: 40;
  pointer-events: none;
  box-sizing: border-box;
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsh-sa-overlay-root *, .dsh-sa-tray, .dsh-sa-tray *, .dsh-sa-editor, .dsh-sa-editor * { box-sizing: border-box; }
@keyframes dsh-sa-plus-in {
  from { opacity: 0; transform: scale(0.86); }
  to { opacity: 1; transform: scale(1); }
}
.dsh-sa-plus {
  position: fixed;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--dsw-alias-button-floating-fill, #2c2c2e);
  color: var(--dsw-alias-label-primary, #f9fafb);
  box-shadow: 0 0 0 0.5px var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.16)), 0 1px 4px rgba(0, 0, 0, 0.26);
  cursor: pointer;
  pointer-events: auto;
  animation: dsh-sa-plus-in 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
  transition: background 120ms ease, color 120ms ease;
}
.dsh-sa-plus::before { content: ""; position: absolute; inset: -4px; border-radius: inherit; }
.dsh-sa-plus:hover {
  background: var(--dsw-alias-button-floating-hover, #39393d);
  color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsh-sa-plus:active { background: var(--dsw-alias-button-floating-hover, #434348); }
.dsh-sa-plus:focus-visible { outline: 2px solid var(--dsw-alias-border-selected, #7aaaff); outline-offset: 2px; }
.dsh-sa-plus svg { width: 11px; height: 11px; }
.dsh-sa-number {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 1;
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 3px;
  border: 2px solid var(--dsw-alias-bg-base, #151517);
  border-radius: 999px;
  background: #2f66d8;
  color: #ffffff;
  font: 650 11px/16px var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif);
  letter-spacing: 0;
  text-align: center;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.42);
  cursor: pointer;
  pointer-events: auto;
  will-change: transform;
}
.dsh-sa-number:hover { background: #3d76e8; }
.dsh-sa-number:focus-visible { outline: 2px solid var(--dsw-alias-border-selected, #7aaaff); outline-offset: 2px; }
/* Badges live in a layer inside the transcript scroller and move with its content natively. */
.dsh-sa-layer {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  /* Above normal transcript content, below DSH's sticky transcript chrome (6-7),
     back-to-bottom control (8) and sticky composer seat (9), so badges that scroll
     behind the composer are covered by it instead of floating over the input box. */
  z-index: 5;
  overflow: visible;
  pointer-events: none;
}
.dsh-sa-layer .dsh-sa-number { position: absolute; left: 0; top: 0; }

/* Content preview for a hovered/focused numbered badge; portalled above the transcript. */
.dsh-sa-hovercard {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 2147483001;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: max-content;
  max-width: min(300px, calc(100vw - 16px));
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--dsw-alias-tooltip-bg, #2c2c2e);
  color: var(--dsw-alias-tooltip-label, #f9fafb);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  font-size: 12px;
  line-height: 18px;
  white-space: normal;
  pointer-events: none;
  visibility: hidden;
  box-sizing: border-box;
}
.dsh-sa-hovercard__head { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 600; opacity: 0.82; }
.dsh-sa-hovercard__icon { display: inline-flex; }
.dsh-sa-hovercard__quote { overflow-wrap: anywhere; opacity: 0.86; }
.dsh-sa-hovercard__comment { overflow-wrap: anywhere; white-space: pre-wrap; font-weight: 500; color: var(--dsw-alias-tooltip-label, #f9fafb); }

/* Floating comment pill: anchored near the selected text, above it whenever there is room. */
.dsh-sa-editor.dsh-sa-float {
  position: fixed;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 6px;
  width: min(294px, calc(100vw - 16px));
  max-width: calc(100vw - 16px);
  padding: 4px 6px 4px 13px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22));
  border-radius: 20px;
  background: var(--dsw-specific-input-major, #2c2c2e);
  color: var(--dsw-alias-label-primary, #f9fafb);
  box-shadow: var(--dsw-elevation-soft, 0 4px 18px rgba(0, 0, 0, 0.18));
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  pointer-events: auto;
  box-sizing: border-box;
}
.dsh-sa-editor.dsh-sa-float--edit {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  width: min(430px, calc(100vw - 24px));
  padding: 10px 10px 8px 16px;
  border-radius: 20px;
}
.dsh-sa-float--edit .dsh-sa-editor__input {
  width: 100%;
  padding: 6px 4px;
  font-size: 14px;
  line-height: 20px;
}
.dsh-sa-editor__bar { display: flex; align-items: center; gap: 4px; padding: 2px 2px 0 0; }
.dsh-sa-editor__error {
  position: absolute;
  top: calc(100% + 6px);
  left: 10px;
  right: 10px;
  z-index: 1;
  margin: 0;
  padding: 6px 9px;
  border-radius: 9px;
  background: var(--dsw-alias-tooltip-bg, #2c2c2e);
  color: var(--dsw-alias-state-error-primary, #f26a6a);
  box-shadow: var(--dsw-elevation-soft, 0 4px 18px rgba(0, 0, 0, 0.18));
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
}
.dsh-sa-spacer { flex: 1; }
.dsh-sa-icon-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #969ca6);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}
.dsh-sa-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)); color: var(--dsw-alias-label-primary, #f9fafb); }
.dsh-sa-icon-btn--danger:hover { background: var(--dsw-alias-interactive-bg-hover-danger, rgba(242, 90, 90, 0.14)); color: var(--dsw-alias-state-error-primary, #f26a6a); }
.dsh-sa-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}
.dsh-sa-btn--quiet { background: transparent; color: var(--dsw-alias-label-secondary, #b9bec7); }
.dsh-sa-btn--quiet:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)); color: var(--dsw-alias-label-primary, #f9fafb); }
.dsh-sa-btn--primary {
  background: var(--dsw-alias-button-primary-fill, #f9fafb);
  color: var(--dsw-alias-label-primary-foreground, #151517);
  font-weight: 600;
}
.dsh-sa-btn--primary:hover { background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-button-primary-fill, #ffffff)); }
.dsh-sa-btn:disabled, .dsh-sa-icon-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-sa-editor__input {
  flex: 1;
  min-width: 0;
  min-height: 26px;
  max-height: 96px;
  margin: 0;
  padding: 4px 0;
  border: 0;
  outline: none;
  resize: none;
  overflow-y: auto;
  background: transparent;
  color: var(--dsw-alias-label-primary, #f9fafb);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  letter-spacing: -0.005em;
  caret-color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsh-sa-editor__input::placeholder { color: var(--dsw-alias-label-tertiary, #969ca6); opacity: 0.95; }
.dsh-sa-editor__input:focus-visible { outline: none; }
.dsh-sa-editor__send-wrap { position: relative; flex: none; display: inline-flex; }
.dsh-sa-send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--dsw-alias-button-primary-fill, #f9fafb);
  color: var(--dsw-alias-label-primary-foreground, #151517);
  cursor: pointer;
  transition: background 120ms ease, transform 120ms ease;
}
.dsh-sa-send:hover { background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-button-primary-fill, #ffffff)); }
.dsh-sa-send:active { transform: scale(0.94); }
.dsh-sa-send:disabled { opacity: 0.5; cursor: default; }
.dsh-sa-send:focus-visible { outline: 2px solid var(--dsw-alias-border-selected, #7aaaff); outline-offset: 2px; }

/* Shortcut popup: rendered only while the arrow is hovered or focused, portalled above everything. */
.dsh-sa-tip {
  position: fixed;
  z-index: 2147483000;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 152px;
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--dsw-alias-tooltip-bg, #2c2c2e);
  color: var(--dsw-alias-tooltip-label, #f9fafb);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  pointer-events: none;
  box-sizing: border-box;
}
.dsh-sa-tip__row { display: flex; align-items: center; justify-content: space-between; gap: 22px; }
.dsh-sa-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border: 0;
  border-radius: 6px;
  background: var(--dsw-alias-tooltip-key-bg, #46464a);
  color: var(--dsw-alias-tooltip-label, #f9fafb);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  line-height: 1;
}

/* Saved annotation cards: absolutely anchored inside the top of the native composer card. The plugin
   reserves matching top padding on that card, so the compact cards read as part of the input box. */
.dsh-sa-tray {
  position: absolute;
  top: 8px;
  left: 12px;
  right: 12px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  color: var(--dsw-alias-label-primary, #f9fafb);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  font-size: 12.5px;
  line-height: 18px;
  pointer-events: auto;
}
.dsh-sa-tray__list {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  max-height: 112px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.dsh-sa-pill {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: min(300px, 100%);
  min-width: 0;
  min-height: 32px;
  padding: 4px 4px 4px 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22));
  border-radius: 10px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
}
.dsh-sa-pill__main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-sa-pill__meta { display: inline-flex; align-items: center; gap: 4px; flex: none; color: var(--dsw-alias-label-secondary, #b9bec7); }
.dsh-sa-pill__icon { display: inline-flex; color: var(--dsw-alias-label-tertiary, #8a909a); }
.dsh-sa-pill__num { font-size: 12px; font-weight: 550; line-height: 18px; font-variant-numeric: tabular-nums; }
.dsh-sa-pill__text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--dsw-alias-label-primary, #f9fafb); font-size: 12.5px; line-height: 18px; }
.dsh-sa-pill__remove {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8a909a);
  opacity: 0.55;
  cursor: pointer;
  transition: opacity 120ms ease, background 120ms ease, color 120ms ease;
}
.dsh-sa-pill:hover .dsh-sa-pill__remove, .dsh-sa-pill__remove:focus-visible { opacity: 1; }
.dsh-sa-pill__remove:hover { background: var(--dsw-alias-interactive-bg-hover-danger, rgba(242, 90, 90, 0.14)); color: var(--dsw-alias-state-error-primary, #f26a6a); }
.dsh-sa-tray__error {
  margin: 0;
  padding: 2px 4px;
  color: var(--dsw-alias-state-error-primary, #f26a6a);
  font-size: 11.5px;
  line-height: 1.5;
}

/* Sent annotation cards: replace the ordinary user bubble / quote look with Codex-style feedback cards. */
.dsh-sa-sent {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 360px;
  max-width: 100%;
  margin-bottom: 4px;
  white-space: normal;
  text-align: left;
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
}
.dsh-sa-sent * { white-space: normal; }
.dsh-sa-sent__card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 9px 12px 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22));
  border-radius: 14px;
  background: var(--dsw-specific-input-major, #2c2c2e);
  color: var(--dsw-alias-label-primary, #f9fafb);
  box-shadow: var(--dsw-elevation-soft, 0 3px 12px rgba(0, 0, 0, 0.14));
}
.dsh-sa-sent__head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-sa-sent__icon { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary, #8a909a); }
.dsh-sa-sent__comment {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary, #f9fafb);
  font-size: 13px;
  font-weight: 600;
  line-height: 19px;
}
.dsh-sa-sent__quote {
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary, #b9bec7);
  font-size: 12.5px;
  font-weight: 400;
  line-height: 19px;
}
/* The annotation cards are the sent message surface; the default colored user bubble is removed. */
[data-message-bubble]:has(.dsh-sa-sent) {
  max-width: 100% !important;
  padding: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
}

/* With annotations and no typed prompt the plugin marks the card: the native arrow stays active
   visually, and a click at its position is forwarded to the public submit action. */
[data-composer-card][data-dsh-sa-empty-send] button[aria-busy]:disabled:not([aria-haspopup]) {
  opacity: 1;
  pointer-events: none;
}
/* Attachment fallback: while the native input machine holds the structured draft for one submit,
   mask the editor text so the JSON block can never become visible in the input box. */
[data-composer-card][data-dsh-sa-injecting] [data-composer-input="true"],
[data-composer-card][data-dsh-sa-injecting] [data-composer-input="true"] * {
  color: transparent !important;
  -webkit-text-fill-color: transparent !important;
  caret-color: transparent !important;
}
.dsh-sa-plus:focus-visible, .dsh-sa-pill__main:focus-visible, .dsh-sa-pill__remove:focus-visible,
.dsh-sa-btn:focus-visible, .dsh-sa-icon-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-border-selected, #7aaaff);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-sa-plus { animation: none; }
  .dsh-sa-plus, .dsh-sa-send, .dsh-sa-pill__remove, .dsh-sa-btn, .dsh-sa-icon-btn { transition: none; }
}
`
