# 版本
- 前端
```
vue   3.5.48
vite  8.4.5
@vitejs/plugin-vue   6.1.2
```

# 运行
1. 前端：
   -    ```
      cd E:\llm_wiki\frontend\vite-project
      npm.cmd run dev
      ```
   - 网址：http://localhost:5173/
   - 终止：ctrl + C

2. 后端



### 主要工作
我的主要工作是将原始文档转换成wiki，后续的查询是扩充的内容
亮点是：提取了这些解决冲突的规则，并将其交给了harness，使其在增量更新时实现了冲突感知和自动消解，并在知识图上将冲突线标红
设计了一套面向增量更新的冲突消解策略规则，并将其接入 Agent 的 harness 执行链路，使系统在新增文档时能够自动识别冲突类型并按策略消解，同时在知识图上将冲突边标红可视化。
验证：在下游rag对比“直接对原始文档做 RAG” vs “先建冲突消解后的 Wiki 再做 RAG”，评估答案的一致性（同一问题多次回答是否矛盾）和准确率。如果 Wiki 版的一致性更高，就证明了“冲突消解”这个设计对下游生成有实际价值。

### 文本来源
llm_wiki
文本来源：java八股，agent八股，从官网获取，每个版本都是一个新的插入，
每次插入都进行一次agent，根据最后一次插入，生成/更新rag，根据知识/高频提问，生成题目

我的文档可以是代码，然后导入代码时理解逻辑，保存逻辑作为知识库，后续提问时根据提问，没有保存的逻辑也保存起来，后续询问逻辑时不用像现在的模型一样每次询问一次都要查询理解一遍代码/查看上下文，修改代码时视为冲突修改相关位置的逻辑

### 参考文献
https://javaguide.cn/java/new-features/java8-tutorial-translate.html
https://github.com/Snailclimb/AIGuide
https://github.com/nashsu/llm_wiki
https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f


# 学习

你现在的状态是：方向其实已经明确，但目标看起来太大，不知道从哪一步开始。你现在只需要盯住一条主线：

> **上传文档 → Agent 提取声明 → 检测冲突 → 规则消解 → 更新知识页 → 图谱红边 → 基于知识页回答**

学习方式建议以**边学边做为主（项目驱动）**，不要“先系统学完再开始”。每学一个知识点，立刻在当前项目里用起来并写一个小测试；只学当前阶段需要的，不追求把 FastAPI / LangGraph / React 全部学完。

## 一、需要学习的知识和技术栈

按重要程度和“够用即可”的深度：

| 模块 | 要学到什么 | 不需要学什么 |
|---|---|---|
| Python 工程 | 类型标注、dataclass/Pydantic、文件与 JSON、标准库 `sqlite3`、上下文管理器、`threading`/`queue`、logging、pytest + monkeypatch | 高级元编程、异步底层原理 |
| FastAPI | 路由、Pydantic 请求/响应模型、依赖注入、异常处理、lifespan、文件上传、`StreamingResponse` 做 SSE、TestClient 测试 | 复杂微服务治理、深度异步优化 |
| SQLite/SQL | 建表、索引、JOIN、事务、WAL、`ROW_FACTORY`；用 `sqlite3` 手写 Repository | ORM 全家桶、数据库调优 |
| LLM 应用基础 | Chat Completions 消息角色、Prompt 设计、结构化 JSON 输出、解析与校验/重试、上下文长度控制、错误与超时 | 模型训练/微调 |
| Function Calling / Agent | 工具 JSON Schema、`tool_calls` 解析、手写循环、tool message 回灌 observation、工具注册与分发、错误修复、最大轮次/超时、执行迹 | 一上来就依赖 LangChain AgentExecutor |
| RAG | 文档切分、关键词/BM25 检索、召回与上下文拼接、引用来源、冲突提示、评测指标（P/R/F1、准确率） | 首版不需要向量库/embedding，第二阶段再学 |
| Agent 工程与规则 | PolicyGate/WriteGuard 守卫、确定性状态机、人工复核、队列与启动恢复、幂等、SSE 事件、审计日志 | 复杂的分布式任务队列 |
| 文档解析 | 用库把 md/txt/pdf/xlsx/csv 转成统一 Markdown/表格：`pymupdf`、`pdfplumber`、`pandas`、`openpyxl` | 自己写 PDF 解析器、OCR |
| 图谱与前端 | 节点/边数据模型、Cytoscape.js 的 elements/style/layout/事件、React 函数组件 + hooks + fetch + EventSource | 图论算法研究、React 生态全家桶 |
| 评测 | demo 文档、`cases.json`、指标计算、报告输出 | 复杂实验平台 |

