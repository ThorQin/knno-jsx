/**
 * Injected runtime functions for Phase 1 structured dispatch.
 *
 * These are NOT part of the @knno/jsx runtime package. Instead, the optimizer
 * injects them directly into the output bundle when needed.
 *
 * The injected functions reference these runtime exports as free variables:
 *   - track, setAttr, appendAll, setCSS  (from utils/signal)
 *   - ns, REF_CLEANUP, pushTracking, popTracking  (from namespace/signal)
 *
 * The optimizer adds imports for these when injecting.
 */

// ─── jx_node ─────────────────────────────────────────────────────────────────

export const JX_NODE = `
function jx_node(tag, attrs, children, _key) {
  const ctx = typeof window !== "undefined" ? window : globalThis;
  const doc = ctx.document;
  // ns is imported from @knno/jsx — undefined means HTML namespace (createElement)
  const el = ns
    ? doc.createElementNS(ns, tag)
    : doc.createElement(tag);

  for (let i = 0; i < attrs.length; i++) {
    const attr = attrs[i];
    switch (attr.type) {
      case 0: el.setAttribute(attr.key, attr.value); break;
      case 1: el.setAttribute(attr.key, String(attr.value)); break;
      case 2: if (attr.value) el.setAttribute(attr.key, attr.key); break;
      case 3: track(el, () => { el.setAttribute(attr.key, attr.value()); }); break;
      case 4: track(el, () => { el.setAttribute(attr.key, String(attr.value())); }); break;
      case 5: track(el, () => { attr.value() ? el.setAttribute(attr.key, attr.key) : el.removeAttribute(attr.key); }); break;
      case 6: track(el, () => { setAttr(el, attr.key, attr.value()); }); break;
      case 7: el.addEventListener(attr.key, attr.value, attr.capture ? { capture: true } : void 0); break;
      case 8: el[attr.key] = attr.value; break;
      case 9: track(el, () => { el[attr.key] = attr.value(); }); break;
      case 10: el.style.cssText = attr.value; break;
      case 11: setCSS(el, attr.value); break;
      case 12: track(el, () => { setCSS(el, attr.value()); }); break;
      case 13: el.className = attr.value; break;
      case 14: track(el, () => { el.className = attr.value(); }); break;
      case 15: el[REF_CLEANUP] = attr.value(el) ?? void 0; break;
    }
  }

  if (children !== void 0) {
    appendAll(el, children);
  }

  return el;
}
`;

// ─── jx_node_ns ──────────────────────────────────────────────────────────────

export const JX_NODE_NS = `
function jx_node_ns(nsUri, tag, attrs, children, _key) {
  const ctx = typeof window !== "undefined" ? window : globalThis;
  const doc = ctx.document;
  const el = doc.createElementNS(nsUri, tag);

  for (let i = 0; i < attrs.length; i++) {
    const attr = attrs[i];
    switch (attr.type) {
      case 0: el.setAttribute(attr.key, attr.value); break;
      case 1: el.setAttribute(attr.key, String(attr.value)); break;
      case 2: if (attr.value) el.setAttribute(attr.key, attr.key); break;
      case 3: track(el, () => { el.setAttribute(attr.key, attr.value()); }); break;
      case 4: track(el, () => { el.setAttribute(attr.key, String(attr.value())); }); break;
      case 5: track(el, () => { attr.value() ? el.setAttribute(attr.key, attr.key) : el.removeAttribute(attr.key); }); break;
      case 6: track(el, () => { setAttr(el, attr.key, attr.value()); }); break;
      case 7: el.addEventListener(attr.key, attr.value, attr.capture ? { capture: true } : void 0); break;
      case 8: el[attr.key] = attr.value; break;
      case 9: track(el, () => { el[attr.key] = attr.value(); }); break;
      case 10: el.style.cssText = attr.value; break;
      case 11: setCSS(el, attr.value); break;
      case 12: track(el, () => { setCSS(el, attr.value()); }); break;
      case 13: el.className = attr.value; break;
      case 14: track(el, () => { el.className = attr.value(); }); break;
      case 15: el[REF_CLEANUP] = attr.value(el) ?? void 0; break;
    }
  }

  if (children !== void 0) {
    appendAll(el, children);
  }

  return el;
}
`;

// ─── jx_fn_comp ──────────────────────────────────────────────────────────────

export const JX_FN_COMP = `
function jx_fn_comp(tag, props, key) {
  props = props ?? {};
  if (key !== void 0) props.key = key;
  return tag(props);
}
`;

// ─── jx_cls_comp ─────────────────────────────────────────────────────────────

export const JX_CLS_COMP = `
function jx_cls_comp(tag, props, key) {
  props = props ?? {};
  if (key !== void 0) props.key = key;
  const obj = new tag(props);
  const elm = obj.render();
  if (typeof props.ref === "function") {
    pushTracking(null);
    try {
      obj[REF_CLEANUP] = props.ref(obj) ?? void 0;
    } finally {
      popTracking();
    }
  }
  return elm;
}
`;

// ─── Injector ────────────────────────────────────────────────────────────────

/** Map of helper name to injected source. */
const INJECTED: Record<string, string> = {
	jx_node: JX_NODE,
	jx_node_ns: JX_NODE_NS,
	jx_fn_comp: JX_FN_COMP,
	jx_cls_comp: JX_CLS_COMP,
};

/** Names of functions that should be injected (not imported from runtime). */
export const INJECTED_NAMES = new Set(Object.keys(INJECTED));

/** Free variables referenced by injected functions that must be imported from runtime. */
export const INJECTED_DEPS: Record<string, string[]> = {
	jx_node: ['track', 'setAttr', 'appendAll', 'setCSS', 'ns', 'REF_CLEANUP'],
	jx_node_ns: ['track', 'setAttr', 'appendAll', 'setCSS', 'REF_CLEANUP'],
	jx_fn_comp: [],
	jx_cls_comp: ['pushTracking', 'popTracking', 'REF_CLEANUP'],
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
