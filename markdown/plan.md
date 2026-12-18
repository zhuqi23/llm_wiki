# 冲突感知的增量知识库原型（毕设）

## 1. 目标与总体架构

实现完整故事线：**原始文档 -> Agent 自动查看并增量更新生成知识页 -> 后续 RAG/Agent 基于知识页回答**。在增量摄入时自动识别冲突类型、按规则消解；双层知识图谱将冲突边标红；高风险/不确定冲突进入人工复核；RAG 问答对未消解冲突给出提示。

调用拓扑（Python 全后端）：
```
frontend (Vue 3 + Vite + TS + Cytoscape.js, :5173)
   │ HTTP / SSE (/api/**，Vite 代理到 :8000)
   ▼
backend-python (FastAPI + Pydantic + SQLite, :8000)
   - 统一 API 网关、业务数据(SQLite)、任务队列、文档解析、Agent harness、所有 LLM 调用、RAG
   - core/score.py / strategy.py / graph.py / retrieval.py 同进程直接 import（纯函数，无内部 HTTP）
```
- 后端只有一个 Python 进程：FastAPI 提供对外 REST/SSE；`core/` 纯函数模块直接 import，便于单测和论文离线评测；不再有 Java 服务与内部 FastAPI 工具服务。
- 所有 LLM 调用集中在 Python 的 `llm/client.py`（`openai` SDK 调 OpenAI 兼容端点，可接 DeepSeek/Qwen/Ollama）；`core/` 算法模块不调 LLM。
- 存储：SQLite 存结构化状态（sources/pages/claims/conflicts/events/runs/steps 等）；知识页同时导出为 Markdown 文件（`data/wiki/<slug>.md`），原始上传文件保存在 `data/uploads/`。
- Agent 主线采用自写轻量 harness（显式掌控工具循环与守卫接入点）；后续可选引入 LangGraph 做多 Agent/状态图扩展，`core/` 模块与规则无需重写。
- 原型放在当前工作区 `prototype/` 子目录，自包含、可用 `prototype/README.md` 启动；不需要 Java/Maven/Spring AI。

## 2. 目录结构

```
prototype/
  README.md
  backend/
    requirements.txt
    app/
      __init__.py
      main.py                 # FastAPI 入口 + lifespan（建表、队列恢复）
      config.py               # 环境变量与路径配置
      models.py               # Pydantic 请求/响应/内部模型
      db.py                   # SQLite 连接、事务、schema 初始化
      schema.sql
      api/                    # sources.py, pages.py, conflicts.py, graph.py, runs.py, chat.py, health.py
      repo/                   # Source/Page/Claim/Conflict/Run/PageLink/Meta Repository（sqlite3）
      core/
        __init__.py
        textutil.py           # 分词、数值/日期/单位归一化、相似度
        score.py              # 候选冲突检测与类型预判
        strategy.py           # 规则引擎（读 policy/rules.yaml）
        graph.py              # 双层图装配与红边端点规则
        retrieval.py          # BM25 + 声明加权检索
        policy/rules.yaml     # 规则与阈值配置
      ingest/
        parsers.py            # md/txt/pdf/xlsx/csv -> 统一 ParsedDocument
        claims.py             # ClaimExtractionService（LLM 提取 + 校验）
        judge.py              # ConflictJudge（模糊候选 LLM 裁决）
        queue.py              # IngestQueueService（单 worker 持久化队列、启动恢复）
        harness.py            # AgentHarnessService（工具调用循环）
        tools.py              # KnowledgeAgentTools（工具集）
        policy_gate.py        # PolicyGate
        write_guard.py        # WriteGuard
      services/               # SourceService, PageService, ConflictService, ConflictApplyService,
                              # GraphService, RagService, RunEventService
      llm/
        client.py             # LlmClient 抽象 + OpenAiCompatLlmClient + StubLlmClient
        structured.py         # JSON 提取/重试/校验 helper
      prompts/
        schema.md             # 注入 Agent 的页面规范与冲突处理协议
        claim_extraction.md
        conflict_judge.md
        rag_answer.md
    tests/                    # pytest
      test_textutil.py test_score.py test_strategy.py test_graph.py test_retrieval.py
      test_parsers.py test_policy_gate.py test_write_guard.py test_conflict_apply.py
      test_queue.py test_api.py test_harness.py
    eval/
      cases.json              # 评测场景数据集
      run_eval.py             # 评测脚本（--core-only / --api）
      reports/
  frontend/
    package.json vite.config.ts tsconfig.json index.html
    src/{main.ts,App.vue,api.ts,types.ts,styles.css}
    src/views/{SourcesView,GraphView,PagesView,ConflictsView,ChatView}.vue
    src/components/{ConflictDrawer,TracePanel,Legend}.vue
  data/                       # 运行时 SQLite、uploads/、wiki/ 导出、demo/
    demo/01-product-spec-v1.md
    demo/02-product-spec-v2-conflicts.md
    demo/03-release-notes-complementary.md
```

