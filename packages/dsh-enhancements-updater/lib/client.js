window.__ModuleLoader__.load({
	id: "@monozx/dsh-enhancements-updater",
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
		/** Package name used as the bundle's stable identity. */
		const MANAGER_PACKAGE = "@monozx/dsh-enhancements-updater";
		//#endregion
		//#region src/client/hub.ts
		/**
		* Installation and update checks for installed user plugins. Whitelisted
		* repository plugins use this repository's line-tag policy; all other
		* installed registry plugins use DSH's generic listVersions decision.
		* This file uses only narrow structural faces of the Plugin Manager Remote;
		* the overlay treats every capability as optional.
		*/
		/** The whitelist: these plugins get first-install actions and line-tag updates. */
		const MANAGED_PLUGINS = [{
			packageName: "@monozx/dsh-sidechat-enhancements",
			installSpec: "@monozx/dsh-sidechat-enhancements@dsh-{line}",
			titleKey: "sidechatTitle"
		}];
		const HUB_DISMISSAL_KEY = "dsh-enhancements-updater:hub-dismissal";
		const REGISTRY = "https://registry.npmjs.org";
		function defaultStorage() {
			try {
				return typeof localStorage === "undefined" ? void 0 : localStorage;
			} catch {
				return;
			}
		}
		/** Read a readable error from a remote failure, a thrown value or a string. */
		function failureText(error, fallback) {
			if (typeof error === "string" && error.trim().length > 0) return error.trim();
			if (error instanceof Error && error.message.trim().length > 0) return error.message.trim();
			if (error !== null && typeof error === "object") {
				const value = error;
				for (const candidate of [
					value.diagnostic,
					value.message,
					value.code
				]) if (typeof candidate === "string" && candidate.trim().length > 0) return candidate.trim();
			}
			return fallback;
		}
		/** Read the Plugin Manager Remote from the context without a hard dependency. */
		function pluginManagerOf(ctx) {
			try {
				const read = ctx.get.bind(ctx);
				for (const name of ["remote:pluginManager", "remote.pluginManager"]) {
					const candidate = read(name);
					if (candidate === null || typeof candidate !== "object") continue;
					const manager = candidate;
					if (typeof manager.listBundles === "function") return manager;
				}
				return;
			} catch {
				return;
			}
		}
		/** Read the running DSH release when the Client module system advertises it. */
		function readRunningDshVersion(ctx) {
			try {
				const fromModules = ctx.get.bind(ctx)("modules")?.manifest?.release?.version;
				if (typeof fromModules === "string" && fromModules.trim().length > 0) return fromModules.trim();
				const fromBoot = globalThis.__DSH_BOOT__?.release?.version;
				return typeof fromBoot === "string" && fromBoot.trim().length > 0 ? fromBoot.trim() : void 0;
			} catch {
				return;
			}
		}
		/** Reduce a DSH version such as `0.3.0-rc.2` to the line `0.3`. */
		function dshLine(version) {
			if (version === void 0) return void 0;
			const match = /^v?(\d+)\.(\d+)\./u.exec(version.trim());
			return match === null ? void 0 : `${Number(match[1])}.${Number(match[2])}`;
		}
		/** Resolve one whitelist entry's install spec for the running DSH line. */
		function installSpecFor(entry, dshVersion) {
			if (!entry.installSpec.includes("{line}")) return entry.installSpec;
			const line = dshLine(dshVersion);
			return line === void 0 ? void 0 : entry.installSpec.replaceAll("{line}", line);
		}
		/** Read one package's npm dist-tag value, such as `dsh-0.3` -> `0.3.4`. */
		async function resolveDistTagVersion(packageName, tag, fetchImpl = globalThis.fetch) {
			if (typeof fetchImpl !== "function" || packageName.trim() === "" || tag.trim() === "") return void 0;
			const encoded = packageName.startsWith("@") ? `@${encodeURIComponent(packageName.slice(1))}` : encodeURIComponent(packageName);
			const controller = new AbortController();
			const timer = setTimeout(() => {
				controller.abort();
			}, 1e4);
			try {
				const response = await fetchImpl(`${REGISTRY}/${encoded}`, {
					headers: { accept: "application/json" },
					signal: controller.signal
				});
				if (!response.ok) return void 0;
				const version = (await response.json())["dist-tags"]?.[tag];
				return typeof version === "string" && version.trim().length > 0 ? version.trim() : void 0;
			} catch {
				return;
			} finally {
				clearTimeout(timer);
			}
		}
		function usableRelease(version) {
			if (version.bundle !== true || version.incompatible !== void 0) return false;
			if (typeof version.deprecated === "string" && version.deprecated.trim().length > 0) return false;
			return version.prerelease !== true && !version.version.includes("-");
		}
		/**
		* Pick the newest stable, compatible, non-deprecated bundle release from DSH's
		* own `listVersions` answer. DSH has already evaluated each candidate's
		* `engines.dsh`, so this hub never interprets compatibility ranges itself.
		*/
		function pickUpdateCandidate(listing) {
			if (listing === void 0) return void 0;
			if (listing.status !== void 0 && listing.status !== "listed") return void 0;
			if (!Array.isArray(listing.versions)) return void 0;
			const match = listing.versions.find(usableRelease);
			if (match === void 0) return void 0;
			return {
				version: match.version,
				...listing.registry === void 0 ? {} : { registry: listing.registry }
			};
		}
		/**
		* Inspect every installed registry plugin from DSH's user profile.
		* Whitelisted entries use this repository's line-tag policy for both first
		* installs and updates. Other installed plugins use DSH's own generic
		* `listVersions` compatibility decision. Uninstalled unknown plugins are not
		* discoverable and are left to DSH's native Plugins page.
		*/
		async function inspectManagedPlugins(manager, dshVersion, entries = MANAGED_PLUGINS, resolveLineVersion = resolveDistTagVersion) {
			let listed;
			try {
				listed = await manager.listBundles({});
			} catch (error) {
				return {
					actions: [],
					problem: failureText(error, "Could not read installed bundles")
				};
			}
			if (!listed.ok) return {
				actions: [],
				problem: failureText(listed.error, "Could not read installed bundles")
			};
			const bundles = Array.isArray(listed.value) ? listed.value : [];
			const byName = new Map(bundles.map((bundle) => [bundle.name, bundle]));
			const actions = [];
			for (const entry of entries) {
				const bundle = byName.get(entry.packageName);
				if (bundle === void 0 || bundle.installed !== true) {
					const spec = installSpecFor(entry, dshVersion);
					if (spec !== void 0 && typeof manager.installBundle === "function") {
						let installSpec = spec;
						let installable = true;
						if (typeof manager.inspect === "function") try {
							const inspected = await manager.inspect(spec, {});
							if (inspected.ok) {
								if (inspected.value?.status === "refused") installable = false;
								else if (typeof inspected.value?.version === "string" && inspected.value.version.trim().length > 0) installSpec = `${entry.packageName}@${inspected.value.version.trim()}`;
							}
						} catch {}
						if (installable) actions.push({
							kind: "install",
							entry,
							spec: installSpec
						});
					}
					continue;
				}
				if (bundle.availability !== void 0 && bundle.availability !== "profile") continue;
				if (bundle.update !== "registry") continue;
				if (typeof manager.listVersions !== "function" || typeof manager.updateBundle !== "function") continue;
				const lineSpec = installSpecFor(entry, dshVersion);
				if (lineSpec === void 0 || !entry.installSpec.includes("{line}")) continue;
				const tag = lineSpec.slice(lineSpec.lastIndexOf("@") + 1);
				try {
					const [listing, taggedVersion] = await Promise.all([manager.listVersions(entry.packageName, {}), resolveLineVersion(entry.packageName, tag)]);
					if (!listing.ok) continue;
					if (taggedVersion === void 0 || listedVersionIsMissing(listing.value, taggedVersion)) continue;
					const target = listing.value?.versions?.find((version) => version.version === taggedVersion);
					if (target === void 0 || !usableRelease(target)) continue;
					const candidate = {
						version: taggedVersion,
						...listing.value?.registry === void 0 ? {} : { registry: listing.value.registry }
					};
					actions.push({
						kind: "update",
						entry,
						candidate,
						...bundle.version === void 0 ? {} : { installedVersion: bundle.version }
					});
				} catch {}
			}
			const configured = new Set(entries.map((entry) => entry.packageName));
			for (const bundle of [...byName.values()].sort((left, right) => left.name.localeCompare(right.name))) {
				if (configured.has(bundle.name) || bundle.name === "@monozx/dsh-enhancements-updater") continue;
				if (bundle.installed !== true) continue;
				if (bundle.availability !== void 0 && bundle.availability !== "profile") continue;
				if (bundle.update !== "registry") continue;
				if (typeof manager.listVersions !== "function" || typeof manager.updateBundle !== "function") continue;
				try {
					const listing = await manager.listVersions(bundle.name, {});
					if (!listing.ok) continue;
					const candidate = pickUpdateCandidate(listing.value);
					if (candidate === void 0) continue;
					actions.push({
						kind: "update",
						entry: {
							packageName: bundle.name,
							installSpec: ""
						},
						candidate,
						...bundle.version === void 0 ? {} : { installedVersion: bundle.version }
					});
				} catch {}
			}
			return { actions };
		}
		function listedVersionIsMissing(listing, version) {
			return !Array.isArray(listing?.versions) || listing.versions.every((item) => item.version !== version);
		}
		function successfulApplication(application) {
			return application === "applied" || application === "restart-required";
		}
		function failedOutcome(error) {
			return {
				ok: false,
				restartRequired: false,
				error
			};
		}
		/** Execute one install or update through DSH's own Plugin Manager Remote. */
		async function executeHubAction(manager, action) {
			try {
				if (action.kind === "install") {
					if (typeof manager.installBundle !== "function") return failedOutcome("Installing is unavailable in this DSH version");
					const answer = await manager.installBundle(action.spec, {});
					if (!answer.ok) return failedOutcome(failureText(answer.error, "Plugin Manager request failed"));
					const change = answer.value;
					if (change === void 0 || !successfulApplication(change.application)) return failedOutcome(failureText(change?.error, `Install did not complete (${change?.application ?? "unknown"})`));
					return {
						ok: true,
						restartRequired: change.application === "restart-required"
					};
				}
				if (typeof manager.updateBundle !== "function") return failedOutcome("Updating is unavailable in this DSH version");
				const options = action.candidate.registry === void 0 ? {} : { registry: action.candidate.registry };
				const answer = await manager.updateBundle(action.entry.packageName, action.candidate.version, options);
				if (!answer.ok) return failedOutcome(failureText(answer.error, "Plugin Manager request failed"));
				const value = answer.value;
				if (value?.step !== "install") return failedOutcome(failureText(value?.result?.error, `Update stopped at ${value?.step ?? "an unknown step"}`));
				const application = value.result?.application;
				if (!successfulApplication(application)) return failedOutcome(failureText(value.result?.error, `Update did not complete (${application ?? "unknown"})`));
				return {
					ok: true,
					restartRequired: application === "restart-required"
				};
			} catch (error) {
				return failedOutcome(failureText(error, "Plugin Manager request failed"));
			}
		}
		/** Stable key for a row while an action is in flight. */
		function actionKey(action) {
			return action.kind === "install" ? `install:${action.entry.packageName}:${action.spec}` : `update:${action.entry.packageName}:${action.candidate.version}`;
		}
		/** Stable identity of the currently actionable set, used for dismissal. */
		function actionSignature(actions) {
			return actions.map(actionKey).sort().join("|");
		}
		/** Whether the user dismissed exactly this actionable set on this DSH version. */
		function isHubDismissed(actions, dshVersion, storage = defaultStorage()) {
			if (storage === void 0 || actions.length === 0) return false;
			try {
				const raw = storage.getItem(HUB_DISMISSAL_KEY);
				if (raw === null) return false;
				const record = JSON.parse(raw);
				return record.dshVersion === (dshVersion ?? "") && record.signature === actionSignature(actions);
			} catch {
				return false;
			}
		}
		/** Persist dismissal until the actionable set or running DSH version changes. */
		function dismissHub(actions, dshVersion, storage = defaultStorage()) {
			if (storage === void 0 || actions.length === 0) return;
			try {
				storage.setItem(HUB_DISMISSAL_KEY, JSON.stringify({
					dshVersion: dshVersion ?? "",
					signature: actionSignature(actions)
				}));
			} catch {}
		}
		//#endregion
		//#region src/client/EnhancementsHub.tsx
		/** Minimal cross-version install/update overlay for the configured whitelist. */
		const styles = {
			card: {
				position: "fixed",
				right: "24px",
				bottom: "24px",
				zIndex: 1100,
				boxSizing: "border-box",
				width: "min(360px, calc(100vw - 24px))",
				maxHeight: "min(70vh, 520px)",
				overflowY: "auto",
				padding: "12px 14px",
				border: "1px solid var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.35))",
				borderRadius: "12px",
				background: "var(--dsw-alias-bg-layer-2, #ffffff)",
				color: "var(--dsw-alias-label-primary, #111111)",
				boxShadow: "var(--dsw-shadow-lv3, 0 8px 28px rgba(0, 0, 0, 0.18))",
				fontFamily: "inherit",
				fontSize: "13px",
				lineHeight: 1.45,
				display: "flex",
				flexDirection: "column",
				gap: "8px",
				pointerEvents: "auto"
			},
			header: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px"
			},
			title: {
				fontWeight: 600,
				fontSize: "13px"
			},
			summary: {
				color: "var(--dsw-alias-label-tertiary, #666666)",
				fontSize: "12px"
			},
			row: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "12px"
			},
			label: {
				display: "flex",
				flexDirection: "column",
				minWidth: 0
			},
			note: {
				color: "var(--dsw-alias-label-secondary, #444444)",
				fontSize: "12px",
				overflowWrap: "anywhere"
			},
			action: {
				flex: "none",
				border: "1px solid var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.35))",
				borderRadius: "8px",
				padding: "4px 10px",
				background: "var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.12))",
				color: "inherit",
				fontFamily: "inherit",
				fontSize: "12px",
				cursor: "pointer"
			},
			quietAction: {
				flex: "none",
				border: "none",
				padding: 0,
				background: "transparent",
				color: "var(--dsw-alias-label-tertiary, #666666)",
				fontFamily: "inherit",
				fontSize: "12px",
				cursor: "pointer"
			}
		};
		function withCount(template, count) {
			return template.replaceAll("{count}", String(count));
		}
		/**
		* Render an actionable, dismissible card when a whitelisted plugin can be
		* installed or any installed registry plugin has a compatible update. Missing
		* manager or slot capabilities simply render nothing.
		*/
		function EnhancementsHub({ ctx, t }) {
			const [view, setView] = (0, react.useState)({ phase: "hidden" });
			const [note, setNote] = (0, react.useState)(void 0);
			const [busy, setBusy] = (0, react.useState)(void 0);
			const mounted = (0, react.useRef)(true);
			const load = (0, react.useCallback)(async () => {
				const manager = pluginManagerOf(ctx);
				if (manager === void 0) {
					if (mounted.current) setView({ phase: "hidden" });
					return;
				}
				const dshVersion = readRunningDshVersion(ctx);
				const result = await inspectManagedPlugins(manager, dshVersion);
				if (!mounted.current) return;
				if (result.actions.length === 0) {
					setView({ phase: "hidden" });
					return;
				}
				setView({
					phase: "ready",
					actions: result.actions,
					dismissed: isHubDismissed(result.actions, dshVersion),
					dshVersion
				});
			}, [ctx]);
			(0, react.useEffect)(() => {
				mounted.current = true;
				load();
				return () => {
					mounted.current = false;
				};
			}, [load]);
			const run = (0, react.useCallback)(async (action) => {
				const manager = pluginManagerOf(ctx);
				if (manager === void 0 || busy !== void 0) return;
				setBusy(actionKey(action));
				setNote(void 0);
				const outcome = await executeHubAction(manager, action);
				if (!mounted.current) return;
				setBusy(void 0);
				if (!outcome.ok) {
					setNote(t("actionFailed").replaceAll("{reason}", outcome.error ?? "Plugin Manager request failed"));
					return;
				}
				setNote(t(outcome.restartRequired ? "actionRestart" : "actionApplied"));
				if (outcome.restartRequired) {
					setView({ phase: "hidden" });
					return;
				}
				await load();
			}, [
				busy,
				ctx,
				load,
				t
			]);
			const dismiss = () => {
				if (view.phase !== "ready") return;
				dismissHub(view.actions, view.dshVersion);
				setView({
					...view,
					dismissed: true
				});
			};
			const actions = view.phase === "ready" && !view.dismissed ? view.actions : [];
			if (actions.length === 0 && note === void 0) return null;
			const missing = actions.filter((action) => action.kind === "install").length;
			const updates = actions.length - missing;
			const summary = [missing === 0 ? "" : withCount(t("missingCount"), missing), updates === 0 ? "" : withCount(t("updateCount"), updates)].filter((part) => part.length > 0).join(" · ");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				style: styles.card,
				role: "region",
				"aria-label": t("heading"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: styles.header,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: styles.title,
							children: t("heading")
						}), actions.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							style: styles.quietAction,
							onClick: () => {
								setNote(void 0);
							},
							children: t("close")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							style: styles.quietAction,
							onClick: dismiss,
							children: t("dismiss")
						})]
					}),
					summary.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: styles.summary,
						children: summary
					}) : null,
					actions.map((action) => {
						const key = actionKey(action);
						const working = busy === key;
						const title = action.entry.titleKey === void 0 ? action.entry.packageName : t(action.entry.titleKey);
						const label = action.kind === "install" ? working ? t("installing") : t("install") : working ? t("updating") : t("updateTo").replaceAll("{version}", action.candidate.version);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: styles.row,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								style: styles.label,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: title }), action.entry.titleKey === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: styles.note,
									children: action.entry.packageName
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: styles.action,
								disabled: busy !== void 0,
								onClick: () => {
									run(action);
								},
								children: label
							})]
						}, key);
					}),
					note === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: styles.note,
						role: "status",
						children: note
					})
				]
			});
		}
		//#endregion
		//#region src/client/locales.ts
		/** Localized copy for the minimal installation and update hub. */
		/** Client locale namespace of this bundle. */
		const NS = "dshEnhancementsHub";
		const en = {
			heading: "DSH Enhancements Updater",
			missingCount: "{count} not installed",
			updateCount: "{count} update(s) available",
			install: "Install",
			installing: "Installing…",
			updateTo: "Update to {version}",
			updating: "Updating…",
			dismiss: "Dismiss",
			close: "Close",
			actionFailed: "Action failed: {reason}",
			actionApplied: "Done.",
			actionRestart: "Done. Restart DSH to apply it.",
			sidechatTitle: "Side chat enhancements"
		};
		/** Dictionaries for every locale DSH registers. */
		const dictionaries = {
			zh: {
				heading: "DSH 增强插件更新器",
				missingCount: "{count} 个尚未安装",
				updateCount: "{count} 个可更新",
				install: "安装",
				installing: "安装中…",
				updateTo: "更新到 {version}",
				updating: "更新中…",
				dismiss: "关闭",
				close: "关闭",
				actionFailed: "操作失败：{reason}",
				actionApplied: "已完成。",
				actionRestart: "已完成，重启 DSH 后生效。",
				sidechatTitle: "侧聊增强"
			},
			en,
			ja: en,
			es: en,
			fr: en,
			de: en,
			ru: en,
			pt: en
		};
		//#endregion
		//#region src/client/mounts.ts
		/**
		* Register the hub's localized copy and its cross-version shell overlay.
		* @compat-feature enhancements-hub
		*/
		function mountEnhancementsHub(ctx) {
			for (const [locale, dictionary] of Object.entries(dictionaries)) ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `dsh-enhancements-updater: ${locale} copy`);
			const t = ctx.locale.bind(NS);
			ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "monozx-enhancements-hub",
				inject: () => ({
					ctx,
					t
				})
			}, EnhancementsHub)), "dsh-enhancements-updater: update hub overlay");
		}
		//#endregion
		//#region src/client/compat.client.ts
		const compat = defineCompat({ features: { "enhancements-hub": {
			policy: "optional",
			mount: mountEnhancementsHub,
			requires: ["slots", "locale"]
		} } });
		//#endregion
		//#region src/client/index.ts
		/** No optional service is required for this bundle to start; the gate handles them. */
		const inject = [];
		/**
		* Mount the whitelist hub through the compatibility gate.
		* @param ctx - Client root.
		* @returns a disposer for the feature scopes.
		*/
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
		exports.MANAGER_PACKAGE = MANAGER_PACKAGE;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
