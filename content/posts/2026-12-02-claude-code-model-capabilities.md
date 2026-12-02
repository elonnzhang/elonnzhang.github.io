---
title: CLAUDE_CODE_MODEL_CAPABILITIES 扫盲
date: 2026-12-02
tags:
  - claude-code
  - ai
toc: true
slug: claude-code-model-capabilities
description: 通过这个 env 给模型打补丁
---

今天使用中转遇到了 400 错误.
>  claude-opus-5-5 requires adaptive thinking; omit thinking or use ***.type=adaptive and output_config.effort（CRE-b6380b9fec） (request id: 2026120212323150114264431514964) (request id: 2026120212323150114264431514964)


Thinking — 每个模型对 thinking 参数的处理表
https://platform.claude.com/docs/en/build-with-claude/thinking

Effort 参数(为什么报错里提 output_config.effort)
https://platform.claude.com/docs/en/build-with-claude/effort

错误对照表(每条 400 报错对应修法)
https://platform.claude.com/docs/en/build-with-claude/thinking-troubleshooting

模型总览(Claude Opus 5.5 默认 effort = medium)
https://platform.claude.com/docs/en/about-claude/models/overview


解决方案
1. 本地补丁
2. 网关修改

解决方案 `settings.json` 打补丁:
```
"env::{
    "CLAUDE_CODE_MODEL_CAPABILITIES": "${model_name}=adaptive_thinking,rejects_disabled_thinking"
}
```

env.CLAUDE_CODE_MODEL_CAPABILITIES

`CLAUDE_CODE_MODEL_CAPABILITIES` 本质上是给「Claude Code 不认识的模型 ID」手动贴能力标签。下面按「语法 → token 全集 → 实际生效规则」说明,依据是 Claude Code 2.1.334 的二进制(`~/.local/share/claude/versions/2.1.334`)。

---

## 一、语法

```
<model>=<cap1>,<cap2>,-<cap3>;<model2>=...;<capA>,<capB>
```
解析代码(`function vKa`,偏移 318196926):

```js
for (let r of a.split(";")) {
  let d = r.indexOf("=");
  if (d !== -1) {
    let l = r.slice(0, d).trim();
    if (!(l.endsWith("*") ? n.startsWith(l.slice(0, -1)) : n === l)) continue;
  }
  for (let l of (d === -1 ? r : r.slice(d + 1)).split(",")) {
    let _ = l.trim(), x = !_.startsWith("-");
    t.set(x ? _ : _.slice(1), x);   // 带 "-" 的设成 false
  }
}
```
|写法|含义|
|:---|:---|
|`model=cap1,cap2`|给这个模型加上这些能力|
|`model=-cap1`|显式关掉某个能力(包括内置目录里有的)|
|`model*` / `oneapi/*`|前缀匹配|
|整个条目不带 `=`(如 `effort,max_effort`)|对**所有**模型生效|
|`;`|分隔条目,**后面的条目覆盖前面的**|
|`model` 大小写|匹配时会先规范成小写,所以**键要写小写**|
|`[1m]` / `[2m]`|比较前会从模型名剥掉;但**键里不要写** `[1m]`|
|未识别的 token|语法上接受,但没人查它 → 无效果|

例:

```
# 只给一个模型开 adaptive
oneapi/claude opus 5.5=adaptive_thinking,rejects_disabled_thinking

# 全局开 effort,再单独给某模型关掉 max
effort,max_effort;oneapi/claude opus 5.5=-max_effort

# 前缀匹配整个 provider
oneapi/*=effort,xhigh_effort
```
---

## 二、完整 token 表(48 个)

代码里的白名单常量 `CKa`(偏移 318195275),这也是网关/CDN 下发能力时用来过滤的合法集合:

