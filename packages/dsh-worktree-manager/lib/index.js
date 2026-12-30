import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Service } from "@deepseek-ai/cordis";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { lstat, mkdir, open, readFile, readdir, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import { tryLockExclusive } from "@deepseek-ai/node-addon-system/flock";
import { watch } from "node:fs";
//#region ../../libs/dsh-compat/lib/runtime-checks.js
/**
* Convert an unknown thrown value to a concise message.
* @param error - the thrown value.
* @returns its message, or a stringified fallback.
*/
function errorMessage$2(error) {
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
		return errorMessage$2(error);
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
			reportDisabled(id, feature, `${reason}; fallback failed: ${errorMessage$2(error)}`, rawChild);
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
						reportDisabled(id, feature, `mount failed: ${errorMessage$2(error)}`, childRaw);
						disposeFiber();
					});
					else status?.update(id, {
						phase: "active",
						missing: [],
						reason: void 0
					});
					return result;
				} catch (error) {
					reportDisabled(id, feature, `mount failed: ${errorMessage$2(error)}`, childRaw);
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
/** Stable domain error shared by the Host service, HTTP routes and tools. */
var WorktreeManagerError = class extends Error {
	code;
	details;
	name = "WorktreeManagerError";
	constructor(code, message, details = {}, options) {
		super(message, options);
		this.code = code;
		this.details = details;
	}
};
//#endregion
//#region src/git.ts
/**
* Read-only Git discovery and the guarded removal command. All calls use argv
* arrays without a shell, bounded output, timeouts and a caller signal.
*/
const GIT_TIMEOUT_MS = 15e3;
const REMOVE_TIMEOUT_MS = 6e4;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
/** Run one Git command with a fixed environment and cancellation. */
function runGit(args, options = {}) {
	return new Promise((resolvePromise, reject) => {
		execFile("git", [...args], {
			cwd: options.cwd,
			signal: options.signal,
			timeout: options.timeoutMs ?? GIT_TIMEOUT_MS,
			maxBuffer: MAX_OUTPUT_BYTES,
			encoding: "utf8",
			env: {
				...process.env,
				GIT_TERMINAL_PROMPT: "0",
				GIT_NO_LAZY_FETCH: "1",
				GIT_OPTIONAL_LOCKS: "0",
				LC_ALL: "C"
			}
		}, (error, stdout, stderr) => {
			if (error !== null) {
				const message = typeof stderr === "string" && stderr.trim().length > 0 ? stderr.trim() : error.message;
				reject(Object.assign(new Error(message), { cause: error }));
				return;
			}
			resolvePromise({
				stdout: String(stdout),
				stderr: String(stderr)
			});
		});
	});
}
/** Resolve a path to its physical spelling when it exists, otherwise its absolute spelling. */
async function canonicalPath(path) {
	try {
		return await realpath(path);
	} catch {
		return resolve(path);
	}
}
/** Resolve the repository top-level directory containing `path`, or null. */
async function gitTopLevel(path, signal) {
	try {
		const { stdout } = await runGit([
			"-C",
			path,
			"rev-parse",
			"--show-toplevel"
		], { signal });
		const trimmed = stdout.trim();
		return trimmed.length === 0 ? null : canonicalPath(trimmed);
	} catch {
		return null;
	}
}
/**
* Discover repositories beneath workspace directory resources. A resource that
* is itself in a repository contributes that repository; otherwise its direct
* child directories are checked, one level deep.
*/
async function discoverRepositories(resources, signal) {
	const roots = /* @__PURE__ */ new Set();
	const failures = [];
	for (const resource of resources) {
		signal?.throwIfAborted();
		const canonical = await canonicalPath(resource);
		signal?.throwIfAborted();
		if (await hasGitEntry(canonical)) {
			roots.add(canonical);
			continue;
		}
		const top = await gitTopLevel(canonical, signal);
		signal?.throwIfAborted();
		if (top !== null) {
			roots.add(top);
			continue;
		}
		let children = [];
		try {
			children = (await readdir(canonical, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => join(canonical, entry.name));
		} catch (error) {
			failures.push({
				root: canonical,
				message: errorMessage$1(error)
			});
			continue;
		}
		for (const child of children) {
			signal?.throwIfAborted();
			if (await hasGitEntry(child)) roots.add(child);
		}
	}
	return {
		repos: [...roots].sort((left, right) => left.localeCompare(right)).map((root) => ({
			root,
			name: basename(root)
		})),
		failures
	};
}
/** Parse `git worktree list --porcelain`. */
function parseWorktreeList(output) {
	const entries = [];
	let current = {};
	const flush = () => {
		if (current.path !== void 0) entries.push({
			path: current.path,
			head: current.head ?? null,
			branch: current.branch ?? null,
			bare: current.bare ?? false,
			locked: current.locked ?? false,
			prunable: current.prunable ?? false,
			main: entries.length === 0
		});
		current = {};
	};
	for (const rawLine of output.split(/\r?\n/u)) {
		if (rawLine.length === 0) {
			flush();
			continue;
		}
		const space = rawLine.indexOf(" ");
		const key = space === -1 ? rawLine : rawLine.slice(0, space);
		const value = space === -1 ? "" : rawLine.slice(space + 1);
		switch (key) {
			case "worktree":
				current.path = value;
				break;
			case "HEAD":
				current.head = value;
				break;
			case "branch":
				current.branch = value.startsWith("refs/heads/") ? value.slice(11) : value;
				break;
			case "bare":
				current.bare = true;
				break;
			case "locked":
				current.locked = true;
				break;
			case "prunable":
				current.prunable = true;
				break;
			default: break;
		}
	}
	flush();
	return entries;
}
/** List registered worktrees for a repository root. */
async function listGitWorktrees(repositoryRoot, signal) {
	const { stdout } = await runGit([
		"-C",
		repositoryRoot,
		"worktree",
		"list",
		"--porcelain"
	], { signal });
	return parseWorktreeList(stdout);
}
/**
* Inspect one linked worktree: missing state, dirty summary, last commit and
* comparison against the main checkout's checked-out branch when possible.
*/
async function inspectWorktree(entry, baseBranch, signal) {
	const missing = !await isDirectory$1(entry.path);
	if (missing) return {
		missing: true,
		dirty: null,
		error: null,
		lastCommitAt: null,
		baseBranch,
		ahead: null,
		behind: null,
		merged: null
	};
	const dirtyTask = readDirtyStats(entry.path, signal).then((value) => ({
		value,
		error: null
	}), (cause) => {
		if (signal?.aborted === true) throw cause;
		return {
			value: null,
			error: errorMessage$1(cause)
		};
	});
	const logTask = runGit([
		"-C",
		entry.path,
		"log",
		"-1",
		"--format=%ct"
	], { signal }).then(({ stdout }) => {
		const seconds = Number.parseInt(stdout.trim(), 10);
		return Number.isFinite(seconds) && seconds > 0 ? seconds * 1e3 : null;
	}, (cause) => {
		if (signal?.aborted === true) throw cause;
		return null;
	});
	const relationTask = baseBranch === null ? Promise.resolve(null) : runGit([
		"-C",
		entry.path,
		"rev-list",
		"--left-right",
		"--count",
		`refs/heads/${baseBranch}...HEAD`
	], { signal }).then(({ stdout }) => {
		const [behindRaw, aheadRaw] = stdout.trim().split(/\s+/u);
		const behind = Number.parseInt(behindRaw ?? "", 10);
		const ahead = Number.parseInt(aheadRaw ?? "", 10);
		return Number.isFinite(behind) && Number.isFinite(ahead) ? {
			ahead,
			behind
		} : null;
	}, (cause) => {
		if (signal?.aborted === true) throw cause;
		return null;
	});
	const [dirtyResult, lastCommitAt, relation] = await Promise.all([
		dirtyTask,
		logTask,
		relationTask
	]);
	return {
		missing,
		dirty: dirtyResult.value,
		error: dirtyResult.error,
		lastCommitAt,
		baseBranch,
		ahead: relation?.ahead ?? null,
		behind: relation?.behind ?? null,
		merged: relation === null ? null : relation.ahead === 0
	};
}
/** Read uncommitted tracked and untracked changes for a worktree. */
async function readDirtyStats(worktreePath, signal) {
	const [status, diff] = await Promise.all([runGit([
		"-C",
		worktreePath,
		"status",
		"--porcelain=v1",
		"-z",
		"--untracked-files=normal"
	], { signal }), runGit([
		"-C",
		worktreePath,
		"diff",
		"--numstat",
		"HEAD",
		"--"
	], { signal }).then((result) => result, (error) => {
		if (signal?.aborted === true) throw error;
		return null;
	})]);
	const tokens = status.stdout.split("\0");
	let files = 0;
	let untracked = 0;
	for (let index = 0; index < tokens.length; index += 1) {
		const token = tokens[index];
		if (token === void 0 || token.length < 3) continue;
		files += 1;
		if (token.startsWith("??")) untracked += 1;
		const x = token[0];
		const y = token[1];
		if (x === "R" || x === "C" || y === "R" || y === "C") index += 1;
	}
	let insertions = 0;
	let deletions = 0;
	if (diff !== null) for (const line of diff.stdout.split(/\r?\n/u)) {
		if (line.length === 0) continue;
		const [added, removed] = line.split("	");
		const addedCount = Number.parseInt(added ?? "", 10);
		const removedCount = Number.parseInt(removed ?? "", 10);
		if (Number.isFinite(addedCount)) insertions += addedCount;
		if (Number.isFinite(removedCount)) deletions += removedCount;
	}
	return {
		files,
		insertions,
		deletions,
		untracked
	};
}
/**
* Remove a registered worktree only; the branch and commits are retained.
* Force is used only after the caller obtained explicit consent for dirty
* changes, so a checkout that becomes dirty after the check is refused by Git.
*/
async function removeGitWorktree(repositoryRoot, worktreePath, signal, force = false) {
	await runGit([
		"-C",
		repositoryRoot,
		"worktree",
		"remove",
		...force ? ["--force"] : [],
		worktreePath
	], {
		signal,
		timeoutMs: REMOVE_TIMEOUT_MS
	});
}
async function isDirectory$1(path) {
	try {
		return (await lstat(path)).isDirectory();
	} catch {
		return false;
	}
}
async function hasGitEntry(directory) {
	try {
		await lstat(join(directory, ".git"));
		return true;
	} catch {
		return false;
	}
}
function errorMessage$1(error) {
	return error instanceof Error ? error.message : String(error);
}
//#endregion
//#region src/core.ts
/**
* Core worktree manager operations independent of Cordis and Typert. The Host
* service wires real DSH services into this core; tests exercise it with real
* Git repositories and real filesystem locks.
*
* @upstream-gap worktree-cross-session-inventory
* @upstream-gap worktree-placement-reservation
*/
/**
* Inventory, metadata, session lookup and guarded removal.
*/
var WorktreeManagerCore = class {
	deps;
	snapshotCache = /* @__PURE__ */ new Map();
	snapshotInflight = /* @__PURE__ */ new Map();
	snapshotEpoch = 0;
	constructor(deps) {
		this.deps = deps;
	}
	/** Resolve the workspace a Session belongs to, when the registry has it. */
	workspaceForSession(sessionId) {
		const direct = this.deps.registry.resolveBySession?.(sessionId);
		if (direct !== void 0) return direct;
		return this.deps.registry.list().find((workspace) => workspace.sessionIds?.includes(sessionId) === true);
	}
	/** List worktrees across every configured workspace, optionally filtered to one workspace. */
	async list(request = {}, signal) {
		const key = request.workspaceId ?? "*";
		if (request.fresh !== true) {
			const cached = this.snapshotCache.get(key);
			if (cached !== void 0 && cached.epoch === this.snapshotEpoch && Date.now() - cached.value.generatedAt < 24e4) return this.withoutExpiredReservations(cached.value);
			const existing = this.snapshotInflight.get(key);
			if (existing !== void 0) return existing.then((value) => this.withoutExpiredReservations(value));
		}
		const epoch = this.snapshotEpoch;
		let run;
		run = this.buildList(request, signal).then((value) => {
			if (epoch === this.snapshotEpoch && this.snapshotInflight.get(key) === run) this.snapshotCache.set(key, {
				value,
				epoch
			});
			return value;
		}).finally(() => {
			if (this.snapshotInflight.get(key) === run) this.snapshotInflight.delete(key);
		});
		this.snapshotInflight.set(key, run);
		return run.then((value) => this.withoutExpiredReservations(value));
	}
	async buildList(request, signal) {
		const workspaces = this.deps.registry.list();
		let selected;
		if (request.workspaceId === void 0) selected = workspaces;
		else {
			const workspace = workspaces.find((candidate) => candidate.id === request.workspaceId);
			if (workspace === void 0) throw new WorktreeManagerError("worktree-manager/workspace-not-found", `workspace not found: ${request.workspaceId}`, { workspaceId: request.workspaceId });
			selected = [workspace];
		}
		const repos = /* @__PURE__ */ new Map();
		const rows = /* @__PURE__ */ new Map();
		const failures = /* @__PURE__ */ new Map();
		const builtByIndex = [];
		await mapLimit(selected.map((_, index) => index), 4, async (index) => {
			const workspace = selected[index];
			signal?.throwIfAborted();
			builtByIndex[index] = await this.buildWorkspace(workspace, signal, false);
		});
		for (const built of builtByIndex) {
			if (built === void 0) continue;
			for (const repo of built.snapshot.repos) if (!repos.has(repo.root)) repos.set(repo.root, repo);
			for (const row of built.rows) if (!rows.has(row.path)) rows.set(row.path, row);
			for (const failure of built.snapshot.failedRepos) if (!failures.has(failure.root)) failures.set(failure.root, failure);
		}
		if (rows.size > 0) await this.attachSessions([...rows.values()], [...repos.values()], signal);
		const filtered = request.workspaceId === void 0 ? void 0 : selected[0];
		return {
			workspaceId: filtered?.id ?? null,
			workspaceTitle: filtered?.title ?? "All workspaces",
			workspaces: workspaces.map(toWorkspaceSummary),
			repos: [...repos.values()],
			worktrees: [...rows.values()],
			failedRepos: [...failures.values()],
			generatedAt: Date.now()
		};
	}
	/** Find one row by path, optionally constrained to a workspace. */
	async findWorktree(path, request = {}, signal) {
		const workspaces = this.deps.registry.list();
		const selected = request.workspaceId === void 0 ? workspaces : workspaces.filter((workspace) => workspace.id === request.workspaceId);
		for (const workspace of selected) {
			const found = (await this.buildWorkspace(workspace, signal)).rows.find((row) => row.path === path);
			if (found !== void 0) return found;
		}
		return null;
	}
	/** Persist a status/note update. */
	async updateMeta(request) {
		try {
			if (typeof request.path !== "string" || request.path.length === 0) throw new TypeError("worktree path must be a non-empty string");
			const worktreePath = await canonicalPath(request.path);
			const normalized = {
				...request,
				path: worktreePath
			};
			let parentPath;
			if (request.parentPath !== void 0) if (request.parentPath === null) normalized.parentPath = null;
			else {
				if (typeof request.parentPath !== "string" || request.parentPath.length === 0) throw new TypeError("worktree parentPath must be a non-empty string or null");
				parentPath = await canonicalPath(request.parentPath);
				normalized.parentPath = parentPath;
			}
			const write = async () => {
				const meta = await this.deps.meta.update(normalized);
				this.invalidateInventory();
				return meta;
			};
			if (parentPath !== void 0) return await this.deps.meta.transaction(async () => {
				await this.validateParent(worktreePath, parentPath);
				return write();
			});
			return await write();
		} catch (error) {
			if (error instanceof TypeError) throw new WorktreeManagerError("worktree-manager/invalid-argument", error.message, { message: error.message });
			throw error;
		}
	}
	/**
	* Reserve an idle, unreserved worktree for a Session that will enter later.
	* The reservation blocks removal and other Sessions' entries until it is
	* consumed by that Session's entry, released, or expired.
	*/
	async reserve(request, signal) {
		signal?.throwIfAborted();
		try {
			if (typeof request.path !== "string" || request.path.length === 0) throw new TypeError("worktree path must be a non-empty string");
			const worktreePath = await canonicalPath(request.path);
			const reservation = await this.deps.leases.reserve(worktreePath, request, signal);
			this.invalidateInventory();
			return reservation;
		} catch (error) {
			if (error instanceof TypeError) throw new WorktreeManagerError("worktree-manager/invalid-argument", error.message, { message: error.message });
			throw error;
		}
	}
	/** Release a reservation by id and owner; retries after release return `released: false`. */
	async releaseReservation(request, signal) {
		signal?.throwIfAborted();
		try {
			if (typeof request.path !== "string" || request.path.length === 0) throw new TypeError("worktree path must be a non-empty string");
			const worktreePath = await canonicalPath(request.path);
			const result = await this.deps.leases.releaseReservation(worktreePath, request, signal);
			if (result.released) this.invalidateInventory();
			return result;
		} catch (error) {
			if (error instanceof TypeError) throw new WorktreeManagerError("worktree-manager/invalid-argument", error.message, { message: error.message });
			throw error;
		}
	}
	/**
	* Place an existing idle worktree for a future Session: reserve it and, when
	* requested, record its logical parent. A failed parent change rolls back a
	* reservation created by this call.
	*/
	async place(request, signal) {
		signal?.throwIfAborted();
		try {
			if (typeof request.path !== "string" || request.path.length === 0) throw new TypeError("worktree path must be a non-empty string");
			const worktreePath = await canonicalPath(request.path);
			let parentPath;
			if (request.parentPath === null) parentPath = null;
			else if (request.parentPath !== void 0) {
				if (typeof request.parentPath !== "string" || request.parentPath.length === 0) throw new TypeError("worktree parentPath must be a non-empty string or null");
				parentPath = await canonicalPath(request.parentPath);
			}
			const execute = async () => {
				if (typeof parentPath === "string") await this.validateParent(worktreePath, parentPath);
				const previous = await this.deps.leases.reservation(worktreePath);
				const reservation = await this.deps.leases.reserve(worktreePath, request, signal);
				try {
					let meta;
					if (parentPath === void 0) meta = await this.deps.meta.get(worktreePath);
					else meta = await this.deps.meta.update({
						path: worktreePath,
						parentPath
					});
					this.invalidateInventory();
					return {
						reservation,
						meta
					};
				} catch (error) {
					if (previous?.id !== reservation.id) await this.deps.leases.releaseReservation(worktreePath, {
						id: reservation.id,
						owner: reservation.owner
					}).catch(() => {});
					throw error;
				}
			};
			if (typeof parentPath === "string") return await this.deps.meta.transaction(execute);
			return await execute();
		} catch (error) {
			if (error instanceof TypeError) throw new WorktreeManagerError("worktree-manager/invalid-argument", error.message, { message: error.message });
			throw error;
		}
	}
	/**
	* Remove one linked worktree after taking the exclusive gate and rechecking
	* live holders and uncommitted changes. The branch always stays.
	*/
	async remove(request, signal) {
		signal?.throwIfAborted();
		if (typeof request.path !== "string" || request.path.length === 0) throw new WorktreeManagerError("worktree-manager/invalid-argument", "worktree path is required", { message: "path is required" });
		const worktreePath = await canonicalPath(request.path);
		const repositoryRoot = await canonicalPath(request.repositoryRoot);
		const gate = await this.deps.leases.acquireGateOrThrow(worktreePath, 1e3, signal);
		try {
			signal?.throwIfAborted();
			let entries;
			try {
				entries = await listGitWorktrees(repositoryRoot, signal);
			} catch (error) {
				throw new WorktreeManagerError("worktree-manager/not-found", `repository is not available: ${repositoryRoot}`, { path: worktreePath }, { cause: error });
			}
			const entry = entries.find((candidate) => candidate.path === worktreePath && !candidate.main);
			if (entry === void 0) throw new WorktreeManagerError("worktree-manager/not-found", `worktree is not registered: ${worktreePath}`, { path: worktreePath });
			if (entry.locked) throw new WorktreeManagerError("worktree-manager/locked", `worktree is locked in Git; unlock it before removal: ${worktreePath}`, { path: worktreePath });
			const live = await this.deps.leases.holdersWhileGateHeld(worktreePath);
			if (live.length > 0) {
				const holders = await this.withTitles(live.map((holder) => holder.sessionId), signal).then((map) => live.map((holder) => ({
					sessionId: holder.sessionId,
					title: map.get(holder.sessionId) ?? null
				})));
				throw new WorktreeManagerError("worktree-manager/occupied", `worktree is in use by ${live.length} session(s)`, {
					path: worktreePath,
					holders
				});
			}
			const reservation = await this.deps.leases.reservationWhileGateHeld(worktreePath);
			if (reservation !== null) throw new WorktreeManagerError("worktree-manager/reserved", "worktree is reserved and cannot be removed until the reservation is released or expires", {
				path: worktreePath,
				reservation
			});
			let registrationOnly = false;
			let dirty = null;
			try {
				await this.deps.leases.validate(worktreePath);
				dirty = await readDirtyStats(worktreePath, signal);
			} catch (error) {
				if (!await pathExists(worktreePath)) registrationOnly = true;
				else throw new WorktreeManagerError("worktree-manager/command-failed", `could not inspect worktree before removal: ${errorMessage(error)}`, {
					path: worktreePath,
					message: errorMessage(error)
				}, { cause: error });
			}
			if (dirty !== null && dirty.files > 0 && request.confirmDirty !== true) throw new WorktreeManagerError("worktree-manager/dirty", `worktree has ${dirty.files} uncommitted changed file(s)`, {
				path: worktreePath,
				dirty
			});
			try {
				await removeGitWorktree(repositoryRoot, worktreePath, signal, dirty !== null && dirty.files > 0 && request.confirmDirty === true);
			} catch (error) {
				throw new WorktreeManagerError("worktree-manager/command-failed", `git worktree remove failed: ${errorMessage(error)}`, {
					path: worktreePath,
					message: errorMessage(error)
				}, { cause: error });
			}
			await this.deps.meta.delete(worktreePath).catch((error) => {
				this.deps.logger?.warn(`removed worktree ${worktreePath}, but could not delete its metadata: ${errorMessage(error)}`);
			});
			this.invalidateInventory();
			return {
				path: worktreePath,
				branch: entry.branch,
				branchRetained: true,
				registrationOnly
			};
		} finally {
			await gate.release();
		}
	}
	/** Locate the worktree containing one Session's effective working directory. */
	async locateSession(request, signal) {
		if (typeof request.sessionId !== "string" || request.sessionId.length === 0) throw new WorktreeManagerError("worktree-manager/invalid-argument", "sessionId is required", { message: "sessionId is required" });
		const cwd = await this.sessionCwd(request.sessionId, signal);
		if (cwd === void 0) return null;
		const workspace = this.workspaceForSession(request.sessionId) ?? this.workspaceByDirectory(cwd);
		if (workspace === void 0) return null;
		const worktree = (await this.buildWorkspace(workspace, signal)).rows.find((row) => isWithin(row.path, cwd));
		return worktree === void 0 ? null : {
			worktree,
			sessionId: request.sessionId
		};
	}
	async buildWorkspace(workspace, signal, withSessions = true) {
		signal?.throwIfAborted();
		const { repos, failures } = await discoverRepositories(this.deps.registry.environments.require(workspace.defaultEnvironmentId).resources.map((resource) => resource.path), signal);
		const pending = [];
		for (const repo of repos) {
			signal?.throwIfAborted();
			let entries;
			try {
				entries = await listGitWorktrees(repo.root, signal);
			} catch (error) {
				if (signal?.aborted === true) throw error;
				failures.push({
					root: repo.root,
					message: errorMessage(error)
				});
				continue;
			}
			const baseBranch = (entries.find((candidate) => candidate.main && !candidate.bare) ?? entries.find((candidate) => !candidate.bare))?.branch ?? null;
			for (const entry of entries) {
				if (entry.main || entry.bare) continue;
				pending.push({
					index: pending.length,
					entry,
					repositoryRoot: repo.root,
					repositoryName: basename(repo.root),
					baseBranch
				});
			}
		}
		const rows = new Array(pending.length);
		await mapLimit(pending, 6, async (item) => {
			signal?.throwIfAborted();
			const worktreePath = await canonicalPath(item.entry.path);
			const inspection = await inspectWorktree({
				...item.entry,
				path: worktreePath
			}, item.baseBranch, signal);
			rows[item.index] = {
				path: worktreePath,
				repositoryRoot: item.repositoryRoot,
				repositoryName: item.repositoryName,
				branch: item.entry.branch,
				missing: inspection.missing,
				locked: item.entry.locked,
				dirty: inspection.dirty,
				error: inspection.error,
				lastCommitAt: inspection.lastCommitAt,
				baseBranch: inspection.baseBranch,
				ahead: inspection.ahead,
				behind: inspection.behind,
				merged: inspection.merged,
				holders: [],
				sessions: [],
				reservation: null,
				meta: await this.deps.meta.get(worktreePath)
			};
		});
		if (withSessions) await this.attachSessions(rows, repos, signal);
		return {
			snapshot: {
				repos,
				failedRepos: failures,
				worktrees: rows
			},
			rows
		};
	}
	async attachSessions(rows, repos, signal) {
		if (rows.length === 0) return;
		let records = [];
		try {
			records = await this.deps.sessionQuery.listSessions(signal);
		} catch (error) {
			if (signal?.aborted === true) throw error;
			this.deps.logger?.warn(`could not list sessions for worktree association: ${errorMessage(error)}`);
		}
		const roots = [...rows.map((row) => row.path), ...repos.map((repo) => repo.root)];
		const canonicalByRaw = /* @__PURE__ */ new Map();
		const canonicalHeaderCwd = /* @__PURE__ */ new Map();
		const candidates = [];
		await mapLimit(records, 8, async (record) => {
			const raw = record.header.cwd;
			if (typeof raw !== "string" || raw.length === 0) return;
			let cwd = canonicalByRaw.get(raw);
			if (cwd === void 0) {
				cwd = await canonicalPath(raw);
				canonicalByRaw.set(raw, cwd);
			}
			if (!roots.some((root) => isWithin(root, cwd))) return;
			canonicalHeaderCwd.set(record.header.id, cwd);
			candidates.push(record);
		});
		const effective = /* @__PURE__ */ new Map();
		await mapLimit(candidates, 8, async (record) => {
			const cwd = record.live ? await this.sessionCwd(record.header.id, signal, record) : await canonicalPath(this.cachedWorkingDirectory(record.header) ?? canonicalHeaderCwd.get(record.header.id) ?? record.header.cwd ?? "");
			if (cwd !== void 0) effective.set(record.header.id, {
				cwd,
				live: record.live
			});
		});
		const holderIds = /* @__PURE__ */ new Map();
		for (const row of rows) {
			try {
				const holders = await this.deps.leases.holders(row.path);
				holderIds.set(row.path, holders.map((holder) => holder.sessionId));
				row.holders = holders.map((holder) => ({
					sessionId: holder.sessionId,
					title: null
				}));
			} catch (error) {
				if (signal?.aborted === true) throw error;
				row.holders = [];
				if (row.error === null) row.error = `lease inspection unavailable: ${errorMessage(error)}`;
			}
			try {
				row.reservation = await this.deps.leases.reservation(row.path);
			} catch (error) {
				if (signal?.aborted === true) throw error;
				row.reservation = null;
				if (row.error === null) row.error = `reservation inspection unavailable: ${errorMessage(error)}`;
			}
		}
		const titleIds = /* @__PURE__ */ new Set();
		for (const [sessionId, value] of effective) if (rows.some((row) => isWithin(row.path, value.cwd))) titleIds.add(sessionId);
		for (const ids of holderIds.values()) for (const id of ids) titleIds.add(id);
		const titles = /* @__PURE__ */ new Map();
		const fallbackTitleIds = [];
		for (const sessionId of titleIds) {
			const record = records.find((candidate) => candidate.header.id === sessionId);
			const cached = record !== void 0 && !record.live ? this.cachedTitle(record.header) : void 0;
			if (cached !== void 0) titles.set(sessionId, cached);
			else fallbackTitleIds.push(sessionId);
		}
		for (const [sessionId, title] of await this.withTitles(fallbackTitleIds, signal)) titles.set(sessionId, title);
		for (const row of rows) {
			const sessions = [];
			for (const [sessionId, value] of effective) {
				if (!isWithin(row.path, value.cwd)) continue;
				sessions.push({
					sessionId,
					title: titles.get(sessionId) ?? null,
					live: value.live
				});
			}
			row.sessions = sessions.sort((left, right) => left.sessionId.localeCompare(right.sessionId));
			row.holders = row.holders.map((holder) => ({
				sessionId: holder.sessionId,
				title: titles.get(holder.sessionId) ?? null
			}));
		}
	}
	async sessionCwd(sessionId, signal, record) {
		let observation;
		try {
			observation = await this.deps.sessionQuery.observeSession(sessionId, {
				...signal === void 0 ? {} : { signal },
				projectionMode: "all"
			});
			const value = observation.data.getState("workingDirectory")?.value;
			const raw = typeof value === "string" && value.length > 0 ? value : record?.header.cwd ?? observation.header?.cwd;
			if (raw === void 0 || raw.length === 0) return void 0;
			return await canonicalPath(raw);
		} catch (error) {
			if (signal?.aborted === true) throw error;
			this.deps.logger?.warn(`could not inspect working directory of session ${sessionId}: ${errorMessage(error)}`);
			return record?.header.cwd === void 0 || record.header.cwd.length === 0 ? void 0 : await canonicalPath(record.header.cwd);
		} finally {
			disposeObservation(observation);
		}
	}
	async withTitles(sessionIds, signal) {
		const titles = /* @__PURE__ */ new Map();
		if (sessionIds.length === 0) return titles;
		try {
			const results = await this.deps.sessionQuery.readTitleSnapshots(sessionIds, signal);
			for (const result of results) {
				if (result.status !== "fulfilled") continue;
				const title = result.value?.title?.title;
				if (typeof title === "string" && title.length > 0) titles.set(result.sessionId, title);
			}
		} catch (error) {
			if (signal?.aborted === true) throw error;
			this.deps.logger?.warn(`could not read worktree session titles: ${errorMessage(error)}`);
		}
		return titles;
	}
	cachedWorkingDirectory(header) {
		try {
			const value = this.deps.sessionProjections?.()?.getProjectionsFromCache(header, ["workingDirectory"])?.values?.["workingDirectory"];
			return typeof value === "string" && value.length > 0 ? value : void 0;
		} catch {
			return;
		}
	}
	cachedTitle(header) {
		try {
			const projections = this.deps.sessionProjections?.();
			const value = (projections?.getProjectionsFromCache(header, ["title"]) ?? projections?.getProjectionsFromCache(header, ["title"], { acceptLowerFormatVersion: true }))?.values?.["title"];
			return typeof value === "string" && value.length > 0 ? value : void 0;
		} catch {
			return;
		}
	}
	/** Drop cached inventories after a lease, metadata or filesystem change. */
	invalidateInventory() {
		this.snapshotEpoch += 1;
		this.snapshotCache.clear();
		this.snapshotInflight.clear();
	}
	async validateParent(worktreePath, parentPath) {
		if (worktreePath === parentPath) throw new WorktreeManagerError("worktree-manager/invalid-parent", "a worktree cannot be its own parent", {
			path: worktreePath,
			parentPath
		});
		const info = await stat(parentPath).catch(() => null);
		if (info === null || !info.isDirectory()) throw new WorktreeManagerError("worktree-manager/invalid-parent", `parent directory does not exist: ${parentPath}`, {
			path: worktreePath,
			parentPath
		});
		let cursor = parentPath;
		const seen = /* @__PURE__ */ new Set();
		while (cursor !== void 0 && !seen.has(cursor)) {
			if (cursor === worktreePath) throw new WorktreeManagerError("worktree-manager/invalid-parent", "parent assignment would create a cycle", {
				path: worktreePath,
				parentPath
			});
			seen.add(cursor);
			cursor = (await this.deps.meta.get(cursor)).parentPath;
		}
	}
	/** Hide reservations whose TTL elapsed since the snapshot was cached. */
	withoutExpiredReservations(snapshot) {
		const now = Date.now();
		if (!snapshot.worktrees.some((row) => row.reservation !== null && row.reservation.expiresAt <= now)) return snapshot;
		return {
			...snapshot,
			worktrees: snapshot.worktrees.map((row) => row.reservation !== null && row.reservation.expiresAt <= now ? {
				...row,
				reservation: null
			} : row)
		};
	}
	workspaceByDirectory(path) {
		for (const workspace of this.deps.registry.list()) try {
			if (this.deps.registry.environments.require(workspace.defaultEnvironmentId).resources.some((resource) => isWithin(resource.path, path))) return workspace;
		} catch {}
	}
};
function toWorkspaceSummary(workspace) {
	return {
		id: workspace.id,
		title: workspace.title
	};
}
/** Whether `child` equals or lies below `parent` by path-component containment. */
function isWithin(parent, child) {
	const rel = relative(resolve(parent), resolve(child));
	return rel === "" || !rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel);
}
function disposeObservation(observation) {
	if (observation === void 0) return;
	try {
		if (typeof observation.dispose === "function") observation.dispose();
		else {
			const disposer = observation[Symbol.dispose ?? Symbol.for("Symbol.dispose")];
			if (typeof disposer === "function") disposer.call(observation);
		}
	} catch {}
}
async function mapLimit(values, limit, worker) {
	let next = 0;
	const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
		while (next < values.length) {
			const index = next;
			next += 1;
			await worker(values[index]);
		}
	});
	await Promise.all(workers);
}
async function pathExists(path) {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
}
function errorMessage(error) {
	return error instanceof Error ? error.message : String(error);
}
//#endregion
//#region src/leases.ts
/**
* Cross-process worktree occupancy leases built from the native exclusive
* flock contract.
*
* Each Session holds one exclusive lock on `holders/<sessionId>.lock` for as
* long as its working directory is inside a linked worktree. Entry and removal
* both briefly take the exclusive per-worktree `gate.lock`; removal keeps it
* for the whole deletion. A new entrant therefore waits while removal runs and
* revalidates the worktree after acquiring its own holder. A crashed process
* loses its kernel lock automatically, and its holder file is collected under
* the gate by a later removal or probe.
*
* A reservation is a durable, time-limited claim kept in the same per-worktree
* state directory. It exists to hand an idle worktree to a Session that has
* not entered yet: under the gate it excludes other reservations and live
* holders, blocks removal, rejects entries by other Sessions, and is consumed
* when its own Session acquires the holder.
*
* @upstream-gap worktree-occupancy-lease
* @upstream-gap worktree-placement-reservation
*/
/** Default lifetime of a reservation before an abandoned dispatch lets it lapse. */
const DEFAULT_RESERVATION_TTL_MS = 3e5;
/** Longest accepted reservation lifetime. */
const MAX_RESERVATION_TTL_MS = 864e5;
const OWNER_LIMIT = 200;
const LABEL_LIMIT = 200;
const SESSION_ID_LIMIT = 300;
/**
* Coordinates per-worktree gate and per-Session holder locks.
*/
var LeaseCoordinator = class LeaseCoordinator {
	directory;
	/** @param directory - stable state directory outside every worktree. */
	constructor(directory) {
		this.directory = directory;
	}
	/** Whether this platform provides the native POSIX flock binding. */
	static supported() {
		return process.platform === "linux" || process.platform === "darwin";
	}
	/** Acquire one Session's long-held holder lock for a worktree. */
	async acquireHolder(worktreePath, sessionId, signal, options = {}) {
		this.assertSupported();
		signal?.throwIfAborted();
		const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal);
		let handle;
		try {
			const pending = await this.readReservation(worktreePath);
			let consumeReservation = false;
			let pendingReservationId;
			if (pending.kind === "active") {
				if (pending.reservation.sessionId !== sessionId) throw reservedError(worktreePath, pending.reservation);
				if (options.deferReservationConsumption === true) pendingReservationId = pending.reservation.id;
				else consumeReservation = true;
			} else if (pending.kind === "expired" || pending.kind === "invalid") await this.removeReservationFile(worktreePath);
			const holderPath = join(this.holdersDirectory(worktreePath), `${encodeURIComponent(sessionId)}.lock`);
			await mkdir(dirname(holderPath), {
				recursive: true,
				mode: 448
			});
			handle = await openAndLock(holderPath);
			if (handle === void 0) throw new WorktreeManagerError("worktree-manager/lease-busy", `Session ${sessionId} already holds a lease for ${worktreePath}`, { path: worktreePath });
			try {
				await validateWorktreePath(worktreePath);
			} catch (error) {
				await handle.close().catch(() => {});
				throw error;
			}
			try {
				await handle.truncate(0);
				await handle.writeFile(`${JSON.stringify({
					sessionId,
					acquiredAt: Date.now()
				})}\n`, "utf8");
			} catch (error) {
				await handle.close().catch(() => {});
				throw error;
			}
			if (consumeReservation) try {
				await this.removeReservationFile(worktreePath);
			} catch (error) {
				await handle.close().catch(() => {});
				throw error;
			}
			const lockedHandle = handle;
			let released = false;
			return {
				sessionId,
				worktreePath,
				...pendingReservationId === void 0 ? {} : { pendingReservationId },
				async release() {
					if (released) return;
					released = true;
					await lockedHandle.close();
				}
			};
		} finally {
			await gate.release();
		}
	}
	/**
	* Consume the exact reservation observed when a deferred entry acquired its
	* holder. Called after the working-directory commit succeeds. A missing,
	* expired, or replaced record is left for normal expiry/gate cleanup.
	*/
	async consumeEntryReservation(worktreePath, sessionId, reservationId) {
		this.assertSupported();
		const gate = await this.acquireGateOrThrow(worktreePath, 1500);
		try {
			const state = await this.readReservation(worktreePath);
			if ((state.kind === "active" || state.kind === "expired") && state.reservation.id === reservationId && state.reservation.sessionId === sessionId) {
				await this.removeReservationFile(worktreePath);
				return true;
			}
			return false;
		} finally {
			await gate.release();
		}
	}
	/**
	* Read the active reservation without taking the gate. Inventory reads use
	* this; an expired or unreadable record is reported as absent and collected
	* later under the gate.
	*/
	async reservation(worktreePath) {
		this.assertSupported();
		const state = await this.readReservation(worktreePath);
		return state.kind === "active" ? state.reservation : null;
	}
	/**
	* Read the active reservation while the caller holds the worktree gate,
	* collecting an expired or unreadable record.
	*/
	async reservationWhileGateHeld(worktreePath) {
		this.assertSupported();
		const state = await this.readReservation(worktreePath);
		if (state.kind === "expired" || state.kind === "invalid") await this.removeReservationFile(worktreePath);
		return state.kind === "active" ? state.reservation : null;
	}
	/**
	* Reserve an idle, unreserved worktree for one not-yet-entered Session.
	* Re-reserving with the same owner and Session extends the reservation; any
	* other active reservation, or any live holder, refuses the request.
	*/
	async reserve(worktreePath, request, signal) {
		this.assertSupported();
		signal?.throwIfAborted();
		const input = normalizeReservationRequest(request);
		const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal);
		try {
			await validateWorktreePath(worktreePath);
			const now = Date.now();
			const existing = await this.readReservation(worktreePath);
			if (existing.kind === "active") {
				const current = existing.reservation;
				if (current.owner === input.owner && current.sessionId === input.sessionId) {
					const renewed = {
						...current,
						...input.label === void 0 ? {} : { label: input.label },
						expiresAt: now + input.ttlMs
					};
					await this.writeReservation(worktreePath, renewed);
					return renewed;
				}
				throw reservedError(worktreePath, current);
			}
			if (existing.kind === "expired" || existing.kind === "invalid") await this.removeReservationFile(worktreePath);
			const holders = await this.holdersWhileGateHeld(worktreePath);
			if (holders.length > 0) throw new WorktreeManagerError("worktree-manager/occupied", `worktree is in use by ${holders.length} session(s)`, {
				path: worktreePath,
				holders: holders.map((holder) => ({
					sessionId: holder.sessionId,
					title: null
				}))
			});
			const reservation = {
				id: randomUUID(),
				path: worktreePath,
				owner: input.owner,
				...input.label === void 0 ? {} : { label: input.label },
				sessionId: input.sessionId,
				createdAt: now,
				expiresAt: now + input.ttlMs
			};
			await this.writeReservation(worktreePath, reservation);
			return reservation;
		} finally {
			await gate.release();
		}
	}
	/**
	* Release a reservation by id and owner. A missing or expired reservation is
	* reported as not released so retries after success stay idempotent.
	*/
	async releaseReservation(worktreePath, request, signal) {
		this.assertSupported();
		signal?.throwIfAborted();
		const id = requireNonEmpty(request.id, "reservation id", 200);
		const owner = requireNonEmpty(request.owner, "reservation owner", OWNER_LIMIT);
		const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal);
		try {
			const state = await this.readReservation(worktreePath);
			if (state.kind !== "active") {
				if (state.kind === "expired" || state.kind === "invalid") await this.removeReservationFile(worktreePath);
				return { released: false };
			}
			if (state.reservation.id !== id || state.reservation.owner !== owner) throw new WorktreeManagerError("worktree-manager/reservation-mismatch", "reservation id or owner does not match the active reservation", {
				path: worktreePath,
				reservationId: id
			});
			await this.removeReservationFile(worktreePath);
			return { released: true };
		} finally {
			await gate.release();
		}
	}
	/** Acquire the short-lived or deletion-long per-worktree gate. Returns null on contention or timeout. */
	async acquireGate(worktreePath, waitMs = 500, signal) {
		this.assertSupported();
		const deadline = Date.now() + waitMs;
		const path = join(this.worktreeDirectory(worktreePath), "gate.lock");
		await mkdir(dirname(path), {
			recursive: true,
			mode: 448
		});
		while (true) {
			signal?.throwIfAborted();
			const handle = await openAndLock(path);
			if (handle !== void 0) {
				let released = false;
				return { async release() {
					if (released) return;
					released = true;
					await handle.close();
				} };
			}
			if (Date.now() >= deadline) return null;
			await setTimeout$1(15, void 0, { signal });
		}
	}
	/** Acquire the gate or report that another manager operation is busy. */
	async acquireGateOrThrow(worktreePath, waitMs = 500, signal) {
		const gate = await this.acquireGate(worktreePath, waitMs, signal);
		if (gate === null) throw new WorktreeManagerError("worktree-manager/busy", `another worktree operation is in progress for ${worktreePath}`, { path: worktreePath });
		return gate;
	}
	/** List live holders by probing every holder file with a nonblocking exclusive lock. */
	async holders(worktreePath) {
		this.assertSupported();
		const gate = await this.acquireGate(worktreePath, 200);
		if (gate === null) return [];
		try {
			return (await this.probeHolders(worktreePath, true)).filter((probe) => probe.kind === "live").map((probe) => ({ sessionId: probe.token.sessionId })).sort((left, right) => left.sessionId.localeCompare(right.sessionId));
		} finally {
			await gate.release();
		}
	}
	/**
	* Probe holders while the caller holds the worktree gate. Stale holder files
	* are removed here so repeated crashes do not accumulate.
	*/
	async holdersWhileGateHeld(worktreePath) {
		this.assertSupported();
		return (await this.probeHolders(worktreePath, true)).filter((probe) => probe.kind === "live").map((probe) => ({ sessionId: probe.token.sessionId })).sort((left, right) => left.sessionId.localeCompare(right.sessionId));
	}
	/** Validate that a path is a linked checkout whose Git administration still exists. */
	async validate(worktreePath) {
		await validateWorktreePath(worktreePath);
	}
	async probeHolders(worktreePath, sweep) {
		const directory = this.holdersDirectory(worktreePath);
		let names;
		try {
			names = await readdir(directory);
		} catch (error) {
			if (error?.code === "ENOENT") return [];
			throw error;
		}
		const probes = [];
		for (const name of names) {
			if (!name.endsWith(".lock")) continue;
			const filePath = join(directory, name);
			let handle;
			try {
				handle = await open(filePath, "r+");
			} catch (error) {
				if (error?.code === "ENOENT") continue;
				throw error;
			}
			let locked = false;
			try {
				try {
					await tryLockExclusive(handle.fd);
					locked = true;
				} catch (error) {
					if (!isContention(error)) throw error;
				}
				if (locked) {
					probes.push({
						kind: "stale",
						filePath
					});
					if (sweep) await unlink(filePath).catch((error) => {
						if (error?.code !== "ENOENT") throw error;
					});
				} else {
					let sessionId;
					try {
						const raw = await readFile(filePath, "utf8");
						const parsed = JSON.parse(raw);
						if (typeof parsed.sessionId === "string" && parsed.sessionId.length > 0) sessionId = parsed.sessionId;
					} catch {}
					sessionId ??= decodeHolderName(name);
					if (sessionId !== void 0) probes.push({
						kind: "live",
						token: {
							sessionId,
							filePath
						}
					});
				}
			} finally {
				await handle.close().catch(() => {});
			}
		}
		return probes;
	}
	worktreeDirectory(worktreePath) {
		const digest = createHash("sha256").update(worktreePath, "utf8").digest("hex").slice(0, 40);
		return join(this.directory, "worktrees", digest);
	}
	holdersDirectory(worktreePath) {
		return join(this.worktreeDirectory(worktreePath), "holders");
	}
	reservationFile(worktreePath) {
		return join(this.worktreeDirectory(worktreePath), "reservation.json");
	}
	async readReservation(worktreePath) {
		let raw;
		try {
			raw = await readFile(this.reservationFile(worktreePath), "utf8");
		} catch (error) {
			if (error?.code === "ENOENT") return { kind: "none" };
			throw error;
		}
		const reservation = parseReservation(raw);
		if (reservation === null || reservation.path !== worktreePath) return { kind: "invalid" };
		if (reservation.expiresAt <= Date.now()) return {
			kind: "expired",
			reservation
		};
		return {
			kind: "active",
			reservation
		};
	}
	async writeReservation(worktreePath, reservation) {
		const file = this.reservationFile(worktreePath);
		await mkdir(dirname(file), {
			recursive: true,
			mode: 448
		});
		const temporary = `${file}.${randomUUID()}.tmp`;
		await writeFile(temporary, `${JSON.stringify(reservation, null, 2)}\n`, {
			encoding: "utf8",
			mode: 384
		});
		try {
			await rename(temporary, file);
		} catch (error) {
			await unlink(temporary).catch(() => {});
			throw error;
		}
	}
	async removeReservationFile(worktreePath) {
		try {
			await unlink(this.reservationFile(worktreePath));
		} catch (error) {
			if (error?.code !== "ENOENT") throw error;
		}
	}
	assertSupported() {
		if (!LeaseCoordinator.supported()) throw new WorktreeManagerError("worktree-manager/lease-unsupported", `worktree leases are unavailable on ${process.platform}`, { message: `worktree leases require POSIX flock (linux or darwin); this host is ${process.platform}` });
	}
};
function reservedError(worktreePath, reservation) {
	return new WorktreeManagerError("worktree-manager/reserved", `worktree is reserved for another session: ${worktreePath}`, {
		path: worktreePath,
		reservation
	});
}
function normalizeReservationRequest(request) {
	const owner = requireNonEmpty(request.owner, "owner", OWNER_LIMIT);
	const sessionId = requireNonEmpty(request.sessionId, "sessionId", SESSION_ID_LIMIT);
	let label;
	if (request.label !== void 0) {
		if (typeof request.label !== "string") throw invalidArgument("reservation label must be a string");
		const normalized = request.label.replace(/[\r\n]+/gu, " ").trim();
		if (normalized.length > LABEL_LIMIT) throw invalidArgument(`reservation label must be at most ${LABEL_LIMIT} characters`);
		if (normalized.length > 0) label = normalized;
	}
	let ttlMs = DEFAULT_RESERVATION_TTL_MS;
	if (request.ttlMs !== void 0) {
		if (typeof request.ttlMs !== "number" || !Number.isFinite(request.ttlMs) || request.ttlMs < 1) throw invalidArgument("reservation ttlMs must be a positive number of milliseconds");
		if (request.ttlMs > 864e5) throw invalidArgument(`reservation ttlMs must not exceed ${MAX_RESERVATION_TTL_MS} milliseconds`);
		ttlMs = Math.floor(request.ttlMs);
	}
	return {
		owner,
		sessionId,
		...label === void 0 ? {} : { label },
		ttlMs
	};
}
function requireNonEmpty(value, name, limit) {
	if (typeof value !== "string" || value.trim().length === 0) throw invalidArgument(`reservation ${name} must be a non-empty string`);
	if (value.length > limit) throw invalidArgument(`reservation ${name} must be at most ${limit} characters`);
	return value;
}
function invalidArgument(message) {
	return new WorktreeManagerError("worktree-manager/invalid-argument", message, { message });
}
function parseReservation(raw) {
	try {
		const value = JSON.parse(raw);
		if (value === null || typeof value !== "object") return null;
		const { id, path, owner, label, sessionId, createdAt, expiresAt } = value;
		if (typeof id !== "string" || id.length === 0 || typeof path !== "string" || path.length === 0 || typeof owner !== "string" || owner.length === 0 || typeof sessionId !== "string" || sessionId.length === 0 || label !== void 0 && typeof label !== "string" || typeof createdAt !== "number" || !Number.isFinite(createdAt) || typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) return null;
		return {
			id,
			path,
			owner,
			...label === void 0 ? {} : { label },
			sessionId,
			createdAt,
			expiresAt
		};
	} catch {
		return null;
	}
}
/**
* Read the admin directory of a real linked-worktree checkout. Both the
* `commondir` and `gitdir` back-pointer must be present and the back-pointer
* must name this checkout; submodules and copied checkouts are not linked
* worktrees. Returns null for any other directory.
*/
async function linkedWorktreeAdminDirectory(worktreePath) {
	try {
		if (!(await stat(join(worktreePath, ".git"))).isFile()) return null;
		const gitFile = await readFile(join(worktreePath, ".git"), "utf8");
		const match = /^gitdir:\s*(.+?)\s*$/mu.exec(gitFile);
		if (match?.[1] === void 0) return null;
		const gitDir = resolve(worktreePath, match[1]);
		if (!(await stat(gitDir)).isDirectory()) return null;
		if (!(await stat(resolve(gitDir, (await readFile(join(gitDir, "commondir"), "utf8")).trim()))).isDirectory()) return null;
		const backPointer = (await readFile(join(gitDir, "gitdir"), "utf8")).trim();
		if (backPointer.length === 0) return null;
		const back = resolve(gitDir, backPointer);
		if (basename(back) !== ".git") return null;
		const [checkout, pointedCheckout] = await Promise.all([realpath(worktreePath), realpath(dirname(back))]);
		return checkout === pointedCheckout ? gitDir : null;
	} catch {
		return null;
	}
}
/**
* Find the nearest ancestor directory that is a linked-worktree checkout.
* A submodule's `.git` file is also a pointer, so only a validated linked
* worktree counts; for a submodule nested inside a linked worktree, walking
* upward still finds the enclosing checkout. A nested ordinary repository is
* not itself a linked worktree, but the walk continues through its `.git`
* directory so a directory physically inside an enclosing linked worktree
* remains protected. Returns null only when no ancestor is a linked worktree.
*/
async function findLinkedWorktreeRoot(startPath) {
	let current = resolve(startPath);
	try {
		if (!(await stat(current)).isDirectory()) current = dirname(current);
	} catch {}
	while (true) {
		try {
			if ((await stat(join(current, ".git"))).isFile()) {
				if (await linkedWorktreeAdminDirectory(current) !== null) return current;
			}
		} catch {}
		const parent = dirname(current);
		if (parent === current) return null;
		current = parent;
	}
}
/** Check that the linked-worktree directory and its Git administration still exist. */
async function validateWorktreePath(worktreePath) {
	let info;
	try {
		info = await stat(worktreePath);
	} catch {
		throw new WorktreeManagerError("worktree-manager/not-found", `worktree directory does not exist: ${worktreePath}`, { path: worktreePath });
	}
	if (!info.isDirectory()) throw new WorktreeManagerError("worktree-manager/not-found", `worktree path is not a directory: ${worktreePath}`, { path: worktreePath });
	if (await linkedWorktreeAdminDirectory(worktreePath) === null) throw new WorktreeManagerError("worktree-manager/not-found", `worktree registration is missing or incomplete: ${worktreePath}`, { path: worktreePath });
}
/**
* Open and exclusively lock a lock file without ever unlinking it on success.
* A pathname replacement between open and lock is detected by inode comparison.
*/
async function openAndLock(path) {
	for (let attempt = 0; attempt < 3; attempt += 1) {
		let handle;
		try {
			handle = await open(path, "a+", 384);
		} catch (error) {
			throw flockError(error);
		}
		try {
			try {
				await tryLockExclusive(handle.fd);
			} catch (error) {
				if (isContention(error)) {
					await handle.close().catch(() => {});
					return;
				}
				throw flockError(error);
			}
			const held = await handle.stat({ bigint: true });
			const current = await stat(path, { bigint: true }).catch((error) => {
				if (error?.code === "ENOENT") return void 0;
				throw error;
			});
			if (current !== void 0 && current.ino === held.ino && current.dev === held.dev) return handle;
		} catch (error) {
			await handle.close().catch(() => {});
			throw error;
		}
		await handle.close().catch(() => {});
	}
}
function isContention(error) {
	const code = error?.code;
	return code === "EAGAIN" || code === "EWOULDBLOCK";
}
function flockError(error) {
	if (error?.code === "ERR_FLOCK_UNSUPPORTED_PLATFORM") return new WorktreeManagerError("worktree-manager/lease-unsupported", "native worktree leases are unsupported on this platform", { message: error instanceof Error ? error.message : String(error) });
	return error;
}
function decodeHolderName(name) {
	try {
		const decoded = decodeURIComponent(name.slice(0, -5));
		return decoded.length === 0 ? void 0 : decoded;
	} catch {
		return;
	}
}
//#endregion
//#region src/access.ts
/**
* Working-directory integration: hold a Session's worktree lease before its
* directory commit and release the old lease only after the commit succeeds.
* The same hook covers `workingDirectory.set`, `ensure` and `setHost`.
*/
/**
* Lease state keyed by Session id, tied to actual working-directory commits.
*/
var WorktreeLeaseAccess = class {
	leases;
	workingDirectory;
	fs;
	logger;
	onLeaseChange;
	held = /* @__PURE__ */ new Map();
	queues = /* @__PURE__ */ new Map();
	disposed = false;
	constructor(leases, workingDirectory, fs, logger, onLeaseChange) {
		this.leases = leases;
		this.workingDirectory = workingDirectory;
		this.fs = fs;
		this.logger = logger;
		this.onLeaseChange = onLeaseChange;
	}
	/** Waterfall listener for `working-directory/access`. */
	access(request, next) {
		return this.serialized(request.agent.session.id, () => this.accessNow(request, next));
	}
	async accessNow(request, next) {
		const sessionId = request.agent.session.id;
		const current = this.workingDirectory.get(request.agent.session);
		const requested = request.path ?? current;
		let canonical;
		try {
			const target = await this.fs.resolve(requested, {
				cwd: current,
				signal: request.signal
			});
			canonical = this.fs.processPath(target);
		} catch (error) {
			if (request.signal.aborted) throw error;
			return next();
		}
		const root = await findLinkedWorktreeRoot(canonical);
		const previous = this.held.get(sessionId);
		if (root === null) {
			const result = await next();
			if (previous !== void 0) await this.releaseRecord(previous);
			return result;
		}
		if (previous?.root === root) {
			const result = await next();
			if (this.workingDirectory.host(request.agent.session) !== void 0 || !await this.stillInside(root, request.agent.session)) {
				const record = this.held.get(sessionId);
				if (record !== void 0) await this.releaseRecord(record);
			}
			return result;
		}
		const lease = await this.leases.acquireHolder(root, sessionId, request.signal, { deferReservationConsumption: true });
		let committed = false;
		try {
			const result = await next();
			committed = true;
			if (this.workingDirectory.host(request.agent.session) === void 0 && await this.stillInside(root, request.agent.session)) {
				if (lease.pendingReservationId !== void 0) try {
					await this.leases.consumeEntryReservation(root, sessionId, lease.pendingReservationId);
				} catch (error) {
					this.logger?.warn(`could not consume worktree reservation after entering: ${String(error)}`);
				}
				this.held.set(sessionId, {
					root,
					lease
				});
				this.onLeaseChange?.();
			} else await lease.release();
			if (previous !== void 0) await this.releaseRecord(previous);
			return result;
		} catch (error) {
			if (!committed) await lease.release().catch(() => {});
			else if (!this.held.has(sessionId)) await lease.release().catch(() => {});
			throw error;
		}
	}
	/** Synchronize the lease of a newly created or already mounted Agent. */
	attach(agent) {
		return this.serialized(agent.session.id, () => this.attachNow(agent));
	}
	async attachNow(agent) {
		const sessionId = agent.session.id;
		if (this.workingDirectory.host(agent.session) !== void 0) {
			const record = this.held.get(sessionId);
			if (record !== void 0) await this.releaseRecord(record);
			return;
		}
		const current = this.workingDirectory.get(agent.session);
		let canonical;
		try {
			canonical = this.fs.processPath(await this.fs.resolve(current));
		} catch {
			return;
		}
		const root = await findLinkedWorktreeRoot(canonical);
		const previous = this.held.get(sessionId);
		if (root === null) {
			if (previous !== void 0) await this.releaseRecord(previous);
			return;
		}
		if (previous?.root === root) return;
		const lease = await this.leases.acquireHolder(root, sessionId);
		try {
			this.held.set(sessionId, {
				root,
				lease
			});
			this.onLeaseChange?.();
			if (previous !== void 0) await this.releaseRecord(previous);
		} catch (error) {
			await lease.release().catch(() => {});
			throw error;
		}
	}
	/** Release a disposed Session's lease. */
	async release(sessionId) {
		await this.serialized(sessionId, async () => {
			const record = this.held.get(sessionId);
			if (record !== void 0) await this.releaseRecord(record);
		});
	}
	/** Release every lease on manager disposal. */
	async dispose() {
		this.disposed = true;
		await Promise.allSettled([...this.queues.values()]);
		const records = [...this.held.values()];
		this.held.clear();
		await Promise.allSettled(records.map((record) => record.lease.release()));
	}
	/** Whether this Session currently holds a lease. */
	holds(sessionId) {
		return this.held.has(sessionId);
	}
	async releaseRecord(record) {
		try {
			await record.lease.release();
		} catch (error) {
			this.logger?.warn(`could not release worktree lease: ${String(error)}`);
		}
		for (const [sessionId, candidate] of this.held) if (candidate === record) this.held.delete(sessionId);
		this.onLeaseChange?.();
	}
	/** Compare the committed directory with a canonical root without depending on its spelling. */
	async stillInside(root, session) {
		const current = this.workingDirectory.get(session);
		if (isWithin(root, current)) return true;
		try {
			return isWithin(root, this.fs.processPath(await this.fs.resolve(current)));
		} catch {
			return false;
		}
	}
	/** Serialize lease transitions of one Session so attach and access cannot race. */
	serialized(sessionId, operation) {
		if (this.disposed) return Promise.reject(/* @__PURE__ */ new Error("worktree lease access is disposed"));
		const next = (this.queues.get(sessionId) ?? Promise.resolve()).catch(() => {}).then(operation);
		const tail = next.then(() => {}, () => {});
		this.queues.set(sessionId, tail);
		tail.then(() => {
			if (this.queues.get(sessionId) === tail) this.queues.delete(sessionId);
		});
		return next;
	}
};
//#endregion
//#region src/meta.ts
/**
* Worktree metadata store: one small JSON document per canonical worktree path.
* Writes are serialized per path in this process and published with an atomic
* rename; metadata is local and never mutates the worktree itself.
*/
const STATUSES = [
	"todo",
	"in_progress",
	"review",
	"done"
];
const EMPTY_META = {
	note: "",
	updatedAt: 0
};
const NOTE_LIMIT = 500;
const PARENT_LIMIT = 4096;
const TRANSACTION_LOCK_WAIT_MS = 5e3;
/** Validate and normalize a metadata update before it touches storage. */
function normalizeMetaRequest(request) {
	if (typeof request.path !== "string" || request.path.length === 0) throw new TypeError("worktree path must be a non-empty string");
	if (request.status !== void 0 && request.status !== null && !STATUSES.includes(request.status)) throw new TypeError(`unsupported worktree status: ${String(request.status)}`);
	if (request.parentPath !== void 0 && request.parentPath !== null) {
		if (typeof request.parentPath !== "string") throw new TypeError("worktree parentPath must be a string or null");
		if (request.parentPath.length === 0) throw new TypeError("worktree parentPath must not be empty");
		if (request.parentPath.length > PARENT_LIMIT) throw new TypeError(`worktree parentPath must be at most ${PARENT_LIMIT} characters`);
	}
	if (request.note !== void 0) {
		if (typeof request.note !== "string") throw new TypeError("worktree note must be a string");
		if (request.note.length > NOTE_LIMIT) throw new TypeError(`worktree note must be at most ${NOTE_LIMIT} characters`);
	}
	return {
		path: request.path,
		...request.status === void 0 ? {} : { status: request.status },
		...request.parentPath === void 0 ? {} : { parentPath: request.parentPath },
		...request.note === void 0 ? {} : { note: request.note.replace(/[\r\n]+/gu, " ").trim() }
	};
}
/** Validates a stored metadata document read from disk. */
function parseStoredMeta(raw) {
	const value = JSON.parse(raw);
	if (value === null || typeof value !== "object") throw new TypeError("metadata is not an object");
	const status = value.status;
	if (status !== void 0 && (typeof status !== "string" || !STATUSES.includes(status))) throw new TypeError("metadata status is invalid");
	const parentPath = value.parentPath;
	if (parentPath !== void 0 && (typeof parentPath !== "string" || parentPath.length === 0 || parentPath.length > PARENT_LIMIT)) throw new TypeError("metadata parentPath is invalid");
	const note = value.note;
	if (typeof note !== "string") throw new TypeError("metadata note is invalid");
	const updatedAt = value.updatedAt;
	if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) throw new TypeError("metadata updatedAt is invalid");
	return {
		...status === void 0 ? {} : { status },
		...parentPath === void 0 ? {} : { parentPath },
		note,
		updatedAt
	};
}
/**
* Durable local status/note storage for worktrees.
*/
var MetaStore = class {
	directory;
	queues = /* @__PURE__ */ new Map();
	transactionTail = Promise.resolve();
	/** @param directory - directory that owns hashed metadata documents. */
	constructor(directory) {
		this.directory = directory;
	}
	/** Read metadata for a path, returning the empty value when none exists. */
	async get(path) {
		try {
			return parseStoredMeta(await readFile(this.fileFor(path), "utf8"));
		} catch (error) {
			if (isNotFound(error) || error instanceof SyntaxError || error instanceof TypeError) {
				if (!isNotFound(error)) this.warn(`ignoring invalid metadata for ${path}: ${String(error)}`);
				return { ...EMPTY_META };
			}
			throw error;
		}
	}
	/** Apply a partial update and return the persisted metadata. */
	async update(request) {
		const normalized = normalizeMetaRequest(request);
		return this.serialized(normalized.path, async () => {
			const current = await this.get(normalized.path);
			const next = {
				...normalized.status === null ? {} : normalized.status === void 0 ? current.status === void 0 ? {} : { status: current.status } : { status: normalized.status },
				...normalized.parentPath === null ? {} : normalized.parentPath === void 0 ? current.parentPath === void 0 ? {} : { parentPath: current.parentPath } : { parentPath: normalized.parentPath },
				note: normalized.note === void 0 ? current.note : normalized.note,
				updatedAt: Date.now()
			};
			const file = this.fileFor(normalized.path);
			await mkdir(dirname(file), {
				recursive: true,
				mode: 448
			});
			const temporary = `${file}.${randomUUID()}.tmp`;
			await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, {
				encoding: "utf8",
				mode: 384
			});
			try {
				await rename(temporary, file);
			} catch (error) {
				await unlink(temporary).catch(() => {});
				throw error;
			}
			return next;
		});
	}
	/** Remove metadata for a deleted or cleaned worktree. Missing files are ignored. */
	async delete(path) {
		await this.serialized(path, async () => {
			try {
				await unlink(this.fileFor(path));
			} catch (error) {
				if (!isNotFound(error)) throw error;
			}
		});
	}
	/**
	* Run a read-validate-write transaction over metadata. Transactions are
	* serialized across this store and, where native POSIX flock is available,
	* across managers sharing the same metadata directory. Keep the operation
	* short and do not call `transaction` recursively.
	*/
	async transaction(operation) {
		const previous = this.transactionTail;
		let releaseTurn;
		this.transactionTail = previous.then(() => new Promise((resolve) => {
			releaseTurn = resolve;
		}));
		await previous;
		let releaseLock;
		try {
			releaseLock = await this.acquireTransactionLock();
			return await operation();
		} finally {
			try {
				await releaseLock?.();
			} finally {
				releaseTurn();
			}
		}
	}
	fileFor(path) {
		const digest = createHash("sha256").update(path, "utf8").digest("hex").slice(0, 40);
		return join(this.directory, `${digest}.json`);
	}
	async acquireTransactionLock() {
		if (process.platform !== "linux" && process.platform !== "darwin") return void 0;
		await mkdir(this.directory, {
			recursive: true,
			mode: 448
		});
		const lockFile = join(this.directory, ".transaction.lock");
		const deadline = Date.now() + TRANSACTION_LOCK_WAIT_MS;
		while (true) {
			const handle = await open(lockFile, "a+", 384);
			try {
				await tryLockExclusive(handle.fd);
				let released = false;
				return async () => {
					if (released) return;
					released = true;
					await handle.close();
				};
			} catch (error) {
				await handle.close().catch(() => {});
				const code = error?.code;
				if (code === "ERR_FLOCK_UNSUPPORTED_PLATFORM") return void 0;
				if (code !== "EAGAIN" && code !== "EWOULDBLOCK") throw error;
				if (Date.now() >= deadline) throw new WorktreeManagerError("worktree-manager/busy", "timed out waiting for the metadata transaction lock");
				await setTimeout$1(10);
			}
		}
	}
	serialized(path, operation) {
		const next = (this.queues.get(path) ?? Promise.resolve()).catch(() => {}).then(operation);
		const tail = next.then(() => {}, () => {});
		this.queues.set(path, tail);
		tail.then(() => {
			if (this.queues.get(path) === tail) this.queues.delete(path);
		});
		return next;
	}
	warn(message) {
		console.warn(`dsh-worktree-manager: ${message}`);
	}
};
function isNotFound(error) {
	return error?.code === "ENOENT";
}
//#endregion
//#region src/watcher.ts
/**
* Filesystem watcher for the worktree inventory cache. It follows the same
* shape as Orca's local worktree catalog: watches Git administration data for
* worktree/ref/branch changes and linked worktree roots for dirty-state
* changes, then invalidates the snapshot and re-warms it in the background.
*/
async function readGitDirs(checkoutPath) {
	try {
		const dotGit = join(checkoutPath, ".git");
		if ((await stat(dotGit)).isDirectory()) return {
			gitDir: dotGit,
			commonDir: dotGit
		};
		const raw = await readFile(dotGit, "utf8");
		const match = /^gitdir:\s*(.+?)\s*$/mu.exec(raw);
		if (match?.[1] === void 0) return null;
		const gitDir = resolve(checkoutPath, match[1]);
		return {
			gitDir,
			commonDir: resolve(gitDir, (await readFile(join(gitDir, "commondir"), "utf8")).trim())
		};
	} catch {
		return null;
	}
}
async function isDirectory(path) {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
}
function ignoredByRootWatch(filename) {
	if (filename === null) return false;
	return (typeof filename === "string" ? filename : filename.toString("utf8")).split(/[\\/]/u).some((part) => part === ".git" || part === "node_modules");
}
/**
* Debounced watcher set. `sync` reconciles the watched paths with the latest
* inventory; events invalidate first, then rebuild at most once per throttle.
*/
var WorktreeInventoryWatcher = class {
	options;
	watchers = /* @__PURE__ */ new Map();
	closed = false;
	timer;
	syncing;
	pendingTargets;
	refreshing = false;
	currentRefresh;
	refreshAgain = false;
	lastRefreshAt = 0;
	constructor(options) {
		this.options = options;
	}
	/** Invalidate the inventory and schedule a background rebuild. */
	invalidateAndRefresh() {
		this.changed();
	}
	/** Reconcile watchers with the repositories and worktrees in a snapshot. */
	sync(targets) {
		if (this.closed) return Promise.resolve();
		this.pendingTargets = targets;
		if (this.syncing !== void 0) return this.syncing;
		this.syncing = (async () => {
			while (this.pendingTargets !== void 0) {
				const next = this.pendingTargets;
				this.pendingTargets = void 0;
				try {
					await this.apply(next);
				} catch (error) {
					this.options.onError?.(error);
				}
			}
		})().finally(() => {
			this.syncing = void 0;
		});
		return this.syncing;
	}
	/** Stop all watchers and wait for in-flight reconciliation. */
	async close() {
		this.closed = true;
		this.pendingTargets = void 0;
		if (this.timer !== void 0) {
			clearTimeout(this.timer);
			this.timer = void 0;
		}
		for (const watcher of this.watchers.values()) watcher.close();
		this.watchers.clear();
		await Promise.allSettled([this.syncing, this.currentRefresh]);
	}
	async apply(targets) {
		const desired = /* @__PURE__ */ new Map();
		const add = (path, recursive = false) => {
			desired.set(`${recursive ? "r" : "d"}:${path}`, {
				path,
				recursive
			});
		};
		const seen = /* @__PURE__ */ new Set();
		for (const path of [...targets.repos, ...targets.worktrees]) {
			if (seen.has(path)) continue;
			seen.add(path);
			const dirs = await readGitDirs(path);
			if (dirs === null) continue;
			add(dirs.gitDir);
			if (dirs.commonDir !== dirs.gitDir) add(dirs.commonDir);
			const worktreesDir = join(dirs.commonDir, "worktrees");
			if (await isDirectory(worktreesDir)) add(worktreesDir);
			const headsDir = join(dirs.commonDir, "refs", "heads");
			if (await isDirectory(headsDir)) add(headsDir);
		}
		for (const path of targets.worktrees) if (await isDirectory(path)) {
			const dirs = await readGitDirs(path);
			if (dirs !== null) add(dirs.gitDir);
			add(path, true);
		}
		for (const [key, watcher] of this.watchers) {
			if (desired.has(key)) continue;
			watcher.close();
			this.watchers.delete(key);
		}
		for (const [key, spec] of desired) {
			if (this.watchers.has(key)) continue;
			this.watchSpec(key, spec);
		}
	}
	watchSpec(key, spec) {
		try {
			const watcher = watch(spec.path, {
				persistent: false,
				recursive: spec.recursive
			}, (_event, filename) => {
				if (this.closed) return;
				if (spec.recursive && ignoredByRootWatch(filename)) return;
				this.changed();
			});
			watcher.on("error", (error) => {
				if (this.closed) return;
				watcher.close();
				if (this.watchers.get(key) === watcher) this.watchers.delete(key);
				this.options.onError?.(error);
				this.changed();
			});
			this.watchers.set(key, watcher);
		} catch (error) {
			this.options.onError?.(error);
			if (spec.recursive) try {
				const fallback = watch(spec.path, { persistent: false }, (_event, filename) => {
					if (this.closed || ignoredByRootWatch(filename)) return;
					this.changed();
				});
				fallback.on("error", (cause) => this.options.onError?.(cause));
				this.watchers.set(key, fallback);
			} catch {}
		}
	}
	changed() {
		if (this.closed) return;
		this.options.invalidate();
		if (this.timer !== void 0) clearTimeout(this.timer);
		const debounce = this.options.debounceMs ?? 300;
		this.timer = setTimeout(() => {
			this.timer = void 0;
			this.refresh();
		}, debounce);
		this.timer.unref();
	}
	async refresh() {
		if (this.closed) return;
		if (this.refreshing) {
			this.refreshAgain = true;
			return;
		}
		const wait = (this.options.minRefreshIntervalMs ?? 500) - (Date.now() - this.lastRefreshAt);
		if (wait > 0) {
			this.timer = setTimeout(() => {
				this.timer = void 0;
				this.refresh();
			}, wait);
			this.timer.unref();
			return;
		}
		this.refreshing = true;
		this.lastRefreshAt = Date.now();
		const work = (async () => {
			try {
				const value = await this.options.refresh();
				this.options.onRefreshed?.(value);
			} catch (error) {
				this.options.onError?.(error);
			} finally {
				this.refreshing = false;
				if (this.refreshAgain) {
					this.refreshAgain = false;
					this.changed();
				}
			}
		})();
		this.currentRefresh = work;
		try {
			await work;
		} finally {
			if (this.currentRefresh === work) this.currentRefresh = void 0;
		}
	}
};
//#endregion
//#region src/service.ts
/**
* Host worktree manager: a Cordis Service with a stable in-process API, four
* agent tools and an authenticated same-origin HTTP route for the browser UI.
* The route and the tools call the same core operations.
*/
/** Authenticated same-origin route prefix used by the Client half. */
const HTTP_ROUTE_PREFIX = "/plugins/monozx-worktree-manager/api";
/**
* Worktree manager Host service. Other plugins may call its methods directly;
* agent tools and the browser route both delegate to the same implementation.
*/
var WorktreeManagerService = class extends Service {
	static inject = [
		"tools",
		"workspaceRegistry",
		"sessionQuery",
		"workingDirectory",
		"fs"
	];
	host;
	leases;
	meta;
	core;
	access;
	watcher;
	inventoryListeners = /* @__PURE__ */ new Set();
	eventResponses = /* @__PURE__ */ new Set();
	shutdown = new AbortController();
	warmup;
	constructor(ctx) {
		super(ctx, "worktreeManager");
		this.host = ctx;
		const stateDirectory = defaultStateDirectory();
		this.leases = new LeaseCoordinator(stateDirectory);
		this.meta = new MetaStore(join(stateDirectory, "meta"));
		this.core = new WorktreeManagerCore({
			registry: this.host.workspaceRegistry,
			sessionQuery: this.host.sessionQuery,
			sessionProjections: () => this.host.get("sessionProjections"),
			leases: this.leases,
			meta: this.meta,
			...this.host.logger === void 0 ? {} : { logger: this.host.logger }
		});
		this.watcher = new WorktreeInventoryWatcher({
			invalidate: () => this.core.invalidateInventory(),
			refresh: () => this.list({ fresh: true }),
			onRefreshed: (value) => {
				this.broadcastInventory(value);
			},
			...this.host.logger === void 0 ? {} : { onError: (error) => this.host.logger?.warn(`worktree-manager: inventory watcher failed: ${String(error)}`) }
		});
		this.access = new WorktreeLeaseAccess(this.leases, this.host.workingDirectory, this.host.fs, this.host.logger, () => {
			this.core.invalidateInventory();
			this.watcher.invalidateAndRefresh();
		});
	}
	async [Service.init]() {
		this.host.effect(() => this.host.tools.register(this.listWorktreesTool()), "worktree-manager: list_worktrees tool");
		this.host.effect(() => this.host.tools.register(this.getWorktreeTool()), "worktree-manager: get_worktree tool");
		this.host.effect(() => this.host.tools.register(this.setWorktreeMetaTool()), "worktree-manager: set_worktree_meta tool");
		this.host.effect(() => this.host.tools.register(this.removeWorktreeTool()), "worktree-manager: remove_worktree tool");
		this.host.effect(() => this.host.on("working-directory/access", (request, next) => this.access.access(request, next)), "worktree-manager: working-directory lease gate");
		this.host.effect(() => this.host.on("agent/created", async (payload) => {
			const agent = payload.agent;
			if (agent === void 0) return;
			try {
				await this.access.attach(agent);
			} catch (error) {
				this.host.logger?.warn(`worktree-manager: could not attach lease for ${agent.session.id}: ${String(error)}`);
				throw error;
			}
		}), "worktree-manager: attach lease for new agents");
		this.host.effect(() => this.host.on("agent/disposed", (payload) => {
			const agent = payload.agent;
			if (agent === void 0) return;
			return this.access.release(agent.session.id).catch((error) => {
				this.host.logger?.warn(`worktree-manager: could not release lease for ${agent.session.id}: ${String(error)}`);
			});
		}), "worktree-manager: release lease on agent disposal");
		this.host.effect(() => async () => {
			this.shutdown.abort();
			for (const response of this.eventResponses) response.end();
			this.eventResponses.clear();
			this.inventoryListeners.clear();
			await this.watcher.close();
			await this.access.dispose();
			await Promise.allSettled([this.warmup]);
		}, "worktree-manager: release all leases");
		const webServer = this.host.get("webServer");
		if (webServer !== void 0) this.host.effect(() => webServer.register({
			kind: "prefix",
			path: HTTP_ROUTE_PREFIX,
			auth: "required",
			handler: (req, res, peer) => this.handleHttp(req, res, peer)
		}), "worktree-manager: authenticated HTTP API");
		const agents = this.host.get("agents");
		for (const agent of agents?.list?.() ?? []) try {
			await this.access.attach(agent);
		} catch (error) {
			this.host.logger?.warn(`worktree-manager: could not attach lease for ${agent.session.id}: ${String(error)}`);
			throw error;
		}
		this.warmup = this.list({}, this.shutdown.signal).then(() => {}, (error) => {
			if (!this.shutdown.signal.aborted) this.host.logger?.warn(`worktree-manager: inventory warm-up failed: ${String(error)}`);
		});
	}
	/** List worktrees across all workspaces (or one optional workspace), with risk, holders, sessions and metadata. */
	async list(request = {}, signal) {
		const snapshot = await this.core.list(request, signal);
		this.watcher.sync({
			repos: snapshot.repos.map((repo) => repo.root),
			worktrees: snapshot.worktrees.map((row) => row.path)
		});
		return snapshot;
	}
	/** Update a worktree's status and/or single-line note. */
	async updateMeta(request, signal) {
		signal?.throwIfAborted();
		const meta = await this.core.updateMeta(request);
		this.watcher.invalidateAndRefresh();
		return meta;
	}
	/**
	* Reserve an idle, unreserved worktree for a Session that will enter later.
	* Placement for new worktrees and the actual directory entry stay with the
	* DSH worktree runtime; this call is the dispatch-facing claim.
	*/
	async reserve(request, signal) {
		signal?.throwIfAborted();
		const reservation = await this.core.reserve(request, signal);
		this.watcher.invalidateAndRefresh();
		return reservation;
	}
	/** Release a reservation by id and owner; repeating a successful release returns `released: false`. */
	async releaseReservation(request, signal) {
		signal?.throwIfAborted();
		const result = await this.core.releaseReservation(request, signal);
		if (result.released) this.watcher.invalidateAndRefresh();
		return result;
	}
	/**
	* Place an existing idle worktree for a Session that will enter later: hold
	* it with a reservation and optionally record its logical parent. Creating a
	* new worktree and the directory entry itself stay with the DSH runtime.
	*/
	async place(request, signal) {
		signal?.throwIfAborted();
		const placement = await this.core.place(request, signal);
		this.watcher.invalidateAndRefresh();
		return placement;
	}
	/** Remove one worktree directory or missing registration, keeping its branch. */
	async remove(request, signal) {
		const result = await this.core.remove(request, signal);
		this.watcher.invalidateAndRefresh();
		return result;
	}
	/** Read the worktree summary for one Session's current working directory. */
	async sessionWorktree(request, signal) {
		return this.core.locateSession(request, signal);
	}
	async handleHttp(req, res, peer) {
		try {
			if (peer?.principal?.kind !== "owner") {
				respondJson(res, 403, {
					ok: false,
					error: {
						code: "forbidden",
						message: "worktree manager requires the host owner"
					}
				});
				return;
			}
			const action = new URL(req.url ?? "/", "http://worktree-manager.invalid").pathname.slice(36).replace(/^\/+/u, "");
			if (req.method === "GET" && action === "events") {
				this.handleEvents(req, res);
				return;
			}
			if (req.method !== "POST") {
				respondJson(res, 405, {
					ok: false,
					error: {
						code: "method-not-allowed",
						message: "POST is required (GET is available for events)"
					}
				});
				return;
			}
			const body = await readJsonObject(req);
			const controller = new AbortController();
			res.on("close", () => {
				if (!res.writableEnded) controller.abort();
			});
			const timeout = AbortSignal.timeout(action === "remove" ? 9e4 : 3e4);
			const signal = AbortSignal.any([controller.signal, timeout]);
			let value;
			switch (action) {
				case "list": {
					const workspaceId = optionalString(body.workspaceId, "workspaceId");
					value = await this.list({
						...workspaceId === void 0 ? {} : { workspaceId },
						...body.fresh === true ? { fresh: true } : {}
					}, signal);
					break;
				}
				case "meta": {
					const status = body.status === void 0 || body.status === null ? body.status : requiredStatus(body.status);
					const parentPath = body.parentPath === void 0 || body.parentPath === null ? body.parentPath : requiredString(body.parentPath, "parentPath");
					const note = optionalString(body.note, "note");
					value = await this.updateMeta({
						path: requiredString(body.path, "path"),
						...status === void 0 ? {} : { status },
						...parentPath === void 0 ? {} : { parentPath },
						...note === void 0 ? {} : { note }
					}, signal);
					break;
				}
				case "remove":
					value = await this.remove({
						path: requiredString(body.path, "path"),
						repositoryRoot: requiredString(body.repositoryRoot, "repositoryRoot"),
						...body.confirmDirty === true ? { confirmDirty: true } : {}
					}, signal);
					break;
				case "session":
					value = await this.sessionWorktree({ sessionId: requiredString(body.sessionId, "sessionId") }, signal);
					break;
				default:
					respondJson(res, 404, {
						ok: false,
						error: {
							code: "not-found",
							message: `unknown worktree-manager API action: ${action}`
						}
					});
					return;
			}
			respondJson(res, 200, {
				ok: true,
				value
			});
		} catch (error) {
			if (error instanceof WorktreeManagerError) {
				respondJson(res, 200, {
					ok: false,
					error: {
						code: error.code,
						message: error.message,
						details: error.details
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
			this.host.logger?.warn(`worktree-manager: HTTP API request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
			respondJson(res, 500, {
				ok: false,
				error: {
					code: "internal",
					message: error instanceof Error ? error.message : String(error)
				}
			});
		}
	}
	handleEvents(req, res) {
		res.writeHead(200, {
			"content-type": "text/event-stream; charset=utf-8",
			"cache-control": "no-cache, no-store",
			"connection": "keep-alive",
			"x-accel-buffering": "no"
		});
		res.flushHeaders?.();
		res.write(": connected\n\n");
		this.eventResponses.add(res);
		const listener = (payload) => {
			if (res.writableEnded || res.destroyed) return;
			try {
				res.write(`event: inventory\ndata: ${JSON.stringify(payload)}\n\n`);
			} catch {}
		};
		this.inventoryListeners.add(listener);
		const heartbeat = setInterval(() => {
			if (res.writableEnded || res.destroyed) return;
			try {
				res.write(": ping\n\n");
			} catch {}
		}, 25e3);
		heartbeat.unref();
		let cleaned = false;
		const cleanup = () => {
			if (cleaned) return;
			cleaned = true;
			clearInterval(heartbeat);
			this.inventoryListeners.delete(listener);
			this.eventResponses.delete(res);
			req.off("close", cleanup);
			res.off("close", cleanup);
		};
		req.once("close", cleanup);
		res.once("close", cleanup);
	}
	broadcastInventory(snapshot) {
		const payload = { generatedAt: snapshot.generatedAt };
		for (const listener of this.inventoryListeners) listener(payload);
	}
	listWorktreesTool() {
		const self = this;
		return defineTool({
			name: "list_worktrees",
			description: "List linked Git worktrees across all configured workspaces (or one optional workspace) with branch, uncommitted-change risk, live occupancy, associated sessions and user metadata. Results are grouped by repository. This does not create, enter or remove worktrees.",
			parameters: { workspaceId: {
				type: "string",
				description: "Optional workspace id filter; omitted lists worktrees from every configured workspace."
			} },
			output: jsonOutput(),
			isConcurrencySafe: () => true,
			async execute(args, exec) {
				try {
					return asJson(await self.list(args.workspaceId === void 0 ? {} : { workspaceId: args.workspaceId }, exec.signal));
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	getWorktreeTool() {
		const self = this;
		return defineTool({
			name: "get_worktree",
			description: "Read one linked Git worktree row by its canonical path, including uncommitted changes, live occupancy, associated sessions and metadata.",
			parameters: {
				path: {
					type: "string",
					required: true,
					description: "Canonical worktree directory to inspect."
				},
				workspaceId: {
					type: "string",
					description: "Optional workspace id; omitted searches all configured workspaces."
				}
			},
			output: jsonOutput(),
			isConcurrencySafe: () => true,
			async execute(args, exec) {
				try {
					return asJson({ worktree: await self.core.findWorktree(args.path, args.workspaceId === void 0 ? {} : { workspaceId: args.workspaceId }, exec.signal) });
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	setWorktreeMetaTool() {
		const self = this;
		return defineTool({
			name: "set_worktree_meta",
			description: "Set or clear the lightweight status, logical parent worktree and single-line note of a linked Git worktree. The parent is ownership metadata, independent of the Git base branch. This writes only manager metadata, never Git state.",
			parameters: {
				path: {
					type: "string",
					required: true,
					description: "Canonical worktree directory."
				},
				status: {
					type: "string",
					enum: [
						"todo",
						"in_progress",
						"review",
						"done"
					],
					description: "Lifecycle label to set."
				},
				clearStatus: {
					type: "boolean",
					description: "Clear the status label instead of setting one."
				},
				parentPath: {
					type: "string",
					description: "Canonical directory of the logical parent (a linked worktree or checkout), independent of the Git base."
				},
				clearParent: {
					type: "boolean",
					description: "Clear the logical parent instead of setting one."
				},
				note: {
					type: "string",
					description: "New single-line note; an empty string clears it."
				}
			},
			output: jsonOutput(),
			async execute(args, exec) {
				try {
					if (args.clearStatus === true && args.status !== void 0) return failureResult(new WorktreeManagerError("worktree-manager/invalid-argument", "status and clearStatus cannot be combined", { message: "status and clearStatus cannot be combined" }));
					if (args.clearParent === true && args.parentPath !== void 0) return failureResult(new WorktreeManagerError("worktree-manager/invalid-argument", "parentPath and clearParent cannot be combined", { message: "parentPath and clearParent cannot be combined" }));
					const request = {
						path: args.path,
						...args.clearStatus === true ? { status: null } : args.status === void 0 ? {} : { status: args.status },
						...args.clearParent === true ? { parentPath: null } : args.parentPath === void 0 ? {} : { parentPath: args.parentPath },
						...args.note === void 0 ? {} : { note: args.note }
					};
					return asJson({
						ok: true,
						meta: await self.updateMeta(request, exec.signal)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
	removeWorktreeTool() {
		const self = this;
		return defineTool({
			name: "remove_worktree",
			description: "Remove a linked Git worktree checkout or clean its missing registration after an explicit approval and safety checks. Branches and commits are always kept. Fails while a live session holds the worktree; dirty worktrees require confirmDirty=true.",
			parameters: {
				path: {
					type: "string",
					required: true,
					description: "Canonical worktree directory to remove."
				},
				confirmDirty: {
					type: "boolean",
					description: "Explicitly confirm that uncommitted changes may be lost."
				},
				workspaceId: {
					type: "string",
					description: "Optional workspace id used to locate the row."
				}
			},
			output: jsonOutput(),
			async execute(args, exec) {
				if (exec.agent === void 0) throw new Error("remove_worktree requires a calling agent");
				try {
					const row = await self.core.findWorktree(args.path, args.workspaceId === void 0 ? {} : { workspaceId: args.workspaceId }, exec.signal);
					if (row === null) return failureResult(new WorktreeManagerError("worktree-manager/not-found", `worktree not found: ${args.path}`, { path: args.path }));
					const precheck = removalPrecheck(row, args.confirmDirty === true);
					if (precheck !== null) return failureResult(precheck);
					const approval = self.host.get("approval");
					if (approval === void 0) return asJson({
						ok: false,
						error: {
							code: "approval-unavailable",
							message: "remove_worktree requires an approval channel"
						}
					});
					const outcome = await approval.request({
						agent: exec.agent,
						toolName: "remove_worktree",
						signal: exec.signal,
						reason: row.dirty === null || row.dirty.files === 0 ? `Remove worktree ${row.branch ?? row.path}? Its branch and commits will be kept.` : `Remove worktree ${row.branch ?? row.path} and discard ${row.dirty.files} uncommitted changed file(s)? Its branch and commits will be kept.`
					});
					if (outcome !== "allowed-once") return asJson({
						ok: false,
						error: {
							code: "approval-denied",
							message: `user did not allow remove_worktree (${outcome})`
						}
					});
					return asJson({
						ok: true,
						result: await self.remove({
							path: row.path,
							repositoryRoot: row.repositoryRoot,
							...args.confirmDirty === true ? { confirmDirty: true } : {}
						}, exec.signal)
					});
				} catch (error) {
					return failureResult(error);
				}
			}
		});
	}
};
/** Default local state directory: under the DSH home when known, otherwise `~/.dsh`. */
function defaultStateDirectory() {
	const override = process.env.DSH_WORKTREE_MANAGER_STATE_DIR;
	if (override !== void 0 && override.length > 0) return override;
	const profileDir = process.env.DSH_PROFILE_DIR;
	return join(process.env.DSH_HOME ?? (profileDir !== void 0 && profileDir.length > 0 ? dirname(dirname(profileDir)) : void 0) ?? join(homedir(), ".dsh"), "worktree-manager");
}
function removalPrecheck(row, confirmDirty) {
	if (row.locked) return new WorktreeManagerError("worktree-manager/locked", `worktree is locked in Git; unlock it before removal: ${row.path}`, { path: row.path });
	if (row.holders.length > 0) return new WorktreeManagerError("worktree-manager/occupied", `worktree is in use by ${row.holders.length} session(s)`, {
		path: row.path,
		holders: row.holders
	});
	if (row.dirty !== null && row.dirty.files > 0 && !confirmDirty) return new WorktreeManagerError("worktree-manager/dirty", `worktree has ${row.dirty.files} uncommitted changed file(s)`, {
		path: row.path,
		dirty: row.dirty
	});
	return null;
}
function failureResult(error) {
	if (error instanceof WorktreeManagerError) return asJson({
		ok: false,
		error: {
			code: error.code,
			message: error.message,
			details: error.details
		}
	});
	return asJson({
		ok: false,
		error: {
			code: "internal",
			message: error instanceof Error ? error.message : String(error)
		}
	});
}
function asJson(value) {
	return value;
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
function requiredStatus(value) {
	if (value === "todo" || value === "in_progress" || value === "review" || value === "done") return value;
	throw new TypeError(`unsupported worktree status: ${String(value)}`);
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
* Register the worktree manager service on the plugin context.
* @compat-feature worktree-manager-host
*/
function mountWorktreeManagerHost(ctx) {
	ctx.plugin(WorktreeManagerService);
}
//#endregion
//#region src/compat.host.ts
const compat = defineCompat({ features: { "worktree-manager-host": {
	policy: "optional",
	mount: mountWorktreeManagerHost,
	requires: [
		"tools",
		"workspaceRegistry",
		"sessionQuery",
		"workingDirectory",
		"fs"
	],
	capabilities: { "required": {
		"tools": ["register"],
		"workspaceRegistry": ["list"],
		"sessionQuery": [
			"listSessions",
			"observeSession",
			"readTitleSnapshots"
		],
		"workingDirectory": ["get", "host"],
		"fs": ["resolve", "processPath"]
	} }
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
export { DEFAULT_RESERVATION_TTL_MS, LeaseCoordinator, MAX_RESERVATION_TTL_MS, WorktreeManagerCore, WorktreeManagerError, WorktreeManagerService, apply, defaultStateDirectory, findLinkedWorktreeRoot, isWithin };