**首版不需要学**：LangChain/LangGraph（手写完 harness 后有余力再看）、向量数据库、Docker/K8s、Linux 部署、MCP、微调、Tauri/Rust/Chrome 插件。

## 二、学习资料

### 文档优先（比视频更准确、更新更快）

- FastAPI 中文文档：https://fastapi.tiangolo.com/zh/
- Pydantic：https://docs.pydantic.dev/latest/
- SQLite 文档 / 教程：https://www.sqlite.org/docs.html 、https://www.sqlitetutorial.net/
- OpenAI Function Calling 指南：https://platform.openai.com/docs/guides/function-calling
- DeepSeek API 文档（中文、OpenAI 兼容）：https://api-docs.deepseek.com/
- LangGraph 官方文档（后续再看）：https://langchain-ai.github.io/langgraph/
- Cytoscape.js 官方文档：https://js.cytoscape.org/
- React 中文文档：https://zh-hans.react.dev/
- Vite：https://cn.vitejs.dev/

### B 站视频（用来看概念和操作演示，不要从头刷到尾）

搜索关键词 + 我搜到可参考的：

- **FastAPI**：搜“FastAPI 从入门到实战”
  - `BV1eKpizeEnb`（尚学堂 FastAPI 入门）
  - `BV1E3HLz2EQi`（FastAPI 初学者教程，含全栈示例）
- **LangChain / LangGraph / Agent**（先懂概念，主线还是自己手写循环）：
  - `BV1PP4G6VEv5`（LangChain 基础到 Agent 实战）
  - `BV1VmME6aEw2`（22 分钟速通 LangGraph）
  - `BV1YqHk6eEtz`（LangChain + MCP + LangGraph + Agent）
- **RAG**：
  - `BV1Wdpx6gEw6`（RAG 原理与完整流程，适合入门）
  - `BV1UksP64EZQ`（RAG 全流程教程）
- **Cytoscape.js**：B 站系统课较少，建议按搜索词“Cytoscape.js 知识图谱 React”看几个实操，主要读官方文档和 examples。
- 注意：B 站不少课程带引流/卖课，免费视频只看免费的公开部分即可，**不要买课**；视频只作为“快速建立印象”，最终以官方文档和官方示例为准。

## 三、学习步骤：边学边做，每步都有交付物

建议按 **6 个小阶段**推进，每天投入 3–5 小时的话，大约 5–6 周可以做出完整 MVP：

### 阶段 1：后端地基（2–3 天）
学：FastAPI 基础 + Pydantic + `sqlite3` + pytest。
做：
- 建 `prototype/backend`，写 `/api/health`；
- 建 `sources` 表 + `POST/GET /api/sources`（先只存文本）；
- 用 TestClient 写通测试。

**交付物**：`uvicorn app.main:app --port 8000` 启动，curl 能创建/查询 source，`pytest` 通过。

### 阶段 2：LLM 基础 + 手写 Agent 循环（3–4 天）
学：Chat Completions、结构化输出、Function Calling。
做：
- 写一个最小 `llm/client.py` + `StubLlmClient`；
- 写 2 个工具（如 `get_time` / `read_source`）和一个 while 循环，实现 tool_calls → 执行 → 回灌 → 最终回答；
- 用 Stub 写单测，再配真实 API key 跑通。

**交付物**：一个不依赖 LangChain 的最小 Agent demo，能证明你理解 function calling 循环。

### 阶段 3：摄入管线 + 数据模型（3–4 天）
学：SQLite 关系表、事务、文件上传、文档解析库。
做：
- 建完整 schema（sources/pages/claims/conflicts/agent_runs/agent_steps 等）；
- 实现 `POST /api/sources/upload`，先支持 md/txt，再加 PDF/xlsx/csv；
- 建简单 `queue.Queue` + worker 线程，`POST /api/sources` 自动建 run 入队。

