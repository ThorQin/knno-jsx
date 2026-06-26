/** @jsxImportSource @knno/jsx */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, arraySignal, each } from '@knno/jsx';

const tick = () => new Promise<void>(r => queueMicrotask(r));

describe('editor.move index subscription', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  function getItems(c: HTMLElement) {
    return [...c.querySelectorAll('li')].map(li => ({
      text: li.querySelector('span')!.textContent!,
      idx: li.querySelector('em')!.textContent!,
    }));
  }

  it('initial indices', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items] = arraySignal<string>(['A', 'B', 'C']);
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), doc.getElementById('app')!);
      await tick();
      expect(getItems(doc.getElementById('app')!)).toEqual([
        { text: 'A', idx: '0' },
        { text: 'B', idx: '1' },
        { text: 'C', idx: '2' },
      ]);
      destroy();
    });
  });

  it('forward move updates indices', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, , editor] = arraySignal<string>(['A', 'B', 'C', 'D', 'E']);
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), c);
      await tick();

      editor.move(1, 3);
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'A', idx: '0' },
        { text: 'C', idx: '1' },
        { text: 'D', idx: '2' },
        { text: 'B', idx: '3' },
        { text: 'E', idx: '4' },
      ]);
      destroy();
    });
  });

  it('backward move updates indices', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, , editor] = arraySignal<string>(['A', 'B', 'C', 'D', 'E']);
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), c);
      await tick();

      editor.move(3, 1);
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'A', idx: '0' },
        { text: 'D', idx: '1' },
        { text: 'B', idx: '2' },
        { text: 'C', idx: '3' },
        { text: 'E', idx: '4' },
      ]);
      destroy();
    });
  });

  it('multi-item move updates indices', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, , editor] = arraySignal<string>(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), c);
      await tick();

      editor.move(1, 4, 2);
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'A', idx: '0' },
        { text: 'D', idx: '1' },
        { text: 'E', idx: '2' },
        { text: 'F', idx: '3' },
        { text: 'B', idx: '4' },
        { text: 'C', idx: '5' },
        { text: 'G', idx: '6' },
      ]);
      destroy();
    });
  });

  it('move then push', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, , editor] = arraySignal<string>(['A', 'B', 'C']);
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), c);
      await tick();

      editor.move(0, 2);
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'B', idx: '0' },
        { text: 'C', idx: '1' },
        { text: 'A', idx: '2' },
      ]);

      editor.push('D');
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'B', idx: '0' },
        { text: 'C', idx: '1' },
        { text: 'A', idx: '2' },
        { text: 'D', idx: '3' },
      ]);
      destroy();
    });
  });

  // Fixed by level-based ordering in flushExecutionQueue.
  it('move after insert', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [items, , editor] = arraySignal<string>(['A', 'B', 'C']);
      const c = doc.getElementById('app')!;
      const destroy = render(() => (
        <ul>
          {each(items, (item, _value, index) => (
            <li><span>{item}</span><em>{index}</em></li>
          ))}
        </ul>
      ), c);
      await tick();

      editor.insert(1, 'D');
      await tick();

      editor.move(0, 2);
      await tick();

      expect(getItems(c)).toEqual([
        { text: 'D', idx: '0' },
        { text: 'B', idx: '1' },
        { text: 'A', idx: '2' },
        { text: 'C', idx: '3' },
      ]);
      destroy();
    });
  });
});
