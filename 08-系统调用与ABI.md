# 08 系统调用、ABI 与兼容性承诺

这一章讲的是两个内核**最本质的价值观差异**：稳定性承诺放在哪一层。

## 8.1 一句话对比

| | Windows NT | Linux |
|---|---|---|
| **内核 → 驱动** ABI | **稳定**（跨大版本兼容） | **不稳定**（刻意的，每次编译都可能变） |
| **内核 → 用户态** ABI | 原生 syscall **不稳定**（可随补丁改），Win32 API **稳定** | **syscall 层近乎永久稳定**（"WE DO NOT BREAK USERSPACE"） |
| 稳定契约的位置 | `kernel32.dll` / `user32.dll` 等**用户态 DLL** | **内核自身的 syscall 表** |

两者恰好**互为镜像**。理解这一点，很多看似奇怪的设计就说得通了。

## 8.2 Windows 的系统调用

### 调用路径

```
应用调用 CreateFileW                       ← 稳定的 Win32 API
  kernel32.dll → api-ms-win-core-file-l1-*.dll （API Set，Win7+ 的重定向层）
    → kernelbase.dll: CreateFileW
      → 路径转换（"C:\a.txt" → "\??\C:\a.txt"），填 OBJECT_ATTRIBUTES
      → ntdll.dll: NtCreateFile                ← **不稳定** 的原生 API
          mov r10, rcx
          mov eax, 0x55        ← **系统调用号，每个版本都可能变**
          syscall
        ────────────────────────── ring 0 ──────────────────────────
      → KiSystemCall64 → KiSystemServiceRepeat
        → SSDT (System Service Descriptor Table) 查表
          → nt!NtCreateFile
```

### 关键设计点

- **系统调用号不稳定**。`NtCreateFile` 在 Win7 是 0x52，Win10 某版本是 0x55，随时可变。微软从不承诺。因此**任何直接发 syscall 的软件都会在系统更新后崩溃**——这正是微软想要的（阻止绕过 API 层的行为）。
  - 反作弊、EDR、恶意软件都在做直接 syscall（绕过用户态 hook），微软的回应是不断变号 + Control Flow Guard + Kernel Patch Protection。
- **两套入口：`Nt*` 与 `Zw*`**。同一个函数的两个符号：
  - 用户态调用（通过 `ntdll`）→ `RequestorMode = UserMode` → **校验所有指针**（`ProbeForRead/Write`）、检查句柄的访问掩码、按调用者身份做 ACL 检查。
  - 内核驱动调用 `Zw*` → `RequestorMode = KernelMode` → **跳过参数探测和访问检查**（假定内核代码可信）。
  - 这是一个巧妙的设计：同一份实现，靠"前一模式"（previous mode）字段区分信任级别。
- **两个 SSDT**：`KeServiceDescriptorTable`（ntoskrnl 的 ~450–500 个调用）和 `KeServiceDescriptorTableShadow`（额外包含 win32k.sys 的 ~1200 个图形/窗口调用）。GUI 线程绑定 shadow 表。
- **API Set**（Win7 起）：`api-ms-win-core-*.dll` 是虚拟 DLL 名，加载器按机器配置重定向到真实实现。这让微软能重构 DLL 边界（如 MinWin 分层）而不破坏应用。

### 微软的兼容性工程

Windows 的应用兼容性投入是业界传奇：

- **Application Compatibility Database**（`sysmain.sdb`）：为数千个具体程序打 shim（垫片），在加载时替换 API 行为。例如某个游戏假设 `GetVersion` 返回 XP，就给它返回 XP。
- 内核里有真实的 "为某个错误程序特判" 的代码（著名传闻：SimCity 用 free 后的内存，Windows 95 为它专门保留了内存；虽是 9x 而非 NT，但精神一致）。
- **结果**：1995 年编译的 Win32 程序，绝大多数今天仍能在 Windows 11 上直接运行。这是操作系统史上最强的向后兼容记录。

## 8.3 Linux 的系统调用

### 调用路径

```
应用调用 open("/a.txt", O_RDONLY)
  glibc: open → openat                       ← glibc 是可选的便利层，不是契约
      mov eax, 257        ← **系统调用号，永久固定**
      syscall
    ────────────────────── ring 0 ──────────────────────
  → entry_SYSCALL_64 → do_syscall_64
    → sys_call_table[257] → __x64_sys_openat
```

### 核心原则："我们不破坏用户态"

Linus 的原话（多次重申）：

> "WE DO NOT BREAK USERSPACE! Seriously. ... The kernel serves userspace. That is the only thing it does."

具体表现：