## 3. 数据模型（SQLite，`schema.sql`）

- `sources(id, title, filename, file_path NULL, content, authority INTEGER DEFAULT 2, effective_date, content_hash, created_at)` — 原始文档（不可变）；`content` 为解析归一化后的 Markdown（含表格）；原文件保存在 `data/uploads/`；`authority`：1 权威/官方、2 一般、3 非正式。
- `pages(id, slug UNIQUE, title, page_type, content_md, created_at, updated_at, version)` — Agent 生成的知识页（entity/concept/topic/source_summary/index 等）；每次写入同步导出 `data/wiki/<slug>.md`。
- `page_sources(page_id, source_id)` — 页面来源映射，驱动 derived 边和 frontmatter `sources`。
- `page_links(page_id, target_slug)` — 从页面 wikilink/related 解析。
- `claims(id, page_id NULL, source_id, subject, predicate, value, qualifier_json, quote, confidence REAL, status, superseded_by NULL, created_at, updated_at)` — 原子声明；`status`：`pending|active|superseded|disputed|rejected`。声明是冲突检测与策略决策的最小单元。
- `conflicts(id, type, severity REAL, status, strategy, existing_claim_id, incoming_claim_id, score_json, decision_json, rationale, created_at, resolved_at)` — `status`：`open|auto_resolved|merged|disputed|human_pending|human_resolved|dismissed`。
- `conflict_events(id INTEGER PK AUTOINCREMENT, conflict_id, actor[rule|agent|human], action, detail_json, created_at)` — 审计链。
- `agent_runs(id, source_id, status, error, created_at, finished_at)` 与 `agent_steps(id INTEGER PK AUTOINCREMENT, run_id, seq, kind, name, payload_json, summary, created_at)` — 队列任务与执行迹；`agent_runs.status`：`queued|running|completed|failed|needs_review`。
- `meta(key PK, value)` — 存 `graph_version`，每次写入递增，用于图谱缓存失效。

## 4. 冲突类型体系与消解策略规则（论文核心）

### 4.1 冲突类型（`type`）
冲突类（产生红色冲突边）：
1. `factual_contradiction` 直接事实矛盾：同主体同谓词、条件重叠、取值互斥。
2. `quantitative_conflict` 数值/度量冲突：同一量数值不同（单位/口径归一化后仍不同）。
3. `temporal_supersession` 时效过期：新文档给出新状态/新版本，旧陈述曾为真但已过时。
4. `definitional_conflict` 定义/分类冲突：概念定义或归类不一致。
5. `scope_qualified_conflict` 条件限定差异：限定条件不同导致表面矛盾。

非冲突结果（不产生红边）：`duplicate`（重复/别名，去重）、`complementary`（互补信息，合并）。
不确定：`uncertain` -> 转人工复核。

### 4.2 核心模块职责（`backend/app/core/`，纯函数、同进程直接调用）
- `score.py`（`detect_conflicts(req) -> ScoreResponse`）：输入 incoming claims + existing active/disputed claims + source 元数据；输出候选列表：`{existingClaimId, incomingClaimId, suggestedType, severity, features, score, preclassified: bool}`。特征：`valueDisagreement`（数值相对差/类别不等/否定）、`conditionOverlap`（qualifier 条件是否重叠）、`temporalOrder`、`authorityGap`、`corroboration`（独立来源印证数）、`lexicalSimilarity`（多语言分词：拉丁词 + CJK bigram，无需重型依赖）。规则可明确判定时 `preclassified=true`，模糊候选交给 Python `ingest/judge.py` 的 `ConflictJudge`（LLM 结构化输出，仅从上述类型集中选择，附证据引文）。
- `strategy.py`（`decide_strategy(req) -> StrategyDecision`）：输入冲突（类型、severity、features）+ context（双方来源 authority/effective_date、印证计数）；按 `rules.yaml` 中带 id/优先级的规则表输出 `{strategy, autoApply, requiresHuman, actions[], matchedRuleIds[], rationale}`。
- `graph.py`（`build_graph(snapshot) -> GraphResponse`）：把 sources/pages/claims/conflicts/page_links 装配为双层图 `{nodes, edges, stats}`。
- `retrieval.py`（`rank(query, pages, top_k) -> RankResponse`）：BM25（同分词器）+ 声明匹配加权，返回排序页面与命中声明，供 RAG 使用。