|分组|token|作用|
|:---|:---|:---|
|**effort**|`effort`|支持 `output_config.effort`|
||`xhigh_effort`|支持 `xhigh` 档|
||`max_effort`|支持 `max` 档|
|**thinking**|`adaptive_thinking`|thinking 走 adaptive|
||`rejects_disabled_thinking`|拒绝 `thinking:{type:"disabled"}`,Claude Code 会自动改发 adaptive|
||`thinking_disabled_effort_cap`|关闭 thinking 时限制 effort 上限|
||`per_turn_effort`|支持按消息改 effort(beta;仅主循环模型生效)|
||`per_turn_timing`|按轮次的时序相关能力|
|**会话中变更**|`mid_conv_system`|会话中途插入 system 消息|
||`mid_conv_tool_change`|会话中途增删工具|
|**上下文**|`context_management`|context editing(清理旧 tool_result / thinking)|
|**速度**|`fast_mode`|fast mode|
||`vertex_fast_mode`|Vertex 上的 fast mode|
|**提示词/行为**|`lean_prompt`|精简系统提示|
||`fable_5_mitigations`|Fable 5 安全缓解提示|
||`thrifty_sonic`|内部裁剪开关|
||`turn_updates`|工具调用间的进度更新|
||`thinking_display_updates`|`display:"updates"`(beta)|
||`bash_output_audience_note`|bash 输出受众提示|
|**refusal**|`refusal_fallback`|服务端拒答回退|
||`no_refusal_fallback`|关闭回退|
||`refusal_retry_accepts_stop`|拒答重试相关|
||`refusal_retry_spares_bio_llm`|拒答重试相关|
|**模型专属提示包**|`opus_5_prompt_bundle`|Opus 5 提示包|
||`fable_5_1_prompt_bundle`|Fable 5.1 提示包|
||`opus_5_5_prompt_bundle`|Opus 5.5 提示包|
||`fable_5_2_prompt_bundle`|Fable 5.2 提示包|
|**提醒类**|`silent_turn_reminder`|静默轮次提醒|
||`timed_silent_turn_reminder`|定时版|
||`ephemeral_silent_turn_reminder`|临时版|
||`every_batch_silent_turn_reminder`|每批版|
||`elapsed_time_reminder`|已耗时提醒|
||`total_tokens_reminder`|总 token 提醒|
|**guidance**|`haiku_5_5_early_stopping_guidance`|Haiku 5.5 提前停止指引|
||`original_games_guidance`|提示词指引|
||`finishing_work_guidance`|收尾指引|
||`memory_guidance`|记忆指引|
|**工具/输出**|`tool_loaded_text`|工具加载文本|
||`bash_edit_diff`|bash 编辑 diff|
||`send_user_file_input_whole`|用户文件整份输入|
||`artifact_design_cards`|Artifact 设计卡片|
||`script_output_cost`|脚本输出成本提示|
||`no_summary_scratchpad`|关闭草稿摘要|
|**组织策略**|`org_locked_thinking`|组织锁定 thinking 设置|
|**内部开关**|`quizzical_shore` `amber_astrolabe` `bison_cairn` `larch_cistern`|实验特性名,**不要手动设置**|

---

## 三、实际会被代码查询的 token

白名单是全集,但当前版本真正用字面量去查的:

**走 `CLAUDE_CODE_MODEL_CAPABILITIES` 的(`MR(...)`,19 个):**

```
effort  max_effort  xhigh_effort  adaptive_thinking  rejects_disabled_thinking
thinking_disabled_effort_cap  mid_conv_system  mid_conv_tool_change
per_turn_effort  context_management  lean_prompt  fable_5_mitigations
refusal_fallback  opus_5_prompt_bundle  fable_5_1_prompt_bundle
opus_5_5_prompt_bundle  fable_5_2_prompt_bundle  thrifty_sonic  tool_loaded_text
```
**走每角色变量 `ANTHROPIC_DEFAULT_*_MODEL_SUPPORTED_CAPABILITIES` 的(`GTt(...)`,8 个):**

```
thinking  adaptive_thinking  interleaved_thinking  mid_conversation_system
temperature  effort  max_effort  xhigh_effort
```
注意名字差异:`mid_conv_system`(全局表)对 `mid_conversation_system`(角色表);全局表没有 `interleaved_thinking` / `temperature` / `thinking`。

---

## 四、另一套同类变量(以及为什么你用不了)

`function dH`(偏移 320259831):

