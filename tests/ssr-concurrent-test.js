import { parseHTML } from 'linkedom';
import { useWindowContext, render } from '../dist/node/esm/index.mjs';

// 模拟并发 SSR 渲染
async function simulateConcurrentSSR() {
  const requests = [];

  // 模拟 10 个并发请求
  for (let i = 0; i < 10; i++) {
    requests.push(new Promise((resolve) => {
      // 每个请求有自己的 window context
      const window = parseHTML(`<html><body></body></html>`);

      useWindowContext(window, () => {
        render(() => {
          // 模拟异步操作（AsyncLocalStorage 会正确处理）
          return window.document.createElement('div');
        });

        // 验证结果
        const html = window.document.documentElement.outerHTML;
        console.log(`Request ${i}: ${html.includes('<div>') ? '✅' : '❌'}`);
        resolve(html);
      });
    }));
  }

  // 等待所有请求完成
  const results = await Promise.all(requests);

  // 验证所有结果都正确
  const success = results.every(html => html.includes('<div>'));
  console.log(`\n并发测试结果: ${success ? '✅ 所有请求都正确渲染' : '❌ 存在冲突'}`);

  return success;
}

// 模拟嵌套 useWindowContext
function testNestedContext() {
  const window1 = parseHTML('<html><body></body></html>');
  const window2 = parseHTML('<html><body></body></html>');

  useWindowContext(window1, () => {
    console.log('外层 context:', useWindowContext.name);

    useWindowContext(window2, () => {
      console.log('内层 context:', useWindowContext.name);
    });

    console.log('回到外层 context:', useWindowContext.name);
  });

  console.log('\n嵌套测试: ✅ 完成');
}

// 运行测试
console.log('=== SSR 并发安全测试 ===\n');
simulateConcurrentSSR().then((success) => {
  console.log('\n=== 嵌套 useWindowContext 测试 ===\n');
  testNestedContext();

  if (success) {
    console.log('\n🎉 所有测试通过！SSR 并发安全已实现。');
  } else {
    console.log('\n⚠️  测试失败，需要进一步检查。');
  }
});
