
我没有写任何代码或创建文件，只整理详细实现计划如下。你后续按阶段逐步实现即可。

# 冲突感知增量知识库原型 — 详细实现计划（Python 全后端）

## 0. 已确认的技术决策与本地环境

### 0.1 架构拓扑（Python 全后端）
```
frontend (Vue 3 + Vite + TS + Cytoscape.js, :5173)
   │  HTTP / SSE，/api/** 由 Vite 代理到 :8000
   ▼
backend-python (FastAPI + Pydantic + SQLite, :8000)
   - 统一 API 网关、业务数据、任务队列、文档解析、Agent harness、所有 LLM 调用、RAG
   - core/score.py / strategy.py / graph.py / retrieval.py 同进程直接 import（纯函数，无内部 HTTP）
```
- 后端只有一个 Python 服务进程；FastAPI 直接托管 REST/SSE，Agent 工具直接调用 `core/` 函数。

### 0.2 本机环境实测（影响选型）
- Node 24.21.0 / npm 可用（前端）。
- Python：本机 `D:\Software\Anaconda\conda\python.exe` 为 3.14.7 且已有 pydantic、httpx；建议在 `prototype/backend/.venv` 用 **Python 3.11/3.12** 创建虚拟环境（LangChain/LangGraph 及部分解析库对 3.14 的支持可能滞后，生态兼容更稳）。
  ```
  D:\Software\Anaconda\conda\python.exe -m venv prototype\backend\.venv
  prototype\backend\.venv\Scripts\python -m pip install -r prototype\backend\requirements.txt
  ```
- 依赖清单（写入 `requirements.txt` 并固定版本）：
  - 必需：`fastapi`、`uvicorn[standard]`、`pydantic>=2`、`pyyaml`、`openai`、`python-multipart`、`httpx`、`pytest`、`pytest-asyncio`。
  - 解析增强：`pymupdf`、`pdfplumber`（PDF 文本/表格）、`pandas`、`openpyxl`（xlsx/csv）；可按阶段安装。
  - `core/` 算法模块只用标准库（`re`/`math`/`collections`/`json`），不依赖 LLM 或第三方 NLP 库。
- 原型全部放在 `prototype/` 子目录，**不修改现有 LLM Wiki 代码**。

### 0.3 环境变量
- Python 后端：`LLM_BASE_URL`（OpenAI 兼容，如 DeepSeek/Qwen/Ollama 的 `/v1`）、`LLM_API_KEY`、`LLM_MODEL`、`DB_PATH`（默认 `../data/llm-wiki.db`）、`UPLOAD_DIR`（默认 `../data/uploads`）、`WIKI_EXPORT_DIR`（默认 `../data/wiki`）、`API_PORT`（默认 8000）。
- 未配置 LLM 时服务仍可启动（只读接口、图谱可看），但 ingest 会以明确错误失败；单元测试全部用 `StubLlmClient`。

---

## 1. 目录结构

```
prototype/
  README.md
  backend/
    requirements.txt
    .venv/                    # 本地虚拟环境（gitignore）
    app/
      __init__.py
      main.py                 # FastAPI 入口 + lifespan（建表、启动恢复队列）
      config.py               # 环境变量/路径（pydantic-settings 或 dataclass）
      models.py               # Pydantic 请求/响应/内部模型
      db.py                   # sqlite3 连接、事务上下文、schema 初始化
      schema.sql              # 建表脚本
      api/
        __init__.py
        sources.py pages.py conflicts.py graph.py runs.py chat.py health.py
      repo/
        __init__.py
        source_repo.py page_repo.py claim_repo.py conflict_repo.py
        run_repo.py page_link_repo.py meta_repo.py
      core/
        __init__.py
        textutil.py           # 分词、数值/日期/单位归一化、相似度
        score.py              # 候选冲突检测与类型预判
        strategy.py           # 规则引擎（读 policy/rules.yaml）
        graph.py              # 双层图装配与红边端点规则
        retrieval.py          # BM25 + 声明加权检索
        policy/rules.yaml     # 规则与阈值配置
      ingest/
        __init__.py
        parsers.py            # md/txt/pdf/xlsx/csv -> ParsedDocument（统一 Markdown）
        claims.py             # ClaimExtractionService（LLM 提取 + 校验）
        judge.py              # ConflictJudge（模糊候选 LLM 裁决）
        queue.py              # IngestQueueService（单 worker 持久化队列、启动恢复）
        harness.py            # AgentHarnessService（工具调用循环）
        tools.py              # KnowledgeAgentTools（工具集）
        policy_gate.py        # PolicyGate（策略门控）
        write_guard.py        # WriteGuard（写页守卫）
      services/
        __init__.py
        source_service.py page_service.py conflict_service.py conflict_apply_service.py
        graph_service.py rag_service.py run_event_service.py
      llm/
        __init__.py
        client.py             # LlmClient 协议 + OpenAiCompatLlmClient + StubLlmClient
        structured.py         # JSON 解析/围栏剥离/重试/校验 helper
      prompts/
        schema.md             # 注入 Agent 的页面规范与冲突处理协议
        claim_extraction.md
        conflict_judge.md
        rag_answer.md
    tests/
      conftest.py             # tmp DB、StubLlmClient、TestClient fixtures
      test_textutil.py test_score.py test_strategy.py test_graph.py test_retrieval.py
      test_parsers.py test_policy_gate.py test_write_guard.py test_conflict_apply.py
      test_queue.py test_api.py test_harness.py
    eval/
      cases.json              # 评测场景数据集
      run_eval.py             # 评测脚本（--core-only / --api）
      reports/                # 输出报告
  frontend/
    package.json vite.config.ts tsconfig.json index.html
    src/main.ts App.vue api.ts types.ts styles.css
        views/SourcesView.vue GraphView.vue PagesView.vue ConflictsView.vue ChatView.vue
        components/ConflictDrawer.vue TracePanel.vue Legend.vue
  data/                       # 运行时目录（gitignore 数据库/上传/导出）
    uploads/                  # 上传的原始文件
    wiki/                     # 知识页 Markdown 导出（<slug>.md）
    llm-wiki.db               # SQLite
    demo/01-product-spec-v1.md
    demo/02-product-spec-v2-conflicts.md
    demo/03-release-notes-complementary.md
    demo/04-spec-update.pdf   # 可选：解析演示
    demo/05-metrics.xlsx      # 可选：表格解析演示
```

---

## 2. 数据模型（`schema.sql`，SQLite）

ID 统一用带前缀的 UUID 字符串（`src_`、`pg_`、`clm_`、`cnf_`、`run_`），时间统一 ISO-8601 UTC 字符串。

| 表 | 字段 |
|---|---|
| `meta` | `key PK, value`（存 `graph_version`，每次写入递增，用于图谱缓存失效） |
| `sources` | `id PK, title, filename, file_path TEXT NULL, content, authority INTEGER DEFAULT 2, effective_date TEXT NULL, content_hash, created_at` |
| `pages` | `id PK, slug UNIQUE, title, page_type, content_md, created_at, updated_at, version INTEGER` |
| `page_sources` | `page_id, source_id, PRIMARY KEY(page_id, source_id)`（派生素材来源，驱动 derived 边和 frontmatter `sources`） |
| `page_links` | `page_id, target_slug, PRIMARY KEY(page_id, target_slug)`（解析自正文 `[[slug]]` 与 frontmatter `related`） |
| `claims` | `id PK, page_id NULL, source_id, subject, predicate, value, qualifier_json, quote, confidence REAL, status TEXT, superseded_by NULL, created_at, updated_at` |
| `conflicts` | `id PK, type, severity REAL, status TEXT, strategy TEXT NULL, existing_claim_id, incoming_claim_id, score_json, decision_json NULL, rationale NULL, created_at, resolved_at NULL` |
| `conflict_events` | `id INTEGER PK AUTOINCREMENT, conflict_id, actor TEXT, action TEXT, detail_json, created_at` |
| `agent_runs` | `id PK, source_id, status TEXT, error TEXT NULL, created_at, finished_at NULL` |
| `agent_steps` | `id INTEGER PK AUTOINCREMENT, run_id, seq INTEGER, kind TEXT, name TEXT, payload_json, summary TEXT, created_at` |