**交付物**：上传 md/xlsx/pdf 能解析成统一 Markdown 入库，产生 queued run。

### 阶段 4：核心规则 + Agent harness（4–5 天，核心）
学：冲突类型/特征计算、规则表、守卫、结构化输出。
做：
- 先写 `core/` 纯函数（score/strategy/graph/retrieval）+ pytest，不接 LLM；
- 写 Claim 提取、ConflictJudge；
- 写 `KnowledgeAgentTools`、`AgentHarnessService`、`PolicyGate`、`WriteGuard`、`ConflictApplyService`；
- 先用 Stub 脚本模拟工具调用，跑通“冲突检测→策略→应用→写页”；
- 再接真实模型跑一次 ingest。

**交付物**：一次文档摄入完成后，页面/声明/冲突/审计步骤齐全，未消解冲突会被 WriteGuard 拦住。

### 阶段 5：图谱 + RAG + SSE + 前端（3–4 天）
学：Cytoscape.js 最小用法、SSE、React 基础。
做：
- `GET /api/graph` + 红边端点规则；
- `RagService` wiki/raw 双模式、冲突警告、引用；
- `GET /api/runs/{id}/events` SSE；
- 前端先 GraphView + ConflictDrawer，再 Sources/Trace/Conflicts/Pages/Chat。

**交付物**：浏览器能看到双层图、红色冲突边、点击查看详情、Chat 对争议问题给出双方并警告。

### 阶段 6：评测 + 演示 + 收尾（2–3 天）
做：demo 文档、`cases.json`、`run_eval.py`、README；跑 `pytest` 和端到端演示。

## 四、关于“没有明确方向要做什么”

你的方向不用再找了，已经把论文题目和系统边界定好了。现在缺的是把第一步缩得足够小：

**今天/这周只做一件事：** 不碰 LLM、不碰图谱、不碰前端，只完成 `FastAPI + SQLite` 的 `/api/health` 和 `/api/sources` 两个接口并以测试跑通。跑通后，你自然知道下一步是“接上传解析”还是“接 LLM 提取”，不会再迷茫。

