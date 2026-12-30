window.__ModuleLoader__.load({
	id: "@monozx/dsh-worktree-manager",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region ../../libs/dsh-compat/lib/runtime-checks.js
		/**
		* Convert an unknown thrown value to a concise message.
		* @param error - the thrown value.
		* @returns its message, or a stringified fallback.
		*/
		function errorMessage(error) {
			if (error instanceof Error) return error.message || error.name;
			const text = String(error);
			return text.length > 0 ? text : "unknown error";
		}
		/**
		* Return the method names missing from an API object.
		* @param target - value expected to carry functions.
		* @param methods - required method names.
		* @returns the names that are absent or are not functions.
		*/
		function missingMethods(target, methods) {
			if (target === null || typeof target !== "object" && typeof target !== "function") return [...methods];
			return methods.filter((name) => typeof target[name] !== "function");
		}
		/**
		* Build a check that verifies a set of required methods on one object.
		* @param label - object name used in the failure reason.
		* @param target - value expected to carry the methods.
		* @param methods - required method names.
		* @returns a check returning true or a reason naming the missing methods.
		*/
		function methodsCheck(label, target, methods) {
			return () => {
				const missing = missingMethods(target, methods);
				return missing.length === 0 ? true : `${label} is missing methods: ${missing.join(", ")}`;
			};
		}
		//#endregion
		//#region ../../libs/dsh-compat/lib/index.js
		/**
		* Transparent DSH API compatibility wrappers.
		*
		* A wrapped Context keeps the DSH API shape: feature code still reads
		* `ctx.sessionTitle`, calls `ctx.shortcuts.edit(...)`, and uses `ctx.get()`
		* exactly as it would with the real Context. The wrapper only validates the
		* runtime surfaces it knows about before a `ctx.inject(...)` callback runs and
		* filters optional Remote namespaces that no longer satisfy their contract.
		*/
		/**
		* Runtime surfaces this wrapper knows how to validate. The check mirrors the
		* methods the current plugins actually call; it never compares DSH versions.
		*/
		function sessionTitleCheck(value) {
			const methods = methodsCheck("sessionTitle", value, [
				"get",
				"refresh",
				"rename"
			])();
			if (methods !== true) return methods;
			if (value === null || typeof value !== "object") return "service is missing";
			if (!("registration" in value)) return "SessionTitleService provider registration is not recognized: the registration field is absent";
			const registration = value.registration;
			if (registration === void 0) return true;
			if (registration === null || typeof registration !== "object") return "SessionTitleService provider registration is not recognized: registration is neither undefined nor an object";
			const record = registration;
			if (record.closing === true) return true;
			if (record.closing !== void 0 && record.closing !== false) return "SessionTitleService provider registration is not recognized: registration.closing has an unexpected type";
			const provider = record.provider;
			if (provider === null || typeof provider !== "object") return "SessionTitleService provider registration is not recognized: registration.provider has an unexpected shape";
			const candidate = provider;
			if (typeof candidate.id !== "string" || candidate.id.length === 0 || candidate.automatic !== "first-prompt" && candidate.automatic !== "all-prompts" || typeof candidate.generate !== "function") return "SessionTitleService provider registration is not recognized: registration.provider has an unexpected shape";
			return true;
		}
		function snapshotListCheck(label, value) {
			if (value === null || typeof value !== "object" && typeof value !== "function") return "service is missing";
			return methodsCheck(`${label}.list`, value.list, ["getSnapshot", "subscribe"])();
		}
		function sidebarRightCheck(value) {
			if (value === null || typeof value !== "object" && typeof value !== "function") return "service is missing";
			return methodsCheck("sidebarRight.openTabs", value.openTabs, ["getSnapshot", "subscribe"])();
		}
		function uiConversationCheck(value) {
			if (value === null || typeof value !== "object" && typeof value !== "function") return "service is missing";
			return methodsCheck("uiConversation.userText", value.userText, ["register"])();
		}
		function resolveCapability(ctx, path) {
			const parts = path.split(".");
			if (parts.some((part) => part.length === 0)) return {
				found: false,
				value: void 0
			};
			for (let count = parts.length; count >= 1; count -= 1) {
				let current = readServiceSafely(ctx, parts.slice(0, count).join("."));
				if (current === null || current === void 0) continue;
				let complete = true;
				for (const part of parts.slice(count)) {
					if (typeof current !== "object" && typeof current !== "function") {
						complete = false;
						break;
					}
					try {
						current = current[part];
					} catch {
						complete = false;
						break;
					}
					if (current === null || current === void 0) {
						complete = false;
						break;
					}
				}
				if (complete) return {
					found: true,
					value: current
				};
			}
			return {
				found: false,
				value: void 0
			};
		}
		function checkCapabilityGroup(ctx, shapes, optional) {
			if (shapes === void 0) return true;
			for (const [path, methods] of Object.entries(shapes)) {
				const resolved = resolveCapability(ctx, path);
				if (!resolved.found) {
					if (optional) continue;
					return `${path}: required capability is missing`;
				}
				const value = resolved.value;
				if (value === null || typeof value !== "object" && typeof value !== "function") return `${path}: ${optional ? "optional" : "required"} capability has an unexpected shape`;
				for (const method of methods) {
					const member = value[method];
					if (member === void 0) {
						if (optional) continue;
						return `${path}.${method}: required method is missing`;
					}
					if (typeof member !== "function") return `${path}.${method}: ${optional ? "optional" : "required"} method is not a function`;
				}
			}
			return true;
		}
		function checkCapabilities(ctx, capabilities) {
			if (capabilities === void 0) return true;
			const required = checkCapabilityGroup(ctx, capabilities.required, false);
			if (required !== true) return required;
			return checkCapabilityGroup(ctx, capabilities.optional, true);
		}
		function modulesCheck(value) {
			if (value === null || typeof value !== "object") return "service is missing";
			const manifest = value.manifest;
			return manifest !== null && typeof manifest === "object" ? true : "manifest is missing";
		}
		const checks = /* @__PURE__ */ new Map([
			["sessionTitle", sessionTitleCheck],
			["slots", (value) => methodsCheck("slots", value, ["inject", "register"])()],
			["locale", (value) => methodsCheck("locale", value, ["register", "bind"])()],
			["layout", (value) => methodsCheck("layout", value, ["selectPanel", "beginNavigation"])()],
			["uiWorkspace", (value) => methodsCheck("uiWorkspace", value, ["openSession"])()],
			["uiConversation", uiConversationCheck],
			["shortcuts", (value) => methodsCheck("shortcuts", value, ["edit", "describeBinding"])()],
			["sidebarRightTabs", (value) => methodsCheck("sidebarRightTabs", value, ["register"])()],
			["remote", (value) => methodsCheck("remote", value, ["$on"])()],
			["remote:session", (value) => methodsCheck("session", value, ["rename"])()],
			["sessions", (value) => snapshotListCheck("sessions", value)],
			["workspaces", (value) => snapshotListCheck("workspaces", value)],
			["sidebarRight", sidebarRightCheck],
			["contextMenus", (value) => methodsCheck("contextMenus", value, ["resolve"])()],
			["remote:pluginManager", (value) => methodsCheck("pluginManager", value, [
				"listBundles",
				"installBundle",
				"updateBundle",
				"setBundleEnabled",
				"removeBundle"
			])()],
			["remote:sidechat", (value) => methodsCheck("sidechat", value, ["archiveUnused", "fork"])()],
			["pluginNavigation", (value) => methodsCheck("pluginNavigation", value, ["openBundle"])()],
			["modules", modulesCheck]
		]);
		for (const [name, check] of [...checks]) if (name.startsWith("remote:")) checks.set(name.replace(":", "."), check);
		const wrappers = /* @__PURE__ */ new WeakMap();
		const wrapped = /* @__PURE__ */ new WeakSet();
		const raws = /* @__PURE__ */ new WeakMap();
		/** Validate one adapted service value. */
		function checkSurface(name, value) {
			const check = checks.get(name);
			if (check === void 0) return true;
			try {
				const result = check(value);
				if (result === true) return true;
				return typeof result === "string" && result.trim().length > 0 ? result : "required API is unavailable";
			} catch (error) {
				return errorMessage(error);
			}
		}
		/** Log a skip once per Cordis injection attempt without letting logging break the plugin. */
		function logSkipped(ctx, name, reason) {
			try {
				(ctx?.logger)?.warn?.(`dsh-compat: feature skipped because ${name} is unavailable: ${reason}`);
			} catch {}
		}
		/**
		* Wrap a DSH Context without changing its API shape.
		*
		* The wrapper intercepts only the pieces needed for compatibility:
		* - `ctx.inject(deps, callback)` validates adapted services before invoking the
		*   callback, so a feature does not mount when its required shape changed. The
		*   callback receives a wrapped Context, including contexts created below it.
		* - `ctx.get(name)` returns `undefined` for an adapted Remote namespace that is
		*   missing required methods, letting optional features degrade as if absent.
		* - Every other property/method is delegated to the original Context, with
		*   functions bound to the original so Cordis internals keep working.
		*
		* @param ctx - original DSH Context (or a test stand-in with the same shape).
		* @returns a wrapped Context with the same type.
		*/
		function wrapDshContext(ctx) {
			if (ctx === null || typeof ctx !== "object" && typeof ctx !== "function") return ctx;
			if (wrapped.has(ctx)) return ctx;
			const existing = wrappers.get(ctx);
			if (existing !== void 0) return existing;
			const raw = ctx;
			const rawGet = typeof raw.get === "function" ? raw.get.bind(ctx) : void 0;
			const rawInject = typeof raw.inject === "function" ? raw.inject.bind(ctx) : void 0;
			const get = (name) => {
				if (rawGet === void 0) return void 0;
				const value = rawGet(name);
				if (typeof name === "string" && checks.has(name) && checkSurface(name, value) !== true) return void 0;
				return value;
			};
			const inject = (deps, callback) => {
				if (rawInject === void 0) throw new TypeError("dsh-compat: the wrapped context has no inject()");
				return rawInject(deps, (child, ...args) => {
					const names = Array.isArray(deps) ? deps : Object.keys(deps ?? {});
					for (const name of names) {
						if (typeof name !== "string" || !checks.has(name)) continue;
						const result = checkSurface(name, (child !== null && typeof child === "object" && typeof child.get === "function" ? child.get.bind(child) : (service) => Reflect.get(child, service, child))(name));
						if (result !== true) {
							logSkipped(child, name, result);
							return;
						}
					}
					return callback(wrapDshContext(child), ...args);
				});
			};
			const proxy = new Proxy(ctx, {
				get(target, property) {
					if (property === "get" && rawGet !== void 0) return get;
					if (property === "inject" && rawInject !== void 0) return inject;
					const value = Reflect.get(target, property, target);
					return typeof value === "function" ? value.bind(target) : value;
				},
				set(target, property, value) {
					return Reflect.set(target, property, value, target);
				}
			});
			wrapped.add(proxy);
			wrappers.set(ctx, proxy);
			raws.set(proxy, ctx);
			return proxy;
		}
		/**
		* Declare one feature per independently degradable behavior.
		*
		* The object is read by {@link runCompat}; business modules stay unaware of it.
		*/
		function defineCompat(definition) {
			return definition;
		}
		function rawOf(value) {
			if (value !== null && (typeof value === "object" || typeof value === "function")) return raws.get(value) ?? value;
			return value;
		}
		function readService(ctx, name) {
			const get = ctx.get;
			if (typeof get === "function") return get.call(ctx, name);
			return ctx[name];
		}
		/** Read a service or a service-key prefix without letting a virtual-property access throw. */
		function readServiceSafely(ctx, name) {
			try {
				return readService(ctx, name);
			} catch {
				return;
			}
		}
		function featureRequirements(feature) {
			return feature.requires ?? [];
		}
		function checkRequirements(ctx, requires, capabilities) {
			for (const name of requires) {
				const value = readService(ctx, name);
				if (value === void 0 || value === null) return `${name}: service is missing`;
				const result = checkSurface(name, value);
				if (result !== true) return `${name}: ${result}`;
			}
			const capability = checkCapabilities(ctx, capabilities);
			if (capability !== true) return capability;
		}
		function logCompat(ctx, message) {
			try {
				ctx.logger?.warn?.(message);
			} catch {}
		}
		function invokeHook(hook, event) {
			if (hook === void 0) return;
			try {
				hook(event);
			} catch (error) {}
		}
		/**
		* Mount each declared feature in its own Cordis child Fiber, preflight its
		* required DSH API shape, and run per-feature fallback/hooks on failure.
		*
		* The gate keeps a reference to each feature Fiber; this is what allows a
		* later compatibility failure (or plugin disposal) to remove that feature's
		* slots, listeners and timers without any feature-specific cleanup code.
		*
		* @param ctx - DSH plugin Context (wrapped or raw).
		* @param compat - declaration returned by {@link defineCompat}.
		* @returns a disposer for all feature scopes; Cordis also owns them as children.
		*/
		function runCompat(ctx, compat, options = {}) {
			const rawCtx = rawOf(ctx);
			const injectRaw = rawCtx.inject;
			if (typeof injectRaw !== "function") throw new TypeError("dsh-compat: the context does not expose inject()");
			const inject = injectRaw.bind(rawCtx);
			const fibers = [];
			const entries = Object.entries(compat.features);
			const status = options.status;
			const missingOf = (requires) => requires.filter((name) => {
				try {
					const value = readService(rawCtx, name);
					return value === void 0 || value === null;
				} catch {
					return true;
				}
			});
			if (status !== void 0) for (const [id, feature] of entries) {
				const requires = featureRequirements(feature);
				status.update(id, {
					phase: "pending",
					policy: feature.policy ?? "optional",
					requires: [...requires],
					missing: [...missingOf(requires)],
					reason: void 0
				});
			}
			const sameNames = (left, right) => left.length === right.length && left.every((name, index) => name === right[index]);
			const refreshMissing = () => {
				if (status === void 0) return;
				for (const entry of [...status.getSnapshot()]) {
					if (entry.phase !== "pending" && entry.phase !== "active") continue;
					const missing = missingOf(entry.requires);
					const phase = entry.phase === "active" && missing.length > 0 ? "pending" : entry.phase;
					if (phase === entry.phase && sameNames(entry.missing, missing)) continue;
					status.update(entry.feature, {
						phase,
						missing: [...missing]
					});
				}
			};
			let offService;
			if (status !== void 0 && typeof rawCtx.on === "function") try {
				const off = rawCtx.on("internal/service", () => {
					refreshMissing();
				});
				if (typeof off === "function") offService = off;
			} catch {}
			const reportDisabled = (id, feature, reason, rawChild) => {
				status?.update(id, {
					phase: "disabled",
					missing: [],
					reason
				});
				const event = {
					feature: id,
					reason
				};
				if (feature.onDisabled !== void 0) invokeHook(feature.onDisabled, event);
				else logCompat(rawChild, `dsh-compat: ${id} disabled: ${reason}`);
			};
			const tryFallback = (id, feature, reason, child, rawChild) => {
				if (feature.fallback === void 0) return false;
				try {
					feature.fallback(child);
				} catch (error) {
					reportDisabled(id, feature, `${reason}; fallback failed: ${errorMessage(error)}`, rawChild);
					return false;
				}
				const event = {
					feature: id,
					reason: `primary unavailable: ${reason}; fallback active`
				};
				status?.update(id, {
					phase: "fallback",
					missing: [],
					reason: event.reason
				});
				if (feature.onWarning !== void 0) invokeHook(feature.onWarning, event);
				else logCompat(rawChild, `dsh-compat: ${id} using fallback: ${reason}`);
				return true;
			};
			const mountFeatures = () => {
				for (const [id, feature] of entries) {
					const requires = featureRequirements(feature);
					let fiber;
					const disposeFiber = () => {
						queueMicrotask(() => {
							try {
								fiber?.dispose?.();
							} catch {}
						});
					};
					fiber = inject(requires, (rawChild) => {
						const childRaw = rawOf(rawChild);
						const reason = checkRequirements(childRaw, requires, feature.capabilities);
						const child = wrapDshContext(rawChild);
						if (reason !== void 0) {
							if (tryFallback(id, feature, reason, child, childRaw)) return void 0;
							reportDisabled(id, feature, reason, childRaw);
							return;
						}
						try {
							const result = feature.mount(child);
							if (result !== null && (typeof result === "object" || typeof result === "function") && "then" in result) Promise.resolve(result).then(() => {
								status?.update(id, {
									phase: "active",
									missing: [],
									reason: void 0
								});
							}, (error) => {
								reportDisabled(id, feature, `mount failed: ${errorMessage(error)}`, childRaw);
								disposeFiber();
							});
							else status?.update(id, {
								phase: "active",
								missing: [],
								reason: void 0
							});
							return result;
						} catch (error) {
							reportDisabled(id, feature, `mount failed: ${errorMessage(error)}`, childRaw);
							disposeFiber();
							return;
						}
					});
					if (fiber !== void 0) fibers.push(fiber);
				}
			};
			const cores = entries.filter(([, feature]) => feature.policy === "core");
			if (cores.length === 0) mountFeatures();
			else {
				const coreFiber = inject([...new Set(cores.flatMap(([, feature]) => featureRequirements(feature)))], (rawCoreCtx) => {
					const coreRaw = rawOf(rawCoreCtx);
					for (const [id, feature] of cores) {
						const reason = checkRequirements(coreRaw, featureRequirements(feature), feature.capabilities);
						if (reason !== void 0) {
							status?.update(id, {
								phase: "disabled",
								missing: [],
								reason
							});
							const event = {
								feature: id,
								reason
							};
							if (compat.onBlocked !== void 0) invokeHook(compat.onBlocked, event);
							else logCompat(coreRaw, `dsh-compat: plugin blocked by core feature ${id}: ${reason}`);
							return;
						}
					}
					mountFeatures();
				});
				if (coreFiber !== void 0) fibers.push(coreFiber);
			}
			return () => {
				try {
					offService?.();
				} catch {}
				for (const fiber of fibers.splice(0)) try {
					fiber.dispose?.();
				} catch {}
			};
		}
		//#endregion
		//#region src/client/icons.tsx
		function WorktreeIcon({ size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 16 16",
				width: size,
				height: size,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.3",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "3.7",
						cy: "3.3",
						r: "1.25"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.7 4.55v7.5" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.7 8.1c1.6 0 2.6-1.1 3.1-2.3" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "7.6",
						y: "2.45",
						width: "6.2",
						height: "5.2",
						rx: "1.2"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "3.7",
						cy: "12.5",
						r: "1.25"
					})
				]
			});
		}
		function Chevron({ open }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				width: 14,
				height: 14,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.5",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				style: {
					transform: open ? "rotate(90deg)" : "none",
					transition: "transform 120ms ease"
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m6 3.5 4.5 4.5L6 12.5" })
			});
		}
		function CheckIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 16 16",
				width: 16,
				height: 16,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.6",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "8",
					cy: "8",
					r: "6.2"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m5.2 8.1 1.9 1.9 3.7-3.9" })]
			});
		}
		function ChevronDown() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				viewBox: "0 0 16 16",
				width: 14,
				height: 14,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.5",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4 6 4 4 4-4" })
			});
		}
		//#endregion
		//#region src/client/model.ts
		/** Count rows by the panel's three risk dimensions. */
		function countWorktrees(rows) {
			return {
				total: rows.length,
				active: rows.filter((row) => row.holders.length > 0).length,
				dirty: rows.filter((row) => row.dirty !== null && row.dirty.files > 0).length,
				missing: rows.filter((row) => row.missing).length
			};
		}
		/** Filter then order: in use first, then changed, then the rest; recent commits first within a group. */
		function orderedWorktrees(rows, filter) {
			const visible = rows.filter((row) => {
				switch (filter) {
					case "active": return row.holders.length > 0;
					case "dirty": return row.dirty !== null && row.dirty.files > 0;
					case "missing": return row.missing;
					default: return true;
				}
			});
			const rank = (row) => row.holders.length > 0 || row.reservation != null ? 0 : row.dirty !== null && row.dirty.files > 0 ? 1 : 2;
			return [...visible].sort((left, right) => rank(left) - rank(right) || (right.lastCommitAt ?? -1) - (left.lastCommitAt ?? -1) || left.path.localeCompare(right.path));
		}
		/** Human-readable relative commit time with a compact absolute fallback. */
		function formatRelativeTime(at, t) {
			if (at === null) return t("common.unknown");
			const delta = Date.now() - at;
			if (delta < 0) return new Date(at).toLocaleString();
			const minutes = Math.floor(delta / 6e4);
			if (minutes < 1) return t("time.justNow");
			if (minutes < 60) return t("time.minutes", { n: minutes });
			const hours = Math.floor(minutes / 60);
			if (hours < 24) return t("time.hours", { n: hours });
			const days = Math.floor(hours / 24);
			if (days < 30) return t("time.days", { n: days });
			return new Date(at).toLocaleDateString();
		}
		/** Label for a fixed lifecycle status. */
		function statusLabel(status, t) {
			return status === void 0 ? t("status.placeholder") : t(`status.${status}`);
		}
		/** Compact stats line for the header. */
		function statsLabel(counts, t) {
			return t("panel.stats", {
				total: counts.total,
				active: counts.active,
				dirty: counts.dirty
			});
		}
		/** Short changed-files summary shown in a row. */
		function dirtyLabel(row, t) {
			if (row.missing) return t("row.missing");
			if (row.error !== null && row.dirty === null) return t("row.unknown");
			const dirty = row.dirty;
			if (dirty === null) return t("row.unknown");
			if (dirty.files === 0) return t("row.clean");
			return t("row.changedFiles", { n: dirty.files });
		}
		/** Branch label used in headings and selectors. */
		function branchName(row, t) {
			return row.branch ?? t("row.detached");
		}
		/** Summary of a snapshot's workspace and repo state for empty and error UI. */
		function snapshotIsNotGit(snapshot) {
			return snapshot.repos.length === 0 && snapshot.failedRepos.length === 0;
		}
		//#endregion
		//#region src/client/styles.ts
		/** Component-local stylesheet using only DSH theme tokens and inherited type. */
		const panelCss = `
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
`;
		//#endregion
		//#region src/client/EnvironmentRow.tsx
		/** Read-only worktree summary row for the Session environment panel. */
		/**
		* Shows metadata for the worktree containing the Session's effective working
		* directory. It disappears outside a managed worktree and never edits metadata
		* itself; the panel is the only editor.
		*/
		function WorktreeEnvironmentRow({ t, api, sessionId, navigation, openPanel, dismissOverlay }) {
			const [match, setMatch] = (0, react.useState)(null);
			const [requestVersion, setRequestVersion] = (0, react.useState)(0);
			(0, react.useEffect)(() => {
				const controller = new AbortController();
				api.sessionWorktree({ sessionId }, controller.signal).then((result) => {
					if (controller.signal.aborted) return;
					setMatch(result.ok ? result.value : null);
				}).catch(() => {
					if (!controller.signal.aborted) setMatch(null);
				});
				return () => controller.abort();
			}, [
				api,
				sessionId,
				requestVersion
			]);
			(0, react.useEffect)(() => {
				const bump = () => setRequestVersion((value) => value + 1);
				const onVisibility = () => {
					if (document.visibilityState === "visible") bump();
				};
				window.addEventListener("focus", bump);
				document.addEventListener("visibilitychange", onVisibility);
				return () => {
					window.removeEventListener("focus", bump);
					document.removeEventListener("visibilitychange", onVisibility);
				};
			}, []);
			(0, react.useEffect)(() => {
				if (typeof api.subscribeInventory !== "function") return;
				return api.subscribeInventory(() => setRequestVersion((value) => value + 1));
			}, [api]);
			if (match === null) return null;
			const row = match.worktree;
			const status = row.meta.status === void 0 ? "" : `${statusLabel(row.meta.status, t)}`;
			const summary = row.meta.note.length > 0 ? row.meta.note : t("env.empty");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: panelCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "wtm-env-row",
				title: row.path,
				onClick: () => {
					navigation.focusPath = row.path;
					dismissOverlay?.();
					openPanel();
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "wtm-env-icon",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorktreeIcon, { size: 14 })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "wtm-env-main",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "wtm-env-title",
								children: t("env.title")
							}),
							status.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "wtm-chip wtm-chip-status",
								children: status
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "wtm-env-summary",
								children: summary
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "wtm-env-link",
						children: t("env.open")
					})
				]
			})] });
		}
		//#endregion
		//#region src/client/locales.ts
		/** Client-side English and Chinese copy for the worktree manager namespace. */
		const NS = "worktreeManager";
		const zh = {
			"panel.title": "工作树",
			"panel.workspace": "工作区",
			"panel.allWorkspaces": "所有工作区",
			"panel.refresh": "刷新",
			"panel.error": "读取工作树失败：{message}",
			"panel.retry": "重试",
			"panel.empty.title": "这个工作区还没有工作树",
			"panel.empty.body": "新建会话时勾选“新建工作树”，或让 Agent 在会话里进入一个工作树，它就会出现在这里。",
			"panel.empty.newSession": "新建会话",
			"panel.notGit": "这个工作区不是 Git 仓库，没有可管理的工作树。",
			"panel.filter.all": "全部",
			"panel.filter.active": "使用中",
			"panel.filter.dirty": "有改动",
			"panel.filter.missing": "缺失",
			"panel.noMatches": "没有符合筛选条件的工作树。",
			"panel.partial": "部分仓库读取失败",
			"panel.stats": "{total} 个工作树 · {active} 个使用中 · {dirty} 个有改动",
			"panel.generated": "更新于 {time}",
			"row.active": "使用中",
			"row.reserved": "已预留",
			"row.idle": "空闲",
			"row.using": "占用",
			"row.usingHint": "当前占用会话：{sessions}。点击打开 {session}",
			"row.missing": "缺失",
			"row.changed": "有改动",
			"row.clean": "无改动",
			"row.unknown": "无法检查改动",
			"row.detached": "分离 HEAD",
			"row.basedOn": "基于 {branch}",
			"row.ahead": "领先 {n} 个提交",
			"row.behind": "落后 {n} 个提交",
			"row.merged": "已合入 {branch}",
			"row.noSessions": "没有关联会话",
			"row.expand": "展开或收起详情",
			"row.openSession": "打开会话",
			"row.locked": "已锁定",
			"row.changedFiles": "{n} 个文件有改动",
			"row.untracked": "{n} 个未跟踪",
			"status.placeholder": "无状态",
			"status.todo": "待办",
			"status.in_progress": "进行中",
			"status.review": "待评审",
			"status.done": "已完成",
			"status.manual": "手动标记",
			"detail.branch": "分支",
			"detail.path": "路径",
			"detail.copy": "复制",
			"detail.copied": "已复制",
			"detail.sessions": "关联会话",
			"detail.holders": "占用会话",
			"detail.otherSessions": "其他关联会话",
			"detail.parent": "父工作树",
			"detail.status": "状态",
			"detail.userSection": "我的标记",
			"detail.reservation": "预留",
			"detail.reservedUntil": "到期 {time}",
			"detail.reservedHint": "这个工作树已预留给一个尚未进入的会话。预留释放或到期前，其他会话不能进入，也不能删除。",
			"detail.note": "备注",
			"detail.notePlaceholder": "添加一句备注…",
			"detail.save": "保存",
			"detail.saving": "保存中…",
			"detail.metaFailed": "保存失败：{message}",
			"detail.delete": "删除工作树…",
			"detail.cleanup": "清理记录",
			"detail.dirtyWarning": "有 {files} 个文件未提交（+{insertions} −{deletions}），删除会丢失这些改动。",
			"detail.missingWarning": "这个工作树的目录已经不存在了。清理只移除登记记录，不影响分支。",
			"detail.occupiedHint": "有会话正持有这个工作树的占用租约。请先在那个会话里离开工作树或关闭会话。",
			"detail.lockedHint": "这个工作树已在 Git 中锁定，无法在此删除。请先用 git worktree unlock 解锁。",
			"detail.noHolders": "当前没有会话持有这个工作树。",
			"dialog.deleteTitle": "删除工作树“{branch}”？",
			"dialog.cleanupTitle": "清理工作树记录“{branch}”？",
			"dialog.keepBranch": "将删除这个工作树目录；分支 {branch} 和它的提交会保留。",
			"dialog.cleanupBody": "将只移除缺失的工作树登记记录；分支 {branch} 和它的提交会保留。",
			"dialog.occupiedTitle": "不能删除",
			"dialog.reservedBody": "工作树“{branch}”已预留给 {who}。请先释放预留或等待到期，才能删除这个工作树。",
			"dialog.occupiedBody": "会话“{title}”正在使用此工作树。",
			"dialog.occupiedBodyMultiple": "还有 {n} 个会话正在使用。",
			"dialog.dirtyWarning": "删除后将丢失 {files} 个文件的未提交改动（+{insertions} −{deletions}）。",
			"dialog.confirmDirty": "我知道这些改动将丢失",
			"dialog.cancel": "取消",
			"dialog.delete": "删除工作树",
			"dialog.cleanup": "清理记录",
			"dialog.deleting": "删除中…",
			"dialog.cleaning": "清理中…",
			"dialog.checking": "检查中…",
			"dialog.failed": "删除失败：{message}",
			"dialog.cleanupFailed": "清理失败：{message}",
			"dialog.retry": "重试",
			"dialog.open": "打开会话",
			"toast.deleted": "已删除工作树",
			"toast.cleanup": "已清理缺失的工作树记录",
			"toast.detail": "{branch} · 分支仍保留",
			"toast.close": "关闭",
			"env.title": "工作树",
			"env.empty": "设置状态或备注",
			"env.open": "在面板中查看",
			"env.loading": "读取中…",
			"time.justNow": "刚刚",
			"time.minutes": "{n} 分钟前",
			"time.hours": "{n} 小时前",
			"time.days": "{n} 天前",
			"common.unknown": "未知"
		};
		const en = {
			"panel.title": "Worktrees",
			"panel.workspace": "Workspace",
			"panel.allWorkspaces": "All workspaces",
			"panel.refresh": "Refresh",
			"panel.error": "Could not read worktrees: {message}",
			"panel.retry": "Retry",
			"panel.empty.title": "No worktrees in this workspace yet",
			"panel.empty.body": "Create a worktree from a new session, or have an agent enter one. It will appear here.",
			"panel.empty.newSession": "New session",
			"panel.notGit": "This workspace is not a Git repository, so there are no worktrees to manage.",
			"panel.filter.all": "All",
			"panel.filter.active": "In use",
			"panel.filter.dirty": "Changed",
			"panel.filter.missing": "Missing",
			"panel.noMatches": "No worktrees match this filter.",
			"panel.partial": "Some repositories could not be read",
			"panel.stats": "{total} worktrees · {active} in use · {dirty} changed",
			"panel.generated": "Updated {time}",
			"row.active": "In use",
			"row.reserved": "Reserved",
			"row.idle": "Idle",
			"row.using": "Using",
			"row.usingHint": "In use by {sessions}. Open {session}",
			"row.missing": "Missing",
			"row.changed": "Changed",
			"row.clean": "No changes",
			"row.unknown": "Cannot inspect changes",
			"row.detached": "Detached HEAD",
			"row.basedOn": "Based on {branch}",
			"row.ahead": "{n} ahead",
			"row.behind": "{n} behind",
			"row.merged": "Merged into {branch}",
			"row.noSessions": "No associated sessions",
			"row.expand": "Toggle details",
			"row.openSession": "Open session",
			"row.locked": "Locked",
			"row.changedFiles": "{n} changed file(s)",
			"row.untracked": "{n} untracked",
			"status.placeholder": "No status",
			"status.todo": "To do",
			"status.in_progress": "In progress",
			"status.review": "In review",
			"status.done": "Done",
			"status.manual": "Manual label",
			"detail.branch": "Branch",
			"detail.path": "Path",
			"detail.copy": "Copy",
			"detail.copied": "Copied",
			"detail.sessions": "Sessions",
			"detail.holders": "In use by",
			"detail.otherSessions": "Other sessions",
			"detail.parent": "Parent worktree",
			"detail.status": "Status",
			"detail.userSection": "My labels",
			"detail.reservation": "Reservation",
			"detail.reservedUntil": "expires {time}",
			"detail.reservedHint": "This worktree is reserved for a session that has not entered it yet. Other sessions cannot enter, and the worktree cannot be removed, until the reservation is released or expires.",
			"detail.note": "Note",
			"detail.notePlaceholder": "Add a short note…",
			"detail.save": "Save",
			"detail.saving": "Saving…",
			"detail.metaFailed": "Could not save: {message}",
			"detail.delete": "Delete worktree…",
			"detail.cleanup": "Clean up record",
			"detail.dirtyWarning": "{files} uncommitted changed file(s) (+{insertions} −{deletions}). Deleting loses those changes.",
			"detail.missingWarning": "The checkout directory no longer exists. Cleanup removes only the registration; branches are not affected.",
			"detail.occupiedHint": "A session holds an occupancy lease for this worktree. Leave the worktree in that session or close it first.",
			"detail.lockedHint": "This worktree is locked in Git and cannot be removed here. Unlock it with git worktree unlock first.",
			"detail.noHolders": "No live session holds this worktree.",
			"dialog.deleteTitle": "Delete worktree “{branch}”?",
			"dialog.cleanupTitle": "Clean up worktree record “{branch}”?",
			"dialog.keepBranch": "The worktree directory will be removed; branch {branch} and its commits will be kept.",
			"dialog.cleanupBody": "Only the missing registration will be removed; branch {branch} and its commits will be kept.",
			"dialog.occupiedTitle": "Cannot delete",
			"dialog.reservedBody": "Worktree “{branch}” is reserved for {who}. Release the reservation or wait for it to expire before deleting this worktree.",
			"dialog.occupiedBody": "Session “{title}” is using this worktree.",
			"dialog.occupiedBodyMultiple": "{n} more session(s) are using it.",
			"dialog.dirtyWarning": "Deleting will lose {files} uncommitted changed file(s) (+{insertions} −{deletions}).",
			"dialog.confirmDirty": "I understand these changes will be lost",
			"dialog.cancel": "Cancel",
			"dialog.delete": "Delete worktree",
			"dialog.cleanup": "Clean up record",
			"dialog.deleting": "Deleting…",
			"dialog.cleaning": "Cleaning up…",
			"dialog.checking": "Checking…",
			"dialog.failed": "Delete failed: {message}",
			"dialog.cleanupFailed": "Cleanup failed: {message}",
			"dialog.retry": "Retry",
			"dialog.open": "Open session",
			"toast.deleted": "Deleted worktree",
			"toast.cleanup": "Removed missing worktree record",
			"toast.detail": "{branch} · branch kept",
			"toast.close": "Close",
			"env.title": "Worktree",
			"env.empty": "Set a status or note",
			"env.open": "View in panel",
			"env.loading": "Loading…",
			"time.justNow": "just now",
			"time.minutes": "{n} min ago",
			"time.hours": "{n} h ago",
			"time.days": "{n} d ago",
			"common.unknown": "Unknown"
		};
		/** Replace `{name}` placeholders in one localized template. */
		function format(template, values = {}) {
			return template.replace(/\{(\w+)\}/gu, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match);
		}
		//#endregion
		//#region src/client/Panel.tsx
		/** Worktree manager global panel: inventory, risk, metadata and guarded delete. */
		const STATUSES = [
			"todo",
			"in_progress",
			"review",
			"done"
		];
		const FILTERS = [
			"all",
			"active",
			"dirty",
			"missing"
		];
		/**
		* Main worktree panel. Loads an all-workspaces or filtered snapshot, refreshes
		* on focus and visibility, and keeps mutations authoritative by replacing the
		* row from the API.
		*/
		function WorktreePanel({ t, api, navigation, openSession, startSession }) {
			const [snapshot, setSnapshot] = (0, react.useState)(null);
			const snapshotRef = (0, react.useRef)(null);
			const [workspaceId, setWorkspaceId] = (0, react.useState)(null);
			const [requestVersion, setRequestVersion] = (0, react.useState)(0);
			const [loading, setLoading] = (0, react.useState)(true);
			const [refreshing, setRefreshing] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const [filter, setFilter] = (0, react.useState)("all");
			const [expanded, setExpanded] = (0, react.useState)(() => /* @__PURE__ */ new Set());
			const [metaErrors, setMetaErrors] = (0, react.useState)({});
			const [dialog, setDialog] = (0, react.useState)(null);
			const [toast, setToast] = (0, react.useState)(null);
			const cancelRef = (0, react.useRef)(null);
			const triggerFocusRef = (0, react.useRef)(null);
			const hadDialogRef = (0, react.useRef)(false);
			const snapshotEpochRef = (0, react.useRef)(0);
			const dialogRefreshRef = (0, react.useRef)(null);
			const freshRef = (0, react.useRef)(false);
			(0, react.useEffect)(() => {
				const controller = new AbortController();
				const epoch = ++snapshotEpochRef.current;
				const cached = snapshotRef.current;
				if (cached !== null && cached.workspaceId !== workspaceId) {
					snapshotRef.current = null;
					setSnapshot(null);
					setExpanded(/* @__PURE__ */ new Set());
					setMetaErrors({});
					setError(null);
				}
				if (snapshotRef.current === null) setLoading(true);
				else setRefreshing(true);
				setError(null);
				const fresh = freshRef.current;
				freshRef.current = false;
				api.list({
					...workspaceId === null ? {} : { workspaceId },
					...fresh ? { fresh: true } : {}
				}, controller.signal).then((result) => {
					if (controller.signal.aborted || epoch !== snapshotEpochRef.current) return;
					if (result.ok) {
						snapshotRef.current = result.value;
						setSnapshot(result.value);
						setError(null);
					} else setError(result.error.message);
				}).catch((cause) => {
					if (!controller.signal.aborted && epoch === snapshotEpochRef.current) setError(cause instanceof Error ? cause.message : String(cause));
				}).finally(() => {
					if (controller.signal.aborted) return;
					setLoading(false);
					setRefreshing(false);
				});
				return () => controller.abort();
			}, [
				api,
				workspaceId,
				requestVersion
			]);
			(0, react.useEffect)(() => () => {
				dialogRefreshRef.current?.abort();
			}, []);
			(0, react.useEffect)(() => {
				if (typeof api.subscribeInventory !== "function") return;
				return api.subscribeInventory(() => setRequestVersion((value) => value + 1));
			}, [api]);
			(0, react.useEffect)(() => {
				const bump = () => setRequestVersion((value) => value + 1);
				const onVisibility = () => {
					if (document.visibilityState === "visible") bump();
				};
				window.addEventListener("focus", bump);
				document.addEventListener("visibilitychange", onVisibility);
				return () => {
					window.removeEventListener("focus", bump);
					document.removeEventListener("visibilitychange", onVisibility);
				};
			}, []);
			(0, react.useEffect)(() => {
				if (navigation.focusPath === null) return;
				const path = navigation.focusPath;
				navigation.focusPath = null;
				setExpanded((previous) => {
					const next = new Set(previous);
					next.add(path);
					return next;
				});
			}, [navigation]);
			(0, react.useEffect)(() => {
				if (toast === null) return;
				const timer = window.setTimeout(() => setToast(null), 5e3);
				return () => window.clearTimeout(timer);
			}, [toast]);
			(0, react.useEffect)(() => {
				if (dialog !== null) {
					hadDialogRef.current = true;
					return;
				}
				if (!hadDialogRef.current) return;
				hadDialogRef.current = false;
				const target = triggerFocusRef.current;
				triggerFocusRef.current = null;
				if (target !== null && target.isConnected) target.focus();
			}, [dialog]);
			const currentSnapshot = snapshot !== null && snapshot.workspaceId === workspaceId ? snapshot : null;
			const counts = (0, react.useMemo)(() => countWorktrees(currentSnapshot?.worktrees ?? []), [currentSnapshot]);
			const visible = (0, react.useMemo)(() => orderedWorktrees(currentSnapshot?.worktrees ?? [], filter), [currentSnapshot, filter]);
			const groups = (0, react.useMemo)(() => {
				const map = /* @__PURE__ */ new Map();
				for (const row of visible) {
					const group = map.get(row.repositoryRoot) ?? {
						root: row.repositoryRoot,
						name: row.repositoryName,
						rows: []
					};
					group.rows.push(row);
					map.set(row.repositoryRoot, group);
				}
				return [...map.values()];
			}, [visible]);
			const toggle = (path) => {
				setExpanded((previous) => {
					const next = new Set(previous);
					if (next.has(path)) next.delete(path);
					else next.add(path);
					return next;
				});
			};
			const replaceRow = (row) => {
				snapshotRef.current = snapshotRef.current === null ? null : {
					...snapshotRef.current,
					worktrees: snapshotRef.current.worktrees.map((candidate) => candidate.path === row.path ? row : candidate)
				};
				setSnapshot((previous) => previous === null ? previous : {
					...previous,
					worktrees: previous.worktrees.map((candidate) => candidate.path === row.path ? row : candidate)
				});
			};
			const mutateMeta = async (request) => {
				const result = await api.updateMeta(request);
				if (!result.ok) {
					setMetaErrors((previous) => ({
						...previous,
						[request.path]: result.error.message
					}));
					throw new Error(result.error.message);
				}
				setMetaErrors((previous) => {
					if (!(request.path in previous)) return previous;
					const next = { ...previous };
					delete next[request.path];
					return next;
				});
				const current = snapshotRef.current?.worktrees.find((row) => row.path === request.path);
				if (current !== void 0) replaceRow({
					...current,
					meta: result.value
				});
				return result.value;
			};
			const beginDialogRefresh = () => {
				dialogRefreshRef.current?.abort();
				const controller = new AbortController();
				dialogRefreshRef.current = controller;
				return {
					controller,
					epoch: ++snapshotEpochRef.current
				};
			};
			const refreshDialogSnapshot = async (controller, epoch) => {
				const result = await api.list({
					...workspaceId === null ? {} : { workspaceId },
					fresh: true
				}, controller.signal);
				if (result.ok && !controller.signal.aborted && epoch === snapshotEpochRef.current) {
					snapshotRef.current = result.value;
					setSnapshot(result.value);
				}
				return result;
			};
			const openDelete = async (row) => {
				triggerFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
				setDialog({
					row,
					confirmDirty: false,
					busy: false,
					checking: true,
					error: null
				});
				const { controller, epoch } = beginDialogRefresh();
				try {
					const result = await refreshDialogSnapshot(controller, epoch);
					if (controller.signal.aborted) return;
					if (!result.ok) {
						setDialog((current) => current === null ? current : {
							...current,
							checking: false,
							error: result.error.message
						});
						return;
					}
					const fresh = result.value.worktrees.find((candidate) => candidate.path === row.path);
					if (fresh === void 0) {
						setDialog(null);
						setRequestVersion((value) => value + 1);
						return;
					}
					setDialog((current) => current === null ? current : {
						...current,
						row: fresh,
						checking: false
					});
				} catch (cause) {
					if (controller.signal.aborted) return;
					setDialog((current) => current === null ? current : {
						...current,
						checking: false,
						error: cause instanceof Error ? cause.message : String(cause)
					});
				}
			};
			const confirmDelete = async () => {
				if (dialog === null || dialog.busy || dialog.checking) return;
				const current = dialog;
				setDialog({
					...current,
					busy: true,
					error: null
				});
				let result;
				try {
					result = await api.remove({
						path: current.row.path,
						repositoryRoot: current.row.repositoryRoot,
						...current.confirmDirty ? { confirmDirty: true } : {}
					});
				} catch (cause) {
					setDialog((value) => value === null ? value : {
						...value,
						busy: false,
						error: cause instanceof Error ? cause.message : String(cause)
					});
					return;
				}
				if (result.ok) {
					const removed = result.value;
					const label = branchName(current.row, t);
					setDialog(null);
					setToast(removed.registrationOnly ? {
						title: t("toast.cleanup"),
						detail: `${label} · ${t("detail.cleanup")}`
					} : {
						title: t("toast.deleted"),
						detail: t("toast.detail", { branch: label })
					});
					setRequestVersion((value) => value + 1);
					return;
				}
				const code = result.error.code;
				if (code === "worktree-manager/occupied" || code === "worktree-manager/reserved" || code === "worktree-manager/dirty" || code === "worktree-manager/locked" || code === "worktree-manager/not-found") {
					const { controller, epoch } = beginDialogRefresh();
					try {
						const refreshed = await refreshDialogSnapshot(controller, epoch);
						if (!controller.signal.aborted && refreshed.ok) {
							const fresh = refreshed.value.worktrees.find((candidate) => candidate.path === current.row.path);
							if (fresh === void 0) {
								setDialog(null);
								setRequestVersion((value) => value + 1);
								return;
							}
							setDialog((value) => value === null ? value : {
								...value,
								row: fresh,
								busy: false,
								error: result.error.message
							});
							return;
						}
					} catch {}
				}
				setDialog((value) => value === null ? value : {
					...value,
					busy: false,
					error: result.error.message
				});
			};
			const showPanelError = error !== null && currentSnapshot === null;
			const workspaceChoices = currentSnapshot?.workspaces ?? [];
			const selectedWorkspace = workspaceId ?? "all";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "wtm-panel",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: panelCss }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "wtm-shell",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "wtm-header",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", {
									className: "wtm-title",
									children: t("panel.title")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-controls",
									children: [workspaceChoices.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-label",
										children: t("panel.workspace")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "wtm-select-shell",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
											className: "wtm-select",
											"aria-label": t("panel.workspace"),
											value: selectedWorkspace,
											disabled: loading || refreshing || dialog !== null,
											onChange: (event) => {
												dialogRefreshRef.current?.abort();
												snapshotEpochRef.current += 1;
												setDialog((current) => current !== null && !current.busy ? null : current);
												setWorkspaceId(event.target.value === "all" ? null : event.target.value);
												setExpanded(/* @__PURE__ */ new Set());
												setFilter("all");
											},
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "all",
												children: t("panel.allWorkspaces")
											}), workspaceChoices.map((choice) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: choice.id,
												children: choice.title
											}, choice.id))]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-select-caret",
											"aria-hidden": "true",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronDown, {})
										})]
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "wtm-btn",
										disabled: loading || refreshing,
										onClick: () => {
											freshRef.current = true;
											setRequestVersion((value) => value + 1);
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: refreshing ? "wtm-spin" : void 0,
											"aria-hidden": "true",
											children: "↻"
										}), t("panel.refresh")]
									})]
								})]
							}),
							currentSnapshot !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "wtm-stats",
								children: statsLabel(counts, t)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "wtm-filters",
								role: "tablist",
								"aria-label": t("panel.title"),
								children: FILTERS.map((value) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									role: "tab",
									"aria-selected": filter === value,
									className: `wtm-filter${filter === value ? " is-active" : ""}`,
									onClick: () => setFilter(value),
									children: [t(`panel.filter.${value}`), value === "active" ? ` ${counts.active}` : value === "dirty" ? ` ${counts.dirty}` : value === "missing" ? ` ${counts.missing}` : ""]
								}, value))
							})] }),
							showPanelError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "wtm-empty",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("panel.title") }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("panel.error", { message: error ?? "" }) }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "wtm-btn",
										onClick: () => setRequestVersion((value) => value + 1),
										children: t("panel.retry")
									})
								]
							}),
							!showPanelError && currentSnapshot === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "wtm-list",
								"aria-busy": "true",
								"aria-label": t("env.loading"),
								children: [
									0,
									1,
									2
								].map((index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-skeleton",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "wtm-skeleton-line is-short" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "wtm-skeleton-line is-long" })]
								}, index))
							}),
							currentSnapshot !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "wtm-inline-error",
									children: t("panel.error", { message: error })
								}),
								currentSnapshot.failedRepos.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-partial",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("panel.partial") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: currentSnapshot.failedRepos.map((failure) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [
										failure.root,
										" — ",
										failure.message
									] }, failure.root)) })]
								}),
								snapshotIsNotGit(currentSnapshot) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-empty",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("panel.notGit") })
								}) : currentSnapshot.worktrees.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-empty",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("panel.empty.title") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("panel.empty.body") }),
										startSession !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "wtm-btn",
											onClick: () => startSession(currentSnapshot.workspaceId ?? void 0),
											children: t("panel.empty.newSession")
										})
									]
								}) : visible.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-empty-slot",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "wtm-empty",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("panel.noMatches") })
									})
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-groups",
									children: groups.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
										className: "wtm-group-title",
										title: group.root,
										children: group.name
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "wtm-list",
										children: group.rows.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorktreeRowView, {
											row,
											open: expanded.has(row.path),
											t,
											metaError: metaErrors[row.path] ?? null,
											onToggle: () => toggle(row.path),
											onMeta: mutateMeta,
											onDelete: () => {
												openDelete(row);
											},
											onOpenSession: openSession
										}, row.path))
									})] }, group.root))
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "wtm-muted",
									style: { marginTop: 14 },
									children: t("panel.generated", { time: new Date(currentSnapshot.generatedAt).toLocaleTimeString() })
								})
							] })
						]
					}),
					dialog !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeleteDialog, {
						dialog,
						t,
						cancelRef,
						onClose: () => {
							if (!dialog.busy) setDialog(null);
						},
						onConfirm: () => {
							confirmDelete();
						},
						onToggleDirty: () => setDialog((current) => current === null ? current : {
							...current,
							confirmDirty: !current.confirmDirty
						}),
						onOpenSession: (sessionId) => {
							setDialog(null);
							openSession(sessionId);
						}
					}),
					toast !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "wtm-toast",
						role: "status",
						"aria-live": "polite",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "wtm-toast-icon",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CheckIcon, {})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "wtm-toast-body",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-toast-title",
									children: toast.title
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-toast-detail",
									children: toast.detail
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "wtm-toast-close",
								"aria-label": t("toast.close"),
								onClick: () => setToast(null),
								children: "×"
							})
						]
					})
				]
			});
		}
		function WorktreeRowView({ row, open, t, metaError, onToggle, onMeta, onDelete, onOpenSession }) {
			const active = row.holders.length > 0;
			const reservation = row.reservation ?? null;
			const reserved = reservation !== null && !active;
			const dirty = row.dirty;
			const displayName = branchName(row, t);
			const holderIds = new Set(row.holders.map((holder) => holder.sessionId));
			const linkedSessions = row.sessions.filter((session) => !holderIds.has(session.sessionId));
			const firstLinked = linkedSessions[0];
			const firstHolder = row.holders[0];
			const firstHolderName = firstHolder === void 0 ? "" : firstHolder.title ?? shortSession(firstHolder.sessionId);
			const holderNames = row.holders.map((holder) => holder.title ?? shortSession(holder.sessionId)).join(" · ");
			const relation = [];
			if (row.baseBranch !== null) if (row.merged === true) relation.push(t("row.merged", { branch: row.baseBranch }));
			else {
				if (row.ahead !== null && row.ahead > 0) relation.push(t("row.ahead", { n: row.ahead }));
				if (row.behind !== null && row.behind > 0) relation.push(t("row.behind", { n: row.behind }));
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: `wtm-row${active ? " is-in-use" : ""}`,
				"data-worktree-path": row.path,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "wtm-row-head",
					onClick: onToggle,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "wtm-chevron",
						"aria-label": t("row.expand"),
						"aria-expanded": open,
						onClick: (event) => {
							event.stopPropagation();
							onToggle();
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chevron, { open })
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "wtm-row-main",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "wtm-row-top",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-branch",
									title: displayName,
									children: displayName
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: `wtm-usage ${active ? "is-active" : reserved ? "is-reserved" : "is-idle"}`,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-usage-dot",
										"aria-hidden": "true"
									}), active ? t("row.active") : reserved ? t("row.reserved") : t("row.idle")]
								}),
								firstHolder !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "wtm-holder-chip",
									title: t("row.usingHint", {
										sessions: holderNames,
										session: firstHolderName
									}),
									"aria-label": t("row.usingHint", {
										sessions: holderNames,
										session: firstHolderName
									}),
									onClick: (event) => {
										event.stopPropagation();
										onOpenSession(firstHolder.sessionId);
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-holder-chip-label",
											children: t("row.using")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-holder-chip-name",
											children: firstHolderName
										}),
										row.holders.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: "wtm-holder-chip-more",
											children: ["+", row.holders.length - 1]
										})
									]
								}),
								row.locked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-chip",
									children: t("row.locked")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: `wtm-dirty${row.missing || row.error !== null ? " is-error" : dirty !== null && dirty.files > 0 ? " is-warn" : ""}`,
									children: !row.missing && dirty !== null && dirty.files > 0 ? `+${dirty.insertions} −${dirty.deletions}${dirty.untracked > 0 ? ` · ${t("row.untracked", { n: dirty.untracked })}` : ""}` : dirtyLabel(row, t)
								}),
								row.meta.status !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-chip wtm-chip-status",
									title: t("status.manual"),
									children: statusLabel(row.meta.status, t)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "wtm-time",
									children: formatRelativeTime(row.lastCommitAt, t)
								})
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "wtm-row-sub",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									title: row.repositoryRoot,
									children: row.repositoryName
								}),
								row.baseBranch !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", t("row.basedOn", { branch: row.baseBranch })] }),
								relation.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", relation.join(" · ")] }),
								firstLinked !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "·" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "wtm-link",
										title: t("row.openSession"),
										onClick: (event) => {
											event.stopPropagation();
											onOpenSession(firstLinked.sessionId);
										},
										children: firstLinked.title ?? shortSession(firstLinked.sessionId)
									}),
									linkedSessions.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["+", linkedSessions.length - 1] })
								] }),
								firstLinked === void 0 && !active && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", t("row.noSessions")] })
							]
						})]
					})]
				}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "wtm-detail",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "wtm-detail-grid",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.branch")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-value",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: displayName }),
										row.baseBranch !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-muted",
											children: t("row.basedOn", { branch: row.baseBranch })
										}),
										relation.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-muted",
											children: relation.join(" · ")
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.path")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-value",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-path",
										children: row.path
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CopyPath, {
										path: row.path,
										t
									})]
								}),
								row.meta.parentPath !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.parent")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-value",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-path",
										title: row.meta.parentPath,
										children: row.meta.parentPath
									})
								})] }),
								active && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.holders")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-value wtm-holder-sessions",
									children: row.holders.map((holder) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "wtm-link wtm-holder-session",
										title: holder.sessionId,
										onClick: () => onOpenSession(holder.sessionId),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "wtm-holder-live-dot",
											"aria-hidden": "true"
										}), holder.title ?? shortSession(holder.sessionId)]
									}, holder.sessionId))
								})] }),
								(linkedSessions.length > 0 || !active) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: active ? t("detail.otherSessions") : t("detail.sessions")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-value",
									children: [linkedSessions.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-muted",
										children: t("row.noSessions")
									}), linkedSessions.map((session) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "wtm-link",
										onClick: () => onOpenSession(session.sessionId),
										children: session.title ?? shortSession(session.sessionId)
									}, session.sessionId))]
								})] }),
								reservation !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.reservation")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "wtm-value",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										title: `${reservation.owner} · ${reservation.sessionId}`,
										children: reservation.label ?? reservation.owner
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "wtm-muted",
										children: t("detail.reservedUntil", { time: formatRelativeTime(reservation.expiresAt, t) })
									})]
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-detail-divider",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("detail.userSection") })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.status")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-value",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusSelect, {
										row,
										t,
										onMeta
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-label",
									children: t("detail.note")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "wtm-value",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NoteEditor, {
										path: row.path,
										note: row.meta.note,
										t,
										onMeta
									})
								})
							]
						}),
						row.error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-inline-error",
							children: row.error
						}),
						metaError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-inline-error",
							children: t("detail.metaFailed", { message: metaError })
						}),
						reservation !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-warning",
							children: t("detail.reservedHint")
						}),
						row.missing ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-warning",
							children: t("detail.missingWarning")
						}) : dirty !== null && dirty.files > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-warning",
							children: t("detail.dirtyWarning", {
								files: dirty.files,
								insertions: dirty.insertions,
								deletions: dirty.deletions
							})
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "wtm-detail-actions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "wtm-muted",
								children: row.locked ? t("detail.lockedHint") : active ? t("detail.occupiedHint") : reservation !== null ? t("detail.reservedHint") : t("detail.noHolders")
							}), !row.locked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "wtm-btn wtm-btn-danger",
								onClick: onDelete,
								children: row.missing ? t("detail.cleanup") : t("detail.delete")
							})]
						})
					]
				})]
			});
		}
		function CopyPath({ path, t }) {
			const [copied, setCopied] = (0, react.useState)(false);
			(0, react.useEffect)(() => {
				if (!copied) return;
				const timer = window.setTimeout(() => setCopied(false), 1800);
				return () => window.clearTimeout(timer);
			}, [copied]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "wtm-link",
				onClick: () => {
					navigator.clipboard?.writeText(path).then(() => setCopied(true)).catch(() => {});
				},
				children: copied ? t("detail.copied") : t("detail.copy")
			});
		}
		function StatusSelect({ row, t, onMeta }) {
			const [busy, setBusy] = (0, react.useState)(false);
			const value = row.meta.status ?? "";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "wtm-select-shell",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
					className: "wtm-select",
					"aria-label": t("detail.status"),
					value,
					disabled: busy,
					onChange: (event) => {
						const next = event.target.value === "" ? null : event.target.value;
						setBusy(true);
						onMeta({
							path: row.path,
							status: next
						}).catch(() => {}).finally(() => setBusy(false));
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "",
						children: t("status.placeholder")
					}), STATUSES.map((status) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: status,
						children: statusLabel(status, t)
					}, status))]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "wtm-select-caret",
					"aria-hidden": "true",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronDown, {})
				})]
			});
		}
		function NoteEditor({ path, note, t, onMeta }) {
			const [value, setValue] = (0, react.useState)(note);
			const [saving, setSaving] = (0, react.useState)(false);
			const [savedValue, setSavedValue] = (0, react.useState)(note);
			const skipSaveRef = (0, react.useRef)(false);
			(0, react.useEffect)(() => {
				setSavedValue(note);
				setValue(note);
			}, [path, note]);
			const save = async () => {
				if (skipSaveRef.current) {
					skipSaveRef.current = false;
					return;
				}
				if (saving || value === savedValue) return;
				setSaving(true);
				try {
					const meta = await onMeta({
						path,
						note: value
					});
					setSavedValue(meta.note);
					setValue(meta.note);
				} catch {} finally {
					setSaving(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "wtm-note-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					className: "wtm-input",
					type: "text",
					maxLength: 500,
					value,
					placeholder: t("detail.notePlaceholder"),
					"aria-label": t("detail.note"),
					disabled: saving,
					onChange: (event) => setValue(event.target.value),
					onBlur: () => {
						save();
					},
					onKeyDown: (event) => {
						if (event.key === "Enter") event.currentTarget.blur();
						if (event.key === "Escape") {
							skipSaveRef.current = true;
							setValue(savedValue);
							event.currentTarget.blur();
						}
					}
				}), saving && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "wtm-muted",
					children: t("detail.saving")
				})]
			});
		}
		function DeleteDialog({ dialog, t, cancelRef, onClose, onConfirm, onToggleDirty, onOpenSession }) {
			const modalRef = (0, react.useRef)(null);
			const row = dialog.row;
			const hasHolders = row.holders.length > 0;
			const reservation = row.reservation ?? null;
			const reserved = !hasHolders && reservation !== null;
			const dirty = row.dirty;
			const needsDirtyConfirm = !row.missing && dirty !== null && dirty.files > 0;
			const name = branchName(row, t);
			const title = hasHolders || row.locked || reserved ? t("dialog.occupiedTitle") : row.missing ? t("dialog.cleanupTitle", { branch: name }) : t("dialog.deleteTitle", { branch: name });
			const disableConfirm = dialog.busy || dialog.checking || hasHolders || reserved || row.locked || needsDirtyConfirm && !dialog.confirmDirty;
			(0, react.useEffect)(() => {
				cancelRef.current?.focus();
			}, [cancelRef]);
			(0, react.useEffect)(() => {
				const onKeyDown = (event) => {
					if (event.key === "Escape") {
						if (!dialog.busy) {
							event.preventDefault();
							onClose();
						}
						return;
					}
					if (event.key !== "Tab") return;
					const modal = modalRef.current;
					if (modal === null) return;
					const focusables = [...modal.querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex=\"-1\"])")];
					if (focusables.length === 0) {
						event.preventDefault();
						return;
					}
					const first = focusables[0];
					const last = focusables[focusables.length - 1];
					const active = document.activeElement;
					if (event.shiftKey) {
						if (active === first || !modal.contains(active)) {
							event.preventDefault();
							last.focus();
						}
					} else if (active === last || !modal.contains(active)) {
						event.preventDefault();
						first.focus();
					}
				};
				document.addEventListener("keydown", onKeyDown);
				return () => document.removeEventListener("keydown", onKeyDown);
			}, [dialog.busy, onClose]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "wtm-modal-backdrop",
				role: "presentation",
				onMouseDown: (event) => {
					if (event.target === event.currentTarget && !dialog.busy) onClose();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					ref: modalRef,
					className: "wtm-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-busy": dialog.checking,
					"aria-labelledby": "wtm-delete-title",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							id: "wtm-delete-title",
							children: title
						}),
						row.locked ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("detail.lockedHint") }) : hasHolders ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("detail.occupiedHint") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: "wtm-holder-list",
								children: row.holders.map((holder) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
									className: "wtm-holder",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: holder.title ?? shortSession(holder.sessionId) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "wtm-link",
										onClick: () => onOpenSession(holder.sessionId),
										children: t("dialog.open")
									})]
								}, holder.sessionId))
							}),
							needsDirtyConfirm && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "wtm-warning",
								children: t("dialog.dirtyWarning", {
									files: dirty.files,
									insertions: dirty.insertions,
									deletions: dirty.deletions
								})
							})
						] }) : reservation !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.reservedBody", {
							branch: name,
							who: reservation.label ?? reservation.owner
						}) }) : row.missing ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.cleanupBody", { branch: name }) }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.keepBranch", { branch: name }) }), needsDirtyConfirm && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-warning",
							children: t("dialog.dirtyWarning", {
								files: dirty.files,
								insertions: dirty.insertions,
								deletions: dirty.deletions
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "wtm-check",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: dialog.confirmDirty,
								disabled: dialog.busy,
								onChange: onToggleDirty
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("dialog.confirmDirty") })]
						})] })] }),
						dialog.error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "wtm-inline-error",
							children: row.missing ? t("dialog.cleanupFailed", { message: dialog.error }) : t("dialog.failed", { message: dialog.error })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "wtm-modal-actions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								ref: cancelRef,
								type: "button",
								className: "wtm-btn",
								disabled: dialog.busy,
								onClick: onClose,
								children: t("dialog.cancel")
							}), !hasHolders && !reserved && !row.locked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "wtm-btn wtm-btn-danger",
								disabled: disableConfirm,
								onClick: onConfirm,
								children: dialog.busy ? row.missing ? t("dialog.cleaning") : t("dialog.deleting") : dialog.checking ? t("dialog.checking") : row.missing ? t("dialog.cleanup") : t("dialog.delete")
							})]
						})
					]
				})
			});
		}
		function shortSession(sessionId) {
			return sessionId.length > 16 ? `${sessionId.slice(0, 16)}…` : sessionId;
		}
		//#endregion
		//#region src/client/transport.ts
		const API_PREFIX = "/plugins/monozx-worktree-manager/api";
		/**
		* Fill fields added after a Host bundle may have been loaded. The browser can
		* receive a newer Client bundle than the Host process that is still running
		* (for example after a local rebuild), so absence of a newer field must not
		* break rendering.
		*/
		function withRowDefaults(row) {
			return row.reservation === void 0 ? {
				...row,
				reservation: null
			} : row;
		}
		function withSnapshotDefaults(snapshot) {
			return {
				...snapshot,
				worktrees: snapshot.worktrees.map(withRowDefaults)
			};
		}
		/** Typed browser client for the four worktree manager operations. */
		var WorktreeApiClient = class {
			baseUrl;
			fetcher;
			constructor(baseUrl = typeof location === "undefined" ? "" : location.origin, fetcher = (input, init) => fetch(input, init)) {
				this.baseUrl = baseUrl;
				this.fetcher = fetcher;
			}
			async list(request, signal) {
				const result = await this.post("list", request, signal);
				return result.ok ? {
					ok: true,
					value: withSnapshotDefaults(result.value)
				} : result;
			}
			updateMeta(request, signal) {
				return this.post("meta", request, signal);
			}
			remove(request, signal) {
				return this.post("remove", request, signal);
			}
			async sessionWorktree(request, signal) {
				const result = await this.post("session", request, signal);
				if (!result.ok || result.value === null) return result;
				return {
					ok: true,
					value: {
						...result.value,
						worktree: withRowDefaults(result.value.worktree)
					}
				};
			}
			/**
			* Subscribe to Host inventory-change signals over the authenticated same-origin
			* SSE route. EventSource reconnects automatically after a Host or plugin reload.
			*/
			subscribeInventory(listener) {
				if (typeof EventSource === "undefined") return () => {};
				const source = new EventSource(`${this.baseUrl}${API_PREFIX}/events`);
				source.addEventListener("inventory", listener);
				return () => {
					source.removeEventListener("inventory", listener);
					source.close();
				};
			}
			async post(action, body, signal) {
				let response;
				try {
					response = await this.fetcher(`${this.baseUrl}${API_PREFIX}/${action}`, {
						method: "POST",
						credentials: "same-origin",
						cache: "no-store",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(body),
						...signal === void 0 ? {} : { signal }
					});
				} catch (error) {
					if (signal?.aborted === true) throw error;
					return {
						ok: false,
						error: {
							code: "network",
							message: error instanceof Error ? error.message : String(error)
						}
					};
				}
				if (!response.ok) return {
					ok: false,
					error: {
						code: `http-${response.status}`,
						message: `HTTP ${response.status} ${response.statusText}`.trim()
					}
				};
				try {
					return await response.json();
				} catch (error) {
					return {
						ok: false,
						error: {
							code: "invalid-response",
							message: error instanceof Error ? error.message : String(error)
						}
					};
				}
			}
		};
		//#endregion
		//#region src/client/mount.tsx
		/**
		* Mount the worktree manager Client surfaces. `slots`, `locale` and `layout`
		* are required by the compat manifest; `uiWorkspace` is optional and only
		* controls navigation/start-session shortcuts.
		* @compat-feature worktree-manager-ui
		*/
		function mountWorktreeManagerUi(ctx) {
			for (const [locale, dictionary] of Object.entries({
				zh,
				en
			})) ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `worktree-manager: ${locale} copy`);
			const bound = ctx.locale.bind(NS);
			const t = (key, values) => format(bound(key), values);
			const api = new WorktreeApiClient();
			const navigation = { focusPath: null };
			const uiWorkspace = ctx.get("uiWorkspace");
			const openSession = (sessionId) => {
				uiWorkspace?.openSession(sessionId);
			};
			const startSession = uiWorkspace !== void 0 && typeof uiWorkspace.startSession === "function" ? (workspaceId) => {
				uiWorkspace.startSession?.(workspaceId);
			} : void 0;
			const openPanel = () => {
				ctx.layout.selectPanel("worktrees");
			};
			ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({
				name: "main",
				key: "worktrees",
				inject: () => ({
					t,
					api,
					navigation,
					openSession,
					startSession
				})
			}, WorktreePanel)), "worktree-manager: main panel");
			ctx.effect(() => ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
				name: "sidebar.panellist",
				id: "worktrees",
				order: 30,
				label: () => t("panel.title")
			}, PanelIcon)), "worktree-manager: sidebar entry");
			ctx.effect(() => ctx.slots.inject("conversation.session.panel.environment.row", () => ctx.slots.register({
				name: "conversation.session.panel.environment.row",
				id: "monozx.worktree",
				order: 25,
				inject: () => ({
					t,
					api,
					navigation,
					openPanel
				})
			}, WorktreeEnvironmentRow)), "worktree-manager: session environment row");
		}
		function PanelIcon({ size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorktreeIcon, { size });
		}
		//#endregion
		//#region src/client/compat.client.ts
		const compat = defineCompat({ features: { "worktree-manager-ui": {
			policy: "optional",
			mount: mountWorktreeManagerUi,
			requires: [
				"slots",
				"locale",
				"layout"
			],
			capabilities: {
				"required": {
					"slots": ["inject", "register"],
					"locale": ["register", "bind"],
					"layout": ["selectPanel"]
				},
				"optional": { "uiWorkspace": ["openSession"] }
			}
		} } });
		//#endregion
		//#region src/client/index.tsx
		/**
		* Browser entry: mount the worktree manager UI feature through the
		* compatibility gate. The host remains usable when the optional workspace
		* navigation service is absent; only its shortcuts degrade.
		*/
		/** No optional service is required for the bundle to start; the gate handles them. */
		const inject = [];
		/** Mount the Client half through the compatibility gate. */
		function apply$1(ctx) {
			return runCompat(ctx, compat);
		}
		//#endregion
		//#region .cache/dsh-compat-entry/client/index.ts
		function apply(ctx, config) {
			if (typeof apply$1 !== "function") throw new TypeError("dsh-compat: plugin entry has no named apply export");
			return apply$1(wrapDshContext(ctx), config);
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