状态枚举：
- `claims.status`：`pending | active | superseded | disputed | rejected`
- `conflicts.status`：`open | auto_resolved | merged | disputed | human_pending | human_resolved | dismissed`
- `agent_runs.status`：`queued | running | completed | failed | needs_review`
- `conflicts.type`：`factual_contradiction | quantitative_conflict | temporal_supersession | definitional_conflict | scope_qualified_conflict | duplicate | complementary | uncertain`

索引建议：`claims(source_id)`、`claims(page_id)`、`claims(status)`、`conflicts(status)`、`conflicts(existing_claim_id)`、`conflicts(incoming_claim_id)`、`agent_steps(run_id, seq)`。

存储说明：`sources.content` 存解析归一化后的 Markdown（含表格）；上传的原始文件落盘 `data/uploads/`，路径记入 `sources.file_path`。`pages.content_md` 为知识页事实源，每次写入同步导出 `data/wiki/<slug>.md`（用于浏览、git 备份与答辩展示，导出失败不回滚 DB）。SQLite 开 `PRAGMA journal_mode=WAL` + `busy_timeout`。

---

## 3. 核心 JSON 契约（Python Pydantic 模型）

### 3.1 Claim
```json
{
  "id": "clm_xxx",
  "pageId": "pg_xxx",
  "sourceId": "src_xxx",
  "subject": "attention",
  "predicate": "mechanism",
  "value": "softmax",
  "qualifier": { "conditions": ["standard transformer"], "unit": null, "time": null },
  "quote": "原文中支撑该声明的句子",
  "confidence": 0.9,
  "status": "active",
  "supersededBy": null
}
```
`qualifier.conditions` 为字符串数组；`time` 可为 `YYYY-MM-DD` 或年份；数值类声明把数字放在 `value`，单位放 `qualifier.unit`。

### 3.2 核心函数契约（同进程直接调用，不暴露内部 HTTP；请求/响应用 Pydantic JSON 模型）

**`core.score.detect_conflicts(req: ScoreRequest) -> ScoreResponse`**
请求：
```json
{
  "incoming": [Claim...],
  "existing": [Claim...],
  "sources": { "src_a": {"id":"src_a","authority":2,"effectiveDate":"2026-01-01"}, "src_b": {...} },
  "options": { "minScore": 0.35 }
}
```
响应：
```json
{
  "candidates": [{
    "existingClaimId": "clm_old",
    "incomingClaimId": "clm_new",
    "suggestedType": "quantitative_conflict",
    "severity": 0.72,
    "score": 0.81,
    "preclassified": true,
    "features": {
      "valueDisagreement": 0.5, "conditionOverlap": 1.0,
      "temporalOrder": 1, "authorityGap": 0,
      "corroborationA": 1, "corroborationB": 1,
      "lexicalSimilarity": 0.64, "numericDiffRatio": 0.5,
      "isNumeric": true, "negationConflict": false
    },
    "explanation": "同主体同谓词，数值 128 vs 64"
  }]
}
```

**`core.strategy.decide_strategy(req: StrategyRequest) -> StrategyDecision`**
请求：
```json
{
  "conflict": { "type": "quantitative_conflict", "severity": 0.72, "features": {...},
                "existingValue": "64", "incomingValue": "128", "locked": false },
  "context": {
    "existingSource": { "authority": 2, "effectiveDate": "2026-01-01" },
    "incomingSource": { "authority": 1, "effectiveDate": "2026-03-01" },
    "corroborationA": 1, "corroborationB": 1,
    "existingConfidence": 0.8, "incomingConfidence": 0.9
  }
}
```
响应：
```json
{
  "strategy": "prefer_authoritative",
  "autoApply": true,
  "requiresHuman": false,
  "matchedRuleIds": ["R-AUTH-01"],
  "rationale": "新来源权威级别更高（1 vs 2）且取值互斥，采用高权威来源。",
  "actions": [
    { "op": "activate_incoming_claim" },
    { "op": "supersede_existing_claim" },
    { "op": "append_change_history" }
  ]
}
```

**`core.graph.build_graph(snapshot) -> GraphResponse`**（快照由 Python `GraphService` 从 SQLite 组装后传入，响应见第 5 节）。

**`core.retrieval.rank(query, pages, top_k) -> RankResult`**
入参：`query: str, pages: [{id,slug,title,pageType,content,claims?}], top_k: 5`
返回：`{ "results": [{ "pageId", "slug", "score", "matchedClaimIds": [], "snippet" }] }`

对外 REST/SSE 接口（`/api/sources`、`/api/runs/{id}/events`、`/api/chat` 等）见第 6.4 节；健康检查为 `GET /api/health`。

---

## 4. 冲突识别与策略引擎（Python 核心）

### 4.1 分词与归一化（`textutil.py`）
- 拉丁词：小写 + 正则 `[a-z0-9]+`；CJK：单字 + bigram（无需 jieba）；合并去重。
- 数值：正则提取数字 + 常见单位（`%`、`ms`、`MB`、`GB`、`倍`、`x` 等）；支持万/k 换算；`1.2GB` 与 `1200MB` 归一化后视为等价。
- 布尔与否定：识别 `not/never/no/不是/不支持/禁止` 等否定词；若双方极性相反且其余同构 → 事实矛盾信号。
- 日期：解析 `YYYY-MM-DD`、`YYYY-MM`、`YYYY 年`、`YYYY年MM月`。
- `subject` 归一化：小写、去空白/连字符差异；`predicate` 归一化：小写、下划线统一。

### 4.2 候选配对与类型判定（`score.py`）
1. **候选生成**：`incoming` 与 `existing(status=active|disputed)` 两两配对，条件为：
   - `normalize(subject)` 相同或 lexical 相似度 ≥ 0.8（别名容错），且
   - `normalize(predicate)` 相同或同义（在可配置同义词表 `policy/rules.yaml` 的 `predicateSynonyms`）。
2. **跳过**：同源（`sourceId` 相同）不判冲突。
3. **特征计算**（每个特征 0..1 或布尔）：
   - `valueDisagreement`：数值型用 `|a-b| / max(|a|,|b|)`；非数值用 `1 - lexicalSimilarity(valueA, valueB)`；含否定极性变化直接置 1。
   - `conditionOverlap`：两侧 conditions 集合为空或交集非空 → 1；都有且无交集 → 0。
   - `lexicalSimilarity`：两 value 的 token Jaccard。
   - `numericDiffRatio`、`isNumeric`、`negationConflict`。
   - `temporalOrder`：`incomingDate` 相对 `existingDate`：1 更新、-1 更旧、0 未知/相同。
   - `authorityGap = existingAuthority - incomingAuthority`（正数表示旧来源更权威）。
   - `corroborationA/B`：与各自动作值等价的独立来源数（按 `sourceId` 去重，至少含自身 1）。
4. **分类判定顺序**（先给出 `suggestedType` 与 `preclassified`）：
   - **duplicate**：数值等价或 value 完全相同或 `lexicalSimilarity ≥ 0.92` → `duplicate`，`preclassified=true`。
   - **scope_qualified_conflict**：`valueDisagreement > 0.5` 且 `conditionOverlap == 0` 且两侧都有显式 conditions → `scope_qualified_conflict`，`preclassified=true`。
   - **complementary**：同主体但 predicate 不同，或值差异小且不含互斥（`valueDisagreement < 0.35` 且无否定冲突）→ `complementary`，`preclassified=true`（不生成冲突记录，只返回候选供 Agent 合并信息）。
   - **temporal_supersession**：`temporalOrder == 1` 且满足以下之一：predicate 属状态/版本/价格/负责人等可时效键（规则配置 `temporalPredicates`），或新旧值包含版本号/日期/“已改为/已上线/已废弃/now/renamed”等时效标记 → `temporal_supersession`，`preclassified=true`。
   - **quantitative_conflict**：`isNumeric=true` 且 `numericDiffRatio > 0.05` 且 `conditionOverlap == 1` → `quantitative_conflict`。
   - **factual_contradiction**：`valueDisagreement > 0.6` 且 `conditionOverlap == 1` 且（`negationConflict` 或非数值类别不同）→ `factual_contradiction`。
   - **definitional_conflict**：predicate 属于 `definitionPredicates`（`definition/定义/类别/category/type`）且值不同 → `definitional_conflict`。
   - 其他边界情况（如 0.35 < `valueDisagreement` ≤ 0.6、条件部分重叠、日期未知且值差异中等）→ `suggestedType="uncertain"`, `preclassified=false`，交给 Python `ingest/judge.py` 的 `ConflictJudge`（LLM）在 5 个冲突类型 + duplicate/complementary/uncertain 中裁决。
