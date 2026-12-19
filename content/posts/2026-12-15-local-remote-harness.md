---
title: 本地？远端？对于 Harness 来说都是一条命令！
date: 2026-12-15
tags:
  - remote
  - agent
  - terminal
  - devcontainer
toc: true
slug: local-remote-harness
description: 本地 Agent 操作远端机器
---

远端开发机系统老、处在内网，新版 Agent CLI 装不上，外部模型接口也连不到。折腾一圈之后，我的做法是把 Agent 留在笔记本上，开发机只当执行环境。这套做法成立的前提很简单：**对 Agent Harness 来说，代码和文件在本地还是远端都一样，落到底下都是一条命令。**

下文按工具链的演进顺序展开：

1. 连接层：`tmux` + `relay-cli` → `herdr --remote` → `herdr --machine`
2. 终端：试过 Otty、Tern 和 Rex，最后以 Rex 为主力
3. 桥接：开发机装不了 Rex server，写了 Herdrex 让本地 Rex 操作远端 Herdr
4. 远端环境：`git worktree` 加 `devcontainer`，按分支并行、用完即毁
5. 本地 Agent 通过 SSH、终端面板和 Docker 三条通道遥控远端
6. 下一阶段：还在摸索的 Orca

## 连接层演进：从 tmux 保活到 herdr machine

最早连开发机走的是 `ssh` 加 `relay-cli`。问题很直接，每次经 `relay-cli` 新建连接都要重新输密码做验证。为了少输几次密码，连上去之后只能起一个 `tmux`，靠长连接把会话挂住，日常干活、切窗口都挤在同一个连接里。

后来 `relay-cli` 支持了 `proxy` 模式。配合本地 `~/.ssh/config` 里的 `ProxyCommand`，本机 `ssh` 可以直接连到开发机，不用每次手动走一遍交互式认证。原来专门为了保活和复用连接挂着的 `tmux` 也就淘汰掉了。

