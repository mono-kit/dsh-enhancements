/** Component-local stylesheet using only DSH theme tokens and inherited type. */

export const panelCss = `
.wtm-panel {
  box-sizing: border-box;
  height: 100%;
  overflow-x: hidden; overflow-y: auto; scrollbar-gutter: stable;
  padding: 24px 28px 40px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}
.wtm-panel *, .wtm-panel *::before, .wtm-panel *::after { box-sizing: border-box; }
.wtm-shell { max-width: 1040px; margin: 0 auto; }
.wtm-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.wtm-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; }
.wtm-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wtm-stats { margin: 6px 0 14px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.wtm-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 30px; padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 20px; cursor: pointer;
}
.wtm-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.wtm-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.wtm-btn-danger { color: var(--dsw-alias-state-error-primary); }
.wtm-btn-ghost { border-color: transparent; background: transparent; }
.wtm-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.wtm-link {
  border: none; background: transparent; padding: 0; color: var(--dsw-alias-brand-primary);
  font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px;
}
.wtm-select {
  min-height: 30px; padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px;
  appearance: none; -webkit-appearance: none;
  padding-right: 30px; cursor: pointer;
}
.wtm-select-shell { position: relative; display: inline-flex; align-items: center; min-width: 0; }
.wtm-select-caret {
  position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center; color: var(--dsw-alias-label-secondary);
  pointer-events: none;
}
.wtm-select-caret svg { display: block; }
.wtm-input {
  width: 100%; min-height: 30px; padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px;
}
.wtm-btn:focus-visible, .wtm-link:focus-visible, .wtm-select:focus-visible, .wtm-input:focus-visible,
.wtm-row-head:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wtm-filters { display: flex; align-items: center; gap: 4px; margin: 0 0 14px; flex-wrap: wrap; }
.wtm-filter {
  border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary);
  border-radius: 999px; padding: 4px 10px; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer;
  font-weight: 500; font-variant-numeric: tabular-nums;
}
.wtm-filter:hover { background: var(--dsw-alias-bg-layer-2); }
.wtm-filter.is-active {
  background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-primary);
}
.wtm-groups { display: flex; flex-direction: column; gap: 18px; }
.wtm-group-title { height: 18px; line-height: 18px; margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); letter-spacing: 0.02em; }
/* Reserve the 18px title line plus its 6px bottom gap when a filter has no matches and the title is hidden. */
.wtm-empty-slot { padding-top: 24px; }
.wtm-list {
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden;
  background: var(--dsw-alias-bg-layer-1);
}
.wtm-row { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.wtm-row:last-child { border-bottom: none; }
.wtm-row.is-in-use {
  background: linear-gradient(90deg,
    color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent) 0%,
    color-mix(in srgb, var(--dsw-alias-state-success-primary) 3%, transparent) 34%,
    transparent 62%);
  box-shadow: inset 3px 0 0 var(--dsw-alias-state-success-primary);
}
.wtm-row-head {
  display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 9px 12px;
  cursor: pointer; outline: none;
}
.wtm-row-head:hover { background: var(--dsw-alias-bg-layer-2); }
.wtm-row.is-in-use .wtm-row-head:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent);
}
.wtm-chevron {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 22px; height: 24px; padding: 0; border: none; border-radius: 5px;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.wtm-chevron:hover { background: var(--dsw-alias-bg-layer-1); }
.wtm-row-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.wtm-row-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.wtm-branch {
  font-size: 14px; line-height: 20px; font-weight: 600; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%;
}
.wtm-chip {
  display: inline-flex; align-items: center; padding: 0 7px; min-height: 20px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  font-size: 11px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.wtm-chip-status {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 9%, transparent);
  color: var(--dsw-alias-label-secondary);
}
.wtm-usage {
  display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; min-height: 20px;
  border-radius: 999px; font-size: 11px; line-height: 18px; font-weight: 500;
  color: var(--dsw-alias-label-secondary); white-space: nowrap;
  border: 1px solid transparent;
}
.wtm-usage-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: currentColor; }
.wtm-usage.is-active {
  color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, transparent);
  font-weight: 600;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.wtm-usage.is-active .wtm-usage-dot {
  width: 7px; height: 7px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 20%, transparent);
}
.wtm-usage.is-reserved {
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
}
.wtm-usage.is-idle { padding-left: 0; padding-right: 0; font-weight: 400; }
.wtm-usage.is-idle .wtm-usage-dot { background: transparent; box-shadow: inset 0 0 0 1.5px currentColor; }
.wtm-holder-chip {
  display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: min(340px, 100%);
  min-height: 22px; padding: 1px 8px; border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 11px; line-height: 18px;
  cursor: pointer; white-space: nowrap;
}
.wtm-holder-chip:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 15%, var(--dsw-alias-bg-layer-2));
}
.wtm-holder-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-success-primary); outline-offset: 1px; }
.wtm-holder-chip-label { flex: none; font-weight: 600; color: var(--dsw-alias-state-success-primary); }
.wtm-holder-chip-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.wtm-holder-chip-more { flex: none; color: var(--dsw-alias-label-secondary); }
.wtm-dirty { font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.wtm-dirty.is-warn { color: var(--dsw-alias-state-warn-primary); }
.wtm-dirty.is-error { color: var(--dsw-alias-state-error-primary); }
.wtm-time { margin-left: auto; font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.wtm-row-sub { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.wtm-row-sub .wtm-link { color: var(--dsw-alias-brand-primary); text-decoration: none; }
.wtm-row-sub .wtm-link:hover { text-decoration: underline; }
.wtm-detail {
  display: flex; flex-direction: column; gap: 10px;
  padding: 10px 16px 14px 40px; border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
.wtm-detail-grid { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 8px 12px; align-items: start; font-size: 13px; }
.wtm-detail-divider {
  grid-column: 1 / -1; display: flex; align-items: center; gap: 8px;
  margin-top: 2px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; letter-spacing: 0.02em;
}
.wtm-detail-divider::after { content: ''; flex: 1; height: 1px; background: var(--dsw-alias-border-l1); opacity: 0.6; }
.wtm-label { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 22px; }
.wtm-value { min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; overflow-wrap: anywhere; }
.wtm-holder-sessions { gap: 6px 14px; }
.wtm-holder-session { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
.wtm-holder-session:hover { text-decoration: underline; }
.wtm-holder-live-dot {
  width: 7px; height: 7px; flex: none; border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 20%, transparent);
}
.wtm-path { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 20px; word-break: break-all; }
.wtm-note-row { display: flex; align-items: center; gap: 8px; width: 100%; }
.wtm-note-row .wtm-input { flex: 1; }
.wtm-inline-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.wtm-warning { margin: 0; color: var(--dsw-alias-state-warn-primary); font-size: 12px; line-height: 18px; }
.wtm-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.wtm-detail-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.wtm-empty {
  padding: 44px 24px; text-align: center; border: 1px dashed var(--dsw-alias-border-l2);
  border-radius: 10px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
}
.wtm-empty h2 { margin: 0 0 8px; color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 600; }
.wtm-empty p { margin: 0 auto 14px; max-width: 520px; font-size: 13px; line-height: 1.6; }
.wtm-partial { margin: 0 0 12px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); font-size: 12px; color: var(--dsw-alias-label-secondary); }
.wtm-partial strong { color: var(--dsw-alias-state-warn-primary); font-weight: 600; }
.wtm-partial ul { margin: 6px 0 0; padding-left: 18px; }
.wtm-skeleton { height: 56px; display: flex; align-items: center; gap: 12px; padding: 0 16px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.wtm-skeleton:last-child { border-bottom: none; }
.wtm-skeleton-line { height: 12px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); animation: wtm-pulse 1.4s ease-in-out infinite; }
.wtm-skeleton-line.is-short { width: 22%; }
.wtm-skeleton-line.is-long { width: 48%; }
@keyframes wtm-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .wtm-skeleton-line { animation: none; } }
.wtm-modal-backdrop {
  position: fixed; inset: 0; z-index: 1300; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.48));
  backdrop-filter: var(--dsw-mask-blur, blur(8px));
  -webkit-backdrop-filter: var(--dsw-mask-blur, blur(8px));
}
.wtm-modal {
  width: min(470px, 100%); max-height: calc(100vh - 48px); overflow: auto;
  padding: 20px 20px 18px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-panel, 12px);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, 0 12px 36px rgba(0, 0, 0, 0.24));
}
.wtm-modal h2 { margin: 0 0 8px; font-size: 16px; line-height: 24px; font-weight: 600; overflow-wrap: anywhere; }
.wtm-modal p { margin: 0 0 10px; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.wtm-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
.wtm-holder-list { list-style: none; margin: 6px 0 10px; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.wtm-holder { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--dsw-alias-label-primary); }
.wtm-check { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-primary); margin: 10px 0 0; }
.wtm-check input { margin: 3px 0 0; }
.wtm-spin { animation: wtm-rotate 0.9s linear infinite; }
@keyframes wtm-rotate { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .wtm-spin { animation: none; } }
.wtm-toast {
  position: fixed; top: 40px; left: 50%; transform: translateX(-50%); z-index: 1400;
  display: flex; align-items: flex-start; gap: 10px; pointer-events: none;
  min-width: 280px; max-width: min(520px, calc(100vw - 32px)); padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(0, 0, 0, 0.24));
}
.wtm-toast-icon { flex: none; color: var(--dsw-alias-state-success-primary); margin-top: 2px; }
.wtm-toast-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.wtm-toast-title { font-size: 13px; line-height: 20px; font-weight: 600; }
.wtm-toast-detail { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.wtm-toast-close {
  pointer-events: auto; flex: none; border: none; background: transparent; color: var(--dsw-alias-label-secondary);
  padding: 0 2px; font-size: 18px; line-height: 20px; cursor: pointer;
}
.wtm-env-row {
  display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; padding: 5px 8px;
  border: none; border-radius: 6px; background: transparent; color: inherit;
  font: inherit; text-align: left; cursor: pointer;
}
.wtm-env-row:hover { background: var(--dsw-alias-bg-layer-2); }
.wtm-env-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wtm-env-icon { flex: none; display: inline-flex; color: var(--dsw-alias-label-secondary); }
.wtm-env-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; overflow: hidden; }
.wtm-env-title { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wtm-env-summary { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-primary); }
.wtm-env-link { flex: none; font-size: 12px; color: var(--dsw-alias-brand-primary); }
`