5. **score 与 severity**：
   - `score = 0.35*valueDisagreement + 0.15*lexicalSimilarity(others)`… 建议明确公式：
     `score = 0.30 + 0.30*valueDisagreement + 0.20*conditionOverlap + 0.10*subjectMatch + 0.10*wordOverlap`
     （无冲突候选 score < 0.35 过滤）。
   - `severity = clamp01(0.45*valueDisagreement + 0.20*sqrt(max(authorityA,authorityB)权重差反向) + 0.20*(1 - confidence?) + 0.15*conditionOverlap)`，具体：
     `severity = 0.5*valueDisagreement + 0.2*conditionOverlap + 0.15*(1 - min(incoming.confidence, existing.confidence)) + 0.15*(isNumeric ? min(1, numericDiffRatio) : negationConflict ? 1 : 0.5)`。
   - 阈值全部写入 `rules.yaml`，便于论文做敏感性分析。

### 4.3 策略规则表（`strategy.py` + `policy/rules.yaml`）

`rules.yaml` 结构：`thresholds`（`highSeverity: 0.8`、`lowConfidence: 0.5`、`corroborationMin: 2`、`authorityGapMin: 1`）、`temporalPredicates`、`definitionPredicates`、`predicateSynonyms`、`lockedPredicates`、`rules`（id、strategy、priority、when 条件描述/结构化）。

评估顺序（从高到低，命中即返回）：

| 顺序 | 规则 ID | 条件 | 策略 | 自动 | 冲突状态 |
|---|---|---|---|---|---|
| 1 | R-HUMAN-01 | type=`uncertain`；或 severity ≥ 0.8 且双方 authority 都是 1；或 predicate 在 locked 字段且互斥 | `escalate_human` | 否 | `human_pending` |
| 2 | R-TEMP-01 | type=`temporal_supersession` 且 incoming 日期 > existing 日期 | `prefer_newer` | 是 | `auto_resolved` |
| 3 | R-AUTH-01 | 任一冲突类且 `|authorityA - authorityB| >= 1` 且取值互斥 | `prefer_authoritative` | 是 | `auto_resolved` |
| 4 | R-CORR-01 | type ∈ {factual, quantitative} 且一方 corroboration ≥ 2 且另一方 = 1 | `corroboration_majority` | 是 | `auto_resolved` |
| 5 | R-QUAL-01 | type ∈ {scope_qualified_conflict, complementary} 且 conditionOverlap == 0 或互补 | `qualified_merge` | 是 | `merged` |
| 6 | R-DUP-01 | type=`duplicate` | `dedupe` | 是 | `merged`（合并后可不建冲突记录） |
| 7 | R-DISP-01 | 以上均不满足（同权威、日期未知/相同、印证持平、非高危） | `keep_both_disputed` | 是 | `disputed` |

补充规则约定：
- R-TEMP-01 要求日期均已知且新 > 旧；若日期相同/未知则落回后续规则。
- R-AUTH-01 优先看低权威方向：若新来源更权威 → 采纳 incoming；若旧来源更权威 → 拒绝 incoming（置 `rejected`）。决策中返回 `actions` 明确 op。
- R-DISP-01 不做对错判断，只并列呈现双方（仍保留红边）。
- `actions` 操作集合（Python `services/conflict_apply_service.py` 按 op 执行）：
  - `activate_incoming_claim` / `reject_incoming_claim` / `supersede_existing_claim` / `supersede_incoming_claim`
  - `mark_existing_disputed` / `mark_incoming_disputed`
  - `merge_claims_qualified`（以 qualifier 合并到页面描述）
  - `dedupe_merge`（合并 sources/证据，去重）
  - `append_change_history`（被取代时写托管小节）
  - `append_contested_section`（争议共存时写托管小节）
- 返回结构固定包含 `strategy, autoApply, requiresHuman, matchedRuleIds, rationale, actions`。
- 人工复核接口 `POST /api/conflicts/{id}/resolve` 允许的 strategy 白名单：`prefer_authoritative`、`prefer_newer`、`keep_both_disputed`、`qualified_merge`；执行后冲突状态 `human_resolved`（或 `disputed`/`merged`），审计 actor=`human`。

---

## 5. 双层图谱模型（`graph.py`）

### 5.1 输入快照（Python `GraphService` 从 SQLite 组装后传入 `core.graph`）
`{ sources, pages, pageSources[{pageId,sourceId}], pageLinks[{pageId,targetSlug}], claims[{id,pageId,sourceId,status}], conflicts[{id,type,status,strategy,severity,existingClaimId,incomingClaimId}] }`

### 5.2 输出
```json
{
  "version": "<GraphService 传入的 graph_version>",
  "nodes": [
    { "id": "source:src_1", "kind": "source", "label": "产品技术规范 v1", "authority": 2, "effectiveDate": "2026-01-01" },
    { "id": "page:attention", "kind": "page", "label": "Attention", "pageType": "concept", "slug": "attention" }
  ],
  "edges": [
    { "id": "derived:src_1->page:attention", "kind": "derived", "source": "source:src_1", "target": "page:attention", "style": { "color": "#94a3b8", "dashed": true, "arrow": true, "width": 1 } },
    { "id": "related:page:a->page:b", "kind": "related", "source": "page:a", "target": "page:b", "style": { "color": "#cbd5e1", "width": 1, "arrow": false } },
    { "id": "conflict:cnf_1", "kind": "conflict", "source": "source:src_2", "target": "page:attention",
      "conflictId": "cnf_1", "conflictType": "quantitative_conflict", "status": "disputed",
      "style": { "color": "#dc2626", "width": 3, "dashed": false, "arrow": false } }
  ],
  "stats": { "sourceCount": 1, "pageCount": 2, "conflictCount": 1, "openConflictCount": 1 }
}
```

### 5.3 冲突边端点规则（集中实现 + 单测）
- 取 `existingClaim` 的 `pageId`（必在页上，否则用 `existingSource->page` 兜底）和 `incomingClaim` 的 `pageId`：
  - 若 incoming claim 已落页且 `incoming.pageId != existing.pageId` → 边为 `page:<existingPageSlug> ↔ page:<incomingPageSlug>`；
  - 否则 → 边为 `source:<incoming.sourceId> ↔ page:<existingPageSlug>`（典型同页增量更新场景：新文档与旧知识页冲突）。
- 冲突边颜色固定红色 `#dc2626`；状态样式：
  - `open | human_pending | disputed`：实线，width 3；
  - `auto_resolved | merged | human_resolved | dismissed`：红色虚线，width 2。
- `derived` 边来自 `pageSources`；`related` 边来自 `pageLinks`（按 slug 解析为 page 节点，去重无向，忽略不存在目标和自环）。
- 表排序稳定（按 id），保证前端 diff 与缓存可复现。

---

## 6. Python 后端详细设计