另外推荐先只读 [plan.md](file:///e:/llm_wiki/plan.md) 和 [detail.md](file:///e:/llm_wiki/detail.md) 的 **Phase 0–Phase 5**，Phase 6 之后先不细看；等做到再回头看对应章节。

总结一句：**先把后端和最小 Agent 循环学明白，边学边按阶段交付；LangChain/LangGraph、向量库、花哨前端全部后置。** 你手写出来的 harness 和规则守卫，才是这个项目最有价值的部分。


# 手搓的内容
对。你要“手搓”的是 **LLM Wiki 的核心链路 + 你的冲突消解创新层**，而不是把整个项目重写一遍。重点是用 Python 亲手实现 **Agent 执行链路和知识更新闭环**；具体解析库、模型 SDK、前端图渲染这些不用自己造轮子。

## 必须手搓的部分（核心能力）

| 模块 | 你要自己实现什么 | 对应能力 |
|---|---|---|
| 1. 摄入管线 | 上传文档 → 解析为统一 Markdown/表格 → 入库 `sources` → 建 run 入队 → 单 worker 顺序处理 | 文档处理与任务调度 |
| 2. Agent harness | 自己写 tool-calling 循环：维护 messages、调用 LLM、解析 `tool_calls`、分发工具、把结构化结果作为 observation 回传、限轮次/超时；**不要用 LangChain AgentExecutor 帮你包办** | 面试最核心的 Agent 工程能力 |
| 3. 工具集 | `searchWiki` / `readWikiPage` / `readSource` / `checkConflicts` / `getStrategy` / `applyConflictResolution` / `writeWikiPage`；工具失败返回 `{ok:false,...}` 让模型修复 | Function Calling、工具编排、错误处理 |
| 4. 规则与守卫 | `PolicyGate`、`WriteGuard`、`ConflictApplyService`：策略白名单、人工升级拦截、未消解冲突阻止写页、托管区块防篡改，全部确定性代码 | 这是论文亮点，也是区分“只会调 API”和“会做 Agent 系统”的关键 |
| 5. 知识页生成与合并 | 页面 frontmatter、wikilink/related 更新、争议与冲突/变更历史托管小节、页面合并（参考原项目 `mergePageContent` 思路但按你的冲突规则实现）、导出 `data/wiki/<slug>.md` | 增量更新与知识库维护 |
| 6. 图谱与 RAG | 自己实现 `score.py` / `strategy.py` / `graph.py` / `retrieval.py` 纯函数：冲突识别、策略决策、双层图 + 红边端点规则、BM25 检索；RAG 自己组装上下文并强制冲突提示 | 检索、图建模、可评测 |
| 7. 执行迹与评测 | `agent_steps` 落库、SSE 推送、run 恢复；`cases.json` 和评测指标脚本 | 可观测性、实验能力 |

其中 **2、3、4 是你最应该亲手写、不依赖框架的部分**。哪怕后面引入 LangGraph，面试时能讲清楚“function calling 的一轮循环长什么样、工具异常怎么回灌给模型、守卫如何在工具执行前后强制生效”，才是真正证明 Agent 能力。

## 可以用现成库的部分（不要手搓）

- LLM 协议调用：`openai` SDK（OpenAI 兼容接口，DeepSeek/Qwen/Ollama 都可）
- 文档解析：`pymupdf`/`pdfplumber` 解析 PDF，`pandas`/`openpyxl` 解析表格，不要自己写 PDF 解析器
- Web 框架：FastAPI + Pydantic，SSE 用 `StreamingResponse`
- 数据库：SQLite 标准库 `sqlite3`，写简单 Repository 即可
- 图渲染：前端 Cytoscape.js；图布局不用自己写
- 测试：pytest + `TestClient`
- 可选后续扩展：`LangGraph`（多 Agent/状态图/人工中断）、向量库/embedding（首版不需要）

## 明确不做的 LLM Wiki 功能

为了毕设聚焦，以下都不做：

- Tauri 桌面端、Rust 后端、Chrome 扩展、MCP Server
- 图片 caption、PDFium、复杂 PDF 版面/OCR
- LanceDB 向量检索、embedding 全链路（首版用 BM25 + 声明加权就够）
- Obsidian 兼容、多语言界面、剪藏监听、复杂文件树/编辑器
- 完整 `mergePageContent` 的所有极端情况；保留“已有页面不被简单覆盖、来源与数组字段合并、失败回退”的思想即可

## 建议实现顺序（确保能力练到）

1. 先写 `core/` 纯函数 + pytest：`score/strategy/graph/retrieval`，不接 LLM
2. 再写 FastAPI + SQLite + 队列 + 文档解析：让文档能进库、能上传 PDF/表格/MD
3. 再写 `llm/client.py` + `ClaimExtraction` + `ConflictJudge`：练习结构化输出、校验、重试
4. **重点写 harness + tools + PolicyGate/WriteGuard**：先用 `StubLlmClient` 脚本模拟 tool_calls 跑通“识别冲突→策略→应用→写页”全链路，再接真实模型
5. 最后补图谱、RAG、SSE、前端和评测

这样你的毕设既能讲清楚“我复现并改造了 LLM Wiki 的摄入/知识库/RAG 核心”，又能突出“在 Python Agent harness 中手写工具循环与规则守卫，实现冲突感知增量更新”，不会变成“调了某个框架的 API”。两份计划文档已经是按这个边界设计的。

# 成果

当前设计的最终成果是一个**在本地浏览器打开的 Web 应用**，并非 exe，也并非“把文档拖进文件夹后自动监听”的工具。

## 1. 你需要怎样启动它

答辩或自己使用的时候，在本地打开两个终端：

```text
终端 1：启动后端 FastAPI       http://localhost:8000
终端 2：启动前端 Vite          http://localhost:5173
浏览器打开：                   http://localhost:5173
```

后端和前端都在本机运行，不需要登录，也不需要部署到服务器，单用户即可。为了减少答辩时反复复制命令，后续可以额外加一个 `start.bat` 一键启动两个服务；这只是在启动脚本层做优化，不改变整体形态。

## 2. 浏览器里能看到什么

打开后是一个带顶部导航的页面，包含五个核心视图：

1. **Sources 文档页**
   - 可以上传 `md / txt / pdf / xlsx / csv` 文件，也可以粘贴 Markdown；
   - 填写来源权威等级和生效日期；
   - 上传后自动进入处理队列，右侧或下方显示 `TracePanel`，实时展示 Agent 这次做了哪些步骤：提取声明 → 检索已有页面 → 检测冲突 → 策略命中 → 写页或转人工。

2. **Graph 图谱页**
   - Cytoscape.js 绘制的双层图：`source` 文档节点和 `page` 知识页节点；
   - 灰色虚线表示文档与页面的派生关系，浅灰线表示页面之间的关联；
   - **冲突边标红**：未解决或待复核的冲突边是红色实线加粗，已消解的冲突边是红色虚线；
   - 点击红色冲突边，会弹出 `ConflictDrawer` 抽屉，显示冲突类型、双方声明、证据引文、来源日期、命中规则 ID、策略理由、处理状态和审计时间线；
   - 支持筛选：只看冲突、隐藏已消解冲突、显示或隐藏节点类型等。

3. **Pages 知识页**
   - 展示 Agent 生成的知识页 Markdown 内容；
   - 能看到 `## 争议与冲突（Contested Claims）` 表格和 `## 变更历史`；
   - 页面中的来源引用、wikilink 可以点击跳转。

4. **Conflicts 冲突页**
   - 冲突列表与状态筛选；
   - 左右对比双方声明和来源证据；
   - 对 `human_pending` 或 `disputed` 的冲突，允许人工选择策略并提交复核结果。

5. **Chat 问答页**
   - 基于知识页的 RAG 问答，回答带 `[page:slug]` 引用；
   - 如果命中页面存在未消解冲突，页面会出现红色警告条，回答必须并列呈现双方观点与来源；
   - 提供“仅原始文档 vs 知识页”的对比开关，用于论文实验。

## 3. 同时也会有文件产出

除了浏览器界面，磁盘上会保留：

```text
prototype/data/
  uploads/              # 原始上传文件
  wiki/<slug>.md        # 每个知识页导出的 Markdown 文件
  llm-wiki.db           # SQLite 数据库
  demo/                 # 演示用文档
```

因此，它同时是一个 Web 系统和一个 Markdown 知识库导出器；导出的 Markdown 可以用 Obsidian 或其他 Markdown 工具打开查看。

## 4. 为什么不采用 exe，也不做“拖进文件夹自动处理”

- **exe**：打包 FastAPI + Python 依赖 + 前端 + SQLite 可以做到，但 PyInstaller 打包、杀毒软件误报、路径依赖问题会耗费大量时间，而且对毕设核心亮点没有帮助。答辩时浏览器演示完全可以。
- **文件夹监听**：可以通过 watchdog 这类库实现，但会多出文件去重、乱序处理、失败重试、文件锁、重复导入等问题，还会弱化“Web 上传 + 人工填权威等级/日期 + 实时 Trace + 人工复核”的交互流程。后续有需要可以加一个“从文件夹导入”按钮，首版不做后台监听。

## 5. 答辩演示时的完整流程

1. 启动后端和前端，打开浏览器；
2. 在 Sources 页上传 `01-product-spec-v1.md`，看 Trace 执行完、图谱出现 `source -> page` 边；
3. 再上传 `02-product-spec-v2-conflicts.md`，看 Trace 出现冲突检测、策略决策；
4. 切到 Graph，看到红色冲突边，点击查看详情；
5. 如果是人工复核冲突，去 Conflicts 页处理；
6. 到 Pages 查看知识页里的争议表格和变更历史；
7. 到 Chat 问一个有争议的问题，看到红色冲突提示和并列两方来源的回答。

一句话：**最终成果是“浏览器里的本地 Web 应用（:5173 + :8000），带 Markdown 文件导出”，不是 exe，也不是文件夹监听程序。**


# 接口文档
```
工具类 /utils
   POST /upload 文件上传
   上传 pdf/md。。。



```