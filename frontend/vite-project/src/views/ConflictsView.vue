<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useSimulatedLoad } from '../composables/useSimulatedLoad'
import SkeletonBlock from '../components/SkeletonBlock.vue'

const { loading, reload } = useSimulatedLoad('conflicts', 500)

const RESOLVED = ['auto_resolved', 'merged', 'human_resolved', 'dismissed']

const STATUS = {
  open: { label: '待处理', cls: 'badge-danger' },
  human_pending: { label: '待人工复核', cls: 'badge-danger' },
  disputed: { label: '争议中', cls: 'badge-warn' },
  auto_resolved: { label: '已自动消解', cls: 'badge-ok' },
  merged: { label: '已合并', cls: 'badge-info' },
  human_resolved: { label: '已人工裁决', cls: 'badge-ok' },
  dismissed: { label: '已忽略', cls: 'badge-neutral' },
}

const filters = [
  { id: 'all', label: '全部' },
  { id: 'human_pending', label: '待人工' },
  { id: 'disputed', label: '争议中' },
  { id: 'resolved', label: '已消解' },
]
const filter = ref('all')
const filterIndex = computed(() =>
  Math.max(
    0,
    filters.findIndex((f) => f.id === filter.value),
  ),
)

/* ---- 演示冲突数据（接入后来自 GET /api/conflicts） ---- */
const seed = [
  {
    id: 'cnf_01',
    type: 'quantitative_conflict',
    typeLabel: '数值冲突',
    severity: 0.86,
    status: 'human_pending',
    strategy: 'escalate_human',
    rule: 'R-HUMAN-01',
    issue: '最大并发',
    a: { value: '1000', source: '产品技术规范 v1', date: '2026-01-01', authority: 2 },
    b: { value: '2000', source: '产品技术规范 v2', date: '2026-03-01', authority: 1 },
    rationale:
      '严重度 ≥ 0.8 且双方均为高权威来源，按 R-HUMAN-01 升级人工复核，暂不允许自动写入结论。',
    time: '2026-03-01 09:12',
  },
  {
    id: 'cnf_02',
    type: 'factual_contradiction',
    typeLabel: '事实矛盾',
    severity: 0.64,
    status: 'disputed',
    strategy: 'keep_both_disputed',
    rule: 'R-DISP-01',
    issue: '存储引擎',
    a: { value: 'SQLite', source: '产品技术规范 v1', date: '2026-01-01', authority: 2 },
    b: { value: 'PostgreSQL', source: '产品技术规范 v2', date: '2026-03-01', authority: 1 },
    rationale:
      '取值互斥但权威与日期证据不足，按 R-DISP-01 保留双方观点并在页面标注各自来源。',
    time: '2026-03-01 09:12',
  },
  {
    id: 'cnf_03',
    type: 'temporal_supersession',
    typeLabel: '时效替代',
    severity: 0.42,
    status: 'auto_resolved',
    strategy: 'prefer_newer',
    rule: 'R-TEMP-01',
    issue: '缓存有效期',
    a: { value: '24h', source: '产品技术规范 v1', date: '2026-01-01', authority: 2 },
    b: { value: '12h', source: '产品技术规范 v2', date: '2026-03-01', authority: 1 },
    rationale: '新来源日期更新，按 R-TEMP-01 采用新值并保留变更历史。',
    time: '2026-03-01 09:12',
  },
  {
    id: 'cnf_04',
    type: 'scope_qualified_conflict',
    typeLabel: '条件限定冲突',
    severity: 0.35,
    status: 'merged',
    strategy: 'qualified_merge',
    rule: 'R-QUAL-01',
    issue: '超时时间',
    a: { value: '30s（标准场景）', source: '产品技术规范 v1', date: '2026-01-01', authority: 2 },
    b: { value: '60s（高负载场景）', source: '产品技术规范 v2', date: '2026-03-01', authority: 1 },
    rationale: '双方限定条件互不重叠，按 R-QUAL-01 带限定条件合并，两条声明均保持 active。',
    time: '2026-03-01 09:12',
  },
]

const conflicts = ref([])
const timers = []