- **系统调用号一旦分配，永不改变、永不复用**（每个架构一张表，x86_64 的 `open` 永远是 2）。
- 废弃的 syscall 保留存根返回 `-ENOSYS`，不删。
- 结构体只能**在尾部追加**字段，且用 `size` 参数或 flag 位做版本协商（`clone3`、`openat2`、`statx`、`sched_setattr` 都是这个模式）。
- 新功能加 **flag 位或新 syscall**，不改旧行为。例：
  - `open` → `openat` → `openat2`（带 `open_how` 结构，支持 `RESOLVE_*` 路径解析限制）
  - `stat` → `statx`（带 mask，可返回 btime、DIO 对齐等新字段）
  - `clone` → `clone3`（结构体参数，突破了寄存器参数数量限制）
- **回归就是 bug**：如果某个内核更新让一个用户程序不工作了，**即使那个程序在依赖未文档化的行为，也是内核的错**，必须回退或加兼容代码。
  - 著名案例：`pulseaudio` 依赖了一个未定义行为；Linus 强硬要求内核回退而非要求 pulseaudio 修改。
  - `vDSO` 的 `getcpu` 语义、`/proc` 输出格式、`sysfs` 节点，事实上也都算 ABI。

### 实际的稳定性边界

| 算不算稳定 ABI？ | |
|---|---|
| syscall 号与语义 | **算**，最强承诺 |
| `/proc` 输出格式 | **算**（有程序解析它），改动极其谨慎 |
| `sysfs` 属性 | **算**（`Documentation/ABI/` 有分级：stable/testing/obsolete/removed） |
| netlink 消息格式 | **算** |
| `ioctl` 号与结构体 | **算** |
| 内核内部函数、结构体布局 | **不算**，随时可改 |
| `EXPORT_SYMBOL` 的符号 | **不算**（可删可改签名） |
| tracepoint | 灰色地带（名义上不稳定，实际上删除会被抱怨） |
| debugfs | **不算**（明确的调试接口） |

## 8.4 子系统与"人格"

### NT 的多子系统设计

NT 最初设计为可同时支持多个"操作系统人格"，每个人格是用户态的一套 DLL + 一个子系统进程：

| 子系统 | 状态 |
|---|---|
| **Win32** | 唯一存活并繁荣的；`csrss.exe` + `kernel32/user32/gdi32` |
| **OS/2 1.x** | NT 3.1–4.0 有（字符模式），后删除 |
| **POSIX 1003.1** | NT 3.1 起有；后演化为 **Interix** → **SFU（Services for UNIX）** → **SUA（Subsystem for UNIX Applications）**，Windows 8.1 后删除 |
| **WSL 1** | 2016，用 **Pico Process**（空进程 + `lxss.sys`/`lxcore.sys` 驱动接管所有 syscall）在 NT 内核上**实现 Linux syscall**。是子系统理念的完美复活 |
| **WSL 2** | 2019，放弃 syscall 翻译，改为在 Hyper-V 轻量 VM 中跑**真正的 Linux 内核**（微软维护的定制内核，源码公开） |

**WSL1 → WSL2 的转变很说明问题**：微软有能力在 NT 上重实现 Linux syscall（WSL1 做到了，且进程创建/IO 在某些场景更快），但 **Linux ABI 的表面积太大、语义太细**（`fork` 语义、`/proc` 内容、inotify、网络栈细节、文件系统语义差异），达到"跑通任意 Linux 软件"的完整度成本过高。**直接跑真内核更划算**。

这反过来印证了：Linux 的价值不只在 syscall 列表，而在于**整套语义 + /proc + /sys + 生态假设**。

### Linux 的对应物

Linux 没有"子系统"概念，但有：

- **personality(2)**：设置 ABI 行为位（`ADDR_NO_RANDOMIZE`、`READ_IMPLIES_EXEC`、`UNAME26`），主要是老程序兼容开关。
- **binfmt_misc**：注册文件魔数 → 解释器，让内核能"执行" Java/Python/.NET/Windows(Wine) 二进制。容器跨架构（qemu-user + binfmt）靠它。
- **32 位兼容层**（`CONFIG_COMPAT`）：x86_64 内核跑 i386 程序，有独立的 syscall 表和结构体转换。
- **Wine**：**用户态**实现 Win32 API（不是内核层），把 Win32 调用翻译成 Linux syscall。与 WSL1 的方向恰好相反。Proton/Steam Deck 使其成为主流游戏平台。

**有趣的对称**：
- WSL1 = 在 NT 内核里实现 Linux ABI（内核层翻译）
- Wine = 在 Linux 用户态实现 Win32 API（用户层翻译）
- 后者更成功，因为 Win32 的契约在用户态 DLL，重实现 DLL 是"平级替换"；而 Linux 的契约在内核，重实现 syscall 是"钻到底层"。**契约位置决定了模仿的难度**。