### 6.1 依赖、配置与启动
- `requirements.txt` 固定版本；必需依赖 `fastapi`、`uvicorn[standard]`、`pydantic>=2`、`pyyaml`、`openai`、`python-multipart`、`httpx`、`pytest`、`pytest-asyncio`；解析增强 `pymupdf`/`pdfplumber`/`pandas`/`openpyxl`（按需安装，函数内懒加载）。
- `config.py` 读取 0.3 节环境变量（提供默认值）；测试用临时目录与临时 DB 覆盖配置。
- `main.py`：创建 FastAPI app + lifespan：初始化 SQLite（执行 `schema.sql`、`PRAGMA journal_mode=WAL`、`busy_timeout`、`PRAGMA foreign_keys=ON`）、创建 `UPLOAD_DIR`/`WIKI_EXPORT_DIR`、启动 `IngestQueueService` worker 并做启动恢复；挂载各 router 到 `/api`；CORS 允许 `http://localhost:5173`。
- SQLite 并发：单文件 + WAL + busy_timeout；写操作用 `with db.transaction()`（`BEGIN IMMEDIATE`）短事务串行，ingest 写入只由单 worker 执行；不跨线程复用连接。

### 6.2 LLM 抽象（便于测试与切换供应商）
- `llm/client.py` 定义 `LlmClient` 协议/抽象基类：
  - `chat(system: str, user: str, temperature: float = 0.2) -> str`（用于 Claim 提取、ConflictJudge、RAG 回答、兜底总结）
  - `chat_with_tools(system: str, messages: list[dict], tools: list[dict]) -> LlmTurn`：单轮模型调用，返回规范化 `{content: str, tool_calls: [{id, name, arguments}]}`；**工具循环由 harness 自己实现**，便于在每次工具调用前强制执行 PolicyGate/WriteGuard。
  - `is_available() -> bool`（根据配置判断是否真实可用）
