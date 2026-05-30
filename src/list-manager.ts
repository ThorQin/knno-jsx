import type { ChangeDescriptor, RenderCtx, SignalGetter } from './signal.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ListChangeDescriptor<T> =
	| { type: 'replace' }
	| { type: 'push'; items: T[] }
	| { type: 'pop'; count: number }
	| { type: 'insert'; index: number; items: T[] }
	| { type: 'remove'; index: number; count: number }
	| { type: 'update'; index: number; item: T };

// ─── ListEditor ──────────────────────────────────────────────────────────────

export const ListEditor = {
	push<T>(prev: T[], item: T): [T[], ListChangeDescriptor<T>] {
		prev.push(item);
		return [prev, { type: 'push', items: [item] }];
	},

	pop<T>(prev: T[], count = 1): [T[], ListChangeDescriptor<T>] {
		prev.splice(-count);
		return [prev, { type: 'pop', count }];
	},

	insert<T>(prev: T[], index: number, item: T): [T[], ListChangeDescriptor<T>] {
		prev.splice(index, 0, item);
		return [prev, { type: 'insert', index, items: [item] }];
	},

	remove<T>(prev: T[], index: number, count = 1): [T[], ListChangeDescriptor<T>] {
		prev.splice(index, count);
		return [prev, { type: 'remove', index, count }];
	},

	update<T>(prev: T[], index: number, item: T): [T[], ListChangeDescriptor<T>] {
		prev[index] = item;
		return [prev, { type: 'update', index, item }];
	},
};

// ─── each ────────────────────────────────────────────────────────────────────

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, index: number, oldNode?: Node) => Node,
): (ctx: RenderCtx) => Node[] {
	const nodes: Node[] = [];

	return (ctx: RenderCtx) => {
		const items = getter(); // 追踪信号

		switch ((ctx.changed as ListChangeDescriptor<T> | undefined)?.type) {
			case 'push': {
				const change = ctx.changed as Extract<ListChangeDescriptor<T>, { type: 'push' }>;
				for (const item of change.items) {
					const node = renderItem(item, nodes.length);
					nodes.push(node);
					ctx.owner.appendChild(node);
				}
				break;
			}

			case 'pop': {
				const change = ctx.changed as Extract<ListChangeDescriptor<T>, { type: 'pop' }>;
				for (let i = 0; i < change.count; i++) {
					const node = nodes.pop();
					(node as ChildNode | undefined)?.remove();
				}
				break;
			}

			case 'insert': {
				const change = ctx.changed as Extract<ListChangeDescriptor<T>, { type: 'insert' }>;
				const frag = ctx.owner.ownerDocument.createDocumentFragment();
				const count = change.items.length;
				for (let i = 0; i < count; i++) {
					const item = change.items[i];
					const node = renderItem(item, change.index + i);
					frag.appendChild(node);
					nodes.splice(change.index + i, 0, node);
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
				const change = ctx.changed as Extract<ListChangeDescriptor<T>, { type: 'remove' }>;
				const removed = nodes.splice(change.index, change.count);
				for (const node of removed) {
					(node as ChildNode).remove();
				}
				break;
			}

			case 'update': {
				const change = ctx.changed as Extract<ListChangeDescriptor<T>, { type: 'update' }>;
				const oldNode = nodes[change.index] as ChildNode | undefined;
				const newNode = renderItem(change.item, change.index, oldNode);
				oldNode?.replaceWith(newNode);
				nodes[change.index] = newNode;
				break;
			}

			default: // case 'replace'
				for (const node of nodes) {
					(node as ChildNode).remove();
				}
				nodes.length = 0;
				for (let i = 0; i < items.length; i++) {
					const node = renderItem(items[i], i);
					nodes.push(node);
					ctx.owner.appendChild(node);
				}
				break;
		}

		ctx.skipUpdateDOM = true;
		return nodes;
	};
}

// ─── Re-export ChangeDescriptor for convenience ──────────────────────────────

export type { ChangeDescriptor };