### 4.3 策略规则表（`rules.yaml` 可配置，默认值写死为文档）

| 规则 ID | 适用冲突 | 触发条件 | 策略/动作 | 自动? |
|---|---|---|---|---|
| R-TEMP-01 | temporal_supersession | 新来源日期 > 旧来源日期 | `prefer_newer`：新声明 active 覆盖页面，旧声明 `superseded` 并保留变更历史 | 是 |
| R-AUTH-01 | 任意冲突类 | authority 差 >=1 且双方取值互斥 | `prefer_authoritative`：高权威生效，低权威声明 `superseded/rejected` | 是 |
| R-CORR-01 | factual / quantitative | 一方有 >=2 独立来源印证且另一方仅 1 源 | `corroboration_majority`：多数值生效，少数保留为 `disputed` 并在页面标注异议 | 是 |
| R-QUAL-01 | scope_qualified_conflict / complementary | qualifier 条件不重叠 | `qualified_merge`：带限定条件合并两条声明，均保持 active | 是 |
| R-DUP-01 | duplicate | 取值等价/别名 | `dedupe`：合并证据与 sources，不留冲突记录 | 是 |
| R-DISP-01 | 任意冲突类 | 双方同权威、无法定先后、印证数持平或低置信 | `keep_both_disputed`：页面写入「争议与冲突」小节并列双方与来源，冲突 status=`disputed`，红边保留 | 是（不判定对错） |
| R-HUMAN-01 | 任意冲突类 | `uncertain`；或 severity >= 0.8 且双方 authority=1；或声明属于 locked/关键字段冲突 | `escalate_human`：阻止写入争议结论，冲突 status=`human_pending`，进入复核队列 | 否 |

规则按优先级评估（HUMAN 保底优先判定高危；再 TEMP/AUTH/CORR/QUAL/DUP/DISP）。每次决策记录 `matchedRuleIds` 与完整 `decision_json`，供执行迹与论文审计展示。

### 4.4 知识页写法（确定性托管）
- 被覆盖/取代：正文由 Agent 更新为新陈述+新来源引用，页面末尾由 Python `PageService` 追加/更新「变更历史」小节（旧值、旧来源、日期、规则 ID）。
- 争议共存：页面由 Python `PageService` 确定性维护 `## 争议与冲突（Contested Claims）` 表格：议题 | 观点 A（来源/日期） | 观点 B（来源/日期） | 冲突类型 | 状态 | 规则 ID。Agent 不能通过重写正文删除该托管小节（WriteGuard 强制保留）。

## 5. Agent Harness 执行链路（Python）

`AgentHarnessService` 按阶段编排一次增量摄入 run（队列串行提交，仿参考项目的 commit coordinator）：

