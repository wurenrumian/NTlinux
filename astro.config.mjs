// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://wurenrumian.github.io',
  base: '/NTlinux',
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
