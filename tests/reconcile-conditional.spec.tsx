/** @jsxImportSource @knno/jsx */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, arraySignal, each } from '@knno/jsx';

const tick = () => new Promise<void>(r => queueMicrotask(r));

describe('reconcile with conditional rendering', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  // 直接表达式：不订阅变化，元素类型固定
  it('direct expression: element type stays fixed after data change', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, setData] = arraySignal(
        [{ id: 1, age: 5 }, { id: 2, age: 20 }],
        (item) => item.id
      );
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item) => (
            item.age > 10
              ? <div data-id={String(item.id)} class="adult">{() => String(item.age)}</div>
              : <span data-id={String(item.id)} class="child">{() => String(item.age)}</span>
          ))}
        </ul>
      ), c);
      await tick();

      const tags = () => [...c.querySelectorAll('[data-id]')].map(el => ({
        id: el.dataset.id,
        tag: el.tagName.toLowerCase(),
      }));

      expect(tags()).toEqual([
        { id: '1', tag: 'span' },
        { id: '2', tag: 'div' },
      ]);

      // id=1 age 5→20，但没用 value() 订阅，元素类型不变
      setData([{ id: 1, age: 20 }, { id: 2, age: 20 }]);
      await tick();

      expect(tags()).toEqual([
        { id: '1', tag: 'span' },
        { id: '2', tag: 'div' },
      ]);

      destroy();
    });
  });
});
