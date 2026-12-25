<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useSimulatedLoad } from '../composables/useSimulatedLoad'
import SkeletonBlock from '../components/SkeletonBlock.vue'

const emit = defineEmits(['navigate'])
const { loading, reload } = useSimulatedLoad('graph', 550)

const onlyConflicts = ref(false)
const hideResolved = ref(false)
const selectedId = ref(null)

const RESOLVED_STATUSES = ['auto_resolved', 'merged', 'human_resolved', 'dismissed']
const STATUS_CLS = {
  open: 'badge-danger',
  human_pending: 'badge-danger',
  disputed: 'badge-warn',
  auto_resolved: 'badge-ok',
  merged: 'badge-ok',
  human_resolved: 'badge-ok',
  dismissed: 'badge-neutral',
}

/* ---- 演示图谱数据（接入后来自 GET /api/graph；节点坐标由布局算法计算） ---- */
const nodes = [
  { id: 'source:s1', kind: 'source', label: '产品技术规范 v1', w: 132, h: 38 },
  { id: 'source:s2', kind: 'source', label: '产品技术规范 v2', w: 132, h: 38 },
  { id: 'source:s3', kind: 'source', label: '发布说明（补充）', w: 132, h: 38 },
  { id: 'page:architecture', kind: 'page', pageType: 'topic', label: '系统架构', w: 108, h: 36 },
  { id: 'page:concurrency', kind: 'page', pageType: 'concept', label: '最大并发', w: 108, h: 36 },
  { id: 'page:storage', kind: 'page', pageType: 'concept', label: '存储引擎', w: 108, h: 36 },
  { id: 'page:cache', kind: 'page', pageType: 'concept', label: '缓存策略', w: 108, h: 36 },
  { id: 'page:release', kind: 'page', pageType: 'source_summary', label: '发布说明摘要', w: 124, h: 36 },
]

const edges = [
  { id: 'derived:s1-arch', kind: 'derived', source: 'source:s1', target: 'page:architecture' },
  { id: 'derived:s1-conc', kind: 'derived', source: 'source:s1', target: 'page:concurrency' },
  { id: 'derived:s1-storage', kind: 'derived', source: 'source:s1', target: 'page:storage' },
  { id: 'derived:s2-conc', kind: 'derived', source: 'source:s2', target: 'page:concurrency' },
  { id: 'derived:s3-release', kind: 'derived', source: 'source:s3', target: 'page:release' },
  { id: 'related:arch-conc', kind: 'related', source: 'page:architecture', target: 'page:concurrency' },
  { id: 'related:arch-cache', kind: 'related', source: 'page:architecture', target: 'page:cache' },
  { id: 'related:conc-storage', kind: 'related', source: 'page:concurrency', target: 'page:storage' },
  { id: 'related:conc-release', kind: 'related', source: 'page:concurrency', target: 'page:release' },
  {
    id: 'conflict:c1',
    kind: 'conflict',
    source: 'source:s2',
    target: 'page:concurrency',
    conflict: {
      id: 'cnf_01',
      typeLabel: '数值冲突',
      status: 'human_pending',
      statusLabel: '待人工复核',
      severity: 0.86,
      issue: '最大并发',
      valueA: '1000',
      srcA: '产品技术规范 v1 · 2026-01-01 · 权威 2',
      valueB: '2000',
      srcB: '产品技术规范 v2 · 2026-03-01 · 权威 1',
      strategy: 'escalate_human',
      rule: 'R-HUMAN-01',
      rationale: '严重度 ≥ 0.8 且双方均为高权威来源，按 R-HUMAN-01 升级人工复核，暂不允许自动写入结论。',
    },
  },
  {
    id: 'conflict:c2',
    kind: 'conflict',
    source: 'source:s2',
    target: 'page:storage',
    conflict: {
      id: 'cnf_02',
      typeLabel: '事实矛盾',
      status: 'disputed',
      statusLabel: '争议中',
      severity: 0.64,
      issue: '存储引擎',
      valueA: 'SQLite',
      srcA: '产品技术规范 v1 · 2026-01-01 · 权威 2',
      valueB: 'PostgreSQL',
      srcB: '产品技术规范 v2 · 2026-03-01 · 权威 1',
      strategy: 'keep_both_disputed',
      rule: 'R-DISP-01',
      rationale: '取值互斥但权威与日期证据不足，按 R-DISP-01 保留双方观点并在页面标注各自来源。',
    },
  },
  {
    id: 'conflict:c3',
    kind: 'conflict',
    source: 'source:s2',
    target: 'page:cache',
    conflict: {
      id: 'cnf_03',
      typeLabel: '时效替代',
      status: 'auto_resolved',
      statusLabel: '已自动消解',
      severity: 0.42,
      issue: '缓存有效期',
      valueA: '24h',
      srcA: '产品技术规范 v1 · 2026-01-01 · 权威 2',
      valueB: '12h',
      srcB: '产品技术规范 v2 · 2026-03-01 · 权威 1',
      strategy: 'prefer_newer',
      rule: 'R-TEMP-01',
      rationale: '新来源日期更新，按 R-TEMP-01 采用新值并保留变更历史，冲突边标记为已消解。',
    },
  },
]

