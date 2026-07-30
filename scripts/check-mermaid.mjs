/**
 * 校验所有 <Mermaid code={`...`} /> 图表能被 Mermaid 解析器接受。
 *
 *   node scripts/check-mermaid.mjs           # 只校验
 *   node scripts/check-mermaid.mjs out/      # 顺便把图源导出到 out/ 便于单独调试
 *
 * 图表是客户端渲染的，语法错误在构建期不会暴露，只会在浏览器里
 * 变成一块"图渲染失败"。这个脚本把这类错误提前到命令行。
 */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  pretendToBeVisual: true,
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
// Node 21+ 自带只读的 navigator，需要重定义而非赋值
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true,
});
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.SVGElement = dom.window.SVGElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { default: mermaid } = await import('mermaid');
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base' });

const DOCS = 'src/content/docs';
const RE = /code=\{`\n?([\s\S]*?)`\}/g;

const outDir = process.argv[2];
if (outDir) fs.mkdirSync(outDir, { recursive: true });

let total = 0;
let bad = 0;

for (const f of fs.readdirSync(DOCS).filter((n) => n.endsWith('.mdx')).sort()) {
  const src = fs.readFileSync(path.join(DOCS, f), 'utf8');
  let m;
  let i = 0;
  RE.lastIndex = 0;
  while ((m = RE.exec(src)) !== null) {
    i++;
    total++;
    // 还原 JS 模板字面量里的转义，得到浏览器实际拿到的字符串
    const code = m[1]
      .replace(/\\`/g, '`')
      .replace(/\\\$/g, '$')
      .replace(/\\\\/g, '\\');
    const line = src.slice(0, m.index).split('\n').length;
    const id = `${f}#${i} (line ${line})`;

    if (outDir) {
      fs.writeFileSync(path.join(outDir, `${f.replace('.mdx', '')}-${i}.mmd`), code);
    }

    try {
      await mermaid.parse(code);
      console.log(`  ok   ${id}`);
    } catch (e) {
      bad++;
      const msg = (e && (e.message || e.str)) || String(e);
      console.log(`\n  FAIL ${id}`);
      console.log(`       ${msg.split('\n').slice(0, 8).join('\n       ')}\n`);
    }
  }
}

console.log(`\n${total} 张图，${bad} 张解析失败`);
process.exit(bad ? 1 : 0);