## 8.5 vDSO 与快速路径

| | Windows | Linux |
|---|---|---|
| 免陷入调用 | **KUSER_SHARED_DATA**（`0x7FFE0000`，只读映射到每个进程），含时间、tick count、系统标志。`GetTickCount`/`QueryPerformanceCounter` 常可无 syscall 完成 | **vDSO**（虚拟动态共享对象，内核映射的一小段 ELF），提供 `gettimeofday`、`clock_gettime`、`getcpu`、`time`，直接读 vvar 页 |
| 形式 | 一个共享的只读数据页 | 一个**完整的共享库**（有代码、有 ELF 符号、可被 arch 定制） |
| 扩展性 | 只能加数据字段 | 可加函数；`vDSO` 里的代码可根据 CPU 特性选择实现（如 TSC vs HPET） |

vDSO 更灵活（能放代码），KUSER_SHARED_DATA 更简单（就是一页数据）。两者解决同一问题：让高频只读查询免于陷入内核。

## 8.6 用户态 ABI 的其他维度

| 维度 | Windows | Linux |
|---|---|---|
| C 运行时 | 曾经碎片化（msvcrt / msvcr80…140），Win10 起 **UCRT 是 OS 组件**且稳定 | glibc / musl / bionic 多套；glibc 用**符号版本化**（`GLIBC_2.34`）保证向后兼容 |
| 二进制格式 | PE/COFF | ELF |
| 调用约定 | x64：单一约定（RCX/RDX/R8/R9 + 影子空间 32 字节 + 统一的 unwind 数据） | x86_64 SysV：RDI/RSI/RDX/RCX/R8/R9，红区 128 字节，DWARF unwind |
| 异常/展开 | **SEH，OS 级支持**：`.pdata`/`.xdata` 表由内核/RtlUnwind 驱动，跨语言统一 | DWARF CFI + `libgcc`/`libunwind`，**用户态实现**，内核不参与 |
| 符号/调试信息 | PDB（独立文件，**微软符号服务器全球可下**） | DWARF（内嵌或 `.debug` 分离），发行版 debuginfod 服务器 |
| 动态链接 | `LoadLibrary` + 导入表 + 延迟加载；**无 `RTLD_GLOBAL` 式的全局符号插入**，DLL 符号解析是按模块的 | `ld.so` + PLT/GOT + `LD_PRELOAD`（**符号插入**是核心特性） |
| 版本化符号 | 无（靠 DLL 名 + API Set 区分） | `symver`，同一 `.so` 里可共存 `memcpy@GLIBC_2.2.5` 和 `@GLIBC_2.14` |

**`LD_PRELOAD` vs DLL 注入**：Linux 的符号插入是设计特性（`LD_PRELOAD` 拦截 `malloc` 做分析）；Windows 需要 IAT hook / 内联 hook / Detours 库这类"侵入式"技术，因为 PE 的导入解析是按 DLL 名 + 序号/名字精确绑定的。这让 Windows 上的 API hook 更难做但也更难被滥用——直到 AppInit_DLLs / SetWindowsHookEx 等机制成为恶意软件常用手段，微软逐步收紧了它们。

**SEH 是 Windows 的一个真正优势**：异常展开是 OS 级、跨语言、跨模块统一的，`__try/__except` 能捕获硬件异常（访问违例、除零），内核态用户态同一模型。Linux 上的 C++ 异常是纯用户态约定，段错误就是段错误（只能用信号处理器 + `siglongjmp` 这种脆弱手段）。

## 8.7 总结：为什么两者的选择都对

| | Windows 的逻辑 | Linux 的逻辑 |
|---|---|---|
| 客户是谁 | 独立软件商 + 硬件厂商（都发布二进制） | 发行版 + 云厂商（都能重新编译） |
| 稳定契约在哪 | 用户态 DLL（Win32）+ 内核 DDI（驱动） | 内核 syscall |
| 换来什么 | 二进制生态繁荣、30 年应用兼容、厂商可发驱动 | 内核可无限重构、驱动被迫开源进主线、无历史包袱 |
| 代价 | 内核背负 WDM 等历史包袱，重构受限，win32k 这类历史错误无法根除 | 树外驱动地狱、DKMS、Android 碎片化（不得不发明 GKI/KMI 补救） |

**当一方进入另一方的场景，就会向对方靠拢**：Android 需要厂商二进制驱动 → 发明了 KMI（Linux 版的稳定驱动 ABI）；微软想快速迭代内核内部 → 发明了 API Set 和 WDF 版本化（把契约推到框架层，内部可动）。

→ 下一篇：[09 虚拟化与容器](09-虚拟化与容器.md)