const conflictNodeIds = new Set(
  edges.filter((e) => e.kind === 'conflict').flatMap((e) => [e.source, e.target]),
)

const stats = computed(() => ({
  nodes: nodes.length,
  edges: edges.length,
  pending: edges.filter(
    (e) => e.kind === 'conflict' && !RESOLVED_STATUSES.includes(e.conflict.status),
  ).length,
}))

function isResolved(status) {
  return RESOLVED_STATUSES.includes(status)
}

function edgeHidden(kind, status) {
  if (onlyConflicts.value && kind !== 'conflict') return true
  if (hideResolved.value && kind === 'conflict' && isResolved(status)) return true
  return false
}

function nodeHidden(n) {
  return onlyConflicts.value && !conflictNodeIds.has(n.id)
}

const selectedEdge = computed(
  () => edges.find((e) => e.id === selectedId.value) ?? null,
)
const selectedConflict = computed(() => selectedEdge.value?.conflict ?? null)

function statusCls(status) {
  return STATUS_CLS[status] ?? 'badge-neutral'
}

/* ---- 动效令牌：canvas 不继承 CSS 变量，从 motion.css 的 :root 读取 ---- */
function readToken(name, fallback) {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .replace(/\s+/g, ' ')
    .trim()
  return value || fallback
}

