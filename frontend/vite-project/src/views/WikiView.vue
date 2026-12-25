<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { useSimulatedLoad } from '../composables/useSimulatedLoad'
import SkeletonBlock from '../components/SkeletonBlock.vue'

const { loading } = useSimulatedLoad('wiki', 500)

const TYPE_META = {
  concept: { label: '概念', cls: 'badge-info' },
  entity: { label: '实体', cls: 'badge-accent' },
  topic: { label: '主题', cls: 'badge-ok' },
  source_summary: { label: '来源摘要', cls: 'badge-neutral' },
  index: { label: '索引', cls: 'badge-neutral' },
}

const pages = [
  {
    slug: 'concurrency',
    title: '最大并发',
    type: 'concept',
    updated: '2026-03-01',
    sources: 2,
    summary: '容量规划的核心参数，v1 与 v2 文档取值冲突（1000 vs 2000）。',
    html: `
      <p>最大并发指系统在标准部署下可同时处理的请求数量，是容量规划与限流策略的核心参数。</p>
      <h2>当前结论</h2>
      <p>知识库中记录了两种互相冲突的取值，尚未自动消解，已升级人工复核：</p>
      <table>
        <thead>
          <tr><th>议题</th><th>观点 A</th><th>观点 B</th><th>冲突类型</th><th>状态</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>max_concurrency</td>
            <td>1000（产品技术规范 v1，2026-01-01）</td>
            <td>2000（产品技术规范 v2，2026-03-01）</td>
            <td>数值冲突</td>
            <td>待人工复核</td>
          </tr>
        </tbody>
      </table>
      <h2>变更历史</h2>
      <ul>
        <li>2026-03-01：检测到 <code>max_concurrency</code> 数值冲突（1000 vs 2000），策略 <code>escalate_human</code>（R-HUMAN-01），转人工复核。</li>
      </ul>
    `,
  },
  {
    slug: 'storage',
    title: '存储引擎',
    type: 'concept',
    updated: '2026-03-01',
    sources: 2,
    summary: 'v1 为 SQLite，v2 改为 PostgreSQL，当前以争议共存方式并列保留。',
    html: `
      <p>存储引擎决定知识库元数据、声明与索引的持久化方式。</p>
      <h2>当前结论</h2>
      <p>v1 与 v2 文档对存储引擎的描述互斥，当前以「争议共存」方式并列保留：</p>
      <ul>
        <li><strong>SQLite</strong>：产品技术规范 v1（2026-01-01，权威级别 2），单文件、WAL 模式，适合本地原型。</li>
        <li><strong>PostgreSQL</strong>：产品技术规范 v2（2026-03-01，权威级别 1），主张替换为独立数据库服务。</li>
      </ul>
      <h2>变更历史</h2>
      <ul>
        <li>2026-03-01：<code>storage_engine</code> 检测到事实矛盾，策略 <code>keep_both_disputed</code>（R-DISP-01），双方观点并存。</li>
      </ul>
    `,
  },
  {
    slug: 'cache',
    title: '缓存策略',
    type: 'concept',
    updated: '2026-03-01',
    sources: 2,
    summary: '缓存有效期在 v2 中由 24h 调整为 12h，旧值已被新值取代。',
    html: `
      <p>缓存策略定义知识页检索结果的缓存有效期与失效方式。</p>
      <h2>当前结论</h2>
      <p>v2 文档将缓存有效期由 24h 调整为 12h，旧声明已被新声明取代：</p>
      <table>
        <thead>
          <tr><th>字段</th><th>旧值</th><th>新值</th><th>策略</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>cache_ttl</td>
            <td>24h（产品技术规范 v1）</td>
            <td>12h（产品技术规范 v2）</td>
            <td>prefer_newer · R-TEMP-01</td>
          </tr>
        </tbody>
      </table>
      <h2>变更历史</h2>
      <ul>
        <li>2026-03-01：<code>cache_ttl</code> 由 24h 更新为 12h，策略 <code>prefer_newer</code>（R-TEMP-01），旧声明标记为 superseded。</li>
      </ul>
    `,
  },
  {
    slug: 'architecture',
    title: '系统架构',
    type: 'topic',
    updated: '2026-02-20',
    sources: 1,
    summary: '前后端分离的本地单机架构与 Agent 增量摄入执行链路。',
    html: `
      <p>系统采用前后端分离的本地单机架构：</p>
      <ul>
        <li><strong>前端</strong>：Vue 3 + Vite，左侧导航 + 右侧内容区，关系图使用双层图谱渲染。</li>
        <li><strong>后端</strong>：FastAPI + SQLite，所有 LLM 调用集中在后端，核心规则引擎为纯函数。</li>
        <li><strong>执行链路</strong>：上传文档 → 提取声明 → 检测冲突 → 策略消解 → 写入知识页 → 图谱红边。</li>
      </ul>
      <h2>关联</h2>
      <p>相关页面：最大并发、存储引擎、缓存策略。</p>
    `,
  },
  {
    slug: 'release-notes',
    title: '发布说明摘要',
    type: 'source_summary',
    updated: '2026-03-10',
    sources: 1,
    summary: '解析《发布说明（补充）》生成的摘要，记录互补与去重合并的信息。',
    html: `
      <p>《发布说明（补充）》解析生成的摘要页，记录与既有知识页互补或重复的信息。</p>
      <ul>
        <li>新增发布说明未产生新的冲突边，重复声明已去重合并（策略 <code>dedupe</code>，R-DUP-01）。</li>
        <li>补充条目合并到系统架构与缓存策略页面。</li>
      </ul>
    `,
  },
]