watch(
  loading,
  (isLoading) => {
    if (isLoading) return
    conflicts.value = seed.map((c) => ({ ...c, a: { ...c.a }, b: { ...c.b } }))
  },
  { immediate: true },
)

onBeforeUnmount(() => timers.forEach(clearTimeout))

function matches(c, id) {
  if (id === 'all') return true
  if (id === 'resolved') return RESOLVED.includes(c.status)
  return c.status === id
}

const counts = computed(() =>
  Object.fromEntries(
    filters.map((f) => [f.id, conflicts.value.filter((c) => matches(c, f.id)).length]),
  ),
)

const visible = computed(() =>
  conflicts.value.filter((c) => matches(c, filter.value)),
)

const pendingCount = computed(
  () => conflicts.value.filter((c) => c.status === 'human_pending' || c.status === 'disputed').length,
)

function isActionable(c) {
  return (c.status === 'human_pending' || c.status === 'disputed') && !c.reviewed
}

/** 人工裁决（演示：接入后对接 POST /api/conflicts/:id/resolve） */
function resolve(c, choice) {
  c.reviewed = true
  if (choice === 'a') {
    c.status = 'human_resolved'
    c.strategy = 'prefer_authoritative'
    c.rule = 'human'
    c.result = '人工裁决：采纳观点 A'
  } else if (choice === 'b') {
    c.status = 'human_resolved'
    c.strategy = 'prefer_authoritative'
    c.rule = 'human'
    c.result = '人工裁决：采纳观点 B'
  } else {
    c.status = 'disputed'
    c.strategy = 'keep_both_disputed'
    c.rule = 'human'
    c.result = '人工复核：保留双方争议'
  }
  c.time = '刚刚'
}
</script>

<template>
  <div class="conflicts">
    <div class="conflicts-toolbar">
      <div
        class="segmented"
        :style="{ '--seg-count': filters.length, '--seg-index': filterIndex }"
        role="tablist"
        aria-label="冲突筛选"
      >
        <span class="seg-thumb" aria-hidden="true"></span>
        <button
          v-for="f in filters"
          :key="f.id"
          class="seg-btn"
          :class="{ 'is-active': filter === f.id }"
          type="button"
          role="tab"
          :aria-selected="filter === f.id"
          @click="filter = f.id"
        >
          {{ f.label }}
          <span class="seg-count">{{ counts[f.id] }}</span>
        </button>
      </div>

      <div class="toolbar-right">
        <span class="summary">
          共 <b>{{ conflicts.length }}</b> 条 ·
          <b class="is-danger">{{ pendingCount }}</b> 条待处理
        </span>
        <button class="btn btn-ghost btn-sm pressable" type="button" @click="reload">
          重新加载
        </button>
      </div>
    </div>

    <Transition name="fade-swap" mode="out-in">
      <!-- 骨架屏 -->
      <div v-if="loading" key="skeleton" class="conflict-scroll">
        <div class="conflict-skeleton">
          <div v-for="i in 3" :key="i" class="card sk-card">
            <div class="sk-head">
              <SkeletonBlock width="150px" height="16px" />
              <SkeletonBlock width="72px" height="20px" radius="999px" />
            </div>
            <div class="sk-pair">
              <SkeletonBlock width="100%" height="66px" radius="12px" />
              <SkeletonBlock width="100%" height="66px" radius="12px" />
            </div>
            <SkeletonBlock width="58%" height="12px" />
          </div>
        </div>
      </div>

      <div v-else key="content" class="conflict-scroll">
        <!-- 筛选 / 裁决变化触发 TransitionGroup FLIP：离开项 fade+高度收起，其余项 transform 平滑移动 -->
        <TransitionGroup name="list" tag="div" class="conflict-list">
          <article v-for="c in visible" :key="c.id" class="conflict-card card lift">
            <header class="c-head">
              <div class="c-head-left">
                <h3>{{ c.issue }}</h3>
                <span class="badge badge-accent">{{ c.typeLabel }}</span>
                <span class="badge" :class="STATUS[c.status].cls">
                  {{ STATUS[c.status].label }}
                </span>
              </div>
              <div class="c-head-right">
                <span class="sev-text">严重度 <b>{{ c.severity.toFixed(2) }}</b></span>
                <div class="sev-track">
                  <span
                    class="sev-fill"
                    :style="{ transform: `scaleX(${c.severity})` }"
                  ></span>
                </div>
              </div>
            </header>

            <div class="c-pair">
              <div class="c-value">
                <span class="c-value-label">观点 A</span>
                <strong>{{ c.a.value }}</strong>
                <span class="c-value-src">
                  {{ c.a.source }} · {{ c.a.date }} · 权威 {{ c.a.authority }}
                </span>
              </div>
              <div class="c-value is-b">
                <span class="c-value-label">观点 B</span>
                <strong>{{ c.b.value }}</strong>
                <span class="c-value-src">
                  {{ c.b.source }} · {{ c.b.date }} · 权威 {{ c.b.authority }}
                </span>
              </div>
            </div>

            <p class="c-reason">{{ c.rationale }}</p>

            <footer class="c-foot">
              <div class="c-meta">
                <span class="rule-chip mono">{{ c.rule }}</span>
                <span class="rule-chip mono">{{ c.strategy }}</span>
                <span v-if="c.result" class="result-chip">{{ c.result }}</span>
                <span class="c-time">{{ c.time }}</span>
              </div>
              <div v-if="isActionable(c)" class="c-actions">
                <button
                  class="btn btn-ghost btn-sm pressable"
                  type="button"
                  @click="resolve(c, 'a')"
                >
                  采纳观点 A
                </button>
                <button
                  class="btn btn-ghost btn-sm pressable"
                  type="button"
                  @click="resolve(c, 'b')"
                >
                  采纳观点 B
                </button>
                <button
                  class="btn btn-ghost btn-sm pressable"
                  type="button"
                  @click="resolve(c, 'both')"
                >
                  保留争议
                </button>
              </div>
            </footer>
          </article>
        </TransitionGroup>

        <div v-if="!visible.length" class="empty card" v-reveal>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
          <p>该筛选条件下没有冲突记录</p>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.conflicts {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}

