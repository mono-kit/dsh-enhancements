import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Service } from "@deepseek-ai/cordis";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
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
//#region src/errors.ts
/** One structured Subagent failure with a stable code for tools and HTTP routes. */
var SubagentManagerError = class extends Error {
	code;
	details;
	constructor(code, message, details) {
		super(message);
		this.code = code;
		this.details = details;
		this.name = "SubagentManagerError";
	}
};
//#endregion
//#region src/prompt.ts
/** Render the first message sent to a Subagent child. */
function buildSubagentPrompt(input) {
	const sections = [
		`You are Subagent ${input.name}, dispatched by coordinator session ${input.coordinatorSessionId}.`,
		...input.dispatchId === void 0 ? [] : [`Dispatch id: ${input.dispatchId}.`],
		input.worktreePath === null ? "Work in the project directory you inherited from the coordinator." : `Your assigned worktree is ${input.worktreePath}. Work only inside this checkout.`,
		`Task title: ${input.title}`,
		`Task:\n${input.task}`,
		"The coordinator tracks this dispatch and its shared task state automatically; focus on the work and do not manage the task board yourself."
	];
	sections.push("Use send_message to reach the coordinator if you are blocked. Put the final result in your last message; completion is delivered automatically.");
	return sections.join("\n\n");
}
//#endregion
//#region src/store.ts
/** Durable local SubagentRecord storage. The record is plugin-owned; conversations stay in Session logs. */
function isRecord(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
	const record = value;
	return typeof record.id === "string" && typeof record.coordinatorSessionId === "string" && typeof record.childSessionId === "string" && typeof record.name === "string" && typeof record.title === "string" && typeof record.task === "string" && (record.worktreePath === null || typeof record.worktreePath === "string") && (record.taskId === null || typeof record.taskId === "string") && typeof record.provider === "string" && typeof record.status === "string" && typeof record.createdAt === "number";
}
/**
* Synchronous JSON store guarded by atomic temp-file renames. Subagent starts
* happen on the Host event loop and the file is small; synchronous writes
* keep a start/settle race from persisting state out of order.
*/
var SubagentRecordStore = class {
	records = /* @__PURE__ */ new Map();
	filePath;
	warning = null;
	constructor(filePath) {
		this.filePath = filePath;
		this.load();
	}
	/** Read the last load warning, if the state file was unreadable or corrupt. */
	getWarning() {
		return this.warning;
	}
	/** All records, oldest first. */
	all() {
		return [...this.records.values()].sort((left, right) => left.createdAt - right.createdAt);
	}
	/** Read one record by dispatch id. */
	get(id) {
		return this.records.get(id);
	}
	/** Insert or replace a record and persist atomically. */
	put(record) {
		this.records.set(record.id, record);
		this.persist();
	}
	load() {
		if (!existsSync(this.filePath)) return;
		try {
			const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
			if (parsed.version !== 1 || !Array.isArray(parsed.subagents)) throw new Error("unsupported Subagent store format");
			for (const record of parsed.subagents) {
				if (!isRecord(record)) throw new Error("invalid Subagent record in store");
				this.records.set(record.id, record);
			}
		} catch (error) {
			this.records.clear();
			this.warning = `subagent: could not read ${this.filePath}: ${error instanceof Error ? error.message : String(error)}`;
		}
	}
	persist() {
		mkdirSync(dirname(this.filePath), { recursive: true });
		const temporary = `${this.filePath}.${process.pid}.tmp`;
		const data = {
			version: 1,
			subagents: this.all()
		};
		writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, "utf8");
		renameSync(temporary, this.filePath);
	}
};
//#endregion
//#region src/service.ts
/**
* Subagent Host service.
*
* A Subagent is a native continuable subagent child plus one plugin-owned
* SubagentRecord. Native subagent events own execution state; this service owns
* the dispatch identity, optional worktree reservation/cwd and optional
* Agent Teams task id. It also registers the `start_subagent` / `list_subagents`
* agent tools and the owner-authenticated same-origin route for the Client.
*
* @upstream-gap subagent-worktree-dispatch
*/
/** Authenticated same-origin route prefix used by the Client half. */
const HTTP_ROUTE_PREFIX = "/plugins/monozx-subagent-manager/api";
/** Host service behind the Subagent tools, route and Client activity. */
var SubagentManagerService = class extends Service {
	static inject = [
		"tools",
		"subagents",
		"agents"
	];
	host;
	store;
	/** Exact live activation handles while a child is starting or running. */
	activations = /* @__PURE__ */ new Map();
	/** Serialized Agent Teams synchronization per SubagentRecord. */
	teamSyncs = /* @__PURE__ */ new Map();
	constructor(ctx) {
		super(ctx, "subagentManager");
		this.host = ctx;
		this.store = new SubagentRecordStore(join(defaultSubagentManagerStateDirectory(), "subagents.json"));
		const warning = this.store.getWarning();
		if (warning !== null) this.host.logger?.warn(warning);
	}
	[Service.init]() {
		this.reconcileOrphans();
		this.host.effect(() => this.host.tools.register(this.startSubagentTool()), "subagent: start_subagent tool");
		this.host.effect(() => this.host.tools.register(this.listSubagentsTool()), "subagent: list_subagents tool");
		this.host.effect(() => this.host.tools.register(this.stopSubagentTool()), "subagent: stop_subagent tool");
		this.host.effect(() => this.host.tools.register(this.retrySubagentTool()), "subagent: retry_subagent tool");
		this.host.effect(() => this.host.tools.register(this.archiveSubagentTool()), "subagent: archive_subagent tool");
		this.host.effect(() => this.host.on("subagent/start", (info) => this.handleSubagentEvent(info, "start")), "subagent: native subagent start events");
		this.host.effect(() => this.host.on("subagent/end", (info) => this.handleSubagentEvent(info, "end")), "subagent: native subagent end events");
		const registerHttp = (scope) => {
			const webServer = scope.get("webServer");
			if (webServer === void 0) return;
			scope.effect(() => webServer.register({
				kind: "prefix",
				path: HTTP_ROUTE_PREFIX,
				auth: "required",
				handler: (req, res, peer) => this.handleHttp(req, res, peer)
			}), "subagent: authenticated HTTP API");
		};
		const hostWithInject = this.host;
		if (typeof hostWithInject.inject === "function") hostWithInject.inject(["webServer"], registerHttp);
		else registerHttp(this.host);
	}
	/**
	* Start a Subagent for an explicit live Agent. Agent tools pass `exec.agent`;
	* the HTTP route resolves the Agent from `coordinatorSessionId`.
	*/
	async startForAgent(parent, request, signal) {
		const task = requiredText(request.task, "task");
		const name = request.name === void 0 ? `subagent-${randomUUID().slice(0, 8)}` : validateName(request.name);
		const title = request.title === void 0 || request.title.trim().length === 0 ? firstLine(task).slice(0, 80) : request.title.trim().slice(0, 80);
		const worktree = request.worktree === void 0 || request.worktree.trim().length === 0 ? null : request.worktree.trim();
		const agentPreset = request.agentPreset === void 0 || request.agentPreset.trim().length === 0 ? void 0 : request.agentPreset.trim();
		const provider = this.resolveProvider(request.provider, agentPreset);
		const id = `subagent-${randomUUID()}`;
		const childSessionId = `session-${randomUUID()}`;
		const createdAt = Date.now();
		let record = {
			id,
			coordinatorSessionId: parent.id,
			childSessionId,
			name,
			title: title || name,
			task,
			worktreePath: worktree,
			taskId: null,
			provider,
			...agentPreset === void 0 ? {} : { agentPreset },
			status: "starting",
			taskStatus: "pending",
			attempt: request.attempt ?? 1,
			...request.retryOf === void 0 ? {} : { retryOf: request.retryOf },
			createdAt
		};
		this.store.put(record);
		let reservation = null;
		try {
			const worktreeManager = worktree === null ? void 0 : this.host.get("worktreeManager");
			if (worktree !== null) {
				if (worktreeManager === void 0) throw new SubagentManagerError("subagent-manager/worktree-unavailable", "start_subagent needs @monozx/dsh-worktree-manager to place a Subagent in a worktree");
				reservation = (await worktreeManager.place({
					path: worktree,
					owner: id,
					label: title || name,
					sessionId: childSessionId
				})).reservation;
			}
			const agentTeams = this.host.get("agentTeams");
			if (request.trackTask !== false && agentTeams !== void 0 && agentTeams.isEnabled(parent)) try {
				const created = await agentTeams.createTask(parent, {
					subject: title || name,
					description: task
				}, signal);
				record = this.updateRecord(id, { taskId: String(created.id) }) ?? record;
			} catch (error) {
				this.host.logger?.warn(`subagent: could not create shared task: ${errorText(error)}`);
			}
			const prompt = buildSubagentPrompt({
				dispatchId: record.id,
				name,
				coordinatorSessionId: parent.id,
				task,
				title: record.title,
				worktreePath: worktree
			});
			const activation = await this.host.subagents.startActivation({
				provider,
				parent,
				childId: childSessionId,
				...worktree === null ? {} : { cwd: worktree },
				name,
				label: record.title,
				...agentPreset === void 0 ? {} : { agentPreset },
				prompt: [{
					type: "text",
					text: prompt
				}],
				delivery: "parent",
				signal: signal ?? new AbortController().signal
			});
			const afterStart = this.store.get(id);
			if (afterStart !== void 0 && (afterStart.status === "starting" || afterStart.status === "running")) this.activations.set(id, activation);
			if (afterStart !== void 0 && afterStart.status === "starting") record = this.updateRecord(id, {
				status: "running",
				taskStatus: "in_progress",
				startedAt: Date.now(),
				name: activation.name
			}) ?? record;
			else if (afterStart !== void 0) record = this.updateRecord(id, { name: activation.name }) ?? afterStart;
			await this.queueTeamSync(id);
			return await this.toRow(this.store.get(id) ?? record, void 0);
		} catch (error) {
			if (reservation !== null) {
				const manager = this.host.get("worktreeManager");
				try {
					await manager?.releaseReservation({
						path: reservation.path,
						id: reservation.id,
						owner: id
					});
				} catch (releaseError) {
					this.host.logger?.warn(`subagent: could not release reservation: ${errorText(releaseError)}`);
				}
			}
			const message = errorText(error);
			const current = this.store.get(id);
			if (current !== void 0 && (current.status === "starting" || current.status === "running")) this.updateRecord(id, {
				status: "failed",
				taskStatus: "failed",
				settledAt: Date.now(),
				error: message
			});
			this.activations.delete(id);
			await this.queueTeamSync(id);
			if (error instanceof SubagentManagerError) throw error;
			throw new SubagentManagerError("subagent-manager/start-failed", message);
		}
	}
	/** Start a Subagent from the same-origin Client API using the coordinator's live Agent. */
	async start(request, signal) {
		const coordinatorSessionId = requiredText(request.coordinatorSessionId, "coordinatorSessionId");
		const parent = this.host.agents.get(coordinatorSessionId);
		if (parent === void 0) throw new SubagentManagerError("subagent-manager/coordinator-not-live", `coordinator session "${coordinatorSessionId}" has no live Agent`);
		return await this.startForAgent(parent, request, signal);
	}
	/** Read one Subagent by dispatch id. */
	async get(id, signal) {
		const record = this.store.get(id);
		return record === void 0 ? null : await this.toRow(record, signal);
	}
	/**
	* Hard-stop one starting or running Subagent. Uses the activation handle
	* captured at start so the native activation is disposed and any worktree
	* lease it owns can be released; a soft turn interrupt remains the native
	* subagent control tool's job.
	*/
	async stop(id, signal) {
		signal?.throwIfAborted();
		const record = this.requireRecord(id);
		if (record.status !== "starting" && record.status !== "running") throw new SubagentManagerError("subagent-manager/not-active", `SubagentRecord "${record.id}" is ${record.status} and cannot be stopped`);
		const activation = this.activations.get(record.id);
		let stopped = false;
		if (activation?.dispose !== void 0) try {
			await activation.dispose();
			stopped = true;
			this.activations.delete(record.id);
		} catch (error) {
			throw new SubagentManagerError("subagent-manager/stop-failed", errorText(error));
		}
		if (!stopped) {
			if (this.host.subagents.interrupt === void 0) throw new SubagentManagerError("subagent-manager/stop-unavailable", "the native subagent runtime offers no dispose or interrupt control");
			try {
				this.host.subagents.interrupt(record.childSessionId, { kind: "user" });
			} catch (error) {
				throw new SubagentManagerError("subagent-manager/stop-failed", errorText(error));
			}
		}
		const current = this.store.get(record.id);
		if (current !== void 0 && (current.status === "starting" || current.status === "running")) this.updateRecord(record.id, {
			status: "canceled",
			taskStatus: "canceled",
			settledAt: Date.now(),
			stopReason: "canceled",
			error: "Canceled by the coordinator"
		});
		await this.queueTeamSync(record.id);
		return await this.toRow(this.store.get(record.id) ?? record, signal);
	}
	/**
	* Start a new native child for a settled SubagentRecord. The new record
	* links to the old one with `retryOf` and an incremented attempt; an omitted
	* worktree reuses the original assignment when it is still idle.
	*/
	async retry(id, request = {}, signal) {
		signal?.throwIfAborted();
		const original = this.requireRecord(id);
		if (original.status === "starting" || original.status === "running") throw new SubagentManagerError("subagent-manager/not-settled", `SubagentRecord "${original.id}" is still ${original.status}; stop or wait for it before retrying`);
		const parent = this.host.agents.get(original.coordinatorSessionId);
		if (parent === void 0) throw new SubagentManagerError("subagent-manager/coordinator-not-live", `coordinator session "${original.coordinatorSessionId}" has no live Agent`);
		const worktree = request.worktree !== void 0 ? request.worktree : original.worktreePath ?? void 0;
		return await this.startForAgent(parent, {
			task: original.task,
			title: original.title,
			...request.name === void 0 ? {} : { name: request.name },
			...worktree === void 0 ? {} : { worktree },
			...original.agentPreset === void 0 ? {} : { agentPreset: original.agentPreset },
			retryOf: original.id,
			attempt: (original.attempt ?? 1) + 1
		}, signal);
	}
	/** Hide a settled record from list views without touching its Session, logs or worktree. */
	async archive(id) {
		const record = this.requireRecord(id);
		if (record.status === "starting" || record.status === "running") throw new SubagentManagerError("subagent-manager/not-settled", `SubagentRecord "${record.id}" is still ${record.status}; stop it before archiving`);
		if (record.archivedAt !== void 0) return await this.toRow(record);
		const updated = this.updateRecord(record.id, { archivedAt: Date.now() }) ?? record;
		return await this.toRow(updated);
	}
	/** List Subagent records and the idle worktrees available to a new Subagent. */
	async list(request = {}, signal) {
		signal?.throwIfAborted();
		const records = this.store.all().filter((record) => (request.includeArchived === true || record.archivedAt === void 0) && (request.coordinatorSessionId === void 0 || record.coordinatorSessionId === request.coordinatorSessionId));
		const subagents = await Promise.all(records.map((record) => this.toRow(record, signal)));
		let worktrees = [];
		let worktreeManagerAvailable = false;
		let worktreeError;
		const manager = this.host.get("worktreeManager");
		if (manager !== void 0) {
			worktreeManagerAvailable = true;
			try {
				worktrees = (await manager.list({}, signal)).worktrees.flatMap((row) => {
					if (row.missing || row.locked || row.error !== null || row.holders.length > 0 || row.reservation !== null) return [];
					return [{
						path: row.path,
						branch: row.branch,
						repositoryName: row.repositoryName,
						dirtyFiles: row.dirty?.files ?? 0,
						ahead: row.ahead,
						behind: row.behind
					}];
				});
			} catch (error) {
				worktreeError = errorText(error);
			}
		}
		return {
			subagents,
			worktrees,
			worktreeManagerAvailable,
			...worktreeError === void 0 ? {} : { worktreeError },
			generatedAt: Date.now()
		};
	}
	resolveProvider(requested, agentPreset) {
		const candidates = [
			requested,
			process.env.DSH_SUBAGENT_MANAGER_PROVIDER,
			"spawn",
			"fork"
		].filter((value) => typeof value === "string" && value.length > 0);
		const seen = /* @__PURE__ */ new Set();
		for (const name of candidates) {
			if (seen.has(name)) continue;
			seen.add(name);
			const getProvider = this.host.subagents.getProvider;
			const provider = getProvider === void 0 ? void 0 : this.host.subagents.getProvider?.(name);
			if (getProvider !== void 0 && provider === void 0) continue;
			if (provider !== void 0) {
				if (provider.continuable !== true) continue;
				if (agentPreset !== void 0 && provider.capabilities?.agentPreset !== true) continue;
			}
			return name;
		}
		throw new SubagentManagerError("subagent-manager/provider-unavailable", "start_subagent needs a registered continuable in-process subagent provider (for example \"spawn\")");
	}
	reconcileOrphans() {
		for (const record of this.store.all()) {
			if (record.status !== "starting" && record.status !== "running") continue;
			if (this.host.agents.get(record.childSessionId) !== void 0) continue;
			this.updateRecord(record.id, {
				status: "canceled",
				taskStatus: "canceled",
				settledAt: Date.now(),
				stopReason: "interrupted",
				error: "interrupted before the Subagent settled"
			});
			this.queueTeamSync(record.id);
		}
	}
	handleSubagentEvent(input, kind) {
		if (input === null || typeof input !== "object") return;
		const wrapper = input;
		const info = wrapper.info !== void 0 && wrapper.info !== null && typeof wrapper.info === "object" ? wrapper.info : wrapper;
		const childId = typeof info.id === "string" ? info.id : typeof info.childId === "string" ? info.childId : void 0;
		if (childId === void 0) return;
		const record = this.store.all().find((candidate) => candidate.childSessionId === childId);
		if (record === void 0) return;
		if (kind === "start") {
			this.updateRecord(record.id, {
				status: "running",
				taskStatus: "in_progress",
				startedAt: Date.now(),
				settledAt: void 0,
				error: void 0,
				stopReason: void 0,
				resultSummary: void 0
			});
			this.queueTeamSync(record.id);
			return;
		}
		const stopReason = typeof info.stopReason === "string" ? info.stopReason : "error";
		const status = stopReason === "completed" ? "done" : stopReason === "aborted" ? "canceled" : "failed";
		const resultSummary = summaryFromContent(info.lastAssistantMessage);
		this.activations.delete(record.id);
		this.updateRecord(record.id, {
			status,
			taskStatus: taskStatusOfRecordStatus(status),
			settledAt: Date.now(),
			stopReason,
			...status === "failed" ? { error: `Subagent stopped: ${stopReason}` } : {},
			...resultSummary === void 0 ? {} : { resultSummary }
		});
		this.queueTeamSync(record.id);
	}
	queueTeamSync(id) {
		const next = (this.teamSyncs.get(id) ?? Promise.resolve()).then(() => this.syncTeamTask(id), () => this.syncTeamTask(id)).catch((error) => {
			this.host.logger?.warn(`subagent: could not sync shared task for ${id}: ${errorText(error)}`);
		});
		this.teamSyncs.set(id, next);
		next.then(() => {
			if (this.teamSyncs.get(id) === next) this.teamSyncs.delete(id);
		});
		return next;
	}
	/** Mirror the plugin-owned task state into an Agent Teams task when one exists. */
	async syncTeamTask(id) {
		const record = this.store.get(id);
		if (record === void 0 || record.taskId === null) return;
		const teams = this.host.get("agentTeams");
		if (teams?.getTask === void 0 || teams.updateTask === void 0) return;
		const lead = this.host.agents.get(record.coordinatorSessionId);
		if (lead === void 0) return;
		const taskId = record.taskId;
		let task = await teams.getTask(lead, taskId);
		if (task.status === "deleted") return;
		switch (record.taskStatus ?? taskStatusOfRecordStatus(record.status)) {
			case "in_progress":
				if (task.status === "completed") {
					task = await teams.updateTask(lead, {
						taskId,
						expectedRevision: task.revision,
						action: "reopen"
					});
					if (task.status === "pending") await teams.updateTask(lead, {
						taskId,
						expectedRevision: task.revision,
						action: "reassign",
						owner: record.childSessionId
					});
				} else if (task.status === "pending") await teams.updateTask(lead, {
					taskId,
					expectedRevision: task.revision,
					action: "reassign",
					owner: record.childSessionId
				});
				break;
			case "completed":
				if (task.status === "pending") task = await teams.updateTask(lead, {
					taskId,
					expectedRevision: task.revision,
					action: "reassign",
					owner: record.childSessionId
				});
				if (task.status === "in_progress") await teams.updateTask(lead, {
					taskId,
					expectedRevision: task.revision,
					action: "complete"
				});
				break;
			case "failed":
			case "canceled":
				await teams.updateTask(lead, {
					taskId,
					expectedRevision: task.revision,
					action: "delete"
				});
				break;
			default: break;
		}
	}
	updateRecord(id, patch) {
		const current = this.store.get(id);
		if (current === void 0) return void 0;
		const next = { ...current };
		for (const [key, value] of Object.entries(patch)) if (value === void 0) delete next[key];
		else next[key] = value;
		const record = next;
		this.store.put(record);
		return record;
	}
	async toRow(record, signal) {
		let state = record.status;
		let pendingInput = [];
		if (record.status === "starting" || record.status === "running") {
			const controller = this.host.get("sessionController");
			if (controller?.state !== void 0) try {
				const live = await controller.state({ sessionId: record.childSessionId }, signal ?? new AbortController().signal);
				pendingInput = live.pendingInput ?? [];
				state = pendingInput.length > 0 ? "attention" : live.running === true ? "running" : record.status;
			} catch {}
		}
		return {
			...record,
			taskStatus: record.taskStatus ?? taskStatusOfRecordStatus(record.status),
			state,
			active: state === "starting" || state === "running" || state === "attention",
			...pendingInput.length === 0 ? {} : { pendingInput }
		};
	}
	requireRecord(id) {
		const key = requiredText(id, "id");
		const record = this.store.get(key);
		if (record === void 0) throw new SubagentManagerError("subagent-manager/not-found", `SubagentRecord "${key}" was not found`);
		return record;
	}
	requireOwnedRecord(caller, id) {
		const record = this.requireRecord(id);
		if (record.coordinatorSessionId !== caller.id) throw new SubagentManagerError("subagent-manager/not-found", `SubagentRecord "${record.id}" was not dispatched by this Session`);
		return record;
	}
	async handleHttp(req, res, peer) {
		try {
			if (peer?.principal?.kind !== "owner") {
				respondJson(res, 403, {
					ok: false,
					error: {
						code: "forbidden",
						message: "subagent API requires the host owner"
					}
				});
				return;
			}
			const action = new URL(req.url ?? "/", "http://subagent.invalid").pathname.slice(36).replace(/^\/+/u, "");
			if (req.method !== "POST") {
				respondJson(res, 405, {
					ok: false,
					error: {
						code: "method-not-allowed",
						message: "POST is required"
					}
				});
				return;
			}
			const body = await readJsonObject(req);
			let value;
			switch (action) {
				case "list": {
					const coordinatorSessionId = optionalString(body.coordinatorSessionId, "coordinatorSessionId");
					const includeArchived = optionalBoolean(body.includeArchived, "includeArchived");
					value = await this.list({
						...coordinatorSessionId === void 0 ? {} : { coordinatorSessionId },
						...includeArchived === void 0 ? {} : { includeArchived }
					});
					break;
				}
				case "start": {
					const coordinatorSessionId = requiredString(body.coordinatorSessionId, "coordinatorSessionId");
					const task = requiredString(body.task, "task");
					const title = optionalString(body.title, "title");
					const name = optionalString(body.name, "name");
					const worktree = optionalString(body.worktree, "worktree");
					const agentPreset = optionalString(body.agentPreset, "agentPreset");
					const trackTask = optionalBoolean(body.trackTask, "trackTask");
					value = await this.start({
						coordinatorSessionId,
						task,
						...title === void 0 ? {} : { title },
						...name === void 0 ? {} : { name },
						...worktree === void 0 ? {} : { worktree },
						...agentPreset === void 0 ? {} : { agentPreset },
						...trackTask === void 0 ? {} : { trackTask }
					});
					break;
				}
				case "stop":
					value = await this.stop(requiredString(body.id, "id"));
					break;
				case "retry": {
					const id = requiredString(body.id, "id");
					const worktree = optionalString(body.worktree, "worktree");
					const name = optionalString(body.name, "name");
					value = await this.retry(id, {
						...worktree === void 0 ? {} : { worktree },
						...name === void 0 ? {} : { name }
					});
					break;
				}
				case "archive":
					value = await this.archive(requiredString(body.id, "id"));
					break;
				default:
					respondJson(res, 404, {
						ok: false,
						error: {
							code: "not-found",
							message: `unknown subagent API action: ${action}`
						}
					});
					return;
			}
			respondJson(res, 200, {
				ok: true,
				value
			});
		} catch (error) {
			if (error instanceof SubagentManagerError) {
				respondJson(res, 200, {
					ok: false,
					error: {
						code: error.code,
						message: error.message,
						...error.details === void 0 ? {} : { details: error.details }
					}
				});
				return;
			}
			if (error instanceof TypeError || error instanceof SyntaxError) {
				respondJson(res, 400, {
					ok: false,
					error: {
						code: "invalid-argument",
						message: error.message
					}
				});
				return;
			}
			this.host.logger?.warn(`subagent: HTTP API request failed: ${errorText(error)}`);
			respondJson(res, 500, {
				ok: false,
				error: {
					code: "internal",
					message: errorText(error)
				}
			});
		}
	}
	startSubagentTool() {
		const self = this;
		return defineTool({
			name: "start_subagent",
			description: "Start a tracked Subagent on a native continuable subagent. Use it for a substantial independently verifiable task that should be tracked as a Subagent, optionally in an isolated existing worktree. Ordinary research or quick one-off delegation should use the native subagent tools instead. Returns a SubagentRecord; native completion notices and send_message handle follow-up.",
			parameters: {
				task: {
					type: "string",
					required: true,
					description: "Complete task brief delivered to the Subagent as its first message."
				},
				title: {
					type: "string",
					description: "Optional short label for the Subagent and its shared task."
				},
				name: {
					type: "string",
					description: "Optional native subagent name: lowercase letters, digits and hyphens, starting with a letter; defaults to subagent-<id>."
				},
				worktree: {
					type: "string",
					description: "Optional existing idle worktree directory. The plugin reserves it and starts the Subagent with that cwd. Omit to inherit the coordinator project directory."
				},
				agentPreset: {
					type: "string",
					description: "Optional independent Agent preset supported by the in-process subagent provider."
				},
				trackTask: {
					type: "boolean",
					description: "Create an Agent Teams shared task when Team mode is enabled; defaults to true."
				}
			},
			output: jsonOutput(),
			async execute(args, exec) {
				try {
					const caller = exec.agent;
					if (caller === void 0) throw new SubagentManagerError("subagent-manager/invalid-argument", "start_subagent requires a calling Agent");
					return asJson({
						ok: true,
						subagent: await self.startForAgent(caller, {
							task: args.task,
							...args.title === void 0 ? {} : { title: args.title },
							...args.name === void 0 ? {} : { name: args.name },
							...args.worktree === void 0 ? {} : { worktree: args.worktree },
							...args.agentPreset === void 0 ? {} : { agentPreset: args.agentPreset },
							...args.trackTask === void 0 ? {} : { trackTask: args.trackTask }
						}, exec.signal)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	listSubagentsTool() {
		const self = this;
		return defineTool({
			name: "list_subagents",
			description: "List SubagentRecords dispatched by this calling Session (the calling Agent identity), with their live Subagent state. The list includes the dispatch id, child session id, name, worktree and shared task; it does not include the conversation history.",
			parameters: {},
			output: jsonOutput(),
			async execute(_args, exec) {
				try {
					const caller = exec.agent;
					if (caller === void 0) throw new SubagentManagerError("subagent-manager/invalid-argument", "list_subagents requires a calling Agent");
					return asJson({
						ok: true,
						subagents: (await self.list({ coordinatorSessionId: caller.id }, exec.signal)).subagents
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	stopSubagentTool() {
		const self = this;
		return defineTool({
			name: "stop_subagent",
			description: "Hard-stop a tracked Subagent dispatched by this calling Session. The current native activation is disposed and the record becomes canceled; the native interrupt_agent control remains available for a soft turn interrupt.",
			parameters: { id: {
				type: "string",
				required: true,
				description: "Dispatch id returned by start_subagent or list_subagents."
			} },
			output: jsonOutput(),
			async execute(args, exec) {
				try {
					const caller = exec.agent;
					if (caller === void 0) throw new SubagentManagerError("subagent-manager/invalid-argument", "stop_subagent requires a calling Agent");
					const record = self.requireOwnedRecord(caller, args.id);
					return asJson({
						ok: true,
						subagent: await self.stop(record.id, exec.signal)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	retrySubagentTool() {
		const self = this;
		return defineTool({
			name: "retry_subagent",
			description: "Retry a settled tracked Subagent dispatched by this calling Session. Creates a new child and a new SubagentRecord linked with retryOf, reusing the original worktree when no replacement is given. Use stop_subagent first for a running child.",
			parameters: {
				id: {
					type: "string",
					required: true,
					description: "Dispatch id of the settled SubagentRecord to retry."
				},
				worktree: {
					type: "string",
					description: "Optional replacement idle worktree directory; an empty string retries without worktree placement."
				},
				name: {
					type: "string",
					description: "Optional native name for the new child; defaults to a generated name."
				}
			},
			output: jsonOutput(),
			async execute(args, exec) {
				try {
					const caller = exec.agent;
					if (caller === void 0) throw new SubagentManagerError("subagent-manager/invalid-argument", "retry_subagent requires a calling Agent");
					const record = self.requireOwnedRecord(caller, args.id);
					return asJson({
						ok: true,
						subagent: await self.retry(record.id, {
							...args.worktree === void 0 ? {} : { worktree: args.worktree },
							...args.name === void 0 ? {} : { name: args.name }
						}, exec.signal)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	archiveSubagentTool() {
		const self = this;
		return defineTool({
			name: "archive_subagent",
			description: "Archive a settled tracked Subagent dispatched by this calling Session so it no longer appears in list_subagents or Client list views. The native Session, logs and worktree are not deleted.",
			parameters: { id: {
				type: "string",
				required: true,
				description: "Dispatch id of the settled SubagentRecord to archive."
			} },
			output: jsonOutput(),
			async execute(args, exec) {
				try {
					const caller = exec.agent;
					if (caller === void 0) throw new SubagentManagerError("subagent-manager/invalid-argument", "archive_subagent requires a calling Agent");
					const record = self.requireOwnedRecord(caller, args.id);
					return asJson({
						ok: true,
						subagent: await self.archive(record.id)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
};
/** Default local state directory: under the DSH home when known, otherwise `~/.dsh`. */
function defaultSubagentManagerStateDirectory() {
	const override = process.env.DSH_SUBAGENT_MANAGER_STATE_DIR;
	if (override !== void 0 && override.length > 0) return override;
	const profileDir = process.env.DSH_PROFILE_DIR;
	return join(process.env.DSH_HOME ?? (profileDir !== void 0 && profileDir.length > 0 ? dirname(dirname(profileDir)) : void 0) ?? join(homedir(), ".dsh"), "subagent-manager");
}
function taskStatusOfRecordStatus(status) {
	switch (status) {
		case "done": return "completed";
		case "failed": return "failed";
		case "canceled": return "canceled";
		case "running": return "in_progress";
		default: return "pending";
	}
}
function summaryFromContent(content) {
	if (!Array.isArray(content)) return void 0;
	const text = content.flatMap((block) => {
		if (block === null || typeof block !== "object") return [];
		const candidate = block;
		return candidate.type === "text" && typeof candidate.text === "string" ? [candidate.text] : [];
	}).join("\n").trim();
	if (text.length === 0) return void 0;
	return text.length > 4e3 ? `${text.slice(0, 4e3)}…` : text;
}
function validateName(value) {
	const name = value.trim();
	if (!/^[a-z][a-z0-9-]{0,31}$/u.test(name) || name === "lead") throw new SubagentManagerError("subagent-manager/invalid-name", "Subagent name must start with a lowercase letter and contain only lowercase letters, digits and hyphens (1–32 characters); \"lead\" is reserved");
	return name;
}
function requiredText(value, name) {
	if (typeof value !== "string" || value.trim().length === 0) throw new SubagentManagerError("subagent-manager/invalid-argument", `${name} must be a non-empty string`);
	return value.trim();
}
function firstLine(value) {
	return value.split(/\r?\n/u)[0]?.trim() ?? "";
}
function errorText(error) {
	return error instanceof Error ? error.message : String(error);
}
function asJson(value) {
	return JSON.parse(JSON.stringify(value));
}
function jsonOutput() {
	return {
		schema: { type: "json" },
		render: (_args, value) => [{
			type: "text",
			text: JSON.stringify(value)
		}]
	};
}
function failureResult(error) {
	if (error instanceof SubagentManagerError) return asJson({
		ok: false,
		error: {
			code: error.code,
			message: error.message,
			...error.details === void 0 ? {} : { details: error.details }
		}
	});
	return asJson({
		ok: false,
		error: {
			code: "internal",
			message: errorText(error)
		}
	});
}
async function readJsonObject(req) {
	const chunks = [];
	let bytes = 0;
	for await (const chunk of req) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		bytes += buffer.length;
		if (bytes > 1024 * 1024) throw new TypeError("request body exceeds 1 MiB");
		chunks.push(buffer);
	}
	if (bytes === 0) return {};
	const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new TypeError("request body must be a JSON object");
	return parsed;
}
function requiredString(value, name) {
	if (typeof value !== "string" || value.length === 0) throw new TypeError(`${name} must be a non-empty string`);
	return value;
}
function optionalString(value, name) {
	if (value === void 0) return void 0;
	if (typeof value !== "string") throw new TypeError(`${name} must be a string`);
	return value;
}
function optionalBoolean(value, name) {
	if (value === void 0) return void 0;
	if (typeof value !== "boolean") throw new TypeError(`${name} must be a boolean`);
	return value;
}
function respondJson(res, status, payload) {
	if (res.headersSent) {
		res.destroy();
		return;
	}
	const text = JSON.stringify(payload);
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"content-length": Buffer.byteLength(text),
		"cache-control": "no-store"
	});
	res.end(text);
}
//#endregion
//#region src/mount.ts
/**
* Register the Subagent Host service on the plugin context.
* @compat-feature subagent-host
*/
function mountSubagentManagerHost(ctx) {
	ctx.plugin(SubagentManagerService);
}
//#endregion
//#region src/compat.host.ts
const compat = defineCompat({ features: { "subagent-host": {
	policy: "optional",
	mount: mountSubagentManagerHost,
	requires: [
		"tools",
		"subagents",
		"agents"
	],
	capabilities: {
		"required": {
			"tools": ["register"],
			"subagents": ["startActivation"],
			"agents": ["get"]
		},
		"optional": {
			"subagents": ["interrupt"],
			"worktreeManager": [
				"list",
				"place",
				"releaseReservation"
			],
			"agentTeams": [
				"isEnabled",
				"createTask",
				"getTask",
				"updateTask"
			],
			"sessionController": ["state"]
		}
	}
} } });
//#endregion
//#region src/index.ts
/** Mount the Host half through the compatibility gate. */
function apply$1(ctx) {
	return runCompat(ctx, compat);
}
//#endregion
//#region .cache/dsh-compat-entry/host/index.ts
function apply(ctx, config) {
	if (typeof apply$1 !== "function") throw new TypeError("dsh-compat: plugin entry has no named apply export");
	return apply$1(wrapDshContext(ctx), config);
}
//#endregion
export { HTTP_ROUTE_PREFIX, SubagentManagerError, SubagentManagerService, SubagentRecordStore, apply, buildSubagentPrompt, defaultSubagentManagerStateDirectory };
