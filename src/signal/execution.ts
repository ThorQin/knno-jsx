import { getWindowContext } from '@context';
import { appendAll, isIterable, isNode } from '../utils.js';
import { cleanChildren, cleanupSubscription, popTracking, pushTracking } from './state.js';
import type { ChangeDescriptor, RenderCtx, Subscription } from './types.js';

export function executeSubscription(sub: Subscription, changed?: ChangeDescriptor): void {
	sub._executing = true;
	try {
		if (!sub.skipUpdateDOM) {
			cleanChildren(sub);
		}

		cleanupSubscription(sub);

		const ctx: RenderCtx = {
			changed,
			owner: sub.owner,
			skipUpdateDOM: false,
		};

		pushTracking(sub);
		let result: unknown;
		try {
			result = sub.fn(ctx);
		} finally {
			popTracking();
		}

		if (ctx.skipUpdateDOM) {
			if (!sub.skipUpdateDOM && sub._domNodes.length > 0 && sub._domNodes[0].parentNode) {
				const parent = sub._domNodes[0].parentNode!;
				const nextSibling = sub._domNodes[sub._domNodes.length - 1].nextSibling;
				for (const node of sub._domNodes) {
					node.parentNode?.removeChild(node);
				}
				if (Array.isArray(result)) {
					for (const node of result) {
						parent.insertBefore(node, nextSibling);
					}
				} else if (isNode(result)) {
					parent.insertBefore(result, nextSibling);
				}
			}
			if (Array.isArray(result)) {
				sub._domNodes = result;
			} else if (isNode(result)) {
				sub._domNodes = [result];
			} else if (typeof result === 'function') {
				if (sub.cleanup) {
					sub.cleanup();
					sub.cleanup = undefined;
				}
				sub.cleanup = result as () => void;
			}
		} else if (sub._domNodes.length > 0) {
			updateDOM(sub, result);
		}

		sub.skipUpdateDOM = ctx.skipUpdateDOM;
	} finally {
		sub._executing = false;
	}
}

// ─── DOM Update ──────────────────────────────────────────────────────────────

/**
 * Update the DOM nodes owned by a subscription.
 */
export function updateDOM(sub: Subscription, value: unknown, domParent?: Node): void {
	const ctx = getWindowContext();
	if (!ctx) return;

	const parent = domParent ?? sub.owner!;

	// NOTE: `boolean` is deliberately NOT listed here (nor below): children that
	// evaluate to a boolean render **nothing**, exactly like the static child path
	// (`appendAll` skips booleans) and like React/Preact/Solid. Otherwise the very
	// common `{cond && <X />}` idiom would print a literal "false" when `cond` is
	// false — but only in reactive position (`valueToNodes` stringified it) ✗.
	// Numbers are still rendered (`{count}` → "0"), also matching React.
	if (
		(typeof value === 'string' || typeof value === 'number') &&
		sub._domNodes.length === 1 &&
		sub._domNodes[0].nodeType === Node.TEXT_NODE &&
		sub._domNodes[0].parentNode
	) {
		sub._domNodes[0].nodeValue = String(value);
		return;
	}

	if (sub._domNodes.length > 0) {
		const firstNode = sub._domNodes[0];
		if (!firstNode.parentNode) {
			sub._domNodes = [];
		} else {
			if (sub._domNodes.length > 1) {
				for (let i = sub._domNodes.length - 1; i >= 1; i--) {
					sub._domNodes[i].parentNode?.removeChild(sub._domNodes[i]);
				}
			}
		}
	}

	if (value === null || value === undefined || typeof value === 'boolean') {
		const anchor = ctx.document.createComment('knno');
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, anchor);
		} else {
			parent.appendChild(anchor);
		}
		sub._domNodes = [anchor];
		return;
	}

	pushTracking(sub);
	const newNodes = valueToNodes(value, ctx, sub.owner!);
	popTracking();

	if (newNodes.length === 0) {
		const anchor = ctx.document.createComment('knno');
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, anchor);
		} else {
			parent.appendChild(anchor);
		}
		sub._domNodes = [anchor];
	} else if (newNodes.length === 1) {
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, newNodes[0]);
		} else {
			parent.appendChild(newNodes[0]);
		}
		sub._domNodes = [newNodes[0]];
	} else {
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, newNodes[0]);
			let refNode = newNodes[0] as ChildNode;
			for (let i = 1; i < newNodes.length; i++) {
				refNode.after(newNodes[i]);
				refNode = newNodes[i] as ChildNode;
			}
		} else {
			for (const node of newNodes) {
				parent.appendChild(node);
			}
		}
		sub._domNodes = newNodes;
	}
}

/**
 * Replace oldNode with newNode and sync the change up the subscription chain.
 */
function syncReplace(sub: Subscription, oldNode: ChildNode, newNode: Node): void {
	oldNode.replaceWith(newNode);
	let parent = sub.parent;
	while (parent) {
		const idx = parent._domNodes.indexOf(oldNode);
		if (idx !== -1) parent._domNodes[idx] = newNode;
		parent = parent.parent;
	}
}

function valueToNodes(
	value: unknown,
	ctx: ReturnType<typeof getWindowContext>,
	realOwner?: Element | null,
): Node[] {
	// null / undefined / boolean ⇒ nothing to render (boolean rationale: see updateDOM)
	if (value == null || value === undefined || typeof value === 'boolean') return [];

	if (isNode(value)) {
		if (value.nodeType === 11) {
			return Array.from((value as DocumentFragment).childNodes);
		}
		return [value as Node];
	}

	if (typeof value === 'string' || typeof value === 'number') {
		return [ctx.document.createTextNode(String(value))];
	}

	if (isIterable(value)) {
		const nodes: Node[] = [];
		for (const item of value as Iterable<unknown>) {
			nodes.push(...valueToNodes(item, ctx, realOwner));
		}
		return nodes;
	}

	if (typeof value === 'function') {
		const frag = ctx.document.createDocumentFragment();
		appendAll(frag, value, realOwner);
		return Array.from(frag.childNodes);
	}

	return [ctx.document.createTextNode(String(value))];
}