.conflicts-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.summary {
  color: var(--text-3);
  font-size: 12px;
}

.summary b {
  color: var(--text-1);
  font-weight: 600;
}

.summary b.is-danger {
  color: var(--danger);
}

.conflict-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 4px 8px 2px;
}

.conflict-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 12px;
  padding: 16px 18px;
  max-height: 300px;
  cursor: default;
}

.conflict-card.lift {
  cursor: default;
}

/* ---- 卡片头部 ---- */
.c-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.c-head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.c-head-left h3 {
  color: var(--text-1);
  font-size: 15px;
  font-weight: 650;
}

.c-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sev-text {
  color: var(--text-3);
  font-size: 12px;
}

.sev-text b {
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
}

.sev-track {
  width: 84px;
  height: 6px;
  border-radius: 999px;
  background: #eef0f5;
  overflow: hidden;
}

.sev-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f59e0b, #dc2626);
  transform-origin: left center;
  transition: transform var(--dur-page) var(--ease-out);
}

/* ---- 证据对比 ---- */
.c-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.c-value {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-subtle);
}

.c-value.is-b {
  border-color: rgba(91, 91, 214, 0.22);
  background: var(--accent-soft);
}

.c-value-label {
  color: var(--text-3);
  font-size: 11px;
  letter-spacing: 0.04em;
}

.c-value strong {
  color: var(--text-1);
  font-size: 16px;
  font-weight: 650;
  line-height: 1.35;
}

.c-value-src {
  color: var(--text-3);
  font-size: 11px;
}

.c-reason {
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.65;
}

/* ---- 底部信息与操作 ---- */
.c-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.c-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rule-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: #eef0f5;
  color: #475467;
  font-size: 11px;
}

.result-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ok-soft);
  color: var(--ok);
  font-size: 11px;
  font-weight: 600;
}

.c-time {
  margin-left: 2px;
  color: var(--text-3);
  font-size: 11px;
}

.c-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* ---- 骨架屏 ---- */
.conflict-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sk-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
}

.sk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sk-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

@media (max-width: 680px) {
  .c-pair {
    grid-template-columns: 1fr;
  }
}
</style>
