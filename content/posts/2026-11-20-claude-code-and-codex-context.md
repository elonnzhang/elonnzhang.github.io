---
title: Claude Code and Codex Context
date: 2026-11-20
tags:
  - draft
draft: true
toc: true
slug: claude-code-and-codex-context
description: < TLDR... >
---

# Claude Code、Codex、Pi 与 Hermes Agent 的上下文管理及压缩策略

> 研究主题：Agent Context Management、Compaction、Memory、KV Cache  
> 更新日期：2026-11-20

## 一、核心结论

四种 Agent 都需要解决一个共同问题：**如何在有限的 Context Window 内支持长期运行，同时避免丢失关键记忆、重复执行工具和破坏 KV Cache。**

它们采用了不同的技术路线：

- **Claude Code**：结构化摘要 + 上下文恢复（Context Rehydration）。
    
- **Codex**：模型服务端原生压缩（Native Compaction）+ 不透明状态延续。
    
- **Pi Coding Agent**：结构化摘要 + 最近上下文保留 + 持久化会话树。
    
- **Hermes Agent**：分阶段压缩 + 工具结果清理 + 可检索的历史归档。
    

其中：

**Claude Code 强调恢复，Codex 强调原生状态延续，Pi 强调可控性与会话结构，Hermes 强调分层压缩和长期记忆检索。**

## 二、四种 Agent 的核心对比

|维度|Claude Code|Codex|Pi|Hermes|
|---|---|---|---|---|
|自动压缩|支持|支持|支持|支持|
|手动压缩|`/compact`|`/compact`|`/compact`|`/compress`|
|主要压缩方式|LLM 摘要|原生 Compaction|LLM 结构化摘要|工具结果清理 + LLM 摘要|
|压缩产物|可读摘要|不透明压缩 Item|可读摘要 + 元数据|可读摘要 + 证据锚点|
|最近消息保留|依策略保留|依实现和 API 机制|默认约 20K Tokens|Lean Tail，默认约 10K–25K|
|历史持久化|会话记录及外部文件|会话记录|JSONL 会话树|Session Store，软归档|
|历史恢复|项目文件与上下文恢复|压缩状态延续|会话树导航与历史记录|`session_search`|
|分支管理|支持会话分叉|支持会话分叉|原生树形结构与分支摘要|支持会话分支|
|扩展压缩逻辑|Hooks / 配置|Harness 与 API|Extension Hooks|Context Engine|
|KV Cache|Prompt Caching|Prefix Caching|Provider 相关缓存|Provider 缓存 + 上下文优化|
|主要风险|摘要遗漏|状态不透明|多轮摘要信息衰减|摘要质量与压缩策略复杂性|

_以上为公开实现的架构比较。具体阈值和内部行为可能随版本、模型及 Provider 变化。_

---

## 三、Claude Code：摘要压缩与上下文恢复

### 3.1 上下文组织

Claude Code 采用分层上下文：

```
Stable Context
  ├── System Prompt
  └── Tool Definitions

Project Context
  ├── CLAUDE.md
  ├── Rules
  └── Auto Memory

On-demand Context
  ├── Skills
  └── Project Files

Conversation Context
  ├── User Messages
  ├── Tool Calls
  ├── Tool Results
  └── Reasoning
```

通过按需加载文件、Skills，以及使用独立上下文的 Subagents，减少主 Agent 的上下文占用。

### 3.2 压缩机制

```
Conversation History
        ↓
Context Usage Monitoring
        ↓
Approaching Context Limit
        ↓
Generate Structured Summary
        ↓
Replace Old Conversation
        ↓
Rehydrate Project Context
        ↓
Continue Agent Loop
```

其重要特点是 **Context Rehydration**。

压缩之后不仅保留历史摘要，还会重新加载必要的上下文，包括：

- `CLAUDE.md` 等项目指令。
    
- Auto Memory、计划和适用的 Rules。
    
- Git 状态等运行环境信息。
    
- 最近修改的部分文件。
    
- 已调用的 Skills 指令（受预算限制）。
    

### 3.3 设计特点

**优势：**

- 压缩摘要可读，便于审计。
    
- 项目文件作为外部事实来源。
    
- 支持重新加载必要的工作环境。
    
- Subagents 能够减少主上下文污染。
    

**不足：**

- 对话摘要存在信息损失风险。
    
- 早期工具失败记录可能被遗漏。
    
- 压缩后的新历史会影响部分 KV Cache 命中。
    

**核心思想：压缩 Conversation，恢复 Working Environment。**

