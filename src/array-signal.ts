import {
	type ChangeDescriptor,
	cleanChildren,
	collectContainerSubscriptions,
	destroySubscription,
	getCurrentSub,
	type RenderCtx,
	type SignalGetter,
	signal,
} from './signal.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ArrayChangeDescriptor<T> =
	| { type: 'replace' }
	| { type: 'push'; items: T[] }
	| { type: 'pop'; count: number }
	| { type: 'insert'; index: number; items: T[] }
	| { type: 'remove'; index: number; count: number }
	| { type: 'update'; index: number; item: T };

export type FieldAccessor = (key: string, getter: () => any) => () => any;

// ─── ArrayEditor Factory ──────────────────────────────────────────────────────

export function arrayEditor<A extends unknown[], T = A[number]>() {
	return {
		push(prev: A, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev.push(item);
			return [prev, { type: 'push', items: [item] }];
		},

		pop(prev: A, count = 1): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(-count);
			return [prev, { type: 'pop', count }];
		},

		insert(prev: A, index: number, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(index, 0, item);
			return [prev, { type: 'insert', index, items: [item] }];
		},

		remove(prev: A, index: number, count = 1): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(index, count);
			return [prev, { type: 'remove', index, count }];
		},

		update(prev: A, index: number, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev[index] = item;
			return [prev, { type: 'update', index, item }];
		},

		setField(
			prev: A,
			index: number,
			key: string,
			mutator: (item: T) => void,
		): [A, ChangeDescriptor, { itemRef: object; key: string }] {
			const item = prev[index];
			mutator(item as T);
			return [prev, undefined, { itemRef: item as object, key }];
		},
	};
}

export function arraySignal<T>(initialValue: T[]) {
	return signal(initialValue, arrayEditor<T[]>());
}

// ─── each ────────────────────────────────────────────────────────────────────

export type IndexAccessor = () => number;

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, field: FieldAccessor, index: IndexAccessor) => Node,
): (ctx: RenderCtx) => Node[] {
	const nodes: Node[] = [];

	function createFieldHelper(item: T): FieldAccessor {
		return (key: string, innerGetter: () => any) => {
			return () => {
				getter({ itemRef: item as object, key });
				return innerGetter();
			};
		};
	}

	/** 创建 index 函数 + node 引用容器，供各分支复用 */
	function createIndexFn() {
		const nodeRef = { current: null as Node | null };
		const indexFn = () => {
			getter({
				filter: (changed: ChangeDescriptor) => {
					const idx = nodes.indexOf(nodeRef.current!);
					if (idx === -1) return false;
					const c = changed as ArrayChangeDescriptor<T>;
					if (c.type === 'insert' && c.index <= idx) return true;
					if (c.type === 'remove' && c.index < idx) return true;
					return false;
				},
			});
			return nodes.indexOf(nodeRef.current!);
		};
		return { indexFn, nodeRef };
	}

	return (ctx: RenderCtx) => {
		const items = getter();
		switch ((ctx.changed as ArrayChangeDescriptor<T> | undefined)?.type) {
			case 'push': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'push' }>;
				for (const item of change.items) {
					const { indexFn, nodeRef } = createIndexFn();
					nodeRef.current = renderItem(item, createFieldHelper(item), indexFn);
					nodes.push(nodeRef.current);
					ctx.owner.appendChild(nodeRef.current);
				}
				break;
			}

			case 'pop': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'pop' }>;
				for (let i = 0; i < change.count; i++) {
					const node = nodes.pop();
					if (node) {
						const subs = collectContainerSubscriptions(node as Element);
						for (const sub of subs) destroySubscription(sub);
						(node as ChildNode).remove();
					}
				}
				break;
			}

			case 'insert': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'insert' }>;
				const frag = ctx.owner.ownerDocument.createDocumentFragment();
				const count = change.items.length;
				for (let i = 0; i < count; i++) {
					const item = change.items[i];
					const idx = change.index + i;
					const { indexFn, nodeRef } = createIndexFn();
					nodeRef.current = renderItem(item, createFieldHelper(item), indexFn);
					frag.appendChild(nodeRef.current);
					nodes.splice(idx, 0, nodeRef.current);
				}
				const refNode = nodes[change.index + count] as ChildNode | undefined;
				if (refNode) {
					refNode.before(frag);
				} else {
					ctx.owner.appendChild(frag);
				}
				break;
			}

			case 'remove': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'remove' }>;
				const removed = nodes.splice(change.index, change.count);
				for (const node of removed) {
					const subs = collectContainerSubscriptions(node as Element);
					for (const sub of subs) destroySubscription(sub);
					(node as ChildNode).remove();
				}
				break;
			}

			case 'update': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'update' }>;
				const idx = change.index;
				const oldNode = nodes[idx] as ChildNode | undefined;
				if (oldNode) {
					const subs = collectContainerSubscriptions(oldNode as Element);
					for (const sub of subs) destroySubscription(sub);
				}
				const { indexFn, nodeRef } = createIndexFn();
				nodeRef.current = renderItem(change.item, createFieldHelper(change.item), indexFn);
				oldNode?.replaceWith(nodeRef.current);
				nodes[idx] = nodeRef.current;
				break;
			}

			default: // case 'replace'
				// OLD: collectContainerSubscriptions + destroySubscription
				// for (const node of nodes) {
				// 	const subs = collectContainerSubscriptions(node as Element);
				// 	for (const sub of subs) destroySubscription(sub);
				// 	(node as ChildNode).remove();
				// }
				// NEW: cleanChildren of current sub (avoids DOM traversal)
				const currentSub = getCurrentSub();
				if (currentSub) cleanChildren(currentSub);
				for (const node of nodes) {
					(node as ChildNode).remove();
				}
				nodes.length = 0;
				for (const item of items) {
					const { indexFn, nodeRef } = createIndexFn();
					nodeRef.current = renderItem(item, createFieldHelper(item), indexFn);
					nodes.push(nodeRef.current);
					ctx.owner.appendChild(nodeRef.current);
				}
				break;
		}

		ctx.skipUpdateDOM = true;
		return nodes;
	};
}
