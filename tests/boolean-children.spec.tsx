/** @jsxImportSource @knno/jsx */
/**
 * children 中的**布尔一律忽略**（不渲染成 "false" / "true"）。
 *
 * 为什么要有这条契约：`{cond && <X />}` 是最常用的条件渲染写法。静态子节点路径
 * （`appendAll`）本来就跳过布尔，而响应式路径（`valueToNodes` / `updateDOM`）曾把它
 * 变成文本节点 `String(value)` ⇒ 同一份 JSX 换个写法结果不同，`false` 会被印到界面上 ✗。
 * 本文件把两条路径**统一**钉死（与 React/Preact/Solid 一致）；数字仍然渲染（`0` → "0"）。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { render, signal } from '@knno/jsx';

const tick = () => new Promise<void>((r) => queueMicrotask(r));

describe('boolean children are ignored (no literal "false")', () => {
  let dom: JSDOM;
  let doc: Document;

  beforeEach(() => {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
    doc = dom.window.document;
  });

  it('static children: false / true render nothing', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const c = doc.getElementById('app')!;
      render(() => (
        <div>
          <span>{false}</span>
          <span>{true}</span>
        </div>
      ), c);
      await tick();

      expect(c.textContent).toBe('');
      expect(c.querySelectorAll('span').length).toBe(2);
    });
  });

  it('reactive children: {() => false} renders nothing', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const c = doc.getElementById('app')!;
      render(() => <div>{() => false}</div>, c);
      await tick();

      expect(c.textContent).toBe('');
    });
  });

  it('reactive `&&` idiom: {() => cond() && <b/>} — no "false", and toggles cleanly', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [cond, setCond] = signal(false);
      const c = doc.getElementById('app')!;
      render(() => (
        <div>
          <i>标签</i>
          {() => cond() && <b>内容</b>}
        </div>
      ), c);
      await tick();

      // 关键断言：不能出现字面 "false"
      expect(c.textContent).toBe('标签');
      expect(c.querySelector('b')).toBeNull();

      setCond(true);
      await tick();
      expect(c.textContent).toBe('标签内容');
      expect(c.querySelector('b')).not.toBeNull();

      // 回到 false ⇒ 旧节点要被摘干净（不能留下 "false" 或残留 <b>）
      setCond(false);
      await tick();
      expect(c.textContent).toBe('标签');
      expect(c.querySelector('b')).toBeNull();
    });
  });

  it('nested: boolean inside an array returned by a reactive child', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [n, setN] = signal(0);
      const c = doc.getElementById('app')!;
      render(() => <div>{() => ['a', n() > 0 && 'b', 'c']}</div>, c);
      await tick();

      expect(c.textContent).toBe('ac');

      setN(1);
      await tick();
      expect(c.textContent).toBe('abc');
    });
  });

  it('numbers are still rendered (React parity: {0} → "0")', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [n, setN] = signal(0);
      const c = doc.getElementById('app')!;
      render(() => <div>{() => n()}</div>, c);
      await tick();

      expect(c.textContent).toBe('0');

      setN(2);
      await tick();
      expect(c.textContent).toBe('2');
    });
  });

  it('reactive child switching node → false → node reuses position (no leftover)', async () => {
    const { useWindowContext } = await import('@knno/jsx');
    await useWindowContext(dom.window as any, async () => {
      const [text, setText] = signal<string | false>('x');
      const c = doc.getElementById('app')!;
      render(() => (
        <div>
          <span>{() => text()}</span>
        </div>
      ), c);
      await tick();
      expect(c.querySelector('span')!.textContent).toBe('x');

      setText(false);
      await tick();
      expect(c.querySelector('span')!.textContent).toBe('');

      setText('y');
      await tick();
      expect(c.querySelector('span')!.textContent).toBe('y');
    });
  });
});