const query = ref('')
const activeSlug = ref('concurrency')
const readerLoading = ref(false)
let readerTimer = null

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return pages
  return pages.filter((p) =>
    `${p.title} ${p.summary} ${p.type} ${p.slug}`.toLowerCase().includes(q),
  )
})

const active = computed(
  () => pages.find((p) => p.slug === activeSlug.value) ?? pages[0],
)

function selectPage(slug) {
  if (slug === activeSlug.value) return
  activeSlug.value = slug
  // 模拟读取页面内容，完成后 fade 切换（接入后替换为 GET /api/pages/:slug）
  readerLoading.value = true
  clearTimeout(readerTimer)
  readerTimer = setTimeout(() => {
    readerLoading.value = false
  }, 340)
}

onBeforeUnmount(() => clearTimeout(readerTimer))
</script>

<template>
  <div class="wiki">
    <Transition name="fade-swap" mode="out-in">
      <!-- 首次进入：两栏骨架屏 -->
      <div v-if="loading" key="skeleton" class="wiki-grid">
        <div class="card pane sk-pane">
          <SkeletonBlock width="100%" height="36px" radius="10px" />
          <div class="sk-list">
            <SkeletonBlock v-for="i in 4" :key="i" width="100%" height="64px" radius="12px" />
          </div>
        </div>
        <div class="card pane sk-pane">
          <SkeletonBlock width="42%" height="22px" />
          <SkeletonBlock width="68%" height="12px" />
          <SkeletonBlock width="100%" height="14px" />
          <SkeletonBlock width="92%" height="14px" />
          <SkeletonBlock width="100%" height="120px" radius="12px" />
          <SkeletonBlock width="80%" height="14px" />
          <SkeletonBlock width="60%" height="14px" />
        </div>
      </div>

      <div v-else key="content" class="wiki-grid">
        <!-- 左：知识页列表（筛选变化用 TransitionGroup FLIP 平滑移动） -->
        <aside class="card pane pane-list">
          <label class="search-box">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.2-3.2" />
            </svg>
            <input
              v-model="query"
              class="search-input"
              type="text"
              placeholder="搜索知识页…"
            />
          </label>

          <TransitionGroup
            v-if="filtered.length"
            name="list"
            tag="ul"
            class="page-list"
          >
            <li v-for="p in filtered" :key="p.slug" class="page-item-wrap">
              <button
                class="page-item"
                :class="{ 'is-active': p.slug === activeSlug }"
                type="button"
                @click="selectPage(p.slug)"
              >
                <span class="page-item-top">
                  <span class="page-item-title">{{ p.title }}</span>
                  <span class="badge" :class="TYPE_META[p.type].cls">
                    {{ TYPE_META[p.type].label }}
                  </span>
                </span>
                <span class="page-item-summary">{{ p.summary }}</span>
                <span class="page-item-date">更新于 {{ p.updated }}</span>
              </button>
            </li>
          </TransitionGroup>
          <p v-else class="empty-inline">没有匹配「{{ query }}」的知识页</p>
        </aside>

        <!-- 右：Markdown 阅读区 -->
        <section class="card pane pane-reader">
          <Transition name="fade-swap" mode="out-in">
            <div v-if="readerLoading" key="reader-sk" class="reader-body">
              <SkeletonBlock width="34%" height="22px" />
              <SkeletonBlock width="56%" height="12px" />
              <SkeletonBlock width="100%" height="14px" />
              <SkeletonBlock width="88%" height="14px" />
              <SkeletonBlock width="100%" height="110px" radius="12px" />
            </div>
            <div v-else :key="active.slug" class="reader-content">
              <header class="reader-head">
                <div class="reader-title-row">
                  <h2>{{ active.title }}</h2>
                  <span class="badge" :class="TYPE_META[active.type].cls">
                    {{ TYPE_META[active.type].label }}
                  </span>
                </div>
                <p class="reader-meta">
                  <span class="mono">{{ active.slug }}.md</span>
                  <span>·</span>
                  <span>更新于 {{ active.updated }}</span>
                  <span>·</span>
                  <span>{{ active.sources }} 个来源</span>
                </p>
              </header>
              <div class="reader-body markdown-body" v-html="active.html"></div>
            </div>
          </Transition>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.wiki {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.wiki-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 288px minmax(0, 1fr);
  gap: 16px;
}