再往后接触到了 [Herdr](https://herdr.dev/)。它是面向多 AI Agent 场景的终端工作区管理器，采用常驻服务端加客户端接入的架构，终端拓扑分成 `workspace`、`tab`、`pane` 三层，还能识别面板里跑的 Agent 状态，区分 `working`、`idle`、`blocked` 和 `done`。一开始用 `herdr --remote` 经 SSH 连远端服务，后来 Herdr 推出了 `herdr machine` 子命令。通过 `herdr machine add` 准备好远端服务并保存主机，之后用 `herdr --machine <label>` 操作，断线时用 `herdr machine reconnect` 恢复认证，相当于在工作区这一层把持久化的 SSH 连接接管了下来。

ps：Herdr 经 SSH 连远端时也踩过坑，看起来是 `relay-cli` 跳板处理不好 Herdr 下发的多行远端命令。

> 解决思路是包装一层 `ssh`：拦截带 `*/herdr-ssh-*/config` 或 `herdr-remote-output-ready:1` 特征的多行远端命令，把含换行符的脚本编成单行 Base64，到远端再用 `eval` 执行；其余普通 `ssh` 调用原样透传给 `/usr/bin/ssh`。
>
> 这个脚本不长，遇到同样问题的话，把上面这段思路交给你的 Agent，让它自己写一个就行。


感谢 relay-cli 的更新 [新版relay-cli升级Agent能力]()

## AI 时代的终端：面板交互变成 CLI 接口

用过 Herdr 之后，又陆续接触了几款 AI 时代的终端软件，包括 **Otty**、**Tern** 和 **Rex**。

这一代终端都有一个共同特征：它们把窗口、标签页和分屏面板都暴露成了本地 CLI。脚本或者某个面板里的 Agent 可以直接新建分屏、发输入、读回屏幕输出和等待状态变化，不用只靠人手敲快捷键来切窗口。

|工具|代表性 CLI 能力|侧重点|评价|
|:---|:---|:---|:---|
|Otty|`otty pane split / send-text / capture`|管理窗口、标签和面板，结合 Agent hook 暴露 `agent_state`|轻量好用，留作辅助|
|Tern|`tern split / run / send / capture / wait / events`|内置常驻会话守护进程，多窗口实时同步状态|功能太重太杂，没有留下|
|Rex|`rex -S <host> new / split / send / capture / cp / forward`|`session / window / block` 三层模型，GUI 与 CLI 共用服务端接口，支持多远程 host|远程支持最完整，作为主力|

最后留下的组合是 Rex 做主力，Otty 做辅助。

## 用 Herdrex 桥接老开发机：本地统一用 Rex 操作远端

现在笔记本上的主力终端切到了 **Rex**，平时主要用 `Rex.app` 和 `rex` CLI。但远端开发机的系统太老，`glibc` 版本偏低，Linux 版的 Rex server 根本装不上，只能继续复用远端原本跑着的 **Herdr**。

Rex 的远程接入方式也一直在变：早期只支持 tsnet，我测试发现直接暴露 HTTP 也能用，现在 Rex 也支持 SSH 了。

为了兼容本地的 Rex，我写了一个协议桥接工具 [Herdrex](https://github.com/elonnzhang/Herdrex)，把一台正在运行 Herdr server 的机器当作普通的 Rex host 暴露出来。两侧的层级概念一一对应：

|Herdr|Rex|
|:---|:---|
|`workspace`|`session`|
|`tab`|`window`|
|`pane`|`block`|

Herdrex 本身不创建 PTY，也不缓存终端内容，只负责转发 API 调用、状态事件和 Herdr 的直连终端画面。远端面板里的 Agent 变成 `blocked` 或 `done` 时，桥接层也会转成系统通知推给本机的 `Rex.app`。

连接远端开发机有两种常见跑法。第一种是在本机直接执行 `herdrex ssh HOST`，它会自动查找远端 Herdr 的 socket，按 SSH 服务端允许的方式依次尝试 ControlMaster Unix socket 转发、单 SSH 会话跑一段 Perl 转发脚本，或者退回 Herdr 自带桥接，再在本机 `127.0.0.1:7388` 提供给 Rex。即使中间经过禁止 Unix socket 转发的跳板机，单会话方式也能连上。第二种是直接把 `herdrex` 常驻在开发机上，监听权限为 `0600` 的 Unix socket，本机通过 `rex hosts add` 接进去：

```bash
# 方式一：本机拉起 SSH 桥接，直接加入 Rex hosts
herdrex ssh --add-host=devbox devbox

# 方式二：开发机常驻 Unix socket，本机按 ssh:// 接入
# 开发机上执行：
herdrex --listen unix:///home/you/.cache/herdrex/rex.sock --daemon
# 本机执行：
rex hosts add devbox ssh://you@devbox/home/you/.cache/herdrex/rex.sock
```
接通之后，远端开发机的面板会直接出现在本机 `Rex.app` 的侧栏里，和本地面板的操作体验一致。本机命令行也能直接用 `rex -S devbox` 控制远端终端：

```bash
rex -S devbox ls                                       # 查看远端 session（对应 Herdr workspace）
rex -S devbox split -s work --split=right              # 在远端拆出一个新面板
rex -S devbox block ls -s work                         # 获取 block ID
rex -S devbox send -s work -b BLOCK $'make test\r'     # 向远端面板发命令
rex -S devbox capture -s work -b BLOCK --trim          # 读回远端屏幕输出
```
这里有一个协议细节要留意。Herdr 新建 workspace、tab 或 pane 时只接受工作目录，不执行初始命令，因此自动化脚本调 `rex -S devbox split` 时不要把命令直接拼在创建参数后面，先拆出空 shell，再通过 `rex send` 把命令打进去。

## 开发机环境：worktree 加 devcontainer 并行与销毁

远端控制通了之后，开发机上的代码和运行环境采用 `git worktree` 加 `devcontainer` 的组合。

`devcontainer` 把项目工具链和新版用户态依赖放进容器里，绕开宿主机过老的系统环境，不用为了配编译环境去动宿主机本身。`git worktree` 负责代码隔离。远端主干目录只保留干净的 `~/work/<project>` 和 `~/work/<project-fe>`，并行需求按分支切到 `~/work/worktree/<project>/<branch>` 与 `~/work/worktree/<project-fe>/<branch>`，每个分支拉起独立的 `devcontainer` 并分配独立端口，容器和端口状态统一登记在 `~/work/CONTAINER.md` 里。多条需求或修 Bug 可以同时编译、同时跑测试，互不干扰。

任务做完、分支合入主干之后，对应的容器和 worktree 直接销毁清理，不让开发机上长期堆积各种改乱了的脏环境。

为了把这套步骤固化下来，我把 worktree 和 devcontainer 的创建、进入与销毁封装成了一个脚本，并在远端仓库里配了对应的 `<project>-devcontainer` Skill。不管是自己动手开新分支，还是让本地 Agent 接手任务，拉起和回收一套远端隔离环境都走同一套脚本和 Skill，不用每次手工拼一串 Git 和容器命令。

## 本地 Agent 遥控远端开发：对 Harness 来说只是一条命令

回到开头的结论：对 Agent Harness 来说，代码和文件在哪里都一样。读文件、改代码、跑编译、看测试日志，本质上都是 Harness 调一次命令再拿回输出。

具体落到笔记本上，业务仓库保留在远端，本机只建一个轻量的本地控制目录，比如 `~/projects/<project>-machine`。目录里不放业务源码，只放三类东西：

* `AGENTS.md`，直接写明这个目录不执行本地构建，所有操作都面向远端开发机，并列清楚允许调用的远端命令和远端 `<project>-devcontainer` Skill 路径。
* `<project>-dev.md`，记录远端主仓库与 worktree 路径约定、容器登记表 `CONTAINER.md` 以及真机测试地址格式。
* 按需求建的子目录，比如 `<ticket-id>/`，里面只放 `SPEC.md` 和 `TASK.md`，用来在本地沉淀方案和追踪进度。

本地 Agent 读完目录里的约束后，通过三条通道直接和远端开发机交互：

|交互通道|典型命令|适合的场景|
|:---|:---|:---|
|SSH 直连|`ssh devbox`、`wrapssh devbox`|走 `relay-cli proxy` 免交互登录宿主机，做一次性文件读写、Git 与 worktree 操作，或者读取远端仓库里的 Skill|
|终端面板|`herdr --machine devbox <cmd>`、<br/>`rex -S devbox send / capture`|操控远端持久化的 workspace、tab 和 pane，适合跑长耗时服务、看实时日志、保留交互上下文，也在本机 `Rex.app` 里随时可见|
|Docker SSH Context|`docker --context devbox-docker exec <container> ...`|本机 Docker 客户端通过 `ssh://` 直连远端 Docker daemon，直接进对应分支的 `devcontainer` 跑编译、单测和类型检查，省掉先登宿主机再进容器的一跳|

Docker SSH Context 的配法很轻量，只要本机能免密 SSH 到开发机，在笔记本上建一次 context 即可复用：

```bash
docker context create devbox-docker --docker host=ssh://devbox-docker
docker --context devbox-docker ps
docker --context devbox-docker exec <container> go test ./...
```

注意 `ssh://` 后面的 `devbox-docker` 是 `~/.ssh/config` 里的 Host 别名，要先在 SSH 配置里能解析、能免密登录，Docker 才连得上。
把这几层拼在一起，现在整条数据流大概长这样：

```text
笔记本本地（外网 / 代理 / API Key / 本地浏览器与 Skills）
  控制目录 ~/projects/<project>-machine（AGENTS.md / <project>-dev.md / <ticket-id>/SPEC.md, TASK.md）
  AI Agent Harness + Skills（rex / ego-browser / 远端 <project>-devcontainer）
       │
       ├── 1. ssh / wrapssh（经 relay-cli proxy）──────────▶ 远端宿主机（文件 / Git worktree）
       ├── 2. rex -S / herdr --machine（经 Herdrex）───▶ 远端 Herdr（持久化终端面板与日志）
       └── 3. docker --context devbox-docker exec ─────▶ 远端 devcontainer（编译 / 测试 / 服务）
                                                               │
  本地 ego-browser ◀─────────── HTTP 测试端口联调 ─────────────┘
```
服务在远端 `devcontainer` 的独立端口跑起来之后，本地 Agent 还可以顺手调本地浏览器工具，比如 `ego-browser`，直接访问开发机暴露的测试地址和端口做真机界面回归与接口验证。

如果反过来把 Agent 装在开发机上，每台机器甚至每个新起的开发容器都要重复处理三件麻烦事。一是老系统和隔离容器里下载、安装、升级各种 Agent CLI，经常卡在运行时版本和依赖上。我最早就试过直接在开发机上装新版的 Claude Code、Codex、Pi，受系统版本限制，npm 装不上，最后换成 bun 才装成功。但每台机器、每次升级都要再折腾一遍。二是把不同模型服务商的 API Key 分发到远端机器，配置繁琐，也增加了凭据散落的风险。三是开发机处在内网环境，直连不了外部模型接口，还得单独在远端配代理转发和网络规则。（模型接入这块，我在本地写了个 magpie 插件 [magpie-plugin-du](https://github.com/elonnzhang/magpie-plugin-du)，把公司的 provider 接了进来。）

把 Agent 收回笔记本本地之后，外网、代理、账号登录态、API Key、本地浏览器和各种 CLI Skills 只需要在本机维护一份。笔记本管交互、方案文档和模型推理，开发机退回成按分支随建随毁的并行执行环境。

## 还在摸索的下一阶段：Orca

在终端 CLI、Herdrex 和 `<project>-machine` 这套流程跑顺之后，目前在看的最后一个阶段是开源的 Agent IDE **Orca**。和纯终端多路复用器相比，Orca 往工作台方向走了一层，把并行 `git worktree`、Native Chat 与原生终端 CLI 切换、按行标注 AI Diff 评审整合在一个界面里，同时提供 `orca worktree` 和 `orca terminal` 等 CLI 供 Agent 编排调用。

不过这一块我自己也还在摸索中。Orca 自带的 SSH Worktree 首次连接会在远端部署基于 Node 24 的托管服务端，并让 Claude Code、Codex 这些 Agent 直接运行在远端主机上，放到低版本 `glibc` 且内网受限的开发机上并不直接匹配。另一条路子是直接把 `<project>-machine` 这类本地控制目录开在本地 Orca 里，借 Orca 的本地工作台管理多个需求对话、文档和并行任务，底层仍然走 SSH、`herdr` / `rex` 和 Docker SSH Context 三条命令通道去操控远端容器。具体怎么衔接最顺手，目前还在边试边看。