---

## 四、Codex：原生 Compaction 与状态延续

### 4.1 上下文组织

Codex 显式构造模型请求：

```
Base Instructions
Developer Instructions
Tool Definitions
Environment Context
AGENTS.md / Skills
Conversation History
Current User Input
```

正常 Agent Loop 尽可能使用 Append-only History，使后续请求复用之前的前缀。

### 4.2 原生压缩

Codex 从早期的文本摘要压缩，演进到 Responses API 原生 Compaction。

```
Conversation History
        ↓
Context Budget Monitoring
        ↓
/responses/compact
        ↓
Compacted Items
        ↓
Rebuild Context
        ↓
Continue Agent Loop
```

原生压缩返回的 Item 可以包含：

```
{
  "type": "compaction",
  "encrypted_content": "<opaque encrypted payload>"
}
```

这里的 `encrypted_content` 是不透明的压缩状态表示。

它不是直接序列化的 KV Cache，也不能保证原始推理文本被无损保存。

### 4.3 KV Cache 优化

Codex 强调保持请求的前缀稳定：

```
Request 1:
[Stable Prefix][User]

Request 2:
[Stable Prefix][User][Tool Call][Tool Result]

Request 3:
[Stable Prefix][User][Tool Call][Tool Result][Assistant]
```

主要优化策略：

1. 保持 System 和 Tool Definitions 稳定。
    
2. 避免工具顺序随机变化。
    
3. 优先追加新环境消息，而不是修改旧消息。
    
4. 根据 Token Budget 触发压缩。
    
5. 压缩后重新构造必要的指令与上下文。
    

### 4.4 设计特点

**优势：**

- 模型服务端直接参与压缩。
    
- 不完全依赖自然语言摘要。
    
- 支持模型兼容的压缩状态延续。
    
- 更强调 Prompt Caching 与 Agent Loop 的配合。
    

**不足：**

- Opaque Compaction Item 无法直接人工审计。
    
- 压缩状态存在 Provider 依赖。
    
- 不保证信息无损，也不保证跨模型可移植。
    

**核心思想：将部分 Context Compaction 下沉到 Model Runtime。**

---

## 五、Pi Coding Agent：结构化压缩与持久化会话树

Pi（pi-mono）提供了四种 Agent 中比较容易研究和定制的上下文机制。

### 5.1 上下文组织

Pi 通过 Session Manager 保存完整的会话事件。

```
Session Manager
      │
      ├── User Messages
      ├── Assistant Messages
      ├── Tool Calls
      ├── Tool Results
      ├── Compaction Entries
      └── Branch Summary Entries
```

会话以 JSONL 形式持久化，并通过 `id` 和 `parentId` 表示树形关系。

因此，**Session History 与实际发送给模型的 Context 是两个不同概念。**

压缩后的模型上下文可以变短，但会话中之前保存的事件仍然可以通过历史记录访问。

### 5.2 自动压缩触发条件

Pi 的公开默认策略是：

[  
\text{ContextTokens}>  
\text{ContextWindow}-\text{ReserveTokens}  
]

典型配置：

```
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  }
}
```

- `reserveTokens`：为模型输出预留的空间。
    
- `keepRecentTokens`：希望尽量原样保留的近期上下文。
    
- `enabled`：是否自动压缩。
    

Pi 还可以在上下文溢出时通过压缩进行恢复。

### 5.3 压缩算法

Pi 的压缩大致分为五步：

```
Full Conversation
        ↓
Find Cut Point
        ↓
Keep Recent Messages (~20K)
        ↓
Summarize Older Messages
        ↓
Create CompactionEntry
        ↓
Summary + Recent Messages
```

Pi 会从最新消息向前寻找截断点，并考虑工具调用与工具结果之间的关联。

不能随意将一条工具结果与它所属的工具调用拆开。

摘要通常采用结构化格式：

```
## Goal

## Constraints & Preferences

## Progress
### Done
### In Progress
### Blocked

## Key Decisions

## Next Steps

## Critical Context

<read-files>
...
</read-files>

<modified-files>
...
</modified-files>
```

其中 `read-files` 和 `modified-files` 用于保留文件操作记录。

### 5.4 最重要的机制：CompactionEntry

Pi 不只是替换旧消息，还在会话中保存压缩事件。

简化结构：

```
interface CompactionEntry {
  type: "compaction";
  id: string;
  parentId: string;
  summary: string;
  firstKeptEntryId: string;
  tokensBefore: number;
  details?: {
    readFiles: string[];
    modifiedFiles: string[];
  };
}
```

