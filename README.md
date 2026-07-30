# Windows NT 内核 vs Linux 内核

从架构哲学、进程调度、内存管理、I/O 与驱动、文件系统、同步并发、安全模型、
系统调用 ABI、虚拟化容器、可观测性到工程实践的全方位对比。

12 篇正文 + 术语速查表，配 Mermaid 架构图、地址空间图、IRQL 阶梯图与两侧的真实代码对照。

## 本地阅读

```bash
npm install
npm run dev          # → http://localhost:4321/NTlinux
```

## 构建静态站点

```bash
npm run build        # 产物在 dist/
npm run preview
```

## 目录

| | 主题 |
|---|---|
| 01 | 架构与设计哲学 —— 起源基因、分层结构、「混合内核」辨析、对象管理器 |
| 02 | 进程、线程与调度 —— `EPROCESS` vs `task_struct`、EEVDF、抢占模型、APC vs 信号 |
| 03 | 内存管理 —— 工作集 vs 全局 LRU、严格提交 vs overcommit、页缓存、NUMA |
| 04 | I/O 模型与驱动 —— IRP 分层栈 vs 函数指针表、稳定 DDI 之争、IOCP vs io_uring |
| 05 | 文件系统 —— IFS vs VFS、minifilter、NTFS/ext4/XFS/Btrfs、路径语义 |
| 06 | 同步与并发 —— IRQL 数轴 vs 正交标志、RCU、lockdep、内存模型 |
| 07 | 安全模型 —— Token/ACL vs cred/LSM、沙箱、VBS/HVCI vs seccomp |
| 08 | 系统调用与 ABI —— 稳定契约的位置、「不破坏用户态」、WSL 与 Wine 的对称 |
| 09 | 虚拟化与容器 —— Hyper-V/VTL vs KVM、为什么 Windows 容器重 100 倍 |
| 10 | 可观测性与调试 —— ETW vs eBPF、WinDbg vs KASAN/syzkaller、实战排障 |
| 11 | 工程与生态 —— 补丁流程、发布节奏、GPLv2、SDV vs Coccinelle |
| 12 | 术语速查表 —— 200+ 条对照、优势速判、十条核心洞察 |

## 一条主线

**稳定契约放在哪一层**——NT 放在用户态 DLL 与内核 DDI，Linux 放在 syscall。
这一个选择推导出了两者在演进速度、驱动生态、重构自由度上的几乎全部差异。

## 技术栈

[Astro](https://astro.build) + [Starlight](https://starlight.astro.build)，
Mermaid 客户端渲染（主题自适应），自定义对比 / 地址空间 / 分层 / 时间线组件。

## 说明

文中的代码规模、市场份额等数字为公开估计值，Windows 侧的非公开数据均已标注「估计」。
内核特性的时间点以主线合入版本为准。