- `OpenAiCompatLlmClient`：用 `openai` SDK 的 `OpenAI(base_url=LLM_BASE_URL, api_key=LLM_API_KEY)` 调 `client.chat.completions.create(model=LLM_MODEL, messages=..., tools=..., temperature=...)`；所有异常统一转成 `LlmError`。
- `llm/structured.py`：剥离 ```json 代码围栏、提取 JSON、Pydantic 校验；解析/校验失败时把错误信息附回 Prompt 重试 1 次，仍失败抛明确异常或走降级分支。
- `StubLlmClient`（tests）：按脚本队列返回预设文本或工具调用，测试不访问网络。
- 真实运行时未配置 key 也能启动（`is_available()==False`），此时 ingest run 会以清晰错误失败；LangChain/LangGraph 不作为主线依赖，后续若引入仅替换 harness 编排层。

### 6.3 仓储层（`sqlite3`）
- `db.py`：连接工厂（`row_factory=sqlite3.Row`）、`transaction()` 上下文管理器（begin/commit/rollback）、`init_db()` 执行 `schema.sql`；每次操作使用短连接/短事务，不跨线程复用连接；JSON 字段用 `json.dumps(..., ensure_ascii=False)` 序列化。
- 每个表一个 Repository 类/模块：
  - `SourceRepository`: insert/get/list/exists_hash（首版不含删除）
  - `PageRepository`: upsert_optimistic（乐观 version+1）、find_by_slug/find_by_id/list/update_content/delete
  - `PageLinkRepository`: replace_links(page_id, targets)、list_all
  - `ClaimRepository`: insert_batch/list_by_source/list_by_page/list_active/list_by_ids/update_status(id, status, superseded_by)
  - `ConflictRepository`: insert/get/list/list_by_status/list_open_by_page/update_resolution/add_event/list_events
  - `RunRepository`: create_run/update_status/get/list/append_step(run_id, seq, kind, name, payload, summary)/list_steps
  - `MetaRepository`: bump_graph_version()（事务内 `UPDATE meta SET value = value + 1`）、get_graph_version()
- 方法命名统一 snake_case，SQL 保持简单可读，便于单测与手写查询调试。

### 6.4 REST API（统一前缀 `/api`，返回 JSON；错误用 `{code,message}` + 合适 HTTP 状态）

| 方法与路径 | 说明 |
|---|---|
| `POST /api/sources` | JSON body `{title, filename, content, authority?, effectiveDate?}`；保存后**自动创建 queued run 并入队**；返回 `{source, runId}` |
| `POST /api/sources/upload` | `multipart/form-data`：`file` + 可选 `title/authority/effectiveDate`；原文件存入 `UPLOAD_DIR`，`parsers.parse_document()` 解析为统一 Markdown 后建 source 并自动入队；返回 `{source, runId}`；不支持格式/依赖缺失返 400 |
| `GET /api/sources` / `GET /api/sources/{id}` | 列表/详情 |
| `GET /api/runs` / `GET /api/runs/{id}` | 运行列表/详情+steps |
| `GET /api/runs/{id}/events` | SSE 流（`StreamingResponse`, `text/event-stream`）；先补发已落库事件再推送实时事件；结束时发 `run_completed` 或 `run_failed` 后关闭 |
| `GET /api/pages` / `GET /api/pages/{slug}` | 知识页列表/详情（含 claims、关联冲突摘要、sources） |
| `GET /api/conflicts?status=` / `GET /api/conflicts/{id}` | 冲突列表/详情（含双方 claim、来源、事件时间线、decision） |
| `POST /api/conflicts/{id}/resolve` | body `{strategy, note?}`；PolicyGate 白名单校验 → 执行 → 审计 → 图谱失效 → 返回更新后的冲突 |
| `GET /api/graph` | `GraphService` 组装快照调 `core.graph.build_graph`（按 `graph_version` 缓存），返回节点/边/统计 |
| `POST /api/chat` | body `{question, mode?: "wiki"\|"raw"}`；RAG 回答（见第 6.11 节） |
| `GET /api/health` | 检查 DB 可用、LLM 是否已配置（不强制外网探活） |

错误码约定：400 参数/守卫拒绝、404 不存在、409 状态冲突（如策略不允许/未消解冲突阻塞写页）、422 文档解析失败、502 LLM 上游失败；FastAPI 全局异常处理器统一输出 `{code,message}`。

### 6.5 队列与调度（`ingest/queue.py`）
- `queue.Queue` + 单 worker 线程（`threading.Thread(daemon=True)`；LLM 与解析用同步 SDK，线程模型简单稳定）；应用 lifespan 启动 worker、关闭时投递哨兵退出。
- `enqueue(source_id)` 创建 `agent_runs(status=queued)` 并入队；`process_next`：置 `running` → 调 `AgentHarnessService.run(run_id, source_id)` → 成功置 `completed`（若存在 `human_pending` 冲突则置 `needs_review`）→ 异常捕获置 `failed` 并写 `error`。
- 持久化与恢复：lifespan 启动时把遗留 `running` 置为 `failed`（error=`interrupted`）并把 `queued` 任务重新入队；`POST /api/sources/{id}/ingest` 可选用于手动重建 run。
- 重试：首版不做自动重试，保留错误信息；可预留 `max_retries` 配置项。
- run 完成后 `meta_repo.bump_graph_version()` 并通过 `RunEventService` 广播 SSE `graph_updated`（跨线程发布需线程安全队列 / `loop.call_soon_threadsafe`）。

### 6.6 Claim 提取（`ingest/claims.py` `ClaimExtractionService`）
- 输入：新 source 全文（解析归一化 Markdown）+ 现有知识页标题/声明摘要（可选，帮助对齐命名）。
- Prompt（`prompts/claim_extraction.md`）要求只输出 JSON 数组，每个元素 `{subject, predicate, value, qualifier:{conditions:[],unit:null,time:null}, quote, confidence}`；**quote 必须是原文连续子串**。
- 校验：解析失败重试 1 次（附错误信息）；quote 不在原文中的声明丢弃（或截断匹配）；`subject/predicate` 必填、`confidence` 夹到 0..1。
- 保存为 `claims(status=pending)`；步骤事件 `claims_extracted`（含数量与声明列表摘要）。
- 补充：若 LLM 返回空数组，可降级为简单启发式（按 Markdown 列表/句子切分生成少量声明）并标记 `extractionMode=heuristic`，保证 demo 可运行（可选实现）。

### 6.7 Agent 工具循环（`ingest/harness.py` + `ingest/tools.py`）
- 运行上下文 `RunContext`（dataclass）：`{run_id, source_id, source, llm, tools, services...}`，每次 run 新建 `KnowledgeAgentTools` 实例（状态绑定当前 run）。
- 系统提示 = `prompts/schema.md`（页面类型/命名/frontmatter 规则/冲突处理流程/工具使用规范/禁止事项）+ `rules.yaml` 规则摘要（规则 ID 与策略表文本）；用户提示 = 新文档正文 + 已提取的声明 ID 列表 + 引导步骤（先 checkConflicts，再按策略消解，再写页，最后总结）。
- **自写轻量 tool-calling loop**（不依赖 LangChain/LangGraph；基于 OpenAI 兼容 function calling）：
  ```
  messages = [system, user]
  for turn in range(max_turns=12):
      turn_resp = llm.chat_with_tools(system, messages, tool_schemas)
      messages.append(assistant_message(turn_resp))
      if not turn_resp.tool_calls:
          break  # 模型输出最终自然语言总结
      for call in turn_resp.tool_calls:
          args = parse_json_arguments(call.arguments)
          result = dispatch(call.name, args)  # 工具内部捕获守卫异常，返回结构化 dict
          messages.append(tool_message(call.id, json.dumps(result, ensure_ascii=False)))
  ```
- 整体 run 设超时（如 180s）与最大轮次；模型不输出 tool_calls 则结束；超时/异常写 run failed 并记步骤。
- 工具清单（Python 函数 + JSON Schema 暴露给模型；下表工具名沿用 camelCase 与 API/前端一致）：

| 工具 | 参数 | 行为 | 约束/守卫 |
|---|---|---|---|
| `searchWiki` | `query: str` | 直接调 `core.retrieval.rank`（或 DB LIKE 兜底）返回页面摘要列表（slug/title/score） | 只读 |
| `readWikiPage` | `slug: str` | 返回页面正文与 claims | 只读 |
| `readSource` | `sourceId: str`（默认当前） | 返回源文档全文（归一化 Markdown） | 只读 |
| `checkConflicts` | `claimIds: list[str]` | 取这些 pending 声明与全部 active/disputed 声明 → `core.score.detect_conflicts` → 过滤非冲突（duplicate/complementary 也返回但不建冲突记录）→ `preclassified=false` 的候选交 `ConflictJudge` 裁决 → 持久化 conflicts(status=open) + 事件 | 幂等：同一对 claim 不重复建冲突 |
| `getStrategy` | `conflictId: str` | 调 `core.strategy.decide_strategy`，缓存到冲突 `decision_json`，记事件 `strategy_selected` | 只读决策 |
| `applyConflictResolution` | `conflictId, strategy?, rationale?` | 经 `PolicyGate` 核对决策；若 `autoApply=false` 返回“已转人工，不允许自动应用”并置 `human_pending`；若传入 strategy 不在允许集合拒绝；通过后 `ConflictApplyService` 执行 actions 更新 claim/冲突/审计 | 写守卫 |
| `writeWikiPage` | `slug, title, pageType, content, claimIds, resolvedConflictIds` | 经 `WriteGuard` 校验后保存页面、关联 sources（来自 claimIds 与 resolvedConflictIds）、生成托管小节并导出 md、更新 page_links、事件 `page_written` | 写守卫 |

- `KnowledgeAgentTools` 每个工具返回 dict（JSON 序列化后作为 tool message）：成功 `{ok:true,...}`；被守卫拒绝 `{ok:false,error:"...", requiredConflicts:[...]}`。工具内部捕获校验异常并返回结构化错误，作为 observation 回到模型继续修复，不中断循环。
- 结束兜底（harness 确定性逻辑，不依赖 LLM）：
  1. 若本次 source 尚无 `source_summary` 页（slug `source-<sourceId后8位>` 或从标题生成），用模板生成一页（含标题、来源、要点列表来自 claims，托管小节）。
  2. 若存在仍 `pending` 的声明：全部标记 `rejected` 或提示（正常流程应已在写页中落为 active/disputed/superseded）。
  3. 重生成 `index` 页（列出所有页 slug/title 链接）与事件 `run_completed`。
  4. 图版本 +1，广播 `graph_updated`。

### 6.8 PolicyGate 与 WriteGuard（harness 中间件，重点）

**PolicyGate**
- `evaluate(conflict, context)`：优先读已有 `decision_json`，否则调 `core.strategy.decide_strategy` 并持久化。
- 允许的自动策略集合由 decision 给出；Agent 只能选择 `decision.strategy`（或规则允许的等效策略，如 `keep_both_disputed` 在非高危时可被接受？首版严格：只允许 decision.strategy）。
- 校验：`requiresHuman=true` 时任何自动工具调用都失败并返回 `{ok:false, status:"human_pending"}`；同时确保冲突置 `human_pending`、记 `human_review_required` 事件。
- 人工 resolve 入口同样调用 `PolicyGate.validateHumanStrategy`（白名单策略），执行 apply（actor=human，status=`human_resolved` 或按策略落 `disputed`/`merged`）。

**WriteGuard**
- 输入写页操作 → 检查：
  1. `slug` 合法（`[a-z0-9\u4e00-\u9fa5-]+`，不含路径分隔符），`pageType` 合法。
  2. 引用的 `claimIds` 必须存在且属于当前 source（避免 Agent 伪造/挪用旧声明）。
  3. 若页面关联了存在未决冲突的旧 claim（`open / human_pending / disputed`）：
     - 冲突为 `human_pending`：必须在 `resolvedConflictIds` 中且已解决才能改写相关页；否则拒绝，返回待处理冲突列表。
     - 冲突为 `disputed`（已按 R-DISP-01 处理、允许共存）：允许写页，但托管争议小节由系统强制附加。
     - 冲突为 `open`（尚未 `getStrategy/apply`）：拒绝，要求先处理冲突。
  4. 正文不允许出现托管区块标记（Python `PageService` 会先剥离再重新生成，防止 Agent 伪造/删除）。
- 通过后：`ConflictApplyService.markClaimsActive(claimIds, pageId)`、upsert 页面、`PageService.rebuildManagedSections(pageId)`、更新 `page_sources` 与 `page_links`、写审计步骤；返回新版本号。

### 6.9 托管小节格式（`PageService`）
- 页面正文保存为“Agent 正文 + 系统托管区块”：
  ```
  <!-- llm-wiki:managed:start -->
  ## 争议与冲突（Contested Claims）

  | 议题 | 观点 A | 观点 B | 冲突类型 | 状态 | 规则 |
  |---|---|---|---|---|---|
  | ... | 值（来源标题，日期） | 值（来源标题，日期） | ... | disputed / human_pending | R-DISP-01 |

  ## 变更历史

  - 2026-03-01：`predicate` 由旧值（来源）更新为新值（来源），策略 prefer_authoritative（R-AUTH-01）。
  <!-- llm-wiki:managed:end -->
  ```
- 每次写页/冲突状态变化均由 Python `PageService` 从 DB 重新渲染该区块（纯确定性，可单测）；仅当页面涉及冲突/历史时输出对应小节；写页后同步导出 `data/wiki/<slug>.md`。
- frontmatter 由 Python `PageService` 统一生成（`title/type/sources/updated/created`），Agent 只需提供正文；降低格式出错率（参考原项目清洗思路）。

### 6.10 SSE 与执行迹（`services/run_event_service.py`）
- FastAPI 路由 `GET /api/runs/{id}/events` 返回 `StreamingResponse(gen(), media_type="text/event-stream")`，响应头 `Cache-Control: no-cache`、`X-Accel-Buffering: no`。
- 事件类型：
  `run_started, step_started, claims_extracted, conflict_detected, strategy_selected, conflict_applied, human_review_required, page_written, graph_updated, run_completed, run_failed`
- 统一 payload：`{runId, seq, event, data, timestamp}`，SSE 帧格式 `event: <event>\ndata: <json>\n\n`；每条同时落库 `agent_steps`，`GET /api/runs/{id}` 返回完整 steps 供刷新恢复。
- 连接逻辑：先查 run 状态与已落库 steps 补发历史事件；若 run 已终止则发完即关闭；否则注册该 run 的 `asyncio.Queue` 订阅者并等待新事件（worker 线程发布用 `loop.call_soon_threadsafe`），每 15s 发 `: ping` 心跳；收到终态事件后关闭。断开时 finally 取消订阅防止泄漏。
- 简化可选实现：`RunEventService` 用 async generator 每 0.5s 轮询 `agent_steps` 新增记录也能满足 SSE 演示，避免线程/异步桥接复杂度；首选订阅队列。
- Vite 代理：`proxy: {'/api': {target:'http://localhost:8000', changeOrigin:true}}`（如遇缓冲问题可配 `VITE_API_BASE` 直连 8000）。

### 6.11 RAG（`services/rag_service.py`）
- 请求进入 → 拉取全部 pages 与 active/disputed claims、活跃冲突、sources 摘要。
- `wiki` 模式：直接调 `core.retrieval.rank(query, pages, top_k=5)` → 构造 system prompt（`prompts/rag_answer.md`）：
  - 只能依据给定知识页回答；
  - 引用格式 `[page:slug]`；
  - 若上下文含 `disputed/human_pending` 冲突，**必须并列陈述冲突双方及各自来源，不得单方断言**，并输出 `[conflict:type]` 标记；证据不足时明确说明。
  - user prompt：问题 + 选中页面正文（tail 截断）+ 冲突提示块。
- `raw` 模式（对比实验）：把与 query 最相关的 sources 片段（简单按段落关键词命中取 top 片段）直接给 LLM，不经过知识页与冲突标注。
- 调用 `LlmClient.chat(system, user, temperature=0.2)` 生成回答。
- 响应：`{answer, mode, citations:[{slug,title,sources}], conflicts:[冲突摘要]}`；`conflicts` 由 `RagService` 根据检索命中页面关联的未消解冲突直接填充（不依赖 LLM 输出），前端渲染红色警告条。可选轻量校验：若 conflicts 非空且 answer 中未同时出现冲突双方的 value，给回答附加系统提示 `conflictWarning` 字段（评测用）。

### 6.12 文档解析与多格式摄入（`ingest/parsers.py`）
- 统一函数 `parse_document(filename: str, data: bytes | str) -> ParsedDocument`，返回 `{markdown: str, blocks: [{type: "text"|"table", text?, rows?}], metadata: {sourceFormat, pageCount?}}`；`markdown` 存入 `sources.content`，供 Claim 提取与 `readSource` 使用。
- 格式实现（重型依赖函数内懒加载，缺失时返回 400 明确提示安装对应包）：
  - `md/txt`：UTF-8（`utf-8-sig`, errors="replace"）解码；Markdown 原样保留；纯文本按段落转 Markdown。
  - `pdf`：`pymupdf`（import fitz）逐页 `get_text("text")` 提取正文；`pdfplumber` 抽表格转 Markdown 表格；按页合并为 `<!-- page: N -->` + 正文。无文本层时抛 `UnsupportedDocumentError("扫描版 PDF 需 OCR，首版不支持")`。
  - `xlsx/csv`：`pandas.read_excel` / `read_csv`（或 `openpyxl`）读每个 sheet/文件 → `## Sheet: <name>` + Markdown 表格；限制行数（如默认最多 200 行/表，可配置），超出截断并注明。
  - `docx`：可选扩展 `python-docx`（首版不强制）。
