/** @jsxImportSource @knno/jsx */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, arraySignal, each } from '@knno/jsx';

const tick = () => new Promise<void>(r => queueMicrotask(r));

describe('value() defensive: direct usage must not crash', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  // {value()} 直接使用——不应死循环或崩溃
  // 正确写法是 {() => value()}，但误写不应导致无限递归
  it('value() direct in JSX children — no stack overflow', async () => {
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
            <li>{value()}</li>
          ))}
        </ul>
      ), c);
      await tick();

      // 初始渲染成功
      expect(c.querySelectorAll('li').length).toBe(2);

      // 更新数据——不应栈溢出
      setData([{ id: 1, name: 'X' }, { id: 2, name: 'Y' }]);
      await tick();

      expect(c.querySelectorAll('li').length).toBe(2);
      destroy();
    });
  });

  // value(key, getter) 直接使用——同样不应崩溃
  it('value(key, getter) direct in JSX — no stack overflow', async () => {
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
            <li>{value('name', (row: any) => row.name)}</li>
          ))}
        </ul>
      ), c);
      await tick();

      expect(c.querySelectorAll('li').length).toBe(2);

      setData([{ id: 1, name: 'X' }, { id: 2, name: 'Y' }]);
      await tick();

      expect(c.querySelectorAll('li').length).toBe(2);
      destroy();
    });
  });
});