1. **解析与队列调度**：`POST /api/sources`（JSON 或 multipart 上传）保存源 → `ingest/parsers.py` 解析为统一 Markdown（md/txt 直接读；PDF 用 PyMuPDF/pdfplumber；xlsx/csv 用 pandas/openpyxl 转 Markdown 表格）→ 入队；`IngestQueueService` 单 worker 顺序处理，持久化任务状态，支持启动恢复与失败查看。
2. **Claim 提取**：`ClaimExtractionService` 用 `LlmClient` 做结构化输出，把新文档拆为声明列表（subject/predicate/value/qualifier/quote/confidence），校验 quote 必须能在原文找到，存为 `pending`。
3. **Agent 工具循环**（自写轻量 harness：OpenAI 兼容 function calling，系统提示注入 `prompts/schema.md` 与规则摘要，最多 12 轮；工具报错作为 observation 回给模型修复）：
   - 只读工具：`searchWiki(query)`、`readWikiPage(slug)`、`readSource(sourceId)`（满足「新增文档时 agent 自动查看文档并更新」）。
   - `checkConflicts(claimIds)`：调用 `core.score.detect_conflicts` 与模糊候选的 `ConflictJudge`，持久化 conflicts（status=`open`），返回冲突摘要。
   - `getStrategy(conflictId)`：调用 `core.strategy.decide_strategy` 返回决策并记审计事件。
   - `applyConflictResolution(conflictId, strategy, rationale)`：经 **PolicyGate** 校验 strategy 必须在规则允许集合内；`autoApply=false` 时拒绝并转 `human_pending` 返回 observation；成功则由 `ConflictApplyService` 更新声明状态、冲突状态、写冲突事件。
   - `writeWikiPage(slug, content, claimIds, resolvedConflictIds)`：经 **WriteGuard** 校验：合法 frontmatter/path；引用的声明已属 active 或已消解；若页面存在未消解冲突而 `resolvedConflictIds` 未覆盖则拒绝并返回待处理冲突列表；通过后保存页面版本、由 `PageService` 确定性附加托管小节并导出 md、更新 `page_links`。
   - 结束：模型输出最终总结；harness 兜底生成 source summary 页、更新 `index` 页、置 run 完成。
4. **写入守卫/策略门控即 harness 中间件**：`PolicyGate`、`WriteGuard` 不依赖模型自觉，在工具执行前后强制生效；每次事件写入 `agent_steps`，通过 SSE `GET /api/runs/{id}/events`（FastAPI `StreamingResponse`）推给前端（`run_started/step_started/claims_extracted/conflict_detected/strategy_selected/conflict_applied/human_review_required/page_written/graph_updated/run_completed/run_failed`）。
5. **人工复核**：`POST /api/conflicts/{id}/resolve {strategy,note}` 走同一 PolicyGate/应用管线，actor=human 记审计，随后触发图谱刷新；不允许非法策略。
6. **可选扩展**：后续需要多 Agent/状态图/人工中断编排时，可将 harness 各阶段封装为 LangGraph 节点（`interrupt` 对接 `human_pending`），核心模块与规则不变；首版不依赖 LangGraph。

## 6. 双层知识图谱与红边可视化

### 6.1 图模型（`core/graph.py` 生成，`GraphService` 缓存并随写入失效）
- 节点：`{id:"source:<id>", kind:"source", label}` 与 `{id:"page:<slug>", kind:"page", pageType, label}`。
- 边：
  - `derived`：`source -> page`（页面由哪些来源文档派生，来自 `page_sources`），灰色细虚线带箭头。
  - `related`：`page <-> page`（wikilink/related），浅灰细线。
  - `conflict`：红色冲突边，携带 `conflictId, conflictType, status, strategy`。端点规则：若新旧声明已分别落在不同知识页 -> `page <-> page`；否则（同一目标页更新或仅有 pending 新声明）-> `source(新文档) <-> page(旧声明所在页)`。此规则集中在 `core/graph.py`，并作为论文图模型定义。
- 样式元数据由 `core/graph.py` 输出：`conflict` 边一律红色（`#dc2626`）；未决/人工待审 `open|human_pending|disputed` 用实线加粗，已自动消解 `auto_resolved|merged|human_resolved|dismissed` 用红色虚线并可筛选隐藏，确保「冲突边标红」且能区分状态。

### 6.2 前端 `GraphView`（Cytoscape.js）
- 布局 `cose`；节点按 kind/pageType 着色与形状区分；图例 + 筛选（只看冲突、隐藏已消解、节点类型开关）。
- 点击冲突边弹出 `ConflictDrawer`：冲突类型、严重度、双方声明值与证据引文、双方来源与日期、命中规则 ID/策略/理由、处理状态、事件时间线；`human_pending/disputed` 可在此或 Conflicts 页人工裁决。
- 监听 SSE `graph_updated` 或轮询版本自动刷新 `/api/graph`；节点点击跳转 PagesView。

## 7. RAG 问答（冲突感知）
- `POST /api/chat {question, mode?}`：`RagService` 直接调 `core.retrieval.rank` 选 Top-5 页面与命中声明 -> 组装上下文（含页面正文、来源引用、活跃冲突提示）-> `LlmClient` 生成回答并附带 `[page:slug]` 引用。
- 若检索命中页面存在 `disputed/human_pending` 冲突，响应带 `conflicts[]` 警告并在提示词要求「必须并列呈现冲突双方与来源，不得单方断言」；前端 ChatView 显示红色冲突提示条与可点击引用。
- 同时提供对比开关「仅原始文档片段 vs 知识页」用于论文实验（原始文档模式直接把 `sources` 命中片段给模型）。