```js
var dH = [
 { modelEnvVar:"ANTHROPIC_DEFAULT_FABLE_MODEL",
   capabilitiesEnvVar:"ANTHROPIC_DEFAULT_FABLE_MODEL_SUPPORTED_CAPABILITIES" },
 { modelEnvVar:"ANTHROPIC_DEFAULT_OPUS_MODEL",
   capabilitiesEnvVar:"ANTHROPIC_DEFAULT_OPUS_MODEL_SUPPORTED_CAPABILITIES" },
 { modelEnvVar:"ANTHROPIC_DEFAULT_SONNET_MODEL", ... },
 { modelEnvVar:"ANTHROPIC_DEFAULT_HAIKU_MODEL", ... },
 { modelEnvVar:"ANTHROPIC_CUSTOM_MODEL_OPTION", ... }
];
```
但它前面有个门:

```js
function lH(e,n){ if (Xh()) return; ... }
function Xh(e=ke()){ return e==="firstParty" || VI(e) || e==="gateway" }
```
你走 `ANTHROPIC_BASE_URL=http://127.0.0.1:1234`,provider 判定是 `gateway`,所以 **`ANTHROPIC_DEFAULT_*_SUPPORTED_CAPABILITIES` 会被忽略**,只有 `CLAUDE_CODE_MODEL_CAPABILITIES` 生效。这就是上一轮修复要改全局变量的原因。

---

## 五、优先级(谁覆盖谁)

`function MR` / `E`:

```js
MR(e,t,a,n) = sds(t,e,a,n) ?? E(e,t,a)
sds = mrr(env表) ?? 显式布尔 ?? clientDataLookup
E   = servedCapabilityLookup ?? 内置模型目录
```
即:

1. `CLAUDE_CODE_MODEL_CAPABILITIES`(还可以用 `-token` 关掉内置能力)
2. 代码里显式传入的值
3. 客户端数据/网关下发
4. Claude Code 内置模型目录

---

## 六、给 Claude 模型的推荐写法

```
oneapi/claude opus 5.5=adaptive_thinking,rejects_disabled_thinking,effort,xhigh_effort,max_effort
oneapi/claude sonnet 5.5=adaptive_thinking,rejects_disabled_thinking,effort,xhigh_effort,max_effort
oneapi/claude haiku 5.5=adaptive_thinking,rejects_disabled_thinking,effort,xhigh_effort,max_effort
oneapi/claude fable 5.2=adaptive_thinking,rejects_disabled_thinking,effort,xhigh_effort,max_effort
```
没必要写 `fast_mode` / `per_turn_*` / `context_management` 等——上游网关不一定支持,写了只会和真实能力不一致。

---

## 七、自己复查用

```bash
python3 - <<'PY'
import os,re
p=os.path.expanduser("~/.local/share/claude/versions/2.1.334")
d=open(p,"rb").read()
i=d.find(b"var CKa=["); j=d.find(b"];",i)
print([t.decode() for t in re.findall(rb'"([a-z0-9_]+)"', d[i:j])])
PY
```
换 Claude Code 版本后,`CKa` 可能增减;以上是 2.1.334 的结果。


# 新旧请求对比
先准备两个请求文件
```


cat > /tmp/req-budget.json <<'JSON'
{
  "model": "baidu-oneapi/Opus 5.5",
  "max_tokens": 2048,
  "thinking": { "type": "enabled", "budget_tokens": 1024 },
  "messages": [{ "role": "user", "content": "Reply with the single word: ok" }]
}
JSON

cat > /tmp/req-adaptive.json <<'JSON'
{
  "model": "baidu-oneapi/Opus 5.5",
  "max_tokens": 2048,
  "thinking": { "type": "adaptive" },
  "output_config": { "effort": "high" },
  "messages": [{ "role": "user", "content": "Reply with the single word: ok" }]
}
JSON
```


## 两个请求的语义对照

|                       | A(修复前 Claude Code 曾发出的形状)        | B(正确形状)            |
| --------------------- | ----------------------------------------- | ---------------------- |
| thinking              | `{"type":"enabled","budget_tokens":1024}` | `{"type":"adaptive"}`  |
| 思考深度控制          | budget_tokens                             | `output_config.effort` |
| Opus 5.5 上游         | **400** `requires adaptive thinking`      | 200                    |
| 旧模型(如 Sonnet 4.5) | 合法                                      | 也合法                 |

另外 `budget_tokens` 必须小于 `max_tokens`,所以 A 里用 1024 / 2048;如果你把预算调大,记得同步调大 `max_tokens`。