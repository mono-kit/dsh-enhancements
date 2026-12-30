window.__ModuleLoader__.load({
	id: "@monozx/dsh-subagent-manager",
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
		//#region src/client/locales.ts
		/** Localized Client copy. Slot components receive a bound `t` through injection. */
		const NS = "subagent-manager";
		/** Tiny placeholder formatter; missing keys fall back to the key itself. */
		function format(template, values = {}) {
			return template.replace(/\{(\w+)\}/gu, (_match, key) => String(values[key] ?? `{${key}}`));
		}
		const zh = {
			"activity.title": "Subagents",
			"badge.label": "Subagents：{count} 个进行中",
			"action.start": "为这个会话新建 Subagent",
			"composer.new": "Subagent",
			"composer.newTitle": "新建 Subagent",
			"dialog.title": "新建 Subagent",
			"dialog.subtitle": "为当前会话派发一个在独立工作树里运行的 Subagent。",
			"dialog.session": "会话",
			"dialog.currentSession": "当前会话",
			"dialog.taskLabel": "任务",
			"dialog.required": "必填",
			"dialog.taskPlaceholder": "Subagent 要完成什么？写清结果与验收标准。",
			"dialog.worktreeLabel": "工作树",
			"dialog.worktreeHint": "只列出空闲的工作树；被占用或预留的会置灰。",
			"dialog.worktreeEmpty": "当前没有空闲工作树。先创建或释放一个工作树，或者改用原生 subagent。",
			"dialog.worktreeUnavailable": "未加载 dsh-worktree-manager。请先启用它，或直接让会话用 start_subagent 工具在项目目录里启动 Subagent。",
			"dialog.worktreeOption": "{branch} · {state}",
			"dialog.worktreePath": "路径：{path}",
			"dialog.detached": "游离 HEAD",
			"dialog.worktreeDirty": "{count} 个改动",
			"dialog.worktreeClean": "干净",
			"dialog.loading": "正在读取工作树…",
			"dialog.worktreeError": "读取工作树失败：{message}",
			"dialog.trackTask": "同时创建共享任务",
			"dialog.trackTaskNote": "会话已开启 Agent teamwork 时，会创建共享任务并随 Subagent 状态自动更新。",
			"dialog.advanced": "高级选项：Agent preset",
			"dialog.advancedTitle": "Agent preset",
			"dialog.advancedHint": "可选。留空则沿用协调者的组成。",
			"dialog.cancel": "取消",
			"dialog.start": "启动 Subagent",
			"dialog.starting": "正在启动…",
			"dialog.error": "无法启动 Subagent：{message}",
			"dialog.retry": "刷新",
			"details.stateLine": "Subagent · {state}",
			"details.title": "{name}",
			"details.worktree": "工作树：{path}",
			"details.noWorktree": "未隔离（沿用协调者目录）",
			"details.task": "任务：{title}",
			"details.taskId": "共享任务：{id}",
			"details.dispatch": "派发：{id}",
			"details.taskStatus": "任务状态：{status}",
			"details.result": "结果：{summary}",
			"details.actions.stop": "停止",
			"details.actions.retry": "重试",
			"details.actions.archive": "归档",
			"details.actions.busy": "处理中…",
			"taskState.pending": "待开始",
			"taskState.in_progress": "进行中",
			"taskState.completed": "已完成",
			"taskState.failed": "失败",
			"taskState.canceled": "已取消",
			"state.starting": "启动中",
			"state.running": "运行中",
			"state.attention": "需要你",
			"state.done": "已完成",
			"state.failed": "失败",
			"state.canceled": "已取消"
		};
		const en = {
			"activity.title": "Subagents",
			"badge.label": "Subagents: {count} active",
			"action.start": "Start a Subagent for this session",
			"composer.new": "Subagent",
			"composer.newTitle": "New Subagent",
			"dialog.title": "New Subagent",
			"dialog.subtitle": "Dispatch a Subagent for this session in an isolated worktree.",
			"dialog.session": "Session",
			"dialog.currentSession": "Current session",
			"dialog.taskLabel": "Task",
			"dialog.required": "Required",
			"dialog.taskPlaceholder": "What should the Subagent do? State the result and how to verify it.",
			"dialog.worktreeLabel": "Worktree",
			"dialog.worktreeHint": "Only idle worktrees are listed; occupied or reserved worktrees are unavailable.",
			"dialog.worktreeEmpty": "No idle worktree is available. Create or free one first, or use a native subagent instead.",
			"dialog.worktreeUnavailable": "dsh-worktree-manager is not loaded. Enable it, or let the session call start_subagent without a worktree to run in the project directory.",
			"dialog.worktreeOption": "{branch} · {state}",
			"dialog.worktreePath": "Path: {path}",
			"dialog.detached": "detached HEAD",
			"dialog.worktreeDirty": "{count} changed",
			"dialog.worktreeClean": "Clean",
			"dialog.loading": "Loading worktrees…",
			"dialog.worktreeError": "Could not read worktrees: {message}",
			"dialog.trackTask": "Create a shared task",
			"dialog.trackTaskNote": "When Agent teamwork is enabled, a shared task is created and kept in sync with the Subagent.",
			"dialog.advanced": "Advanced: Agent preset",
			"dialog.advancedTitle": "Agent preset",
			"dialog.advancedHint": "Optional. Leave empty to inherit the coordinator composition.",
			"dialog.cancel": "Cancel",
			"dialog.start": "Start Subagent",
			"dialog.starting": "Starting…",
			"dialog.error": "Could not start the Subagent: {message}",
			"dialog.retry": "Refresh",
			"details.stateLine": "Subagent · {state}",
			"details.title": "{name}",
			"details.worktree": "Worktree: {path}",
			"details.noWorktree": "Not isolated (inherits the coordinator directory)",
			"details.task": "Task: {title}",
			"details.taskId": "Shared task: {id}",
			"details.dispatch": "Dispatch: {id}",
			"details.taskStatus": "Task status: {status}",
			"details.result": "Result: {summary}",
			"details.actions.stop": "Stop",
			"details.actions.retry": "Retry",
			"details.actions.archive": "Archive",
			"details.actions.busy": "Working…",
			"taskState.pending": "Pending",
			"taskState.in_progress": "In progress",
			"taskState.completed": "Completed",
			"taskState.failed": "Failed",
			"taskState.canceled": "Canceled",
			"state.starting": "Starting",
			"state.running": "Running",
			"state.attention": "Needs you",
			"state.done": "Done",
			"state.failed": "Failed",
			"state.canceled": "Canceled"
		};
		//#endregion
		//#region src/client/hooks.ts
		/** React hooks over the framework-agnostic Subagent stores. */
		/** Read the shared Subagent snapshot and keep it live while the component is mounted. */
		function useSubagentSnapshot(store) {
			const [snapshot, setSnapshot] = (0, react.useState)(() => store.getSnapshot());
			(0, react.useEffect)(() => {
				setSnapshot(store.getSnapshot());
				return store.subscribe(() => setSnapshot(store.getSnapshot()));
			}, [store]);
			return snapshot;
		}
		/** Read the shared New Subagent dialog state. */
		function useNewSubagentDialog(dialogs) {
			const [state, setState] = (0, react.useState)(() => dialogs.getSnapshot());
			(0, react.useEffect)(() => {
				setState(dialogs.getSnapshot());
				return dialogs.subscribe(() => setState(dialogs.getSnapshot()));
			}, [dialogs]);
			return state;
		}
		//#endregion
		//#region src/client/icons.tsx
		function SubagentIcon({ size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "3",
						y: "3",
						width: "6",
						height: "6",
						rx: "1.5"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "15",
						y: "15",
						width: "6",
						height: "6",
						rx: "1.5"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 6h3a3 3 0 0 1 3 3v6" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "6",
						cy: "18",
						r: "3"
					})
				]
			});
		}
		function PlusIcon({ size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 5v14M5 12h14" })
			});
		}
		function CloseIcon({ size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M18 6 6 18M6 6l12 12" })
			});
		}
		function ChevronDownIcon({ size = 14 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m6 9 6 6 6-6" })
			});
		}
		function ChevronRightIcon({ size = 14 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m9 6 6 6-6 6" })
			});
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* Component-local stylesheet using only DSH theme tokens and inherited type.
		* The dialog follows DSH's modal convention: mask token + raised layer + panel
		* radius + prominent elevation. `--dsw-alias-bg-overlay` is a tooltip/overlay
		* tint and is intentionally not used as the dialog surface.
		*/
		const subagentCss = `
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
`;
		//#endregion
		//#region src/client/components.tsx
		/** Subagent Client surfaces: sidebar badge/action, composer trigger and New Subagent dialog. */
		/** Inactive decoration in the Session row's trailing seat. */
		function SubagentRowBadge(props) {
			const snapshot = useSubagentSnapshot(props.store);
			if (props.sessionId === void 0) return null;
			const active = snapshot.subagents.filter((subagent) => subagent.coordinatorSessionId === props.sessionId && subagent.active);
			if (active.length === 0) return null;
			const label = format(props.t("badge.label"), { count: active.length });
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: subagentCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "dsm-badge",
				title: label,
				"aria-label": label,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SubagentIcon, { size: 12 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: active.length })]
			})] });
		}
		/**
		* Extra SubagentRecord facts rendered inside the native Subagents row's hover
		* card. Non-Subagent children return null, so ordinary subagents keep the
		* unmodified native details.
		*/
		function SubagentRowDetails(props) {
			const snapshot = useSubagentSnapshot(props.store);
			const [busy, setBusy] = (0, react.useState)(null);
			const [actionError, setActionError] = (0, react.useState)(null);
			if (props.itemId === void 0) return null;
			const subagent = snapshot.subagents.find((candidate) => candidate.childSessionId === props.itemId);
			if (subagent === void 0) return null;
			const summary = subagent.resultSummary === void 0 ? void 0 : subagent.resultSummary.length > 280 ? `${subagent.resultSummary.slice(0, 280)}…` : subagent.resultSummary;
			const act = async (kind) => {
				setBusy(kind);
				setActionError(null);
				try {
					const result = kind === "stop" ? await props.store.stopSubagent(subagent.id) : kind === "retry" ? await props.store.retrySubagent(subagent.id) : await props.store.archiveSubagent(subagent.id);
					if (!result.ok) setActionError(result.error.message);
				} catch (error) {
					setActionError(error instanceof Error ? error.message : String(error));
				} finally {
					setBusy(null);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: subagentCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsm-details",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line dsm-details-status",
						children: format(props.t("details.stateLine"), { state: props.t(`state.${subagent.state}`) })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line",
						children: format(props.t("details.taskStatus"), { status: props.t(`taskState.${subagent.taskStatus}`) })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line",
						children: format(props.t("details.worktree"), { path: subagent.worktreePath ?? props.t("details.noWorktree") })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line",
						children: format(props.t("details.task"), { title: subagent.title })
					}),
					subagent.taskId === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line",
						children: format(props.t("details.taskId"), { id: subagent.taskId })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line",
						children: format(props.t("details.dispatch"), { id: subagent.id })
					}),
					summary === void 0 || summary.length === 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-line dsm-details-result",
						children: format(props.t("details.result"), { summary })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsm-details-actions",
						children: [
							subagent.active ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsm-details-action",
								disabled: busy !== null,
								onClick: (event) => {
									event.stopPropagation();
									act("stop");
								},
								children: busy === "stop" ? props.t("details.actions.busy") : props.t("details.actions.stop")
							}) : null,
							!subagent.active && (subagent.status === "failed" || subagent.status === "canceled") ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsm-details-action",
								disabled: busy !== null,
								onClick: (event) => {
									event.stopPropagation();
									act("retry");
								},
								children: busy === "retry" ? props.t("details.actions.busy") : props.t("details.actions.retry")
							}) : null,
							!subagent.active ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsm-details-action",
								disabled: busy !== null,
								onClick: (event) => {
									event.stopPropagation();
									act("archive");
								},
								children: busy === "archive" ? props.t("details.actions.busy") : props.t("details.actions.archive")
							}) : null
						]
					}),
					actionError === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-details-error",
						role: "alert",
						children: actionError
					})
				]
			})] });
		}
		/** Hover button on one Session row that opens the New Subagent dialog for that Session. */
		function SubagentStartAction(props) {
			if (props.sessionId === void 0) return null;
			const label = props.t("action.start");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: subagentCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dsm-row-action",
				title: label,
				"aria-label": label,
				onClick: (event) => {
					event.preventDefault();
					event.stopPropagation();
					props.dialogs.open({
						coordinatorSessionId: props.sessionId,
						...props.displayTitle === void 0 || props.displayTitle.length === 0 ? {} : { coordinatorTitle: props.displayTitle }
					});
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PlusIcon, { size: 15 })
			})] });
		}
		/** Compact composer toolbar entry that opens the New Subagent dialog for the current Session. */
		function SubagentComposerButton(props) {
			if (props.sessionId === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: subagentCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "dsm-composer-btn",
				title: props.t("composer.newTitle"),
				"aria-label": props.t("composer.newTitle"),
				onClick: (event) => {
					event.preventDefault();
					event.stopPropagation();
					props.dialogs.open({ coordinatorSessionId: props.sessionId });
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PlusIcon, { size: 14 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: props.t("composer.new") })]
			})] });
		}
		/** Frame-wide overlay host for the single New Subagent dialog. */
		function SubagentOverlay(props) {
			const dialog = useNewSubagentDialog(props.dialogs);
			if (dialog === null) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NewSubagentDialog, {
				store: props.store,
				dialog,
				t: props.t,
				onClose: () => props.dialogs.close()
			});
		}
		/** New Subagent dialog. Exported for focused Client tests. */
		function NewSubagentDialog(props) {
			const { store, dialog, t, onClose } = props;
			const snapshot = useSubagentSnapshot(store);
			const [task, setTask] = (0, react.useState)("");
			const [worktree, setWorktree] = (0, react.useState)("");
			const [createTask, setCreateTask] = (0, react.useState)(true);
			const [advanced, setAdvanced] = (0, react.useState)(false);
			const [agentPreset, setAgentPreset] = (0, react.useState)("");
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const taskRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				taskRef.current?.focus();
				const onKeyDown = (event) => {
					if (event.key === "Escape" && !busy) onClose();
				};
				document.addEventListener("keydown", onKeyDown);
				return () => document.removeEventListener("keydown", onKeyDown);
			}, [busy, onClose]);
			(0, react.useEffect)(() => {
				if (!snapshot.worktrees.some((option) => option.path === worktree)) setWorktree(snapshot.worktrees[0]?.path ?? "");
			}, [snapshot.worktrees, worktree]);
			const sessionLabel = dialog.coordinatorTitle !== void 0 && dialog.coordinatorTitle.trim().length > 0 ? dialog.coordinatorTitle.trim() : t("dialog.currentSession");
			const hint = !snapshot.loaded ? t("dialog.loading") : !snapshot.worktreeManagerAvailable ? t("dialog.worktreeUnavailable") : snapshot.worktrees.length === 0 ? t("dialog.worktreeEmpty") : t("dialog.worktreeHint");
			const disabled = busy || task.trim().length === 0 || worktree.length === 0;
			const submit = async (event) => {
				event.preventDefault();
				if (busy || task.trim().length === 0 || worktree.length === 0) return;
				setBusy(true);
				setError(null);
				const preset = agentPreset.trim();
				const result = await store.startSubagent({
					coordinatorSessionId: dialog.coordinatorSessionId,
					task: task.trim(),
					worktree,
					trackTask: createTask,
					...preset.length === 0 ? {} : { agentPreset: preset }
				});
				setBusy(false);
				if (result.ok) onClose();
				else setError(format(t("dialog.error"), { message: result.error.message }));
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: subagentCss }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsm-overlay",
				onMouseDown: (event) => {
					if (event.target === event.currentTarget && !busy) onClose();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "dsm-dialog",
					role: "dialog",
					"aria-modal": "true",
					"aria-labelledby": "dsm-dialog-title",
					"aria-describedby": "dsm-dialog-sub",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dsm-dialog-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							id: "dsm-dialog-title",
							children: t("dialog.title")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dsm-dialog-sub",
							id: "dsm-dialog-sub",
							children: t("dialog.subtitle")
						})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsm-icon-btn",
							title: t("dialog.cancel"),
							"aria-label": t("dialog.cancel"),
							onClick: onClose,
							disabled: busy,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: "dsm-form",
						onSubmit: (event) => {
							submit(event);
						},
						noValidate: true,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsm-context-row",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsm-context-chip",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SubagentIcon, { size: 13 }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
										t("dialog.session"),
										"：",
										sessionLabel
									] })]
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: "dsm-field",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsm-field-label",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("dialog.taskLabel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsm-required",
										children: t("dialog.required")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
									ref: taskRef,
									className: "dsm-textarea",
									rows: 3,
									value: task,
									placeholder: t("dialog.taskPlaceholder"),
									onChange: (event) => setTask(event.target.value),
									disabled: busy
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsm-field",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
										className: "dsm-field-label",
										htmlFor: "dsm-worktree",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("dialog.worktreeLabel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsm-required",
											children: t("dialog.required")
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsm-select-wrap",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
											id: "dsm-worktree",
											className: "dsm-select",
											value: worktree,
											onChange: (event) => setWorktree(event.target.value),
											disabled: busy || snapshot.worktrees.length === 0,
											children: snapshot.worktrees.map((option) => {
												const state = option.dirtyFiles > 0 ? format(t("dialog.worktreeDirty"), { count: option.dirtyFiles }) : t("dialog.worktreeClean");
												return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: option.path,
													children: format(t("dialog.worktreeOption"), {
														branch: option.branch ?? t("dialog.detached"),
														state
													})
												}, option.path);
											})
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsm-select-caret",
											"aria-hidden": "true",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronDownIcon, { size: 14 })
										})]
									}),
									worktree.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dsm-selected-path",
										title: worktree,
										children: format(t("dialog.worktreePath"), { path: worktree })
									}) : null,
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dsm-hint",
										children: hint
									}),
									snapshot.worktreeError !== void 0 && snapshot.worktreeError.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dsm-error",
										role: "alert",
										children: format(t("dialog.worktreeError"), { message: snapshot.worktreeError })
									}) : null
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: "dsm-check-row",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: createTask,
									onChange: (event) => setCreateTask(event.target.checked),
									disabled: busy
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsm-check-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsm-check-title",
										children: t("dialog.trackTask")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsm-check-note",
										children: t("dialog.trackTaskNote")
									})]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "dsm-advanced",
								"aria-expanded": advanced,
								onClick: () => setAdvanced((value) => !value),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronRightIcon, { size: 14 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("dialog.advanced") })]
							}),
							advanced ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: "dsm-field",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsm-field-label",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("dialog.advancedTitle") })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: "dsm-input",
										type: "text",
										value: agentPreset,
										onChange: (event) => setAgentPreset(event.target.value),
										disabled: busy,
										autoComplete: "off",
										spellCheck: false
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsm-hint",
										children: t("dialog.advancedHint")
									})
								]
							}) : null,
							error !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dsm-error",
								role: "alert",
								children: error
							}) : null,
							snapshot.error !== null && error === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dsm-error",
								role: "alert",
								children: snapshot.error
							}) : null,
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsm-actions",
								children: [
									snapshot.error !== null && snapshot.loaded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dsm-btn dsm-btn-quiet",
										onClick: () => {
											store.refresh();
										},
										disabled: busy,
										children: t("dialog.retry")
									}) : null,
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dsm-spacer" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dsm-btn",
										onClick: onClose,
										disabled: busy,
										children: t("dialog.cancel")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "submit",
										className: "dsm-btn dsm-btn-primary",
										disabled,
										children: busy ? t("dialog.starting") : t("dialog.start")
									})
								]
							})
						]
					})]
				})
			})] });
		}
		//#endregion
		//#region src/client/store.ts
		const EMPTY = {
			subagents: [],
			worktrees: [],
			worktreeManagerAvailable: false,
			generatedAt: 0,
			loaded: false,
			error: null
		};
		/**
		* Polling store shared by every Client surface. Polling keeps native
		* `pendingInput` changes visible without teaching the Client about Host
		* internals; window focus refreshes immediately. Timers stop when the last
		* subscriber leaves and the store is disposed with its plugin fiber.
		*/
		var SubagentClientStore = class {
			api;
			intervalMs;
			state = EMPTY;
			listeners = /* @__PURE__ */ new Set();
			refreshing;
			timer;
			focusListener;
			started = false;
			constructor(api, intervalMs = 4e3) {
				this.api = api;
				this.intervalMs = intervalMs;
			}
			/** Stable snapshot for external-store React subscriptions. */
			getSnapshot = () => this.state;
			/** Subscribe to snapshot replacements; the first subscriber starts polling. */
			subscribe = (listener) => {
				this.listeners.add(listener);
				this.start();
				return () => {
					this.listeners.delete(listener);
					if (this.listeners.size === 0) this.stop();
				};
			};
			/** Read the Host snapshot immediately; concurrent refreshes share one request. */
			refresh() {
				if (this.refreshing !== void 0) return this.refreshing;
				const run = this.api.list().then((result) => {
					if (result.ok) this.state = {
						subagents: result.value.subagents,
						worktrees: result.value.worktrees,
						worktreeManagerAvailable: result.value.worktreeManagerAvailable,
						...result.value.worktreeError === void 0 ? {} : { worktreeError: result.value.worktreeError },
						generatedAt: result.value.generatedAt,
						loaded: true,
						error: null
					};
					else this.state = {
						...this.state,
						loaded: true,
						error: result.error.message
					};
					this.emit();
				}).catch((error) => {
					this.state = {
						...this.state,
						loaded: true,
						error: error instanceof Error ? error.message : String(error)
					};
					this.emit();
				}).finally(() => {
					this.refreshing = void 0;
				});
				this.refreshing = run;
				return run;
			}
			/** Ask the Host to start a Subagent and refresh the snapshot after acceptance. */
			async startSubagent(request) {
				return await this.mutate(this.api.start(request));
			}
			/** Hard-stop a running tracked Subagent, then refresh. */
			async stopSubagent(id) {
				return await this.mutate(this.api.stop(id));
			}
			/** Retry a settled tracked Subagent, then refresh so the new child appears. */
			async retrySubagent(id, request) {
				return await this.mutate(this.api.retry(id, request));
			}
			/** Archive a settled tracked Subagent, then refresh the list views. */
			async archiveSubagent(id) {
				return await this.mutate(this.api.archive(id));
			}
			async mutate(operation) {
				const result = await operation;
				if (result.ok) await this.refresh();
				else {
					this.state = {
						...this.state,
						error: result.error.message
					};
					this.emit();
				}
				return result;
			}
			/** Stop timers and listeners; call from the plugin's effect disposer. */
			dispose() {
				this.listeners.clear();
				this.stop();
				this.state = EMPTY;
			}
			start() {
				if (this.started) return;
				this.started = true;
				this.refresh();
				this.timer = setInterval(() => {
					this.refresh();
				}, this.intervalMs);
				if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
					this.focusListener = () => {
						this.refresh();
					};
					window.addEventListener("focus", this.focusListener);
				}
			}
			stop() {
				if (!this.started) return;
				this.started = false;
				if (this.timer !== void 0) {
					clearInterval(this.timer);
					this.timer = void 0;
				}
				if (this.focusListener !== void 0 && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
					window.removeEventListener("focus", this.focusListener);
					this.focusListener = void 0;
				}
			}
			emit() {
				for (const listener of [...this.listeners]) try {
					listener();
				} catch {}
			}
		};
		/** Shared, framework-agnostic open/close state for a single New Subagent dialog. */
		var SubagentDialogController = class {
			state = null;
			listeners = /* @__PURE__ */ new Set();
			getSnapshot = () => this.state;
			subscribe = (listener) => {
				this.listeners.add(listener);
				return () => {
					this.listeners.delete(listener);
				};
			};
			open(request) {
				this.state = request;
				this.emit();
			}
			close() {
				if (this.state === null) return;
				this.state = null;
				this.emit();
			}
			emit() {
				for (const listener of [...this.listeners]) try {
					listener();
				} catch {}
			}
		};
		//#endregion
		//#region src/client/transport.ts
		const API_PREFIX = "/plugins/monozx-subagent-manager/api";
		/** Typed browser client for the Subagent operations. */
		var SubagentApiClient = class {
			baseUrl;
			fetcher;
			constructor(baseUrl = typeof location === "undefined" ? "" : location.origin, fetcher = (input, init) => fetch(input, init)) {
				this.baseUrl = baseUrl;
				this.fetcher = fetcher;
			}
			list() {
				return this.post("list", {});
			}
			start(request) {
				return this.post("start", request);
			}
			stop(id) {
				return this.post("stop", { id });
			}
			retry(id, request = {}) {
				return this.post("retry", {
					id,
					...request
				});
			}
			archive(id) {
				return this.post("archive", { id });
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
		* Mount the Subagent Client surfaces. `slots` and `locale` are required by the
		* compat manifest; `uiWorkspace` is optional. Subagent-specific facts attach to
		* native Subagents rows instead of creating a second subagent list.
		* @compat-feature subagent-ui
		*/
		function mountSubagentManagerUi(ctx) {
			for (const [locale, dictionary] of Object.entries({
				zh,
				en
			})) ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `subagent: ${locale} copy`);
			const bound = ctx.locale.bind(NS);
			const t = (key, values) => format(bound(key), values);
			const store = new SubagentClientStore(new SubagentApiClient());
			const dialogs = new SubagentDialogController();
			ctx.effect(() => () => store.dispose(), "subagent: client store");
			ctx.effect(() => ctx.slots.inject("conversation.session.panel.activity.item.details", () => ctx.slots.register({
				name: "conversation.session.panel.activity.item.details",
				key: "subagents",
				inject: () => ({
					store,
					t
				})
			}, SubagentRowDetails)), "subagent: native Subagents row details");
			ctx.effect(() => ctx.slots.inject("sidebar.session.row.trailing", () => ctx.slots.register({
				name: "sidebar.session.row.trailing",
				id: "monozx.subagent.count",
				order: 50,
				inject: () => ({
					store,
					t
				})
			}, SubagentRowBadge)), "subagent: Session row badge");
			ctx.effect(() => ctx.slots.inject("sidebar.workspaces.session.row.action", () => ctx.slots.register({
				name: "sidebar.workspaces.session.row.action",
				id: "monozx.subagent.start",
				order: 300,
				inject: () => ({
					dialogs,
					t
				})
			}, SubagentStartAction)), "subagent: Session row start action");
			ctx.effect(() => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
				name: "conversation.input.left",
				id: "monozx.subagent.new",
				order: 50,
				inject: () => ({
					dialogs,
					t
				})
			}, SubagentComposerButton)), "subagent: composer trigger");
			ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "monozx.subagent.new",
				order: 200,
				inject: () => ({
					store,
					dialogs,
					t
				})
			}, SubagentOverlay)), "subagent: New Subagent dialog");
		}
		//#endregion
		//#region src/client/compat.client.ts
		const compat = defineCompat({ features: { "subagent-ui": {
			policy: "optional",
			mount: mountSubagentManagerUi,
			requires: ["slots", "locale"],
			capabilities: { "required": {
				"slots": ["inject", "register"],
				"locale": ["register", "bind"]
			} }
		} } });
		//#endregion
		//#region src/client/index.tsx
		/**
		* Browser entry: mount the Subagent UI feature through the compatibility gate.
		* The Host remains usable without the optional workspace navigation service;
		* only opening a Subagent's native conversation degrades.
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