这里的 `firstKeptEntryId` 表示压缩后从哪条原始消息开始继续保留。

因此：

```
Original Session:
A → B → C → D → E → F → G

After Compaction:
A → B → C → D → [CompactionEntry] → E → F → G

Model Context:
[Summary(A-D)] → E → F → G
```

完整历史与模型当前视图可以分离。

### 5.5 Branch Summarization

Pi 还有一个值得关注的机制：**分支摘要**。

例如：

```
          B → C → D
         /
A ──────
         \
          E → F
```

当 Agent 从旧分支切换到另一条分支时，可以总结离开的分支，并把必要信息注入目标分支。

这样既能探索不同的执行路径，也不必把所有分支的完整历史拼接进同一个 Context。

### 5.6 Extension Hooks

Pi 允许通过 Extension Hook 定制压缩行为：

```
pi.on("session_before_compact", async (event, ctx) => {
  // 检查需要压缩的消息
  // 自定义摘要
  // 保留额外的状态
  // 或取消本次压缩
});
```

开发者可以自行实现：

- 更高保真度的摘要。
    
- 结构化 Checkpoint。
    
- 失败工具调用记录。
    
- 外部 Memory Store。
    
- 多模型摘要服务。
    

### 5.7 设计特点

**优势：**

- 压缩实现简单透明。
    
- 会话历史持久化。
    
- 会话树天然支持分支与回溯。
    
- Compaction 可通过 Extension 自定义。
    
- 支持不同模型与 Provider。
    

**不足：**

- 摘要是有损的。
    
- 多次摘要叠加可能造成信息衰减。
    
- 分支摘要不保证完整保留所有执行细节。
    
- 默认机制不是通用的语义长期记忆系统。
    

**核心思想：History 是持久化事件树，Context 是由事件树和摘要构建的当前视图。**

---

## 六、Hermes Agent：分层压缩与可检索历史

Hermes Agent 是 Nous Research 的 Agent Runtime。

与 Pi 相比，Hermes 的压缩机制更加复杂，重点是控制长期会话中的工具结果占用、摘要质量和历史恢复能力。

### 6.1 双层压缩触发

Hermes 公开实现中有两个主要压缩触发层级。

**第一层：Agent Context Compressor**

默认在上下文使用率达到约 50% 时触发，具体值可按模型配置。

**第二层：Gateway Session Hygiene**

默认在约 85% 时触发，作为额外安全措施。

其目的是处理长时间运行的 Gateway 会话，例如 Telegram、Discord 等场景中，Agent 自身压缩流程没有及时控制上下文长度的情况。

### 6.2 四阶段压缩流程

```
Conversation History
        ↓
1. Prune Old Tool Results
        ↓
2. Select Protected Tail
        ↓
3. Generate Structured Summary
        ↓
4. Assemble Compressed Context
        ↓
Continue Agent Loop
```

#### Phase 1：工具结果清理

优先清理保护区之外的旧工具结果。

例如：

```
[Tool Result]
大量终端输出、日志、文件内容
```

替换为：

```
[Old tool output cleared to save context space]
```

这个过程不需要调用 LLM。

它的价值在于：**Tool Result 往往比对话消息更占用上下文，而且许多旧结果在任务后期的边际价值很低。**

#### Phase 2：保留最近工作集

Hermes 支持 `lean` 和 `legacy` 两种 Tail Retention 策略。

默认 `lean` 策略会按上下文窗口约 2.5% 计算近期消息预算，并设置约 10K–25K Tokens 的范围，同时受到其他预算约束。

相比无限保留最近对话，它更强调通过结构化摘要维持连续性。

#### Phase 3：生成结构化摘要

Hermes 使用辅助模型生成摘要，内容包括：

```
## Goal

## Constraints & Preferences

## Progress

## Key Decisions

## Relevant Files

## Next Steps

## Critical Context
```

特别值得注意的是 Hermes 的 Lean 模式会额外强调：

- 保留重要标识符。
    
- 保留文件路径、错误信息、SHA 等信息。
    
- 记录用户原始要求。
    
- 提供历史检索入口。
    

这样可以降低摘要改写精确数据造成的风险。

#### Phase 4：重新组装上下文

最终上下文大致为：

```
[Head Messages]
[Structured Summary]
[Protected Tail Messages]
```

同时需要修复可能因为压缩造成的不完整工具调用和结果配对。

### 6.3 In-place Compaction

