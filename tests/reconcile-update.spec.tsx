/** @jsxImportSource @knno/jsx */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, arraySignal, each } from '@knno/jsx';

const tick = () => new Promise<void>(r => queueMicrotask(r));

describe('editor.update(i, item) via reconciliation', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  it('replace data: content updates for value() subscriptions', async () => {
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

      const names = () => [...c.querySelectorAll('[data-id]')].map(el => el.textContent);

      expect(names()).toEqual(['A', 'B']);

      // 替换数据（同 key，不同 reference）
      setData([{ id: 1, name: 'X' }, { id: 2, name: 'Y' }]);
      await tick();

      expect(names()).toEqual(['X', 'Y']);
      destroy();
    });
  });

  it('replace data: non-reactive renderItem stays fixed', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, setData] = arraySignal(
        [{ id: 1, label: 'old1' }, { id: 2, label: 'old2' }],
        (item) => item.id
      );
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item) => (
            <li data-id={String(item.id)}>{item.label}</li>
          ))}
        </ul>
      ), c);
      await tick();

      const labels = () => [...c.querySelectorAll('[data-id]')].map(el => el.textContent);

      expect(labels()).toEqual(['old1', 'old2']);

      // 没用 value() 订阅，内容不更新
      setData([{ id: 1, label: 'new1' }, { id: 2, label: 'new2' }]);
      await tick();

      expect(labels()).toEqual(['old1', 'old2']);
      destroy();
    });
  });
});
