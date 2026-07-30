// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://wurenrumian.github.io',
  base: '/NTlinux',
  vite: {
    optimizeDeps: {
      // Mermaid 按需动态导入各类图的模块（flowchart / sequenceDiagram /
      // stateDiagram 各是独立 chunk）。若等到运行时首次用到某类图才发现依赖，
      // Vite 优化器会中途重跑并更换版本哈希，页面已持有的旧 URL 随即 404：
      //   "Failed to fetch dynamically imported module .../sequenceDiagram-*.js?v=..."
      // 这里在启动时就把三类图一并预打包，避免中途重新优化。
      // （不要改用 exclude —— 那会让 dev 逐个提供 mermaid 的上千个模块，
      //   加载极慢，图会长时间卡在"绘制中"。）
      include: [
        'mermaid',
        'mermaid > dagre-d3-es',
        'mermaid > cytoscape',
      ],
    },
  },
  integrations: [
    starlight({
      title: 'NT vs Linux',
      description: 'Windows NT 内核与 Linux 内核全方位对比',
      defaultLocale: 'root',
      locales: {
        root: { label: '简体中文', lang: 'zh-CN' },
      },
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/wurenrumian/NTlinux',
        },
      ],
      customCss: ['./src/styles/custom.css'],
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      lastUpdated: true,
      pagination: true,
      sidebar: [
        { label: '总览', link: '/' },
        {
          label: '基础架构',
          items: [
            { label: '01 · 架构与设计哲学', link: '/architecture/' },
            { label: '02 · 进程、线程与调度', link: '/process-scheduling/' },
            { label: '03 · 内存管理', link: '/memory/' },
          ],
        },
        {
          label: '设备与存储',
          items: [
            { label: '04 · I/O 模型与驱动', link: '/io-drivers/' },
            { label: '05 · 文件系统', link: '/filesystem/' },
            { label: '06 · 同步与并发', link: '/concurrency/' },
          ],
        },
        {
          label: '边界与隔离',
          items: [
            { label: '07 · 安全模型', link: '/security/' },
            { label: '08 · 系统调用与 ABI', link: '/syscall-abi/' },
            { label: '09 · 虚拟化与容器', link: '/virtualization/' },
          ],
        },
        {
          label: '工程实践',
          items: [
            { label: '10 · 可观测性与调试', link: '/observability/' },
            { label: '11 · 工程与生态', link: '/engineering/' },
          ],
        },
        { label: '12 · 术语速查表', link: '/cheatsheet/' },
      ],
    }),
  ],
});