Hermes 默认支持 **In-place Compaction**。

与每次压缩都创建新 Session 不同，In-place 模式保持相同的 Session ID。

```
Session ID: 123

Before:
[History A][History B][History C][Recent]

After:
[System][Summary A-C][Recent]
```

旧内容不会被直接删除，而是标记为已压缩、非活跃，并保留在 Session Store 中。

这能够降低 Session 轮换引发的状态丢失和会话关联错误。

### 6.4 Session Search：压缩后仍可恢复历史

这是 Hermes 相对突出的能力。

被压缩的消息仍可以通过 `session_search` 检索。

例如：

```
Agent:
之前数据库迁移为什么失败？

Session Search:
找到历史工具结果
SQLSTATE: 23505
Constraint: users_email_key

Agent:
恢复具体错误信息，继续分析。
```

因此，Hermes 的压缩不只是：

```
History → Summary
```

而更接近：

```
History
   ├── Active Summary
   ├── Recent Context
   └── Archived Searchable History
```

这有助于降低重复探索和历史事实遗失造成的问题。

### 6.5 Skills 压缩感知

Hermes 还专门处理 Skills 指令在压缩后丢失的问题。

如果某个 `skill_view` 的结果被压缩或清理，会留下类似标记：

```
[SKILL_PRUNED: content lost in compression;
 reload with skill_view(name='...')]
```

Agent 可以据此重新加载 Skill，而不是错误地认为完整指令仍在上下文中。

### 6.6 可选的原生压缩与提前准备

Hermes 不仅支持自身的摘要压缩，还可以根据配置和 Provider 使用原生 Compaction。

此外，它提供可选的 Prepared Compaction：在接近阈值时预先生成候选摘要，等真正触发压缩时验证其仍对应正确的历史消息，再将其用于压缩。

这样可以减少压缩临界点的等待，但也增加了并发状态管理的复杂度。

### 6.7 设计特点

**优势：**

- 先清理工具结果，再进行摘要。
    
- 支持保护近期工作集。
    
- 压缩历史仍可检索。
    
- Skills 被清理后会提供重新加载提示。
    
- 支持独立的辅助压缩模型。
    
- 支持多种 Provider 与压缩策略。
    

**不足：**

- 实现复杂，配置参数较多。
    
- 依赖辅助模型的摘要质量。
    
- 如果摘要模型上下文不足，可能导致压缩失败或信息丢失。
    
- 多阶段压缩需要处理工具调用一致性与 Session 状态同步。
    

**核心思想：先消除低价值上下文，再压缩历史，并确保被压缩的信息仍然可以检索恢复。**

---

## 七、四种策略的本质差异

可以将四者概括为：

```
Claude Code
History → Summary → Rehydrate Environment

Codex
History → Native Compaction → Opaque State

Pi
History Tree → Summary + Recent Messages
                    │
                    └── Persistent Session Tree

Hermes
History → Tool Pruning → Summary + Tail
   │
   └── Searchable Archived History
```

它们解决的是同一个问题的不同侧面：

|核心问题|最值得借鉴的实现|
|---|---|
|如何恢复项目工作环境？|Claude Code|
|如何利用模型原生压缩能力？|Codex|
|如何实现可扩展的压缩与分支管理？|Pi|
|如何清理庞大的工具结果？|Hermes|
|如何在压缩后找回原始历史？|Hermes / Pi|
|如何保持上下文前缀稳定？|Codex|
|如何处理压缩后的 Skills 指令？|Claude Code / Hermes|

这里的“最值得借鉴”是针对公开机制的工程判断，并不意味着已经通过统一基准证明某个 Agent 的压缩质量最高。

---

## 八、构建通用 Agent Runtime 的建议

综合四种机制，建议采用以下架构：

```
                 Agent Runtime
                       │
           ┌───────────┴───────────┐
           │                       │
      Agent Loop              Event Store
           │                       │
           ▼                       ├── Messages
     Context Compiler              ├── Tool Calls
           │                       ├── Tool Results
           │                       └── Checkpoints
           ▼
    Context Budget Manager
           │
           ▼
    Compaction Controller
           │
      ┌────┼───────────┐
      │    │           │
      ▼    ▼           ▼
    Tool  Readable    Provider
   Prune  Summary     Compaction
      │    │           │
      └────┼───────────┘
           │
           ▼
    Context Rehydration
           │
           ▼
    Active Context
           │
           ▼
           LLM
```

### 8.1 采用 Pi 的持久化 Session 模型

完整保存消息和执行事件。

