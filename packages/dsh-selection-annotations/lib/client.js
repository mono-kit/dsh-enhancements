window.__ModuleLoader__.load({
	id: "@monozx/dsh-selection-annotations",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		//#region src/client/model.ts
		/** Keyed user-text renderer registered for the structured annotation block. */
		const SENT_ANNOTATION_NODE_ID = "monozx-selection-annotations-sent";
		const SENT_HEADER = "# Response annotations:";
		const SENT_HINT = "The user annotated parts of your previous response. Treat each item as feedback on the quoted text.";
		const SENT_OPEN = "<response-annotations>";
		const SENT_CLOSE = "</response-annotations>";
		const SENT_PREFIX = `${SENT_HEADER}\n${SENT_HINT}\n\n${SENT_OPEN}\n`;
		const SENT_SUFFIX = `\n${SENT_CLOSE}`;
		/** Normalize line endings and trim surrounding whitespace from a comment. */
		function cleanComment(comment) {
			return comment.replace(/\r\n?/gu, "\n").trim();
		}
		/**
		* Codex-style structured annotation block. The model gets a readable heading, an instruction and a
		* JSON array; our user-text rule turns the same block into annotation cards inside the sent bubble.
		*/
		function serializeAnnotationBlock(annotations) {
			const items = annotations.map((item) => ({
				text: item.quote.replace(/\r\n?/gu, "\n"),
				annotation: cleanComment(item.comment)
			}));
			return `${SENT_PREFIX}${JSON.stringify(items, null, 2)}${SENT_SUFFIX}`;
		}
		/** Find and parse one structured annotation block at or after `from`; malformed blocks are ignored. */
		function parseAnnotationBlock(text, from = 0) {
			let search = from;
			while (search <= text.length) {
				const start = text.indexOf(SENT_PREFIX, search);
				if (start === -1) return null;
				const jsonStart = start + SENT_PREFIX.length;
				const close = text.indexOf(SENT_SUFFIX, jsonStart);
				if (close === -1) return null;
				try {
					const raw = JSON.parse(text.slice(jsonStart, close));
					if (Array.isArray(raw) && raw.length > 0 && raw.every((item) => item !== null && typeof item === "object" && typeof item.text === "string" && typeof item.annotation === "string")) {
						const annotations = raw.map((item) => ({
							text: item.text,
							annotation: item.annotation
						}));
						return {
							start,
							end: close + SENT_SUFFIX.length,
							annotations
						};
					}
				} catch {}
				search = start + 23;
			}
			return null;
		}
		/**
		* The outgoing composer message: saved annotations first (Codex-style structured block), then the typed draft.
		* The draft is never changed while the user types; this is only assembled for one submission.
		*/
		function composeComposerMessage(draft, annotations) {
			const block = serializeAnnotationBlock(annotations);
			const typed = draft.replace(/^\s+/u, "");
			return typed === "" ? block : `${block}\n\n${typed}`;
		}
		/** A short one-line preview of selected text for cards and editor headers. */
		function excerpt(text, max) {
			const flat = text.replace(/\s+/gu, " ").trim();
			let units = 0;
			let characters = 0;
			for (const character of flat) {
				if (characters === max) return `${flat.slice(0, units).trimEnd()}…`;
				units += character.length;
				characters += 1;
			}
			return flat;
		}
		//#endregion
		//#region src/client/send-policy.ts
		/**
		* DSH's public conversation.send always queues. When native Enter is configured to steer a
		* running turn, the composer button advertises the localized steer label, and the annotated
		* prompt must stay on the native input-machine path to preserve that delivery mode.
		*/
		/** Localized DSH labels for an ordinary Send button or its explicit Queue-message state. */
		const DIRECT_QUEUE_LABELS = /* @__PURE__ */ new Set([
			"发送消息",
			"排队发送",
			"Send message",
			"Queue message",
			"メッセージを送信",
			"メッセージをキューに追加",
			"Enviar mensaje",
			"mensaje de cola",
			"Envoyer le message",
			"Message de file d'attente",
			"Nachricht senden",
			"Warteschlangennachricht",
			"Отправить сообщение",
			"Поставить сообщение в очередь",
			"Enviar mensagem",
			"Mensagem de fila"
		]);
		/**
		* Return true when the native primary action is not an ordinary queue/send gesture.
		* Unknown labels are deliberately routed through the native machine instead of forcing a queue.
		*/
		function shouldUseNativeSubmit(draft, primaryLabel) {
			if (draft.trim() === "") return false;
			const label = primaryLabel?.trim() ?? "";
			if (label === "") return false;
			return !DIRECT_QUEUE_LABELS.has(label);
		}
		//#endregion
		//#region src/client/ComposerTray.tsx
		/** Saved annotation cards at the top of the DSH composer card, plus the native-send bridge. */
		const EMPTY_INPUT = {
			draft: "",
			phase: "plain",
			occurrences: [],
			attachmentIds: []
		};
		const fallbackUseInput = (selector) => selector(EMPTY_INPUT);
		function BubbleGlyph$2() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 16 16",
				width: "14",
				height: "14",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.35",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5 6h6M5 8.4h3.8" })]
			});
		}
		function RemoveGlyph() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				width: "12",
				height: "12",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.5",
				strokeLinecap: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8M12 4l-8 8" })
			});
		}
		function hasOpenPopupMenu() {
			for (const element of document.querySelectorAll("[role=\"option\"], [role=\"listbox\"], [role=\"menu\"]")) {
				if (!(element instanceof HTMLElement)) continue;
				const rect = element.getBoundingClientRect();
				const style = window.getComputedStyle(element);
				if (rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none") return true;
			}
			return false;
		}
		/** Only committed annotations live here. New comments are written in the floating editor by the selection. */
		function ComposerTray({ sessionId, store, actions, t, inputActions, useInput }) {
			const useInputSafe = useInput ?? fallbackUseInput;
			const draft = useInputSafe((state) => state.draft);
			const phase = useInputSafe((state) => state.phase);
			const occurrences = useInputSafe((state) => state.occurrences);
			const attachments = useInputSafe((state) => state.attachmentIds?.length ?? 0);
			(0, react.useSyncExternalStore)(store.subscribe, store.getVersion, store.getVersion);
			const editing = store.getEditing(sessionId);
			const displayed = [...store.getAnnotations(sessionId)].filter((annotation) => annotation.kind === "saved" || annotation.id === editing?.id).sort((a, b) => a.num - b.num);
			const hasAny = displayed.length > 0;
			const [error, setError] = (0, react.useState)(null);
			const rootRef = (0, react.useRef)(null);
			const pendingRef = (0, react.useRef)(null);
			const sendingRef = (0, react.useRef)(false);
			const liveRef = (0, react.useRef)({
				draft,
				phase,
				occurrences,
				attachments
			});
			liveRef.current = {
				draft,
				phase,
				occurrences,
				attachments
			};
			(0, react.useEffect)(() => {
				setError(null);
			}, [sessionId]);
			(0, react.useLayoutEffect)(() => {
				if (!hasAny) return;
				const root = rootRef.current;
				const card = root?.closest("[data-composer-card]");
				if (root === null || !(card instanceof HTMLElement)) return;
				const previousInline = card.style.paddingTop;
				const base = Number.parseFloat(window.getComputedStyle(card).paddingTop) || 0;
				const apply = () => {
					const height = root.getBoundingClientRect().height;
					card.style.paddingTop = `${base + height + 8}px`;
					card.setAttribute("data-dsh-sa-host", "");
				};
				apply();
				const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
				observer?.observe(root);
				return () => {
					observer?.disconnect();
					if (previousInline === "") card.style.removeProperty("padding-top");
					else card.style.paddingTop = previousInline;
					card.removeAttribute("data-dsh-sa-host");
				};
			}, [hasAny, sessionId]);
			(0, react.useEffect)(() => {
				const card = rootRef.current?.closest("[data-composer-card]");
				if (!(card instanceof HTMLElement)) return;
				const emptyDraft = draft.replace(/\u200b/gu, "").trim() === "";
				if (hasAny && phase === "plain" && occurrences.length === 0 && attachments === 0 && emptyDraft && !draft.trimStart().startsWith("/")) card.setAttribute("data-dsh-sa-empty-send", "");
				else card.removeAttribute("data-dsh-sa-empty-send");
				return () => {
					card.removeAttribute("data-dsh-sa-empty-send");
				};
			}, [
				hasAny,
				phase,
				draft,
				occurrences.length,
				attachments,
				sessionId
			]);
			const clearPending = () => {
				const pending = pendingRef.current;
				if (pending === null) return null;
				pendingRef.current = null;
				window.clearTimeout(pending.timer);
				return pending;
			};
			const finishPending = (success) => {
				const pending = clearPending();
				if (pending === null) return;
				rootRef.current?.closest("[data-composer-card]")?.removeAttribute("data-dsh-sa-injecting");
				if (success) store.removeAfterSend(sessionId, pending.ids);
				else if (inputActions !== void 0 && liveRef.current.draft === pending.augmentedDraft) inputActions.setDraft(pending.originalDraft);
			};
			const prepareNativeSend = () => {
				if (inputActions === void 0 || pendingRef.current !== null) return false;
				const before = liveRef.current;
				if (before.phase !== "plain" || before.occurrences.length > 0) return false;
				if (before.draft.trimStart().startsWith("/")) return false;
				const ready = store.getSaved(sessionId);
				if (ready.length === 0) return false;
				const originalDraft = before.draft;
				const augmentedDraft = composeComposerMessage(originalDraft, ready);
				const pending = {
					ids: ready.map((item) => item.id),
					originalDraft,
					augmentedDraft,
					sawBusy: false,
					timer: 0
				};
				pendingRef.current = pending;
				rootRef.current?.closest("[data-composer-card]")?.setAttribute("data-dsh-sa-injecting", "");
				inputActions.setDraft(augmentedDraft);
				pending.timer = window.setTimeout(() => {
					if (pendingRef.current !== pending) return;
					const latest = liveRef.current;
					if (latest.phase !== "plain") return;
					if (latest.draft === "") finishPending(true);
					else if (latest.draft === pending.augmentedDraft) finishPending(false);
				}, 400);
				return true;
			};
			const prepareRef = (0, react.useRef)(prepareNativeSend);
			prepareRef.current = prepareNativeSend;
			const submitWithAnnotations = () => {
				if (inputActions === void 0) return false;
				const before = liveRef.current;
				const ready = store.getSaved(sessionId);
				if (ready.length === 0) return false;
				if (before.phase !== "plain" || before.occurrences.length > 0) return false;
				if (before.draft.trimStart().startsWith("/")) return false;
				if (sendingRef.current) {
					setError(t("sendInProgress"));
					return true;
				}
				sendingRef.current = true;
				setError(null);
				const originalDraft = before.draft;
				const ids = ready.map((item) => item.id);
				const message = composeComposerMessage(originalDraft, ready);
				inputActions.setDraft("");
				actions.sendComposer(sessionId, message).then(() => {
					store.removeAfterSend(sessionId, ids);
				}, (caught) => {
					if (inputActions !== void 0 && (liveRef.current.draft === "" || liveRef.current.draft === originalDraft)) inputActions.setDraft(originalDraft);
					setError(`${t("sendFailed")} ${caught instanceof Error ? caught.message : String(caught)}`);
				}).finally(() => {
					sendingRef.current = false;
					setError((current) => current === t("sendInProgress") ? null : current);
				});
				return true;
			};
			const submitRef = (0, react.useRef)(submitWithAnnotations);
			submitRef.current = submitWithAnnotations;
			const sendAnnotationsOnly = () => {
				if (store.getSaved(sessionId).length === 0) return false;
				if (sendingRef.current) {
					setError(t("sendInProgress"));
					return true;
				}
				sendingRef.current = true;
				setError(null);
				actions.sendAll(sessionId).catch((caught) => {
					setError(`${t("sendFailed")} ${caught instanceof Error ? caught.message : String(caught)}`);
				}).finally(() => {
					sendingRef.current = false;
					setError((current) => current === t("sendInProgress") ? null : current);
				});
				return true;
			};
			const sendOnlyRef = (0, react.useRef)(sendAnnotationsOnly);
			sendOnlyRef.current = sendAnnotationsOnly;
			(0, react.useEffect)(() => {
				if (inputActions === void 0) return;
				const onKeyDown = (event) => {
					if (event.key !== "Enter" || event.shiftKey || event.altKey || event.repeat) return;
					if (event.isComposing || event.keyCode === 229 || event.ctrlKey && event.metaKey) return;
					const root = rootRef.current;
					const target = event.target;
					if (root === null || !(target instanceof Element)) return;
					const card = root.closest("[data-composer-card]");
					if (!(card instanceof HTMLElement) || !card.contains(target) || target.closest(".dsh-sa-tray") !== null) return;
					if (target.closest("[data-composer-input=\"true\"]") === null) return;
					if (card.querySelector("[data-composer-quote]") !== null || hasOpenPopupMenu()) return;
					if (event.ctrlKey || event.metaKey) {
						if (sendOnlyRef.current()) {
							event.preventDefault();
							event.stopImmediatePropagation();
						}
						return;
					}
					const state = liveRef.current;
					if (state.attachments === 0) {
						const primary = card.querySelector("button[aria-busy]:not([aria-haspopup])");
						if (state.phase === "plain" && state.occurrences.length === 0 && shouldUseNativeSubmit(state.draft, primary?.getAttribute("aria-label") ?? null)) {
							prepareRef.current();
							return;
						}
						if (submitRef.current()) {
							event.preventDefault();
							event.stopImmediatePropagation();
						}
						return;
					}
					prepareRef.current();
				};
				const onClick = (event) => {
					const root = rootRef.current;
					const target = event.target;
					if (root === null || !(target instanceof Element)) return;
					const card = root.closest("[data-composer-card]");
					if (!(card instanceof HTMLElement) || !card.contains(target) || target.closest(".dsh-sa-tray") !== null) return;
					const primary = card.querySelector("button[aria-busy]:not([aria-haspopup])");
					if (primary instanceof HTMLButtonElement && primary.disabled && card.hasAttribute("data-dsh-sa-empty-send")) {
						const rect = primary.getBoundingClientRect();
						if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom && submitRef.current()) {
							event.preventDefault();
							event.stopImmediatePropagation();
						}
						return;
					}
					const button = target.closest("button");
					if (!(button instanceof HTMLButtonElement) || !card.contains(button)) return;
					if (!button.hasAttribute("aria-busy") || button.hasAttribute("aria-haspopup") || button.disabled) return;
					const editor = card.querySelector("[data-composer-input=\"true\"]");
					if (editor !== null && editor.querySelector("[data-composer-quote]") !== null) return;
					const state = liveRef.current;
					if (state.phase !== "plain" || state.occurrences.length > 0 || hasOpenPopupMenu()) return;
					if (state.attachments === 0) {
						if (state.draft.trim() === "") return;
						if (shouldUseNativeSubmit(state.draft, button.getAttribute("aria-label"))) {
							prepareRef.current();
							return;
						}
						if (submitRef.current()) {
							event.preventDefault();
							event.stopImmediatePropagation();
						}
						return;
					}
					prepareRef.current();
				};
				window.addEventListener("keydown", onKeyDown, true);
				window.addEventListener("click", onClick, true);
				return () => {
					window.removeEventListener("keydown", onKeyDown, true);
					window.removeEventListener("click", onClick, true);
					const pending = pendingRef.current;
					if (pending !== null) {
						window.clearTimeout(pending.timer);
						pendingRef.current = null;
						const latest = liveRef.current;
						if (latest.phase === "plain" && latest.draft === pending.augmentedDraft) inputActions.setDraft(pending.originalDraft);
						rootRef.current?.closest("[data-composer-card]")?.removeAttribute("data-dsh-sa-injecting");
					}
				};
			}, [
				sessionId,
				inputActions,
				store,
				actions
			]);
			(0, react.useEffect)(() => {
				const pending = pendingRef.current;
				if (pending === null) return;
				if (phase !== "plain") {
					pending.sawBusy = true;
					return;
				}
				if (!pending.sawBusy) return;
				finishPending(draft === "");
			}, [phase, draft]);
			if (!hasAny) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rootRef,
				className: "dsh-sa-tray",
				"data-dsh-sa-tray": "",
				"aria-label": t("annotations"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-sa-tray__list",
					children: displayed.map((annotation) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-sa-pill",
						"data-dsh-sa-card": annotation.id,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dsh-sa-pill__main",
							"aria-label": `${t("annotation")} ${annotation.num}: ${annotation.comment || annotation.quote}`,
							title: annotation.comment ? `${annotation.quote}\n\n${annotation.comment}` : annotation.quote,
							onClick: () => {
								actions.edit(sessionId, annotation.id);
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "dsh-sa-pill__meta",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-sa-pill__icon",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BubbleGlyph$2, {})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-sa-pill__num",
									children: annotation.num
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-sa-pill__text",
								children: annotation.comment !== "" ? excerpt(annotation.comment, 40) : `“${excerpt(annotation.quote, 36)}”`
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-sa-pill__remove",
							"aria-label": `${t("removeAnnotation")} ${annotation.num}`,
							title: t("removeAnnotation"),
							onClick: () => {
								actions.remove(sessionId, annotation.id);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RemoveGlyph, {})
						})]
					}, annotation.id))
				}), error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "dsh-sa-tray__error",
					role: "alert",
					children: error
				})]
			});
		}
		//#endregion
		//#region src/client/BadgeHoverCard.tsx
		/** Content preview shown when hovering or focusing a numbered annotation badge. */
		function BubbleGlyph$1() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 16 16",
				width: "13",
				height: "13",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.35",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5 6h6M5 8.4h3.8" })]
			});
		}
		/** Portalled so the transcript cannot paint over the preview; follows the badge while it is open. */
		function BadgeHoverCard({ annotation, t }) {
			const cardRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				let frame = 0;
				const update = () => {
					const card = cardRef.current;
					const badge = document.querySelector(`[data-dsh-sa-number="${CSS.escape(annotation.id)}"]`);
					if (card !== null && badge !== null) {
						const rect = badge.getBoundingClientRect();
						const width = card.offsetWidth;
						const height = card.offsetHeight;
						const left = Math.min(Math.max(8, rect.right - width), Math.max(8, window.innerWidth - width - 8));
						let top = rect.top - height - 8;
						if (top < 8) top = rect.bottom + 8;
						if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
						card.style.left = `${Math.round(left)}px`;
						card.style.top = `${Math.round(top)}px`;
						card.style.visibility = "visible";
					}
					frame = window.requestAnimationFrame(update);
				};
				frame = window.requestAnimationFrame(update);
				return () => {
					window.cancelAnimationFrame(frame);
				};
			}, [annotation.id]);
			return (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: cardRef,
				className: "dsh-sa-hovercard",
				role: "tooltip",
				"data-dsh-sa-hovercard": "",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-sa-hovercard__head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-sa-hovercard__icon",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BubbleGlyph$1, {})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
							t("annotation"),
							" ",
							annotation.num
						] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-sa-hovercard__quote",
						children: [
							"“",
							excerpt(annotation.quote, 260),
							"”"
						]
					}),
					annotation.comment !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-sa-hovercard__comment",
						children: excerpt(annotation.comment, 240)
					})
				]
			}), document.body);
		}
		//#endregion
		//#region src/client/dom.ts
		const SOURCE_SELECTOR = "[data-text-interaction-source]";
		const FLOW_SELECTOR = "[data-chat-flow-kind]";
		const SESSION_SELECTOR = "[data-conversation-session]";
		const EXCLUDED_ANCESTORS = "[hidden], [inert], [data-text-interaction-exclude], [data-variant=\"think\"], button, input, textarea, [contenteditable=\"true\"]";
		/** DSH 0.4.0-rc.1 names a reply step "assistant-step"; newer builds use "assistant". */
		const ASSISTANT_FLOW_KINDS = /* @__PURE__ */ new Set(["assistant", "assistant-step"]);
		const PROJECTED_BLOCK_TAGS = /* @__PURE__ */ new Set([
			"ADDRESS",
			"ARTICLE",
			"ASIDE",
			"BLOCKQUOTE",
			"DD",
			"DIV",
			"DL",
			"DT",
			"FIGCAPTION",
			"FIGURE",
			"FOOTER",
			"H1",
			"H2",
			"H3",
			"H4",
			"H5",
			"H6",
			"HEADER",
			"LI",
			"MAIN",
			"NAV",
			"OL",
			"P",
			"PRE",
			"SECTION",
			"TABLE",
			"TBODY",
			"TFOOT",
			"THEAD",
			"TR",
			"UL"
		]);
		function parentElementOf(node) {
			return node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
		}
		function closestFrom(node, selector) {
			return parentElementOf(node)?.closest(selector) ?? null;
		}
		function sourceOf(node) {
			if (closestFrom(node, EXCLUDED_ANCESTORS) !== null) return null;
			const source = closestFrom(node, SOURCE_SELECTOR);
			if (source === null) return null;
			if (source.closest(EXCLUDED_ANCESTORS) !== null) return null;
			const kind = source.closest(FLOW_SELECTOR)?.getAttribute("data-chat-flow-kind") ?? null;
			if (kind === null || !ASSISTANT_FLOW_KINDS.has(kind)) return null;
			return source;
		}
		function isExcludedElement(element) {
			if (element.matches(EXCLUDED_ANCESTORS) || element.matches(".katex-mathml, .sr-only")) return true;
			return element.getAttribute("aria-hidden") === "true" && !element.classList.contains("katex-html");
		}
		function appendProjectedText(node, parts) {
			if (node.nodeType === Node.TEXT_NODE) {
				parts.push(node.data.replace(/\r\n?/gu, "\n"));
				return;
			}
			if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
				for (const child of node.childNodes) appendProjectedText(child, parts);
				return;
			}
			if (node.nodeType !== Node.ELEMENT_NODE) return;
			const element = node;
			if (isExcludedElement(element)) return;
			if (element.tagName === "BR") {
				parts.push("\n");
				return;
			}
			const block = PROJECTED_BLOCK_TAGS.has(element.tagName);
			if (block && parts.length > 0 && !parts[parts.length - 1].endsWith("\n")) parts.push("\n");
			for (const child of element.childNodes) appendProjectedText(child, parts);
			if (block && parts.length > 0 && !parts[parts.length - 1].endsWith("\n")) parts.push("\n");
		}
		/**
		* Project selected DOM text without renderer chrome (code labels, copy buttons, hidden nodes),
		* keeping paragraph/code-block boundaries so the annotation does not send UI decoration to the model.
		*/
		function projectedSelectionText(range) {
			const parts = [];
			appendProjectedText(range.cloneContents(), parts);
			return parts.join("").replace(/\n{3,}/gu, "\n\n").trim();
		}
		/** Return the visible composer belonging to this Session (main chat or an embedded Side chat). */
		function activeComposerForSession(sessionId, doc = document) {
			for (const root of doc.querySelectorAll("[data-conversation-session]")) {
				if (!(root instanceof HTMLElement) || root.getAttribute("data-conversation-session") !== sessionId) continue;
				for (const card of root.querySelectorAll("[data-composer-card]")) {
					if (!(card instanceof HTMLElement) || card.closest("[data-conversation-session]") !== root) continue;
					const input = card.querySelector("[data-composer-input=\"true\"]");
					if (!(input instanceof HTMLElement)) continue;
					const rect = input.getBoundingClientRect();
					if (rect.width > 0 && rect.height > 0) return {
						card,
						input
					};
				}
			}
			return null;
		}
		/**
		* Read a browser selection that lies in a settled assistant markdown source.
		* Cross-source selections, reasoning rows, user bubbles and tool output are ignored,
		* leaving DSH's own Quote text / Side conversation behavior untouched.
		*/
		function readAssistantSelection(doc = document) {
			const selection = doc.getSelection();
			if (selection === null || selection.rangeCount !== 1 || selection.isCollapsed) return null;
			const range = selection.getRangeAt(0);
			if (range.collapsed) return null;
			const source = sourceOf(range.startContainer);
			if (source === null || sourceOf(range.endContainer) !== source) return null;
			const sessionId = source.closest(SESSION_SELECTOR)?.getAttribute("data-conversation-session");
			if (!sessionId) return null;
			const quote = projectedSelectionText(range);
			if (quote === "") return null;
			if (![...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)) return null;
			return {
				sessionId,
				quote,
				range: range.cloneRange(),
				source
			};
		}
		/**
		* Read the geometry needed to place a marker in the gutter left of the source.
		* Returns null once the DOM nodes behind the Range were replaced or hidden.
		*/
		function measureSourceMarker(range, source) {
			if (!source.isConnected || !range.startContainer.isConnected || !range.endContainer.isConnected) return null;
			let textRects;
			try {
				textRects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
			} catch {
				return null;
			}
			const first = textRects[0];
			const last = textRects[textRects.length - 1];
			if (first === void 0 || last === void 0) return null;
			const sourceRect = source.getBoundingClientRect();
			if (sourceRect.width <= 0 || sourceRect.height <= 0) return null;
			return {
				textRects,
				markerLeft: first.left - 6 - 20,
				markerTop: first.top + (first.height - 20) / 2,
				badgeLeft: last.right + 3,
				badgeTop: last.top + (last.height - 20) / 2
			};
		}
		//#endregion
		//#region src/client/FloatingEditor.tsx
		/** Codex-style comment pill: floats above the selected text while a comment is being written. */
		function ArrowGlyph() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				width: "16",
				height: "16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.8",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 13V3.4M3.9 7.3 8 3.2l4.1 4.1" })
			});
		}
		function TrashGlyph() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				width: "15",
				height: "15",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.4",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.8 4.4h10.4M6.2 4.4V2.9h3.6v1.5M4.1 4.4l.6 8.3c.1.4.4.6.8.6h5c.4 0 .7-.2.8-.6l.6-8.3M6.7 6.9v3.9M9.3 6.9v3.9" })
			});
		}
		function isMacPlatform() {
			return typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/u.test(navigator.platform);
		}
		/** Editor mounted for the currently edited annotation; local comment is discarded on cancel. */
		function FloatingEditor({ annotation, sessionId, actions, t }) {
			const [comment, setComment] = (0, react.useState)(annotation.draft ?? annotation.comment);
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const [tipOpen, setTipOpen] = (0, react.useState)(false);
			const [tipPosition, setTipPosition] = (0, react.useState)(null);
			const rootRef = (0, react.useRef)(null);
			const inputRef = (0, react.useRef)(null);
			const sendRef = (0, react.useRef)(null);
			const tipRef = (0, react.useRef)(null);
			const tipOpenRef = (0, react.useRef)(tipOpen);
			tipOpenRef.current = tipOpen;
			const placeTipRef = (0, react.useRef)(() => {});
			const isNew = annotation.kind === "new";
			const isSavedEdit = !isNew;
			const liveRef = (0, react.useRef)({
				comment,
				busy
			});
			liveRef.current = {
				comment,
				busy
			};
			const position = () => {
				const root = rootRef.current;
				if (root === null) return;
				const geometry = measureSourceMarker(annotation.range, annotation.source);
				const width = root.offsetWidth;
				const height = root.offsetHeight;
				if (geometry === null) {
					const composer = activeComposerForSession(sessionId);
					if (composer === null) return;
					const rect = composer.card.getBoundingClientRect();
					const margin = 12;
					const anchoredLeft = rect.left + (rect.width - width) / 2;
					const clampedLeft = Math.min(Math.max(margin, anchoredLeft), Math.max(margin, window.innerWidth - width - margin));
					let nextTop = rect.top - height - 10;
					if (nextTop < 8) nextTop = rect.bottom + 10;
					if (nextTop + height > window.innerHeight - 8) nextTop = Math.max(8, window.innerHeight - height - 8);
					root.style.left = `${Math.round(clampedLeft)}px`;
					root.style.top = `${Math.round(nextTop)}px`;
					return;
				}
				let left = Number.POSITIVE_INFINITY;
				let right = Number.NEGATIVE_INFINITY;
				let top = Number.POSITIVE_INFINITY;
				let bottom = Number.NEGATIVE_INFINITY;
				for (const rect of geometry.textRects) {
					left = Math.min(left, rect.left);
					right = Math.max(right, rect.right);
					top = Math.min(top, rect.top);
					bottom = Math.max(bottom, rect.bottom);
				}
				const margin = 12;
				const anchoredLeft = (left + right) / 2 - width / 2;
				const clampedLeft = Math.min(Math.max(margin, anchoredLeft), Math.max(margin, window.innerWidth - width - margin));
				let nextTop = top - height - 10;
				if (nextTop < 8) nextTop = bottom + 10;
				if (nextTop + height > window.innerHeight - 8) nextTop = Math.max(8, window.innerHeight - height - 8);
				root.style.left = `${Math.round(clampedLeft)}px`;
				root.style.top = `${Math.round(nextTop)}px`;
			};
			const placeTip = () => {
				const send = sendRef.current;
				const tip = tipRef.current;
				if (send === null || tip === null) return;
				const rect = send.getBoundingClientRect();
				const width = tip.offsetWidth;
				const height = tip.offsetHeight;
				const left = Math.min(Math.max(8, rect.right - width + 4), Math.max(8, window.innerWidth - width - 8));
				let top = rect.top - height - 10;
				if (top < 8) top = rect.bottom + 10;
				const next = {
					left: Math.round(left),
					top: Math.round(top)
				};
				setTipPosition((current) => current !== null && current.left === next.left && current.top === next.top ? current : next);
			};
			placeTipRef.current = placeTip;
			(0, react.useLayoutEffect)(() => {
				const input = inputRef.current;
				if (input === null) return;
				input.style.height = "auto";
				input.style.height = `${Math.min(Math.max(input.scrollHeight, isSavedEdit ? 38 : 26), isSavedEdit ? 120 : 96)}px`;
			}, [comment, isSavedEdit]);
			(0, react.useLayoutEffect)(() => {
				position();
				if (tipOpen) placeTip();
				else setTipPosition(null);
			});
			(0, react.useEffect)(() => {
				const input = inputRef.current;
				if (input === null) return;
				input.focus({ preventScroll: true });
				const end = input.value.length;
				input.setSelectionRange(end, end);
			}, []);
			(0, react.useEffect)(() => {
				let frame = null;
				const schedule = () => {
					if (frame !== null) return;
					frame = window.requestAnimationFrame(() => {
						frame = null;
						position();
						if (tipOpenRef.current) placeTipRef.current();
					});
				};
				let settle = 0;
				let settleFrame = 0;
				const settlePosition = () => {
					position();
					settle += 1;
					if (settle < 2) settleFrame = window.requestAnimationFrame(settlePosition);
				};
				settleFrame = window.requestAnimationFrame(settlePosition);
				const root = rootRef.current;
				const observer = root !== null && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
					position();
					if (tipOpenRef.current) placeTipRef.current();
				}) : null;
				if (root !== null) observer?.observe(root);
				window.addEventListener("scroll", schedule, true);
				window.addEventListener("resize", schedule);
				return () => {
					window.removeEventListener("scroll", schedule, true);
					window.removeEventListener("resize", schedule);
					observer?.disconnect();
					window.cancelAnimationFrame(settleFrame);
					if (frame !== null) window.cancelAnimationFrame(frame);
				};
			}, []);
			(0, react.useEffect)(() => {
				const onPointerDown = (event) => {
					const target = event.target;
					if (!(target instanceof Node)) return;
					const root = rootRef.current;
					if (root === null || root.contains(target)) return;
					if (target instanceof Element && target.closest(`[data-dsh-sa-number="${CSS.escape(annotation.id)}"]`) !== null) return;
					if (liveRef.current.busy) return;
					const value = liveRef.current.comment;
					if (annotation.kind === "new") actions.add(sessionId, annotation.id, value);
					else actions.save(sessionId, annotation.id, value);
				};
				document.addEventListener("pointerdown", onPointerDown, true);
				return () => {
					document.removeEventListener("pointerdown", onPointerDown, true);
				};
			}, [
				annotation.id,
				annotation.kind,
				actions,
				sessionId
			]);
			const commit = () => {
				if (annotation.kind === "new") actions.add(sessionId, annotation.id, comment);
				else actions.save(sessionId, annotation.id, comment);
			};
			const commitAndFocusComposer = () => {
				if (busy) return;
				commit();
				activeComposerForSession(sessionId)?.input.focus({ preventScroll: true });
			};
			const sendNow = async () => {
				if (busy) return;
				setBusy(true);
				setError(null);
				if (!actions.stageForSend(sessionId, annotation.id, comment)) {
					setBusy(false);
					setError(`${t("sendFailed")} The annotation could not be staged.`);
					return;
				}
				try {
					await actions.sendAll(sessionId);
				} catch (caught) {
					setBusy(false);
					setError(`${t("sendFailed")} ${caught instanceof Error ? caught.message : String(caught)}`);
				}
			};
			const onKeyDown = (event) => {
				if (event.nativeEvent.isComposing || event.keyCode === 229) return;
				if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
					event.preventDefault();
					event.stopPropagation();
					sendNow();
				} else if (event.key === "Enter" && !event.shiftKey) {
					event.preventDefault();
					event.stopPropagation();
					commitAndFocusComposer();
				} else if (event.key === "Escape") {
					event.preventDefault();
					event.stopPropagation();
					if (!busy) if (annotation.kind === "new") actions.add(sessionId, annotation.id, annotation.comment);
					else actions.cancel(sessionId);
				}
			};
			const modifier = isMacPlatform() ? "⌘" : "Ctrl ";
			const tipId = `dsh-sa-tip-${annotation.id}`;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				ref: rootRef,
				className: `dsh-sa-editor dsh-sa-float${isSavedEdit ? " dsh-sa-float--edit" : ""}`,
				"data-dsh-sa-float": "true",
				"aria-label": `${t("annotation")} ${annotation.num}`,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						ref: inputRef,
						className: "dsh-sa-editor__input",
						rows: 1,
						value: comment,
						placeholder: t("placeholder"),
						"aria-label": `${t("commentLabel")} ${annotation.num}`,
						readOnly: busy,
						spellCheck: false,
						onChange: (event) => {
							const value = event.target.value;
							setComment(value);
							actions.setDraftComment(sessionId, annotation.id, value);
						},
						onKeyDown
					}),
					isSavedEdit ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-sa-editor__bar",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-sa-icon-btn dsh-sa-icon-btn--danger",
								"aria-label": t("deleteAnnotation"),
								title: t("deleteAnnotation"),
								disabled: busy,
								onClick: () => {
									actions.remove(sessionId, annotation.id);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TrashGlyph, {})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dsh-sa-spacer" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-sa-btn dsh-sa-btn--quiet",
								disabled: busy,
								onClick: () => {
									actions.cancel(sessionId);
								},
								children: t("cancel")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-sa-btn dsh-sa-btn--primary",
								disabled: busy,
								onClick: commitAndFocusComposer,
								children: t("save")
							})
						]
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-sa-editor__send-wrap",
						onMouseEnter: () => {
							setTipOpen(true);
						},
						onMouseLeave: () => {
							setTipOpen(false);
						},
						onFocus: () => {
							setTipOpen(true);
						},
						onBlur: () => {
							setTipOpen(false);
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							ref: sendRef,
							type: "button",
							className: "dsh-sa-send",
							"aria-label": t("addAnnotation"),
							"aria-describedby": tipOpen ? tipId : void 0,
							disabled: busy,
							onClick: commitAndFocusComposer,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowGlyph, {})
						})
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsh-sa-editor__error",
						role: "alert",
						children: error
					})
				]
			}), tipOpen && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: tipRef,
				className: "dsh-sa-tip",
				role: "tooltip",
				id: tipId,
				style: {
					left: tipPosition?.left ?? 0,
					top: tipPosition?.top ?? 0,
					visibility: tipPosition === null ? "hidden" : "visible"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-sa-tip__row",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: isNew ? t("tipAdd") : t("save") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("kbd", {
						className: "dsh-sa-kbd",
						children: "Enter"
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-sa-tip__row",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("tipSend") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("kbd", {
						className: "dsh-sa-kbd",
						children: [modifier, "Enter"]
					})]
				})]
			}), document.body)] });
		}
		//#endregion
		//#region src/client/reveal.ts
		/** Scroll the transcript to an annotation's numbered badge before opening its floating editor. */
		/** Nearest scrolling transcript ancestor (the container badges attach to for native scroll tracking). */
		function findScrollableAncestor(element, requireOverflow = true) {
			let node = element.parentElement;
			while (node !== null && node !== document.body && node !== document.documentElement) {
				const style = window.getComputedStyle(node);
				if ((style.overflowY === "auto" || style.overflowY === "scroll" || style.overflowY === "overlay") && node.clientHeight > 0 && node.clientWidth > 0 && (!requireOverflow || node.scrollHeight > node.clientHeight + 1)) return node;
				node = node.parentElement;
			}
			return null;
		}
		function clamp(value, min, max) {
			return Math.min(Math.max(value, min), Math.max(min, max));
		}
		function nextFrame() {
			return new Promise((resolve) => {
				window.requestAnimationFrame(() => {
					window.requestAnimationFrame(() => resolve());
				});
			});
		}
		/**
		* Scroll so the annotation's end badge sits near the middle of the visible transcript viewport.
		* This is deliberately instant and deterministic: smooth scrolling could be interrupted by DSH's
		* own scroll/follow handling, and awaiting `scrollend` could then open the pill at a stale position.
		* Coordinates are recalculated and corrected after layout in the next frame before opening.
		*/
		function revealAnnotation(annotation, isCurrent = () => true) {
			if (!isCurrent()) return Promise.resolve();
			const badgeTop = () => measureSourceMarker(annotation.range, annotation.source)?.badgeTop ?? null;
			const scroller = findScrollableAncestor(annotation.source);
			let initialTop = badgeTop();
			if (initialTop === null) return Promise.resolve();
			const scrollTarget = (currentBadgeTop) => {
				if (scroller !== null) {
					const rect = scroller.getBoundingClientRect();
					const top = Math.max(rect.top, 0);
					const bottom = Math.min(rect.bottom, window.innerHeight);
					const usable = Math.max(bottom - top, 120);
					const desiredY = top + Math.min(Math.max(usable * .4, 72), Math.max(72, usable - 96));
					return clamp(scroller.scrollTop + currentBadgeTop - desiredY, 0, scroller.scrollHeight - scroller.clientHeight);
				}
				const desiredY = Math.min(Math.max(window.innerHeight * .4, 72), Math.max(72, window.innerHeight - 160));
				return Math.max(0, window.scrollY + currentBadgeTop - desiredY);
			};
			const applyScroll = () => {
				if (!isCurrent()) return;
				initialTop = badgeTop();
				if (initialTop === null) return;
				const target = scrollTarget(initialTop);
				if (scroller !== null) scroller.scrollTo({
					top: target,
					behavior: "instant"
				});
				else window.scrollTo({
					top: target,
					behavior: "instant"
				});
			};
			const firstTarget = scrollTarget(initialTop);
			if (scroller !== null) {
				if (Math.abs(scroller.scrollTop - firstTarget) < 1) return Promise.resolve();
				scroller.scrollTo({
					top: firstTarget,
					behavior: "instant"
				});
			} else {
				if (Math.abs(window.scrollY - firstTarget) < 1) return Promise.resolve();
				window.scrollTo({
					top: firstTarget,
					behavior: "instant"
				});
			}
			return nextFrame().then(() => {
				if (!isCurrent()) return;
				const afterLayout = badgeTop();
				if (afterLayout !== null && Math.abs(scrollTarget(afterLayout) - (scroller !== null ? scroller.scrollTop : window.scrollY)) >= 1) {
					applyScroll();
					return nextFrame();
				}
			});
		}
		//#endregion
		//#region src/client/Overlay.tsx
		/** Frame-wide overlay for the pending + and floating editors; committed numbered badges are
		* portalled into a layer inside the transcript scroller so they scroll natively with the text. */
		function PlusIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3.2v9.6M3.2 8h9.6" })
			});
		}
		function Overlay({ store, actions, t }) {
			(0, react.useSyncExternalStore)(store.subscribe, store.getVersion, store.getVersion);
			const numberRefs = (0, react.useRef)(/* @__PURE__ */ new Map());
			const layersRef = (0, react.useRef)(/* @__PURE__ */ new Map());
			const plusRef = (0, react.useRef)(null);
			const [hoveredId, setHoveredId] = (0, react.useState)(null);
			const [, setLayerTick] = (0, react.useState)(0);
			const pending = store.getPending();
			const annotations = store.getAllAnnotations();
			const hovered = hoveredId === null ? void 0 : annotations.find((item) => item.id === hoveredId);
			const layerFor = (annotation) => {
				if (!annotation.source.isConnected) return void 0;
				const scroller = findScrollableAncestor(annotation.source, false);
				return scroller === null ? void 0 : layersRef.current.get(scroller);
			};
			const reposition = () => {
				for (const annotation of store.getAllAnnotations()) {
					const element = numberRefs.current.get(annotation.id);
					if (element === void 0) continue;
					if (!annotation.source.isConnected) {
						element.style.display = "none";
						continue;
					}
					const scroller = findScrollableAncestor(annotation.source, false);
					const entry = scroller === null ? void 0 : layersRef.current.get(scroller);
					if (scroller === null || entry === void 0) {
						element.style.display = "none";
						continue;
					}
					if (!entry.node.isConnected) scroller.appendChild(entry.node);
					const geometry = measureSourceMarker(annotation.range, annotation.source);
					if (geometry === null) {
						element.style.display = "none";
						continue;
					}
					const rect = scroller.getBoundingClientRect();
					const x = geometry.badgeLeft - rect.left - scroller.clientLeft + scroller.scrollLeft;
					const y = geometry.badgeTop - rect.top - scroller.clientTop + scroller.scrollTop;
					element.style.display = "";
					element.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
				}
				const plus = plusRef.current;
				const current = store.getPending();
				if (plus !== null && current !== null) {
					const geometry = measureSourceMarker(current.range, current.source);
					const visible = geometry !== null && geometry.markerTop > -24 && geometry.markerTop < window.innerHeight;
					if (geometry === null || !visible) plus.style.display = "none";
					else {
						plus.style.display = "";
						plus.style.left = `${Math.max(8, geometry.markerLeft)}px`;
						plus.style.top = `${geometry.markerTop}px`;
					}
				}
			};
			(0, react.useLayoutEffect)(() => {
				const active = /* @__PURE__ */ new Set();
				for (const annotation of store.getAllAnnotations()) {
					if (!annotation.source.isConnected) continue;
					const scroller = findScrollableAncestor(annotation.source, false);
					if (scroller !== null) active.add(scroller);
				}
				let changed = false;
				for (const [scroller, entry] of [...layersRef.current]) {
					if (active.has(scroller) && scroller.isConnected) continue;
					entry.node.remove();
					if (entry.changedPosition) if (entry.previousPosition === "") scroller.style.removeProperty("position");
					else scroller.style.position = entry.previousPosition;
					layersRef.current.delete(scroller);
					changed = true;
				}
				for (const scroller of active) {
					if (layersRef.current.has(scroller)) continue;
					const previousPosition = scroller.style.position;
					const changedPosition = window.getComputedStyle(scroller).position === "static";
					if (changedPosition) scroller.style.position = "relative";
					const node = document.createElement("div");
					node.className = "dsh-sa-layer";
					node.setAttribute("data-dsh-sa-layer", "");
					scroller.appendChild(node);
					layersRef.current.set(scroller, {
						node,
						previousPosition,
						changedPosition
					});
					changed = true;
				}
				reposition();
				if (changed) setLayerTick((tick) => tick + 1);
			});
			(0, react.useEffect)(() => () => {
				for (const [scroller, entry] of layersRef.current) {
					entry.node.remove();
					if (entry.changedPosition) if (entry.previousPosition === "") scroller.style.removeProperty("position");
					else scroller.style.position = entry.previousPosition;
				}
				layersRef.current.clear();
			}, []);
			const active = annotations.length > 0 || pending !== null;
			(0, react.useEffect)(() => {
				if (!active) return;
				let frame = window.requestAnimationFrame(function tick() {
					reposition();
					frame = window.requestAnimationFrame(tick);
				});
				return () => {
					window.cancelAnimationFrame(frame);
				};
			}, [active]);
			(0, react.useEffect)(() => {
				const onResize = () => {
					reposition();
				};
				window.addEventListener("resize", onResize);
				const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
				observer?.observe(document.body);
				return () => {
					window.removeEventListener("resize", onResize);
					observer?.disconnect();
				};
			}, []);
			const grouped = /* @__PURE__ */ new Map();
			for (const annotation of annotations) {
				const entry = layerFor(annotation);
				if (entry === void 0) continue;
				const list = grouped.get(entry.node);
				if (list === void 0) grouped.set(entry.node, [annotation]);
				else list.push(annotation);
			}
			const editors = [];
			for (const annotation of store.getEditingAnnotations()) {
				if (measureSourceMarker(annotation.range, annotation.source) === null && activeComposerForSession(annotation.sessionId) === null) continue;
				editors.push(/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FloatingEditor, {
					annotation,
					sessionId: annotation.sessionId,
					actions,
					t
				}, `editor-${annotation.id}`));
			}
			const pendingGeometry = pending === null ? null : measureSourceMarker(pending.range, pending.source);
			if (annotations.length === 0 && pendingGeometry === null && editors.length === 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-sa-overlay-root",
				children: [
					[...grouped.entries()].map(([layer, items]) => (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: items.map((annotation) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						ref: (element) => {
							if (element === null) numberRefs.current.delete(annotation.id);
							else numberRefs.current.set(annotation.id, element);
						},
						className: "dsh-sa-number",
						"data-dsh-sa-number": annotation.id,
						"aria-label": `${t("annotation")} ${annotation.num}`,
						onMouseDown: (event) => {
							event.preventDefault();
						},
						onMouseEnter: () => {
							setHoveredId(annotation.id);
						},
						onMouseLeave: () => {
							setHoveredId((current) => current === annotation.id ? null : current);
						},
						onFocus: () => {
							setHoveredId(annotation.id);
						},
						onBlur: () => {
							setHoveredId((current) => current === annotation.id ? null : current);
						},
						onClick: () => {
							setHoveredId(null);
							actions.openEditor(annotation.sessionId, annotation.id);
						},
						children: annotation.num
					}, `number-${annotation.id}`)) }), layer, `badges-${items.map((item) => item.id).join("-")}`)),
					hovered !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BadgeHoverCard, {
						annotation: hovered,
						t
					}),
					editors,
					pending !== null && pendingGeometry !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						ref: plusRef,
						type: "button",
						className: "dsh-sa-plus",
						"data-dsh-sa-plus": "true",
						"aria-label": t("addCommentHint"),
						title: t("addComment"),
						style: {
							left: Math.max(8, pendingGeometry.markerLeft),
							top: pendingGeometry.markerTop
						},
						onMouseDown: (event) => {
							event.preventDefault();
						},
						onClick: () => {
							actions.startFromPending();
							document.getSelection()?.removeAllRanges();
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PlusIcon, {})
					})
				]
			});
		}
		//#endregion
		//#region src/client/SentAnnotations.tsx
		function BubbleGlyph() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 16 16",
				width: "14",
				height: "14",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.35",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5 6h6M5 8.4h3.8" })]
			});
		}
		/** Renders parsed structured annotation items as compact feedback cards instead of quote blocks. */
		function SentAnnotations({ node }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "dsh-sa-sent",
				"data-dsh-sa-sent": "",
				children: node.data.annotations.map((item, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-sa-sent__card",
					"data-dsh-sa-sent-card": "",
					title: item.annotation === "" ? item.text : `${item.text}\n\n${item.annotation}`,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-sa-sent__head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-sa-sent__icon",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BubbleGlyph, {})
						}), item.annotation.trim() !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-sa-sent__comment",
							children: excerpt(item.annotation, 120)
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-sa-sent__quote",
						children: [
							"“",
							excerpt(item.text, 220),
							"”"
						]
					})]
				}, index))
			});
		}
		//#endregion
		//#region src/client/locales.ts
		/** Locale namespace and UI copy for the selection annotations plugin. */
		const NS = "selectionAnnotations";
		/** English is the key source. */
		const en = {
			addComment: "Add a comment",
			addCommentHint: "Add a comment to the selected text",
			annotation: "Annotation",
			commentLabel: "Comment",
			placeholder: "Add an optional comment…",
			save: "Save",
			cancel: "Cancel",
			deleteAnnotation: "Delete annotation",
			addAnnotation: "Add annotation",
			saveAnnotation: "Save annotation",
			annotations: "Annotations",
			tipAdd: "Add",
			tipSend: "Send",
			removeAnnotation: "Remove annotation",
			sendFailed: "Could not send.",
			sendInProgress: "A message is already being sent. Please try again when it finishes."
		};
		/** Simplified Chinese copy. */
		const zh = {
			addComment: "添加评论",
			addCommentHint: "给选中的文字添加评论",
			annotation: "注解",
			commentLabel: "评论",
			placeholder: "加一条评论（可不填）…",
			save: "保存",
			cancel: "取消",
			deleteAnnotation: "删除注解",
			addAnnotation: "添加注解",
			saveAnnotation: "保存注解",
			annotations: "注解",
			tipAdd: "添加",
			tipSend: "发送",
			removeAnnotation: "移除注解",
			sendFailed: "发送失败。",
			sendInProgress: "正在发送上一条消息，请稍候再试。"
		};
		/** Locales registered with DSH's locale service. English is the fallback copy. */
		const REGISTERED_LOCALES = [
			"en",
			"zh",
			"ja",
			"es",
			"fr",
			"de",
			"ru",
			"pt"
		];
		//#endregion
		//#region src/client/sent-rule.ts
		/** User-text rule: recognise the structured annotation block in durable user messages. */
		const sentAnnotationsRule = {
			id: SENT_ANNOTATION_NODE_ID,
			order: 1,
			match(text, from) {
				const block = parseAnnotationBlock(text, from);
				if (block === null) return void 0;
				return {
					id: SENT_ANNOTATION_NODE_ID,
					start: block.start,
					end: block.end,
					data: { annotations: block.annotations }
				};
			}
		};
		//#endregion
		//#region src/client/selection-controller.ts
		/**
		* Track browser text selections without touching DSH's own selection toolbar.
		* A settled mouse selection schedules one read; selectionchange handles keyboard
		* selection and dismissal. No DOM is mutated while a selection is pending.
		*/
		const PLUS_SELECTOR = "[data-dsh-sa-plus]";
		var SelectionController = class {
			store;
			frame = null;
			pointerSelecting = false;
			disposed = false;
			constructor(store) {
				this.store = store;
			}
			start() {
				document.addEventListener("mousedown", this.onPointerDown, true);
				document.addEventListener("mouseup", this.onPointerUp, true);
				document.addEventListener("keyup", this.onKeyUp, true);
				document.addEventListener("selectionchange", this.onSelectionChange);
				window.addEventListener("mouseup", this.onPointerUp, true);
				window.addEventListener("blur", this.onWindowBlur);
				return () => {
					this.dispose();
				};
			}
			isOwnPlus(event) {
				return event.target?.closest?.(PLUS_SELECTOR) !== null;
			}
			onPointerDown = (event) => {
				if (this.isOwnPlus(event)) return;
				this.pointerSelecting = true;
			};
			onPointerUp = (event) => {
				if (this.isOwnPlus(event)) {
					this.pointerSelecting = false;
					return;
				}
				this.pointerSelecting = false;
				this.schedule();
			};
			onWindowBlur = () => {
				this.pointerSelecting = false;
			};
			onKeyUp = (event) => {
				if (event.shiftKey || event.key === "Shift" || event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") this.schedule();
			};
			onSelectionChange = () => {
				if (!this.pointerSelecting) this.schedule();
			};
			schedule() {
				if (this.disposed || this.frame !== null) return;
				this.frame = window.requestAnimationFrame(() => {
					this.frame = null;
					if (this.disposed) return;
					this.sync();
				});
			}
			sync() {
				const next = readAssistantSelection(document);
				if (next !== null) this.store.setPending(next);
				else this.store.clearPending();
			}
			dispose() {
				if (this.disposed) return;
				this.disposed = true;
				document.removeEventListener("mousedown", this.onPointerDown, true);
				document.removeEventListener("mouseup", this.onPointerUp, true);
				document.removeEventListener("keyup", this.onKeyUp, true);
				document.removeEventListener("selectionchange", this.onSelectionChange);
				window.removeEventListener("mouseup", this.onPointerUp, true);
				window.removeEventListener("blur", this.onWindowBlur);
				if (this.frame !== null) window.cancelAnimationFrame(this.frame);
				this.frame = null;
			}
		};
		//#endregion
		//#region src/client/send-gate.ts
		/** One in-flight prompt per Session across every annotation send entry point. */
		var SessionSendGate = class {
			active = /* @__PURE__ */ new Set();
			/** Enter the send section, or return false when this Session already has a prompt in flight. */
			tryEnter(sessionId) {
				if (this.active.has(sessionId)) return false;
				this.active.add(sessionId);
				return true;
			}
			/** Release the send section once the Host accepts or rejects the prompt. */
			leave(sessionId) {
				this.active.delete(sessionId);
			}
		};
		//#endregion
		//#region src/client/styles.ts
		/** Theme-aware CSS injected once by the plugin (removed on unload). */
		const STYLES = `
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
`;
		//#endregion
		//#region src/client/store.ts
		/**
		* Per-Session annotation state. Everything lives in browser memory for the
		* lifetime of the plugin: annotations disappear when they are sent, removed,
		* or the plugin unloads. No Session events or Host data are written.
		*/
		const EMPTY_ANNOTATIONS = [];
		function sameRange(left, right) {
			return left.startContainer === right.startContainer && left.startOffset === right.startOffset && left.endContainer === right.endContainer && left.endOffset === right.endOffset;
		}
		function samePending(left, right) {
			if (left === right) return true;
			if (left === null || right === null) return false;
			return left.sessionId === right.sessionId && left.quote === right.quote && sameRange(left.range, right.range);
		}
		/** External store consumed by the overlay and the composer dock via useSyncExternalStore. */
		var AnnotationStore = class {
			sessions = /* @__PURE__ */ new Map();
			listeners = /* @__PURE__ */ new Set();
			pending = null;
			version = 0;
			seq = 0;
			order = 0;
			subscribe = (listener) => {
				this.listeners.add(listener);
				return () => {
					this.listeners.delete(listener);
				};
			};
			getVersion = () => this.version;
			notify() {
				this.version += 1;
				for (const listener of [...this.listeners]) listener();
			}
			ensure(sessionId) {
				let state = this.sessions.get(sessionId);
				if (state === void 0) {
					state = {
						annotations: [],
						editingId: null
					};
					this.sessions.set(sessionId, state);
				}
				return state;
			}
			/** The live selection waiting for +, if any. */
			getPending() {
				return this.pending;
			}
			/** Replace the pending selection; repeated selectionchange deliveries are ignored. */
			setPending(next) {
				if (samePending(this.pending, next)) return;
				this.pending = next;
				this.notify();
			}
			/** Drop the pending selection once the browser no longer owns it. */
			clearPending() {
				if (this.pending === null) return;
				this.pending = null;
				this.notify();
			}
			getAnnotations(sessionId) {
				return this.sessions.get(sessionId)?.annotations ?? EMPTY_ANNOTATIONS;
			}
			getAnnotation(sessionId, id) {
				return this.sessions.get(sessionId)?.annotations.find((item) => item.id === id);
			}
			getEditing(sessionId) {
				const state = this.sessions.get(sessionId);
				if (state === void 0 || state.editingId === null) return null;
				return state.annotations.find((item) => item.id === state.editingId) ?? null;
			}
			/** The annotation currently being edited in each Session (at most one editor across all Sessions). */
			getEditingAnnotations() {
				return this.getAllAnnotations().filter((item) => this.sessions.get(item.sessionId)?.editingId === item.id);
			}
			getSaved(sessionId) {
				return this.getAnnotations(sessionId).filter((item) => item.kind === "saved").sort((a, b) => a.num - b.num);
			}
			/** Every annotation in every Session, for the frame-wide overlay. */
			getAllAnnotations() {
				return [...this.sessions.values()].flatMap((state) => state.annotations);
			}
			/** Turn the pending browser selection into a new annotation editor. */
			startFromPending() {
				const pending = this.pending;
				if (pending === null) return null;
				for (const state of this.sessions.values()) this.commitEditing(state);
				const state = this.ensure(pending.sessionId);
				const annotation = {
					id: `sa-${++this.seq}`,
					sessionId: pending.sessionId,
					num: state.annotations.length + 1,
					quote: pending.quote,
					comment: "",
					kind: "new",
					range: pending.range,
					source: pending.source,
					createdAt: ++this.order
				};
				state.annotations.push(annotation);
				state.editingId = annotation.id;
				this.pending = null;
				this.notify();
				return annotation;
			}
			/** Open an existing saved annotation in the dock editor. */
			editAnnotation(sessionId, id) {
				const state = this.sessions.get(sessionId);
				if (state === void 0 || !state.annotations.some((item) => item.id === id)) return false;
				if (state.editingId === id) return true;
				for (const candidate of this.sessions.values()) {
					if (candidate === state && candidate.editingId === id) continue;
					this.commitEditing(candidate);
				}
				state.editingId = id;
				this.notify();
				return true;
			}
			/** Commit a new annotation into a saved composer card. */
			addAnnotation(sessionId, id, comment) {
				const state = this.sessions.get(sessionId);
				const annotation = state?.annotations.find((item) => item.id === id);
				if (state === void 0 || annotation === void 0 || annotation.kind !== "new") return false;
				annotation.comment = cleanComment(comment);
				delete annotation.draft;
				annotation.kind = "saved";
				state.editingId = null;
				this.notify();
				return true;
			}
			/** Commit edits to an already-saved annotation without sending anything. */
			saveAnnotation(sessionId, id, comment) {
				const state = this.sessions.get(sessionId);
				const annotation = state?.annotations.find((item) => item.id === id && item.kind === "saved");
				if (state === void 0 || annotation === void 0) return false;
				annotation.comment = cleanComment(comment);
				delete annotation.draft;
				state.editingId = null;
				this.notify();
				return true;
			}
			/** Remember uncommitted editor text so switching/unmounting cannot silently lose it. */
			setDraftComment(sessionId, id, comment) {
				const state = this.sessions.get(sessionId);
				if (state === void 0 || state.editingId !== id) return;
				const annotation = state.annotations.find((item) => item.id === id);
				if (annotation !== void 0) annotation.draft = comment;
			}
			/**
			* Commit the editor text for sending but keep the editor mounted until Host acceptance.
			* On failure the text remains saved and visible beside the error; on success removeAfterSend closes it.
			*/
			stageForSend(sessionId, id, comment) {
				const state = this.sessions.get(sessionId);
				const annotation = state?.annotations.find((item) => item.id === id);
				if (state === void 0 || annotation === void 0) return false;
				annotation.comment = cleanComment(comment);
				delete annotation.draft;
				annotation.kind = "saved";
				state.editingId = id;
				this.notify();
				return true;
			}
			/** Discard the editor; a never-added annotation is deleted with it. */
			cancelEditing(sessionId) {
				const state = this.sessions.get(sessionId);
				if (state === void 0 || state.editingId === null) return;
				const annotation = state.annotations.find((item) => item.id === state.editingId);
				const index = annotation === void 0 ? -1 : state.annotations.indexOf(annotation);
				if (index !== -1 && annotation.kind === "new") {
					state.annotations.splice(index, 1);
					this.renumber(state);
				}
				if (annotation !== void 0) delete annotation.draft;
				state.editingId = null;
				this.notify();
			}
			/** Delete one annotation and its marker; remaining numbers stay contiguous. */
			removeAnnotation(sessionId, id) {
				const state = this.sessions.get(sessionId);
				if (state === void 0) return false;
				const index = state.annotations.findIndex((item) => item.id === id);
				if (index === -1) return false;
				state.annotations.splice(index, 1);
				if (state.editingId === id) state.editingId = null;
				this.renumber(state);
				this.notify();
				return true;
			}
			/** Remove annotations after the Host accepted their outgoing message. */
			removeAfterSend(sessionId, ids) {
				const state = this.sessions.get(sessionId);
				if (state === void 0) return;
				const sent = new Set(ids);
				const before = state.annotations.length;
				for (let index = state.annotations.length - 1; index >= 0; index -= 1) if (sent.has(state.annotations[index].id)) state.annotations.splice(index, 1);
				if (state.editingId !== null && sent.has(state.editingId)) state.editingId = null;
				if (state.annotations.length === before) return;
				this.renumber(state);
				this.notify();
			}
			/** Test-only reset. */
			clearAll() {
				this.sessions.clear();
				this.pending = null;
				this.notify();
			}
			renumber(state) {
				state.annotations.sort((a, b) => a.createdAt - b.createdAt);
				state.annotations.forEach((item, index) => {
					item.num = index + 1;
				});
			}
			/** Close the current editor as an outside click would: commit its draft and promote a new card. */
			commitEditing(state) {
				if (state.editingId === null) return;
				const current = state.annotations.find((item) => item.id === state.editingId);
				if (current !== void 0) {
					if (current.draft !== void 0) current.comment = cleanComment(current.draft);
					delete current.draft;
					current.kind = "saved";
				}
				state.editingId = null;
			}
		};
		//#endregion
		//#region src/client/index.tsx
		/** Client services that must exist for the plugin to mount. */
		const inject = [
			"slots",
			"locale",
			"sessions",
			"uiConversation"
		];
		const STYLE_ATTR = "data-dsh-sa-styles";
		function errorMessage(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/** Mount the selection annotations plugin. */
		function apply(ctx) {
			const store = new AnnotationStore();
			const controller = new SelectionController(store);
			const sendGate = new SessionSendGate();
			let revealSeq = 0;
			const sendText = async (sessionId, text) => {
				const conversation = (ctx.get("sessions")?.scope?.(sessionId))?.get("conversation");
				if (conversation === void 0 || typeof conversation.send !== "function") throw new Error("The Session conversation service is unavailable.");
				if (!sendGate.tryEnter(sessionId)) throw new Error("A message from this Session is already being sent.");
				try {
					await conversation.send(text);
				} finally {
					sendGate.leave(sessionId);
				}
			};
			const actions = {
				startFromPending: () => {
					revealSeq += 1;
					return store.startFromPending()?.id ?? null;
				},
				add: (sessionId, id, comment) => {
					store.addAnnotation(sessionId, id, comment);
				},
				save: (sessionId, id, comment) => {
					store.saveAnnotation(sessionId, id, comment);
				},
				setDraftComment: (sessionId, id, comment) => {
					store.setDraftComment(sessionId, id, comment);
				},
				stageForSend: (sessionId, id, comment) => store.stageForSend(sessionId, id, comment),
				cancel: (sessionId) => {
					store.cancelEditing(sessionId);
				},
				remove: (sessionId, id) => {
					store.removeAnnotation(sessionId, id);
				},
				edit: (sessionId, id) => {
					const annotation = store.getAnnotation(sessionId, id);
					if (annotation === void 0) return;
					const token = ++revealSeq;
					const open = () => {
						if (token !== revealSeq) return;
						if (store.getAnnotation(sessionId, id) === void 0) return;
						store.editAnnotation(sessionId, id);
					};
					revealAnnotation(annotation, () => token === revealSeq).then(open, open);
				},
				openEditor: (sessionId, id) => {
					revealSeq += 1;
					store.editAnnotation(sessionId, id);
				},
				sendAll: async (sessionId) => {
					const saved = store.getSaved(sessionId);
					if (saved.length === 0) return;
					try {
						await sendText(sessionId, serializeAnnotationBlock(saved));
					} catch (error) {
						throw new Error(errorMessage(error));
					}
					store.removeAfterSend(sessionId, saved.map((item) => item.id));
				},
				sendComposer: async (sessionId, text) => {
					try {
						await sendText(sessionId, text);
					} catch (error) {
						throw new Error(errorMessage(error));
					}
				}
			};
			ctx.effect(() => {
				const disposers = [];
				for (const locale of REGISTERED_LOCALES) disposers.push(ctx.locale.register(NS, locale, locale === "zh" ? zh : en));
				return () => {
					for (const dispose of disposers) dispose();
				};
			}, "selection-annotations: locale copy");
			ctx.effect(() => {
				const style = document.createElement("style");
				style.setAttribute(STYLE_ATTR, "");
				style.textContent = STYLES;
				document.head.appendChild(style);
				return () => {
					style.remove();
				};
			}, "selection-annotations: styles");
			ctx.effect(() => controller.start(), "selection-annotations: selection tracking");
			ctx.effect(() => {
				const uiConversation = ctx.get("uiConversation");
				if (uiConversation?.userText?.register === void 0) return;
				return uiConversation.userText.register(sentAnnotationsRule);
			}, "selection-annotations: sent annotation text rule");
			ctx.effect(() => ctx.slots.inject("conversation.user.text.node", () => ctx.slots.register({
				name: "conversation.user.text.node",
				key: SENT_ANNOTATION_NODE_ID,
				priority: 100
			}, SentAnnotations)), "selection-annotations: sent annotation cards");
			ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "monozx.selection-annotations.overlay",
				order: 60,
				locale: NS,
				inject: () => ({
					store,
					actions
				})
			}, Overlay)), "selection-annotations: gutter overlay");
			ctx.effect(() => ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
				name: "conversation.input.overlay",
				id: "monozx.selection-annotations.tray",
				order: 60,
				locale: NS,
				inject: () => ({
					store,
					actions
				})
			}, ComposerTray)), "selection-annotations: composer tray");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