const DUR_MICRO = readToken('--dur-micro-slow', '250ms')
const EASE_OUT = readToken('--ease-out', 'cubic-bezier(0.22, 1, 0.36, 1)')
// Cytoscape 的 font-family 校验不接受单引号，去掉后仍是合法字体栈
const FONT_SANS = readToken('--font-sans', 'system-ui, sans-serif').replace(/'/g, '')

/* ---- Cytoscape 样式表（对应旧 SVG 版的视觉与状态） ---- */
const GRAPH_STYLE = [
  {
    selector: 'node',
    style: {
      label: 'data(label)',
      'text-valign': 'center',
      'text-halign': 'center',
      'font-family': FONT_SANS,
      'font-size': 12,
      width: 'data(w)',
      height: 'data(h)',
      'transition-property': 'opacity, border-color, border-width, underlay-opacity',
      'transition-duration': DUR_MICRO,
      'transition-timing-function': EASE_OUT,
    },
  },
  {
    selector: 'node[kind="source"]',
    style: {
      shape: 'round-rectangle',
      'corner-radius': 10,
      'background-color': '#3b4a66',
      'border-color': '#2f3c55',
      'border-width': 1,
      color: '#ffffff',
      'font-weight': 500,
    },
  },
  {
    selector: 'node[kind="page"]',
    style: {
      shape: 'round-rectangle',
      'corner-radius': 18,
      'background-color': '#ffffff',
      'border-color': '#7f8ba3',
      'border-width': 1.4,
      color: '#1d2939',
      'font-weight': 600,
      'underlay-color': '#101828',
      'underlay-opacity': 0,
      'underlay-padding': 4,
    },
  },
  { selector: 'node.type-concept', style: { 'border-color': '#0ea5e9' } },
  { selector: 'node.type-topic', style: { 'border-color': '#10b981' } },
  { selector: 'node.type-source_summary', style: { 'border-color': '#94a3b8' } },
  { selector: 'node.type-entity', style: { 'border-color': '#6366f1' } },
  { selector: 'node.type-index', style: { 'border-color': '#cbd5e1' } },
  {
    selector: 'node[kind="page"].is-hover',
    style: { 'border-width': 2.6, 'underlay-opacity': 0.1 },
  },
  {
    selector: 'edge',
    style: {
      'curve-style': 'bezier',
      'control-point-step-size': 40,
      'line-cap': 'round',
      'transition-property': 'opacity, line-color, width, underlay-opacity',
      'transition-duration': DUR_MICRO,
      'transition-timing-function': EASE_OUT,
    },
  },
  {
    selector: 'edge[kind="derived"]',
    style: {
      'line-color': '#a9b4c6',
      width: 1.4,
      'line-style': 'dashed',
      'line-dash-pattern': [5, 5],
      'target-arrow-shape': 'triangle',
      'target-arrow-color': '#a9b4c6',
      'arrow-scale': 0.7,
    },
  },
  {
    selector: 'edge[kind="related"]',
    style: { 'line-color': '#d4dae5', width: 1.4 },
  },
  {
    selector: 'edge[kind="conflict"]',
    style: {
      'line-color': '#dc2626',
      width: 3,
      'underlay-color': '#dc2626',
      'underlay-opacity': 0,
      'underlay-padding': 5,
    },
  },
  { selector: 'edge[kind="conflict"].is-hover', style: { width: 4.5 } },
  {
    selector: 'edge[kind="conflict"].is-resolved',
    style: {
      width: 2,
      'line-style': 'dashed',
      'line-dash-pattern': [7, 6],
      opacity: 0.75,
    },
  },
  {
    selector: 'edge[kind="conflict"].is-selected',
    style: { width: 5, 'underlay-opacity': 0.18 },
  },
  // 置于末尾并用重复类提升优先级，确保覆盖 is-resolved 的 opacity
  {
    selector: 'node.is-hidden.is-hidden, edge.is-hidden.is-hidden',
    style: { opacity: 0, events: 'no' },
  },
]

/* ---- Cytoscape 实例（普通变量，避免被 Vue 深度代理） ---- */
const cyRef = ref(null)
let cy = null
let resizeObserver = null

function buildElements() {
  return [
    ...nodes.map((n) => ({
      data: { id: n.id, label: n.label, kind: n.kind, w: n.w, h: n.h },
      classes: n.kind === 'page' ? `type-${n.pageType}` : '',
    })),
    ...edges.map((e) => ({
      data: {
        id: e.id,
        source: e.source,
        target: e.target,
        kind: e.kind,
        status: e.conflict?.status,
      },
      classes: e.kind === 'conflict' && isResolved(e.conflict.status) ? 'is-resolved' : '',
    })),
  ]
}

function applyFilters() {
  if (!cy) return
  cy.batch(() => {
    cy.edges().forEach((ele) => {
      const d = ele.data()
      ele.toggleClass('is-hidden', edgeHidden(d.kind, d.status))
      ele.toggleClass('is-selected', d.id === selectedId.value)
    })
    cy.nodes().forEach((ele) => {
      ele.toggleClass('is-hidden', nodeHidden({ id: ele.id() }))
    })
  })
}

async function initCy(container) {
  destroyCy()
  // Cytoscape 体积较大，按需加载，不影响首屏其他视图
  const { default: cytoscape } = await import('cytoscape')
  if (cyRef.value !== container) return // 加载期间已卸载或重新加载
  cy = cytoscape({
    container,
    elements: buildElements(),
    style: GRAPH_STYLE,
    minZoom: 0.5,
    maxZoom: 2.5,
    boxSelectionEnabled: false,
  })

  // 以来源文档为根做广度优先分层：来源一层、知识页一层
  const roots = cy.collection(
    nodes.filter((n) => n.kind === 'source').map((n) => cy.getElementById(n.id)),
  )
  cy.layout({
    name: 'breadthfirst',
    roots,
    directed: false,
    spacingFactor: 1.45,
    avoidOverlap: true,
    nodeDimensionsIncludeLabels: true,
    padding: 36,
    animate: false,
  }).run()

  cy.on('tap', 'node[kind="page"]', () => emit('navigate', 'wiki'))
  cy.on('tap', 'edge[kind="conflict"]', (evt) => {
    const id = evt.target.id()
    selectedId.value = selectedId.value === id ? null : id
  })
  cy.on('tap', (evt) => {
    if (evt.target === cy) selectedId.value = null
  })
  cy.on('mouseover', 'node[kind="page"], edge[kind="conflict"]', (evt) => {
    container.style.cursor = 'pointer'
    evt.target.addClass('is-hover')
  })
  cy.on('mouseout', 'node[kind="page"], edge[kind="conflict"]', (evt) => {
    container.style.cursor = 'default'
    evt.target.removeClass('is-hover')
  })

  resizeObserver = new ResizeObserver(() => {
    if (!cy) return
    cy.resize()
    cy.fit(cy.elements(), 32)
  })
  resizeObserver.observe(container)

  applyFilters()
}

function destroyCy() {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (cy) {
    cy.destroy()
    cy = null
  }
}

// 画布容器随骨架屏 / 内容分支挂载卸载，ref 变化即创建 / 销毁实例
watch(cyRef, (el) => {
  if (el) initCy(el)
  else destroyCy()
})

watch([onlyConflicts, hideResolved, selectedId], applyFilters)

onBeforeUnmount(destroyCy)
</script>

<template>
  <div class="graph">
    <div class="graph-toolbar">
      <div class="toolbar-left">
        <button
          class="chip"
          :class="{ 'is-active': onlyConflicts }"
          type="button"
          :aria-pressed="onlyConflicts"
          @click="onlyConflicts = !onlyConflicts"
        >
          只看冲突
        </button>
        <button
          class="chip"
          :class="{ 'is-active': hideResolved }"
          type="button"
          :aria-pressed="hideResolved"
          @click="hideResolved = !hideResolved"
        >
          隐藏已消解冲突
        </button>
        <button class="btn btn-ghost btn-sm pressable" type="button" @click="reload">
          重新加载
        </button>
      </div>
      <div class="graph-stats">
        <span class="stat-pill"><b>{{ stats.nodes }}</b> 节点</span>
        <span class="stat-pill"><b>{{ stats.edges }}</b> 边</span>
        <span class="stat-pill is-danger"><b>{{ stats.pending }}</b> 未决冲突</span>
      </div>
    </div>

    <Transition name="fade-swap" mode="out-in">
      <!-- 骨架屏 -->
      <div v-if="loading" key="skeleton" class="graph-body">
        <div class="card canvas sk-canvas">
          <SkeletonBlock width="100%" height="100%" radius="0" />
        </div>
        <div class="card side-panel sk-panel">
          <SkeletonBlock width="46%" height="16px" />
          <SkeletonBlock width="100%" height="12px" />
          <SkeletonBlock width="100%" height="64px" radius="12px" />
          <SkeletonBlock width="100%" height="64px" radius="12px" />
          <SkeletonBlock width="80%" height="12px" />
        </div>
      </div>

      <div v-else key="content" class="graph-body">
        <!-- 图谱画布（Cytoscape 渲染） -->
        <div class="card canvas">
          <div
            ref="cyRef"
            class="cy-canvas"
            role="img"
            aria-label="双层知识图谱：来源文档与知识页及其冲突关系"
          ></div>

          <div class="legend">
            <span class="legend-item"><i class="swatch sw-source"></i>来源文档</span>
            <span class="legend-item"><i class="swatch sw-page"></i>知识页</span>
            <span class="legend-item"><i class="swatch sw-derived"></i>派生</span>
            <span class="legend-item"><i class="swatch sw-related"></i>关联</span>
            <span class="legend-item"><i class="swatch sw-conflict"></i>冲突·未决</span>
            <span class="legend-item"><i class="swatch sw-resolved"></i>冲突·已消解</span>
          </div>
          <div class="canvas-hint">
            点击红色冲突边查看详情 · 滚轮缩放 / 拖拽平移 · 点击知识页跳转到 Wiki
          </div>
        </div>

        <!-- 选中冲突详情面板 -->
        <aside class="card side-panel">
          <Transition name="fade-swap" mode="out-in">
            <div v-if="selectedConflict" :key="selectedConflict.id" class="panel-content">
              <header class="panel-head">
                <span class="badge badge-danger">{{ selectedConflict.typeLabel }}</span>
                <span class="badge" :class="statusCls(selectedConflict.status)">
                  {{ selectedConflict.statusLabel }}
                </span>
              </header>
              <h3 class="panel-title">{{ selectedConflict.issue }}</h3>

              <div class="sev">
                <div class="sev-row">
                  <span>严重度</span>
                  <b>{{ selectedConflict.severity.toFixed(2) }}</b>
                </div>
                <div class="sev-track">
                  <span
                    class="sev-fill"
                    :style="{ transform: `scaleX(${selectedConflict.severity})` }"
                  ></span>
                </div>
              </div>

              <div class="value-pair">
                <div class="value-box">
                  <span class="value-label">观点 A</span>
                  <strong>{{ selectedConflict.valueA }}</strong>
                  <span class="value-src">{{ selectedConflict.srcA }}</span>
                </div>
                <div class="value-box is-b">
                  <span class="value-label">观点 B</span>
                  <strong>{{ selectedConflict.valueB }}</strong>
                  <span class="value-src">{{ selectedConflict.srcB }}</span>
                </div>
              </div>

              <dl class="kv">
                <div>
                  <dt>策略</dt>
                  <dd class="mono">{{ selectedConflict.strategy }}</dd>
                </div>
                <div>
                  <dt>命中规则</dt>
                  <dd class="mono">{{ selectedConflict.rule }}</dd>
                </div>
              </dl>

              <p class="panel-reason">{{ selectedConflict.rationale }}</p>

              <button
                class="btn btn-primary panel-btn pressable"
                type="button"
                @click="emit('navigate', 'conflicts')"
              >
                前往冲突页处理
              </button>
            </div>

            <div v-else key="empty" class="panel-content is-empty">
              <div class="panel-empty">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 11V6a2 2 0 0 1 4 0v5" />
                  <path d="M13 11V8a2 2 0 0 1 4 0v3" />
                  <path d="M17 11a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-2a7 7 0 0 1-6-3.4L4 15a2 2 0 0 1 3.4-2l1.6 2" />
                </svg>
                <p>
                  点击图中的<strong>红色冲突边</strong>查看双方声明、来源证据与策略理由。
                </p>
              </div>
            </div>
          </Transition>
        </aside>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.graph {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}

/* ---- 工具栏 ---- */
.graph-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.graph-stats {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #fff;
  color: var(--text-3);
  font-size: 12px;
  box-shadow: var(--shadow-xs);
}

.stat-pill b {
  color: var(--text-1);
  font-weight: 600;
}

.stat-pill.is-danger {
  border-color: #fecaca;
  background: var(--danger-soft);
  color: #b91c1c;
}

.stat-pill.is-danger b {
  color: var(--danger);
}

/* ---- 主体布局 ---- */
.graph-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}

