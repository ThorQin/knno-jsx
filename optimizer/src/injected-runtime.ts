/**
 * Injected runtime functions for Phase 1 structured dispatch.
 *
 * These are NOT part of the @knno/jsx runtime package. Instead, the optimizer
 * injects them directly into the output bundle when needed.
 *
 * The injected functions reference these runtime exports as free variables:
 *   - pushTracking, popTracking, registerRefCleanup  (from signal)
 *
 * The optimizer adds imports for these when injecting.
 */

// ─── jx_cls_comp ─────────────────────────────────────────────────────────────

export const JX_CLS_COMP = `
function jx_cls_comp(tag, props, key) {
  props = props ?? {};
  if (key !== void 0) props.key = key;
  const obj = new tag(props);
  const elm = obj.render();
  if (typeof props.ref === "function") {
    let _rc;
    pushTracking(null);
    try { _rc = props.ref(obj); }
    finally { popTracking(); }
    if (typeof _rc === "function") registerRefCleanup(_rc);
  }
  return elm;
}
`;

// ─── Injector ────────────────────────────────────────────────────────────────

/** Map of helper name to injected source. */
const INJECTED: Record<string, string> = {
	jx_cls_comp: JX_CLS_COMP,
};

/** Names of functions that should be injected (not imported from runtime). */
export const INJECTED_NAMES = new Set(Object.keys(INJECTED));

/** Free variables referenced by injected functions that must be imported from runtime. */
export const INJECTED_DEPS: Record<string, string[]> = {
	jx_cls_comp: ['pushTracking', 'popTracking', 'registerRefCleanup'],
};

/**
 * Get the injected source code for a set of helper names.
 */
export function getInjectedSource(names: Set<string>): string {
	const parts: string[] = [];
	for (const name of INJECTED_NAMES) {
		if (names.has(name)) {
			parts.push(INJECTED[name].trim());
		}
	}
	return parts.join('\n\n');
}

/**
 * Get the set of runtime imports needed by the injected functions.
 */
export function getInjectedDeps(names: Set<string>): Set<string> {
	const deps = new Set<string>();
	for (const name of INJECTED_NAMES) {
		if (names.has(name)) {
			for (const dep of INJECTED_DEPS[name]) {
				deps.add(dep);
			}
		}
	}
	return deps;
}
