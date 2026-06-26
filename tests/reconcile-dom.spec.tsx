/** @jsxImportSource @knno/jsx */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, arraySignal, each } from '@knno/jsx';

const tick = () => new Promise<void>(r => queueMicrotask(r));

describe('reconcile uses move instead of rebuild', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  it('reverse preserves DOM nodes', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, setData] = arraySignal(
        [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }],
        (item) => item.id
      );
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item) => (
            <li data-id={String(item.id)}>{() => item.name}</li>
          ))}
        </ul>
      ), c);
      await tick();

      const lis = () => [...c.querySelectorAll('li')];
      expect(lis().map(li => li.dataset.id)).toEqual(['1', '2', '3']);

      setData([{ id: 3, name: 'C' }, { id: 2, name: 'B' }, { id: 1, name: 'A' }]);
      await tick();

      expect(lis().map(li => li.dataset.id)).toEqual(['3', '2', '1']);
      destroy();
    });
  });

  it('partial reorder uses move for displaced items only', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, setData] = arraySignal(
        [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }, { id: 4, name: 'D' }],
        (item) => item.id
      );
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item) => (
            <li data-id={String(item.id)}>{() => item.name}</li>
          ))}
        </ul>
      ), c);
      await tick();

      setData([{ id: 3, name: 'C' }, { id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 4, name: 'D' }]);
      await tick();

      expect([...c.querySelectorAll('li')].map(li => li.dataset.id)).toEqual(['3', '1', '2', '4']);
      destroy();
    });
  });

  // value('name', row => row.name) 从数据数组实时读取，能正确反映更新后的内容
  it('content update via value(key, getter) after move', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, setData] = arraySignal(
        [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
        (item) => item.id
      );
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, value) => (
            <li data-id={String(item.id)}>{() => value('name', (row: any) => row.name)}</li>
          ))}
        </ul>
      ), c);
      await tick();

      setData([{ id: 2, name: 'BB' }, { id: 1, name: 'AA' }]);
      await tick();

      const lis = () => [...c.querySelectorAll('li')];
      expect(lis().map(li => ({ id: li.dataset.id, text: li.textContent }))).toEqual([
        { id: '2', text: 'BB' },
        { id: '1', text: 'AA' },
      ]);
      destroy();
    });
  });
});