- 表格处理：Markdown 表格保留在源码中；Claim 提取 Prompt 要求对表格按行抽取声明（首列/表头作为 subject/predicate 参考），使表格参与冲突检测。
- 单元测试：`test_parsers.py` 用临时构造 md/txt/xlsx 验证输出；PDF 测试用 `pytest.importorskip("fitz")` 并在临时目录生成简单 PDF 或使用小型 fixture，缺依赖时跳过。

---

## 7. 前端实现计划

### 7.1 页面与交互
- `App.vue`：Vue 3 `<script setup lang="ts">` 单文件组件，顶部导航标签 `Sources | Graph | Pages | Conflicts | Chat`，保留当前选中实体状态（如 `selectedConflictId` 供 Graph→Drawer、Conflicts→Page 跳转）；首版不引入 vue-router/Pinia，状态放在 `App.vue` 的 `ref/reactive` 中，通过 props/emit 传递。
- **SourcesView**：
  - 上传文件：`<input type="file" accept=".md,.txt,.pdf,.xlsx,.csv">` + 标题/authority 下拉（1 权威 / 2 一般 / 3 非正式）/effectiveDate → `FormData` 提交 `POST /api/sources/upload`（后端解析 PDF/表格等）；另保留“粘贴 Markdown/文本” tab，提交 `POST /api/sources`。
  - 列表显示 source 与关联 run 状态；点击 run 打开右侧 `TracePanel`，通过 `EventSource('/api/runs/{id}/events')` 实时追加步骤，重连时先用 `GET /api/runs/{id}` 加载历史 steps。
- **GraphView**（核心）：
  - Cytoscape 容器 + `elements` 来自 `GET /api/graph`（转换 nodes/edges 为 Cytoscape data 结构）。
  - Vue 集成：容器用 `ref` 绑定并在 `onMounted` 中初始化 `cytoscape()`；实例用 `shallowRef` 或普通变量保存（不要用 `ref` 深度代理 Cytoscape 对象）；`onBeforeUnmount` 中调 `cy.destroy()`；容器必须有明确高度（如 `calc(100vh - 100px)`，否则画布空白），尺寸变化时调 `cy.resize()`；刷新数据用 `cy.elements().remove()` + `cy.add(...)` 后重跑 layout。
  - 样式表（selectors）：
    - `node[kind="source"]`：矩形/菱形，蓝灰色 `#475569`，label 显示标题；
    - `node[kind="page"]`：圆形/圆角矩形，按 pageType 着色（entity `#6366f1`、concept `#0ea5e9`、topic `#10b981`、source_summary `#94a3b8`、index `#cbd5e1`）；
    - `edge[kind="derived"]`：灰色虚线带箭头；
    - `edge[kind="related"]`：浅灰细线；
    - `edge[kind="conflict"]`：**红色 `#dc2626`**，width 3；加 class `resolved`（status 为 auto_resolved/merged/human_resolved/dismissed）时虚线、opacity 0.75；`open/human_pending/disputed` 实线；`selected` 加粗外发光。
  - 布局：`cose`（固定 `animate:false`，层级/节点多时可用 `cose-bilkent` 或预设坐标）；拖拽后保存位置。
  - 工具栏/图例：只看冲突（隐藏非冲突边及相关孤立节点）、隐藏已消解冲突、按状态筛选；统计徽标（节点/边/未决冲突数）。
  - 事件：`cy.on('tap','edge[kind="conflict"]')` → 打开 `ConflictDrawer`（fetch `/api/conflicts/{id}` 获取 claim/来源/决策/时间线）；节点 tap → 切到 PagesView 并打开该页。
  - 自动刷新：操作后重新 fetch `/api/graph`；页面可见时每 3s 轻量比较 `GET /api/graph` 返回的 `version`（变化才重新布局）；或监听当前活跃 run 的 SSE `graph_updated` 事件。
- **PagesView**：左侧页面列表（type 筛选）；右侧 Markdown 渲染（可用 `markdown-it`，或简单手写渲染；至少支持标题/列表/表格/段落）；顶部显示来源、claims 表格与关联冲突标签；托管小节高亮边框。
- **ConflictsView**：冲突表格（类型、严重度、状态、策略、双方值、时间）；筛选；点击展开详情（复用 `ConflictDrawer` 主体组件）；`human_pending`/`disputed` 行提供人工裁决按钮（选择 strategy + note → POST resolve）。
- **ChatView**：输入问题、模式切换（知识页 RAG / 仅原始文档对照）；展示 answer、引用页面 chips、若 `conflicts` 非空显示红色冲突警告卡片（列出冲突类型/双方/状态/跳转链接）；保留会话列表（本地 state）。
- `api.ts`：封装 `fetch`（可读 `VITE_API_BASE`，默认空表示走 Vite `/api` 代理到 8000）与类型定义；`types.ts` 与后端 JSON 字段严格一致（camelCase）；上传用 `FormData`，不要手写 `Content-Type`。