.pane {
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ---- 骨架屏 ---- */
.sk-pane {
  padding: 16px;
  gap: 12px;
}

.sk-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 4px;
}

/* ---- 左栏列表 ---- */
.pane-list {
  gap: 12px;
  padding: 14px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-subtle);
  transition:
    border-color var(--dur-micro) var(--ease-out),
    box-shadow var(--dur-micro) var(--ease-out),
    background-color var(--dur-micro) var(--ease-out);
}

.search-box:focus-within {
  border-color: var(--accent);
  background: #fff;
  box-shadow: 0 0 0 3px rgba(91, 91, 214, 0.12);
}

.search-box svg {
  width: 15px;
  height: 15px;
  flex: none;
  color: var(--text-3);
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-1);
  font-size: 13px;
}

.search-input:focus-visible {
  outline: none;
}

.search-input::placeholder {
  color: var(--text-3);
}

.page-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}

.page-item-wrap {
  max-height: 140px;
  margin-bottom: 8px;
}

.page-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 11px 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--dur-micro) var(--ease-out),
    border-color var(--dur-micro) var(--ease-out),
    transform var(--dur-micro) var(--ease-out);
}

.page-item:hover {
  background: var(--bg-subtle);
}

.page-item:active {
  transform: scale(var(--press-scale));
}

.page-item.is-active {
  background: var(--accent-soft);
  border-color: rgba(91, 91, 214, 0.28);
}

.page-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.page-item-title {
  color: var(--text-1);
  font-size: 14px;
  font-weight: 600;
}

.page-item.is-active .page-item-title {
  color: var(--accent-strong);
}

.page-item-summary {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-3);
  font-size: 12px;
  line-height: 1.5;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.page-item-date {
  color: var(--text-3);
  font-size: 11px;
}

.empty-inline {
  padding: 24px 8px;
  color: var(--text-3);
  font-size: 13px;
  text-align: center;
}

/* ---- 右栏阅读区 ---- */
.reader-content {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.reader-head {
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--border);
}

.reader-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.reader-title-row h2 {
  color: var(--text-1);
  font-size: 18px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.reader-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
  color: var(--text-3);
  font-size: 12px;
}

.reader-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 22px 24px;
}

.reader-body > * + * {
  margin-top: 12px;
}

/* 阅读区骨架屏不继承 markdown-body 的间距 */
.reader-content > .reader-body {
  margin-top: 0;
}

@media (max-width: 1080px) {
  .wiki-grid {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }

  .pane-list {
    max-height: 240px;
  }
}
</style>