## 8. 前端其余页面
- **Sources**：新增/上传文档（首版支持 md/txt/pdf/xlsx/csv）、填写 authority 与日期、文档列表；上传后自动入队并嵌入 `TracePanel` 实时显示 Agent 步骤/工具调用/策略命中。
- **Pages**：知识页列表与 Markdown 预览（含托管争议小节、来源标注）。
- **Conflicts**：冲突列表（状态筛选）、证据对比、人工复核操作。
- **Chat**：RAG 问答与冲突提示。

## 9. 评测与演示数据
- `prototype/backend/tests/`：pytest 覆盖 score 候选/各类型判定、strategy 每条规则与优先级、graph 红边端点规则、retrieval 排序与 CJK 分词、parsers（md/txt/pdf 表格/xlsx），以及 PolicyGate、WriteGuard、ConflictApply、队列、REST/SSE（TestClient + StubLlmClient，不依赖外网）。
- `prototype/backend/eval/cases.json` + `run_eval.py`：20+ 增量场景（每类冲突/无冲突/边界，含 ground truth 类型与期望策略）；`--core-only` 直接跑核心函数，`--api http://localhost:8000` 走完整 FastAPI 流水线；输出冲突识别 P/R/F1、类型准确率、策略命中率、自动消解率、人工升级精确率；报告写入 `eval/reports/`。
- `prototype/data/demo/`：一组演示文档（产品技术规范 v1 + 含数值/时效/定义/条件/矛盾的新增文档 + 补充互补文档；可加一个 PDF/xlsx 样例验证解析），供答辩演示：导入首版 -> 导入冲突版 -> 看红边与消解 -> 提问看冲突感知回答。

## 10. 实施顺序
1. 脚手架与 `README`（Python 3.11/3.12 虚拟环境、依赖安装、两服务启动命令、环境变量 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL/DB_PATH`、Ollama 兼容说明）。
2. Python 核心纯函数（textutil/models/score/strategy/graph/retrieval + rules.yaml）与 pytest。
3. FastAPI + SQLite（schema.sql、db、repo、基础 CRUD/health）与测试。
4. 文档解析器（md/txt/pdf/xlsx/csv）+ Sources 上传 API 与测试。
5. LLM 客户端抽象（Stub/OpenAI 兼容）+ Claim 提取 + ConflictJudge。
6. AgentHarness + 工具 + PolicyGate/WriteGuard + ConflictApply + 队列 + SSE。
7. 人工复核 + GraphService + 图谱缓存失效。
8. RAG（wiki/raw 模式、冲突警告、引用）。
9. 前端（Vite + Vue 3 + TS + Cytoscape + 五个视图）。
10. 评测数据/脚本、演示文档、端到端验证与文档收尾。

## 11. 验证方式
- 后端：`cd prototype/backend && python -m pytest`；`uvicorn app.main:app --port 8000`（未配置 LLM 时可启动与查看数据，真实 ingest 需配置 OpenAI 兼容端点）。
- 前端：`cd prototype/frontend && npm install && npm run build && npm run dev`（Vite 代理 `/api` 到 `http://localhost:8000`）。
- 端到端手工验收：导入不冲突文档 -> 图谱出现 source->page 边；导入冲突文档 -> Trace 出现 conflict_detected/strategy_selected/human_pending 等步骤 -> 图谱出现对应类型红边 -> Conflicts 页可复核 -> Chat 命中争议页时出现冲突警告；上传 PDF/xlsx 样例能解析出文本/表格并进入同一流程。
- 两服务即可运行（FastAPI :8000 + Vite :5173），无 Java 进程。

## 12. 假设与边界
- 首版源文档支持 Markdown/纯文本/PDF（文本与表格抽取）/xlsx/csv；扫描版 PDF 的 OCR、docx 作为可选后续扩展，不在首版强制范围。
- 单项目单用户本地运行，无登录鉴权；SQLite 单文件 + 页面 Markdown 导出，便于答辩展示与离线评测。
- 未配置真实 LLM 时，单元测试全部用 StubLlmClient；端到端演示需配置任一 OpenAI 兼容端点。
- 原型自包含在 `prototype/`，不修改现有 LLM Wiki 代码。