### 7.2 CSS
- 简洁手写 CSS（浅色主题，`styles.css`），三栏/两栏布局；冲突红 `#dc2626` 统一色值。

---

## 8. 评测与演示

### 8.1 演示文档（`prototype/data/demo/`）
- `01-product-spec-v1.md`：产品技术规范 v1（含数值如“最大并发 1000”“超时 30s”“存储引擎为 SQLite”“缓存有效期 24h”“负责人 张三”等约 8-10 条声明）。
- `02-product-spec-v2-conflicts.md`：v2 文档，覆盖：数值变更（并发 2000→quantitative，新日期→temporal）、事实矛盾（存储引擎改为另一说法且日期未知/同权威→disputed 或权威覆盖）、定义冲突、条件限定冲突（“高负载场景下超时为 60s”）、高权威冲突触发 human、以及不确定表述。
- `03-release-notes-complementary.md`：互补/重复信息（测试 duplicate/complementary 与去重）。
- 可选解析样例：`04-spec-update.pdf`（PDF 文本/表格抽取）与 `05-metrics.xlsx`（多 sheet 表格转 Markdown + 表格行声明抽取）。
- README 说明预期结果表：每条新增声明 → 期望冲突类型/规则/状态/红边位置，方便答辩演示与手工验收。

### 8.2 `eval/cases.json` 与 `run_eval.py`
- `cases.json` 结构：数组，每项：
  ```json
  {
    "id": "quant-01",
    "description": "同权威同条件数值冲突 -> disputed",
    "sources": { "s1": {"authority":2,"effectiveDate":"2026-01-01"}, "s2": {...} },
    "existingClaims": [Claim...], "existingPages": [...],
    "incomingClaims": [Claim...],
    "expected": { "relations": [{"pair":["clm_e1","clm_i1"], "type":"quantitative_conflict", "strategy":"keep_both_disputed", "status":"disputed"}] }
  }
  ```
  覆盖：每类冲突至少 3 例（含非冲突 duplicate/complementary 5 例、uncertain→human 2 例、规则边界：权威差 0/1/2、日期新旧/相等/未知、印证 1v2/2v2、条件重叠/不重叠、数值单位换算等价）。
- `run_eval.py`：
  - 模式 1 `--core-only`：直接 `from app.core.score import detect_conflicts`、`from app.core.strategy import decide_strategy`，对每个 case 运行核心函数（跳过 LLM 裁决，`preclassified=false` 按 ground truth 类型/uncertain 处理），计算指标，适合快速回归。
  - 模式 2 `--api http://localhost:8000`：通过 FastAPI 后端真实流水线跑场景（需要 LLM；适合论文最终实验）。
  - 指标：冲突对识别 P/R/F1；类型准确率（在识别的冲突对上）；策略准确率；自动消解率（auto/resolved 中非 human_pending 占比）；人工升级精确率；未知/uncertain 处理正确率；输出 `reports/report.json` + 控制台 Markdown 表格。
- RAG 对比实验：`--questions` 提供 10 条问题（含冲突问题如“系统最大并发是多少？存储引擎是什么？”），对比 `mode=wiki` 与 `mode=raw` 的回答是否呈现冲突双方/引用来源/给出错误单方断言；人工或规则关键词检查，报告导出。

### 8.3 各阶段测试清单
- Python pytest（`prototype/backend/tests/`，`conftest.py` 统一提供 tmp DB、`StubLlmClient`、`TestClient` fixtures）：
  - 核心：`test_textutil.py`（中英混合分词/数值单位归一化/相似度）、`test_score.py`（候选配对、各类型分支、severity/score 边界、阈值过滤）、`test_strategy.py`（7 条规则逐条命中、HUMAN 优先于 TEMP/AUTH、actions/autoApply、rules.yaml 加载）、`test_graph.py`（节点、derived/related 去重、红边端点两种分支、resolved 虚线、统计）、`test_retrieval.py`（BM25、CJK bigram、声明加权、空查询/空库）。
  - `test_parsers.py`：md/txt 解码、xlsx/csv 转 Markdown 表格、PDF（安装 fitz 时）文本/表格抽取与扫描版报错、超行数截断、缺依赖明文报错。
  - `test_policy_gate.py`：越权 strategy 拒绝、requiresHuman 强制 human_pending、合法 auto 策略放行、人工白名单校验。
  - `test_write_guard.py`：未处理 open 冲突拒绝写页并返回冲突列表、human_pending 未 resolve 拒绝、disputed 允许但托管小节保留、篡改/删除托管标记被重建、非法 slug/外来 claimId 拒绝。
  - `test_conflict_apply.py`：各 action op 对 claim/conflict 状态与事件影响、幂等重复 apply、导出 md 更新。
  - `test_queue.py`：单 worker 串行、失败状态与 error、启动恢复 queued/running。
  - `test_api.py`（TestClient + stub LLM）：`/api/sources`（JSON 与 multipart upload）、pages/conflicts/graph/runs/chat/health 字段契约与错误码；SSE stream 可收到事件序列；GraphService version 缓存命中/失效。
  - `test_harness.py`：`StubLlmClient` 脚本驱动：直接总结分支；按顺序返回 tool_calls（checkConflicts→getStrategy→applyConflictResolution→writeWikiPage）验证页面/冲突最终状态；工具被守卫拒绝时的 observation 修复分支；超轮次/超时 run failed。
- 前端：`npm run build`（tsc + vite）通过；手工 E2E 验收清单见第 10 节。

---

## 9. 分阶段实施步骤（建议按此顺序自己写）

**Phase 0：脚手架（0.5 天）**
- 创建 `prototype/` 目录树、`.gitignore`（忽略 `data/*.db*`、`data/uploads`、`data/wiki`、`frontend/node_modules`、`__pycache__`、`.venv`）。
- 写 `README.md`（环境、启动命令、demo 流程）；创建 Python 虚拟环境（推荐 3.11/3.12）并写 `requirements.txt`；建 `data/demo` 目录。
- 完成标志：`README` 命令可复制执行；`venv\Scripts\python -c "import fastapi"` 正常。

**Phase 1：核心纯函数（1-2 天）**
- 按第 4 节实现 `app/core/textutil.py` → `app/models.py` → `app/core/policy/rules.yaml` → `app/core/score.py` → `strategy.py` → `graph.py` → `retrieval.py`；同步写 pytest（test_textutil/test_score/test_strategy/test_graph/test_retrieval）。
- 完成标志：`python -m pytest tests/ -q` 全绿（不涉及 LLM、DB、网络）。

**Phase 2：FastAPI + SQLite 地基（1 天）**
- `config.py`、`db.py`、`schema.sql`、各 `repo/*`、`main.py`（lifespan 建表/目录）、基础 routers（sources/pages/conflicts/runs/graph/health 查询与创建，暂不跑 Agent）、异常处理 `{code,message}`、CORS。
- 完成标志：`uvicorn app.main:app --port 8000` 启动；`GET /api/health` 正常；`data/llm-wiki.db` 自动建表；TestClient 测 CRUD 通过。

**Phase 3：文档解析与 Sources 上传（1 天）**
- `ingest/parsers.py`（先 md/txt，再加 PDF/xlsx/csv）与 `POST /api/sources`、`POST /api/sources/upload`；保存原文件到 UPLOAD_DIR；解析结果写入 `sources.content`；自动建 queued run（此时 worker 可先不处理）。
- 完成标志：`test_parsers.py`/`test_api.py` 通过；curl 或浏览器上传 md/pdf/xlsx 能生成 source，解析结果正确。

**Phase 4：LLM 接入与 Claim 提取/裁决（1 天）**
- `llm/client.py`（LlmClient 协议 + StubLlmClient + OpenAiCompatLlmClient）、`llm/structured.py`、`prompts/claim_extraction.md`、`prompts/conflict_judge.md`；`ingest/claims.py`（JSON 校验/重试/quote 校验）、`ingest/judge.py`。
- 完成标志：配置真实 LLM 后可用一个脚本/临时路由验证提取（不依赖后续 Agent）；所有单测用 StubLlmClient。