将 Session History 与 Model Context 解耦，允许压缩、恢复、分支和回溯，而不直接修改原始记录。

### 8.2 采用 Hermes 的分级压缩

推荐按成本递增的顺序进行：

1. 清理不再需要的旧 Tool Results。
    
2. 压缩超大工具输出。
    
3. 保留最近的有效工作集。
    
4. 将早期历史转为结构化摘要。
    
5. 通过 Search 恢复需要的原始证据。
    

这样可以减少不必要的 LLM 摘要调用。

### 8.3 采用 Claude Code 的上下文恢复机制

压缩后重新加载：

- 项目指令。
    
- 当前任务目标。
    
- 有效的 Skills。
    
- 关键文件状态。
    
- 必要的环境信息。
    

但不应无差别重新加载所有资料，否则容易再次造成上下文膨胀。

### 8.4 采用 Codex 的原生 Compaction

当 Provider 支持时，优先利用其原生压缩能力。

同时保留独立的结构化 Checkpoint，使任务可以迁移到其他模型，而不是依赖某个模型的不透明状态。

### 8.5 添加 Tool Execution Ledger

四种 Agent 的通用压缩机制都不应被当作严格防重复执行的保证。

应该在 Harness 中记录：

```
{
  "tool": "write_file",
  "args_hash": "sha256:...",
  "resource_version": "git:abc123",
  "status": "failed",
  "reason": "permission_denied",
  "retry_policy": "on_state_change"
}
```

由代码判断重复工具调用是否可以跳过或重试。

### 8.6 优化 KV Cache

采用：

```
[Stable System & Tools]
[Stable Project Instructions]
[Compaction Checkpoint]
[Append-only Recent History]
[Current Runtime Context]
[Current Query]
```

设计原则：

- 稳定内容前置。
    
- 动态内容后置。
    
- 工具定义保持确定性顺序。
    
- 避免每轮重写历史。
    
- 只在明确边界进行 Compaction。
    
- 对于会改变历史前缀的压缩，接受必要的缓存失效。
    

---

## 九、最终结论

四种 Agent 展示了上下文管理的四种不同演进方向：

**Claude Code：Context Rehydration**

> 压缩历史，重新加载工作环境。

**Codex：Native Compaction**

> 利用模型原生能力延续压缩后的上下文状态。

**Pi：Persistent Session Tree**

> 完整历史持久化，通过结构化摘要生成当前上下文，并支持分支恢复。

**Hermes：Retrievable Compaction**

> 分层清理与压缩上下文，将历史归档为可搜索的数据，必要时重新提取。

对于长期运行、跨模型、具有大量工具调用的 Agent Runtime，我更推荐：

**Persistent Event Log + Tiered Compaction + Structured Checkpoint + Context Rehydration + Provider Native Compaction。**

其基本原则是：

- **Context**：当前模型的临时工作集。
    
- **Memory**：长期持久化的事实与经验。
    
- **State**：权威的任务执行状态。
    
- **Checkpoint**：可恢复的阶段性任务快照。
    
- **Compaction**：缩小当前上下文的运行机制。
    
- **Context Compiler**：决定哪些信息应该进入当前上下文。
    

最终目标不是让 Agent 永远保留全部对话，而是让 Agent 在任意时刻都能获得完成当前任务所必需的、准确且可验证的信息。

---

## 十、参考资料与源码

### Claude Code

- [Context Window](https://code.claude.com/docs/en/context-window)
    
- [Memory](https://code.claude.com/docs/en/memory)
    

### Codex

- [Unrolling the Codex Agent Loop](https://openai.com/index/unrolling-the-codex-agent-loop/)
    
- [Codex Compaction Source](https://github.com/openai/codex/blob/main/codex-rs/core/src/compact.rs)
    

### Pi Coding Agent

- [Pi GitHub Repository](https://github.com/badlogic/pi-mono)
    
- [Compaction & Branch Summarization](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/compaction.md)
    
- [Compaction Source](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/src/core/compaction/compaction.ts)
    
- [Session Manager](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/src/core/session-manager.ts)
    

### Hermes Agent

- [Hermes Agent GitHub Repository](https://github.com/NousResearch/hermes-agent)
    
- [Context Compression and Caching](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/developer-guide/context-compression-and-caching.md)
    
- [Context Compressor](https://github.com/NousResearch/hermes-agent/blob/main/agent/context_compressor.py)
    
- [Context Engine](https://github.com/NousResearch/hermes-agent/blob/main/agent/context_engine.py)