.canvas {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  background: radial-gradient(90% 90% at 50% 0%, #fbfcff 0%, #ffffff 60%);
}

.sk-canvas {
  display: flex;
  min-height: 340px;
}

.sk-canvas :deep(.sk-block) {
  flex: 1;
  height: auto !important;
  min-height: 340px;
}

.cy-canvas {
  position: absolute;
  inset: 0;
}

/* ---- 图例 / 提示 ---- */
.legend {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  max-width: calc(100% - 28px);
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(6px);
  box-shadow: var(--shadow-xs);
  pointer-events: none;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 11px;
}

.swatch {
  display: inline-block;
  width: 18px;
  height: 0;
  flex: none;
}

.sw-source {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: #3b4a66;
}

.sw-page {
  width: 12px;
  height: 12px;
  border: 1.6px solid #0ea5e9;
  border-radius: 50%;
  background: #fff;
}

.sw-derived {
  border-top: 2px dashed #a9b4c6;
}

.sw-related {
  border-top: 2px solid #d4dae5;
}

.sw-conflict {
  border-top: 3px solid var(--danger);
}

.sw-resolved {
  border-top: 2px dashed var(--danger);
}

.canvas-hint {
  position: absolute;
  top: 12px;
  right: 14px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  color: var(--text-3);
  font-size: 11px;
  pointer-events: none;
}

/* ---- 详情面板 ---- */
.side-panel {
  width: 290px;
  flex: none;
  display: flex;
  flex-direction: column;
  padding: 16px;
  overflow-y: auto;
}

.sk-panel {
  gap: 12px;
}

.panel-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-content.is-empty {
  align-items: center;
  justify-content: center;
}

.panel-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.panel-title {
  color: var(--text-1);
  font-size: 16px;
  font-weight: 650;
}

.sev {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sev-row {
  display: flex;
  justify-content: space-between;
  color: var(--text-3);
  font-size: 12px;
}

.sev-row b {
  color: var(--text-1);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.sev-track {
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

.value-pair {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.value-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-subtle);
}

.value-box.is-b {
  border-color: rgba(91, 91, 214, 0.22);
  background: var(--accent-soft);
}

.value-label {
  color: var(--text-3);
  font-size: 11px;
  letter-spacing: 0.04em;
}

.value-box strong {
  color: var(--text-1);
  font-size: 17px;
  font-weight: 650;
  line-height: 1.3;
}

.value-src {
  color: var(--text-3);
  font-size: 11px;
}

.kv {
  display: flex;
  gap: 18px;
}

.kv dt {
  margin-bottom: 2px;
  color: var(--text-3);
  font-size: 11px;
}

.kv dd {
  color: var(--text-1);
  font-size: 12px;
}

.panel-reason {
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.65;
}

.panel-btn {
  width: 100%;
  margin-top: auto;
}

.panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 12px;
  color: var(--text-3);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}

.panel-empty svg {
  width: 26px;
  height: 26px;
  color: #c0c8d6;
}

.panel-empty strong {
  color: var(--danger);
  font-weight: 600;
}

@media (max-width: 1100px) {
  .graph-body {
    flex-direction: column;
  }

  .canvas {
    min-height: 300px;
  }

  .side-panel {
    width: 100%;
    max-height: 220px;
  }
}
</style>