**Phase 5：Agent Harness + 工具 + 守卫 + PageService（2 天，核心难点）**
- 实现 `services/conflict_apply_service.py` → `ingest/policy_gate.py` → `ingest/write_guard.py` → `services/page_service.py`（frontmatter/托管小节/导出 md/links）→ `ingest/tools.py` → `ingest/harness.py` → `prompts/schema.md`。
- 先写守卫与 apply 单测（test_policy_gate/test_write_guard/test_conflict_apply），再写 harness 与 test_harness（StubLlmClient 脚本化 tool_calls）。
- 完成标志：单测全绿；用 Stub 脚本或真实 LLM 跑通一次 ingest（页面/声明/冲突/steps 记录齐全，工具被守卫拒绝可修复）。

**Phase 6：队列 + SSE 执行迹（0.5 天）**
- `ingest/queue.py`（单 worker、启动恢复、POST source 后自动处理）、`services/run_event_service.py`、`GET /api/runs/{id}/events`、`graph_updated` 广播；test_queue/test_api SSE。
- 完成标志：`POST /api/sources` 自动跑完一次 ingest；SSE 能收到完整事件序列；重启后 queued 任务恢复、running 置 failed。

**Phase 7：人工复核 + 图谱服务（0.5 天）**
- `POST /api/conflicts/{id}/resolve`（PolicyGate 人工白名单 → apply → 审计 → 图谱失效）；`services/graph_service.py`（快照、version 缓存、调 core.graph）。
- 完成标志：人工裁决后冲突状态/页面托管小节/图谱红边样式变化正确；`GET /api/graph` 命中缓存与写入后失效均正确。

**Phase 8：RAG 问答（0.5 天）**
- `services/rag_service.py`（wiki/raw 两种模式、core.retrieval.rank、冲突提示、引用）；`prompts/rag_answer.md`；`POST /api/chat`。
- 完成标志：curl 提问返回 answer + citations + conflicts；争议页问题带冲突警告；raw/wiki 输出可区分。

**Phase 9：前端（2 天）**
- 初始化 Vite + Vue 3 + TS（`npm create vue@latest` 或 `npm create vite@latest` 选 Vue + TypeScript），装 `cytoscape`（可选 `markdown-it`）；Vite 代理 `/api` 到 `http://localhost:8000`；实现 `api.ts/types.ts` → `App.vue` 布局 → `GraphView.vue` + `ConflictDrawer.vue` → `SourcesView.vue`（上传/粘贴）+ `TracePanel.vue` → `ConflictsView.vue` → `PagesView.vue` → `ChatView.vue`。
- 完成标志：`npm run build` 通过；浏览器中完成第 10 节全流程演示。

**Phase 10：评测、演示数据与文档（1 天）**
- 写 demo 文档（可选 PDF/xlsx 样例）、`cases.json`、`run_eval.py`，跑 `--core-only` 报告；补 README 的启动/演示/评测章节；全量 `pytest` 通过。
- 完成标志：评测报告生成；答辩演示路径可复现。

---

## 10. 端到端验收清单
1. 启动两个服务（FastAPI 后端 :8000 → 前端 :5173，Vite 将 `/api` 代理到 8000）。
2. Sources 页上传 `01-product-spec-v1.md`（authority=2，日期 2026-01-01）→ TracePanel 显示工具步骤与 `page_written`；Graph 出现 `source -> page` 灰色派生边；Pages 出现知识页；`data/wiki/` 出现导出的 md。
3. 上传 `02-product-spec-v2-conflicts.md`（可设 authority=1 或更新日期以触发不同策略）→ Trace 出现 `conflict_detected`、`strategy_selected`、`conflict_applied`/`human_review_required`，其中至少一条 `human_pending`；Graph 出现红色冲突边（未决实线、已消解虚线）；点击红边打开抽屉可看到双方声明、来源、命中规则 ID 与理由。
4. Conflicts 页对 `human_pending` 冲突人工裁决 → 状态变 `human_resolved`，页面托管小节更新，图谱红边样式变虚线/可筛选隐藏。
5. Pages 页查看更新后的知识页：正文更新、争议小节表格、来源标注；`data/wiki/<slug>.md` 同步更新。
6. 上传 `03-release-notes-complementary.md` → 验证 duplicate/complementary 不产生红边、页面合并；可选上传 `04-spec-update.pdf` / `05-metrics.xlsx` → 解析出正文/表格后进入同一 ingest 流程。
7. Chat 页提问冲突议题 → 回答并列呈现双方并附引用，顶部出现红色冲突提示；切换“仅原始文档”模式对比回答差异；RAG 响应中的 `conflicts` 非空。
8. 刷新页面后 run steps 可从 `/api/runs/{id}` 恢复；重启 FastAPI 后 queued 任务恢复、running 任务置 failed。

---

## 11. 风险与应对
- **Python 3.14 依赖兼容**：本机 3.14.7 已有 pydantic/httpx，但 LangChain/LangGraph 与部分解析库可能未跟上；建议用 conda 创建 3.11/3.12 环境（`conda create -n llmwiki python=3.12`），`requirements.txt` 固定版本；若用 3.14 安装失败则回退 3.12 环境。
- **LLM 工具调用/结构化输出因供应商而异**：`LlmClient` 隔离差异；`structured.py` 做围栏剥离/JSON 提取/重试；若某模型不支持 function calling，降级为“文本输出 JSON 动作 `{tool,args}`”由 harness 解析执行；单测全部用 StubLlmClient 不依赖外网。
- **PDF/表格解析依赖与限制**：`pymupdf`/`pdfplumber`/`pandas`/`openpyxl` 体积较大，函数内懒加载并在缺依赖时返 400 明确提示；扫描版 PDF 无文本层直接报“需 OCR，首版不支持”；xlsx 限制行列数避免上下文爆炸。
- **SQLite 并发与线程**：FastAPI 同步路由在线程池运行、队列跑在 worker 线程；统一短连接 + WAL + `busy_timeout` + `BEGIN IMMEDIATE` 短事务；ingest 写操作由单 worker 串行，不跨线程共享连接；测试用 tmp DB 隔离。
- **阻塞调用影响接口响应**：LLM/解析为同步 SDK，放在单 worker 线程中执行；FastAPI 路由保持轻量（只读/入队），避免在请求线程直接跑长耗时 ingest。
- **CJK 检索/相似度**：不引入 jieba，使用字符 bigram + 拉丁词；若效果不足后续替换为可选依赖。
- **LLM 输出不稳定**：所有结构化输出（claims/judge）进行 JSON 解析 + 重试 + 校验；规则引擎与守卫全部确定性，不依赖 LLM 自觉；工具失败返回结构化 observation 让模型修复。
- **SSE 经 Vite 代理**：FastAPI `StreamingResponse` + 心跳，代理注意关闭缓冲；如遇缓冲问题，前端用 `VITE_API_BASE=http://localhost:8000` 直连后端。

---

## 12. 与论文亮点的对应关系（写论文时直接映射）
- **冲突类型体系 + Claim 建模**：第 3/4 节（可写成形式化定义 + 判定规则伪代码 + 类型表）。
- **面向增量更新的冲突消解策略规则**：4.3 规则表（规则 ID、优先级、守卫条件、动作），`rules.yaml` 作为可执行规则库，可做消融实验（去掉守卫/去掉某规则）。
- **接入 Agent harness 执行链路**：6.7-6.8 的 PolicyGate / WriteGuard / 工具链 / observation 修复闭环，强调“规则不靠提示词自觉而是执行链路上的硬约束”。
- **知识图谱双层建模与红边可视化**：第 5 节端点规则 + 第 7.1 节样式与交互。
- **后续 Agent/RAG 消费**：第 6.11 节冲突感知检索与回答约束；第 8 节实验对比“原始文档 RAG vs 冲突感知知识库 RAG”。
- **多格式增量摄入（全 Python）**：第 6.12 节解析器（md/txt/pdf/xlsx/csv → 统一 Markdown/表格）与全 Python FastAPI+Agent harness 实现，可作为工程落地部分写入论文。

需要我后续在你实现某一阶段时逐文件讲解或排查报错，直接说对应 Phase 即可。