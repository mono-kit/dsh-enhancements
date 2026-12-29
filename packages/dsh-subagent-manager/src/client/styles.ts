/**
 * Component-local stylesheet using only DSH theme tokens and inherited type.
 * The dialog follows DSH's modal convention: mask token + raised layer + panel
 * radius + prominent elevation. `--dsw-alias-bg-overlay` is a tooltip/overlay
 * tint and is intentionally not used as the dialog surface.
 */
export const subagentCss = `
.dsm-badge {
  display: inline-flex; align-items: center; gap: 3px; flex: none;
  color: var(--dsw-alias-label-tertiary, #adb2b8);
  font-size: 12px; line-height: 1; font-variant-numeric: tabular-nums;
}
.dsm-badge svg { display: block; }

.dsm-details {
  display: flex; flex-direction: column; gap: 2px; margin-top: 6px;
  color: var(--dsw-alias-label-tertiary, #adb2b8);
  font-size: 12px; line-height: 18px; overflow-wrap: anywhere;
}
.dsm-details-line { min-width: 0; }
.dsm-details-status { color: var(--dsw-alias-label-secondary, #cfd3d6); }
.dsm-details-result { white-space: pre-wrap; overflow-wrap: anywhere; }
.dsm-details-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 5px; }
.dsm-details-action {
  padding: 0; border: 0; border-radius: 4px; background: transparent;
  color: var(--dsw-alias-link, var(--dsw-alias-label-secondary, #cfd3d6));
  font: inherit; font-size: 12px; line-height: 18px; cursor: pointer;
}
.dsm-details-action:hover:not(:disabled) { text-decoration: underline; text-underline-offset: 2px; }
.dsm-details-action:disabled { opacity: .5; cursor: not-allowed; }
.dsm-details-action:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #7aaaff); outline-offset: 2px; }
.dsm-details-error { color: var(--dsw-alias-state-error-primary, #f25a5a); overflow-wrap: anywhere; }

.dsm-row-action {
  width: 24px; height: 24px; display: inline-grid; place-items: center; flex: none;
  padding: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary, #cfd3d6); cursor: pointer;
}
.dsm-row-action:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, .08));
  color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsm-composer-btn {
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 7px;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary, #cfd3d6);
  font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; cursor: pointer;
}
.dsm-composer-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, .08));
  color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsm-row-action:focus-visible,
.dsm-composer-btn:focus-visible,
.dsm-btn:focus-visible,
.dsm-icon-btn:focus-visible,
.dsm-advanced:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #7aaaff);
  outline-offset: 2px;
}

.dsm-overlay {
  position: fixed; inset: 0; z-index: 1300; display: flex; align-items: center; justify-content: center;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .48));
  backdrop-filter: var(--dsw-mask-blur, blur(8px));
  -webkit-backdrop-filter: var(--dsw-mask-blur, blur(8px));
}
.dsm-dialog {
  box-sizing: border-box;
  width: min(560px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, .12));
  border-radius: var(--dsw-radius-panel, 12px);
  background: var(--dsw-alias-bg-layer-2, #2c2c2e);
  color: var(--dsw-alias-label-primary, #f9fafb);
  box-shadow: var(--dsw-elevation-prominent, 0 12px 36px rgba(0, 0, 0, .24));
  font-family: inherit;
}
.dsm-dialog *, .dsm-dialog *::before, .dsm-dialog *::after { box-sizing: border-box; }
.dsm-dialog-head { display: flex; align-items: flex-start; gap: 16px; padding: 20px 22px 0; }
.dsm-dialog h2 {
  margin: 0; color: var(--dsw-alias-label-primary, #f9fafb);
  font-size: 16px; line-height: 24px; font-weight: 600;
}
.dsm-dialog-sub {
  margin: 4px 0 0; color: var(--dsw-alias-label-secondary, #cfd3d6);
  font-size: 13px; line-height: 20px;
}
.dsm-icon-btn {
  margin-left: auto; flex: none; width: 28px; height: 28px;
  display: grid; place-items: center; padding: 0; border: 0; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-tertiary, #adb2b8); cursor: pointer;
}
.dsm-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-1, #232324);
  color: var(--dsw-alias-label-primary, #f9fafb);
}
.dsm-icon-btn:disabled { opacity: .45; cursor: not-allowed; }

.dsm-form { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 14px 22px 0; }
.dsm-context-row { display: flex; flex-wrap: wrap; gap: 6px; }
.dsm-context-chip {
  display: inline-flex; align-items: center; gap: 6px; height: 26px; max-width: 100%;
  padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1, rgba(255, 255, 255, .06));
  border-radius: 6px; background: var(--dsw-alias-bg-layer-1, #232324);
  color: var(--dsw-alias-label-secondary, #cfd3d6); font-size: 12px; line-height: 18px;
}
.dsm-context-chip svg { flex: none; color: var(--dsw-alias-label-tertiary, #adb2b8); }
.dsm-context-chip strong {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-weight: 500; color: var(--dsw-alias-label-primary, #f9fafb);
}

.dsm-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dsm-field-label {
  display: flex; align-items: baseline; justify-content: space-between; gap: 10px;
  color: var(--dsw-alias-label-primary, #f9fafb); font-size: 13px; font-weight: 500; line-height: 20px;
}
.dsm-required { color: var(--dsw-alias-label-tertiary, #adb2b8); font-size: 12px; font-weight: 400; }
.dsm-textarea, .dsm-select, .dsm-input {
  width: 100%; color: var(--dsw-alias-label-primary, #f9fafb);
  background: var(--dsw-alias-bg-base, #151517);
  border: 1px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, .12));
  border-radius: 8px; outline: none; font: inherit;
  transition: border-color .12s ease, box-shadow .12s ease;
}
.dsm-textarea {
  display: block; min-height: 88px; resize: vertical; padding: 9px 11px;
  font-size: 13px; line-height: 1.6;
}
.dsm-input { height: 34px; padding: 0 10px; font-size: 13px; }
.dsm-textarea::placeholder, .dsm-input::placeholder {
  color: var(--dsw-alias-label-tertiary, #adb2b8); opacity: 1;
}
.dsm-textarea:hover:not(:disabled), .dsm-select:hover:not(:disabled), .dsm-input:hover:not(:disabled) {
  border-color: var(--dsw-alias-border-l2, rgba(255, 255, 255, .12));
}
.dsm-textarea:focus, .dsm-select:focus, .dsm-input:focus {
  border-color: var(--dsw-alias-state-business-primary, #7aaaff);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-business-primary, #7aaaff) 16%, transparent);
}
.dsm-textarea:disabled, .dsm-input:disabled { opacity: .6; cursor: not-allowed; }

.dsm-select-wrap { position: relative; min-width: 0; }
.dsm-select {
  display: block; height: 36px; padding: 0 32px 0 10px;
  appearance: none; -webkit-appearance: none; font-size: 13px; cursor: pointer;
}
.dsm-select:disabled { opacity: .6; cursor: not-allowed; }
.dsm-select option { background: var(--dsw-alias-bg-layer-2, #2c2c2e); color: var(--dsw-alias-label-primary, #f9fafb); }
.dsm-select-caret {
  position: absolute; right: 9px; top: 50%; transform: translateY(-50%);
  display: grid; place-items: center; color: var(--dsw-alias-label-tertiary, #adb2b8);
  pointer-events: none;
}
.dsm-selected-path {
  margin: 0; color: var(--dsw-alias-label-secondary, #cfd3d6);
  font-size: 12px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dsm-hint { margin: 0; color: var(--dsw-alias-label-tertiary, #adb2b8); font-size: 12px; line-height: 18px; }
.dsm-error {
  margin: 0; color: var(--dsw-alias-state-error-primary, #f25a5a);
  font-size: 12px; line-height: 18px; overflow-wrap: anywhere;
}

.dsm-check-row { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; }
.dsm-check-row input {
  width: 15px; height: 15px; margin: 2px 0 0; flex: none;
  accent-color: var(--dsw-alias-brand-primary, #f9fafb); cursor: pointer;
}
.dsm-check-row input:disabled { cursor: not-allowed; }
.dsm-check-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dsm-check-title { color: var(--dsw-alias-label-primary, #f9fafb); font-size: 13px; line-height: 20px; }
.dsm-check-note { color: var(--dsw-alias-label-tertiary, #adb2b8); font-size: 12px; line-height: 18px; }

.dsm-advanced {
  display: inline-flex; align-items: center; gap: 5px; align-self: flex-start;
  padding: 0; border: 0; border-radius: 4px; background: transparent;
  color: var(--dsw-alias-label-secondary, #cfd3d6); font: inherit; font-size: 13px; line-height: 20px;
  cursor: pointer;
}
.dsm-advanced:hover { color: var(--dsw-alias-label-primary, #f9fafb); }
.dsm-advanced svg { transition: transform .12s ease; }
.dsm-advanced[aria-expanded="true"] svg { transform: rotate(90deg); }

.dsm-actions {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 12px 0 18px; margin-top: 2px;
}
.dsm-spacer { flex: 1; }
.dsm-btn {
  display: inline-flex; align-items: center; justify-content: center;
  height: 32px; padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, .12));
  border-radius: 8px; background: var(--dsw-alias-bg-layer-1, #232324);
  color: var(--dsw-alias-label-primary, #f9fafb);
  font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap;
  cursor: pointer;
}
.dsm-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-base, #151517); }
.dsm-btn:disabled { opacity: .45; cursor: not-allowed; }
.dsm-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-brand-primary, #f9fafb);
  color: var(--dsw-alias-bg-base, #151517);
}
.dsm-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-brand-primary, #f9fafb);
  color: var(--dsw-alias-bg-base, #151517);
  filter: brightness(1.05);
}
.dsm-btn-quiet {
  border-color: transparent; background: transparent;
  color: var(--dsw-alias-label-secondary, #cfd3d6);
}
.dsm-btn-quiet:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-1, #232324);
  color: var(--dsw-alias-label-primary, #f9fafb);
}

@media (prefers-reduced-motion: reduce) {
  .dsm-advanced svg, .dsm-textarea, .dsm-select, .dsm-input { transition: none; }
}
`
