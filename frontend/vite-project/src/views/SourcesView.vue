<script setup>
import { ref, reactive, watch, onBeforeUnmount } from 'vue'
import { useSimulatedLoad } from '../composables/useSimulatedLoad'
import SkeletonBlock from '../components/SkeletonBlock.vue'

const { loading } = useSimulatedLoad('sources', 500)

const AUTHORITY = {
  1: { label: '权威', cls: 'badge-danger' },
  2: { label: '一般', cls: 'badge-info' },
  3: { label: '非正式', cls: 'badge-neutral' },
}

const RUN = {
  queued: { label: '排队中', cls: 'badge-neutral', pulse: true },
  running: { label: '解析中', cls: 'badge-info', pulse: true },
  completed: { label: '已完成', cls: 'badge-ok', pulse: false },
  needs_review: { label: '待复核', cls: 'badge-warn', pulse: false },
}

const seed = [
  {
    id: 'src_01',
    title: '产品技术规范 v1',
    filename: '01-product-spec-v1.md',
    authority: 2,
    effectiveDate: '2026-01-01',
    run: 'completed',
    status: '已生成 3 个知识页（最大值、存储引擎、系统架构）',
    size: '4.2 KB',
  },
  {
    id: 'src_02',
    title: '产品技术规范 v2（含冲突）',
    filename: '02-product-spec-v2-conflicts.md',
    authority: 1,
    effectiveDate: '2026-03-01',
    run: 'needs_review',
    status: '生成 2 条冲突：1 条待人工复核、1 条争议中',
    size: '5.1 KB',
  },
  {
    id: 'src_03',
    title: '发布说明（补充）',
    filename: '03-release-notes-complementary.md',
    authority: 3,
    effectiveDate: '2026-03-10',
    run: 'running',
    status: 'Agent 正在对比已有声明…',
    size: '2.8 KB',
  },
]

const sources = ref([])
const form = reactive({ authority: 2, effectiveDate: '2026-03-15' })
const fileInput = ref(null)
const timers = []
const later = (fn, ms) => timers.push(setTimeout(fn, ms))

watch(
  loading,
  (isLoading) => {
    if (isLoading) return
    sources.value = seed.map((s) => ({ ...s }))
    // 演示：模拟正在处理中的来源稍后完成
    later(() => {
      const s = sources.value.find((x) => x.id === 'src_03')
      if (s && s.run === 'running') {
        s.run = 'completed'
        s.status = '已合并 2 条补充声明（演示模拟）'
      }
    }, 4200)
  },
  { immediate: true },
)

let seq = 0

function pickFile() {
  fileInput.value?.click()
}

function onFilePicked(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  addSource(file)
}

function addSource(file) {
  const id = `src_${String(++seq).padStart(2, '0')}`
  const title = file.name.replace(/\.[^.]+$/, '') || file.name
  const sizeKb = Math.max(1, Math.round(file.size / 1024))
  sources.value.unshift({
    id,
    title,
    filename: file.name,
    authority: form.authority,
    effectiveDate: form.effectiveDate,
    run: 'queued',
    status: '已加入解析队列，等待 Agent 处理…',
    size: `${sizeKb} KB`,
  })
  // 演示流水线状态流转（接入后替换为 POST /api/sources/upload + SSE）
  later(() => {
    const s = sources.value.find((x) => x.id === id)
    if (!s) return
    s.run = 'running'
    s.status = 'Agent 正在解析文档并检测冲突…'
  }, 900)
  later(() => {
    const s = sources.value.find((x) => x.id === id)
    if (!s) return
    s.run = 'completed'
    s.status = '已写入知识页（演示模拟，未调用后端）'
  }, 2400)
}

function removeSource(id) {
  sources.value = sources.value.filter((s) => s.id !== id)
}

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="sources">
    <!-- 上传面板 -->
    <section class="upload-card card">
      <div class="upload-info">
        <span class="upload-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 16V4" />
            <path d="m6 10 6-6 6 6" />
            <path d="M4 20h16" />
          </svg>
        </span>
        <div>
          <h3>上传原始资料</h3>
          <p>
            支持 md / txt / pdf / xlsx / csv，上传后自动入队，由 Agent
            解析、提取声明并增量写入 Wiki。
          </p>
        </div>
      </div>

      <div class="upload-controls">
        <label class="field">
          <span class="field-label">权威级别</span>
          <select v-model.number="form.authority" class="input select">
            <option :value="1">1 · 权威</option>
            <option :value="2">2 · 一般</option>
            <option :value="3">3 · 非正式</option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">生效日期</span>
          <input v-model="form.effectiveDate" class="input date" type="date" />
        </label>
        <button class="btn btn-primary upload-btn pressable" type="button" @click="pickFile">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5Z" />
            <path d="M14 2v6h6" />
          </svg>
          选择文件并上传
        </button>
        <input
          ref="fileInput"
          class="sr-input"
          type="file"
          accept=".md,.txt,.pdf,.xlsx,.csv"
          @change="onFilePicked"
        />
      </div>
    </section>

    <p class="demo-note">
      演示模式：列表与状态为前端模拟数据，接入后端后将对接
      <code>POST /api/sources/upload</code> 与 <code>SSE /api/runs/:id/events</code>。
    </p>

    <Transition name="fade-swap" mode="out-in">
      <!-- 骨架屏 -->
      <div v-if="loading" key="skeleton" class="source-scroll">
        <div class="source-list">
          <div v-for="i in 3" :key="i" class="source-card card">
            <SkeletonBlock width="40px" height="40px" radius="12px" />
            <div class="sk-col">
              <SkeletonBlock width="36%" height="16px" />
              <SkeletonBlock width="60%" height="12px" />
              <SkeletonBlock width="48%" height="12px" />
            </div>
          </div>
        </div>
      </div>

      <div v-else key="content" class="source-scroll">
        <TransitionGroup name="list" tag="div" class="source-list">
          <article v-for="s in sources" :key="s.id" class="source-card card lift">
            <span class="src-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5Z" />
                <path d="M14 2v6h6" />
                <path d="M8 13h8" />
                <path d="M8 17h5" />
              </svg>
            </span>

            <div class="src-main">
              <div class="src-title-row">
                <h3>{{ s.title }}</h3>
                <span class="badge" :class="AUTHORITY[s.authority].cls">
                  {{ AUTHORITY[s.authority].label }}
                </span>
                <span class="badge" :class="RUN[s.run].cls">
                  <i class="status-dot" :class="{ 'is-pulsing': RUN[s.run].pulse }"></i>
                  {{ RUN[s.run].label }}
                </span>
              </div>
              <p class="src-meta">
                <span class="mono">{{ s.filename }}</span>
                <span>生效日期 {{ s.effectiveDate }}</span>
                <span>{{ s.size }}</span>
              </p>
              <p class="src-status">{{ s.status }}</p>
            </div>

            <div class="src-actions">
              <button
                class="btn btn-ghost btn-sm pressable"
                type="button"
                disabled
                title="接入 /api/runs 后可查看 Agent 执行迹"
              >
                执行迹
              </button>
              <button
                class="btn btn-ghost btn-sm pressable src-remove"
                type="button"
                @click="removeSource(s.id)"
              >
                移除
              </button>
            </div>
          </article>
        </TransitionGroup>

        <!-- 空状态：列表删空后 fade 出现，并触发 v-reveal 进入动画 -->
        <Transition name="fade-swap">
          <div v-if="!sources.length" class="empty card" v-reveal>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
            </svg>
            <p>暂无原始资料，上传一份文档开始构建 Wiki</p>
          </div>
        </Transition>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.sources {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

/* ---- 上传面板 ---- */
.upload-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 20px;
  padding: 16px 18px;
}

.upload-info {
  flex: 1;
  min-width: 260px;
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.upload-icon {
  width: 42px;
  height: 42px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--accent-soft);
  color: var(--accent);
}

.upload-icon svg {
  width: 20px;
  height: 20px;
}

.upload-info h3 {
  color: var(--text-1);
  font-size: 15px;
  font-weight: 600;
}

.upload-info p {
  max-width: 520px;
  margin-top: 3px;
  color: var(--text-3);
  font-size: 12px;
  line-height: 1.55;
}

.upload-controls {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  padding-left: 2px;
  color: var(--text-3);
  font-size: 11px;
}

.select {
  width: 108px;
}

.date {
  width: 140px;
}

.upload-btn svg {
  width: 15px;
  height: 15px;
}

.sr-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.demo-note {
  padding: 0 2px;
  color: var(--text-3);
  font-size: 12px;
}

.demo-note code {
  padding: 1px 5px;
  border-radius: 5px;
  background: #e9ecf3;
  color: var(--text-2);
  font-family: var(--font-mono);
  font-size: 11px;
}

/* ---- 列表 ---- */
.source-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 4px 8px 2px;
}

.source-card {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 10px;
  padding: 14px 16px;
  max-height: 170px;
}

.source-list > .source-card.card {
  cursor: default;
}

.source-card.lift {
  cursor: default;
}

.src-icon {
  width: 40px;
  height: 40px;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-subtle);
  color: var(--text-2);
}

.src-icon svg {
  width: 18px;
  height: 18px;
}

.src-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.src-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.src-title-row h3 {
  color: var(--text-1);
  font-size: 14px;
  font-weight: 600;
}

.src-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--text-3);
  font-size: 12px;
}

.src-status {
  color: var(--text-2);
  font-size: 12px;
}

.src-actions {
  flex: none;
  display: flex;
  gap: 8px;
  padding-top: 2px;
}

.src-remove:hover:not(:disabled) {
  border-color: #fecaca;
  background: var(--danger-soft);
  color: var(--danger);
}

/* ---- 骨架屏 ---- */
.sk-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 2px;
}

@media (max-width: 760px) {
  .upload-card {
    align-items: flex-start;
  }

  .src-actions {
    flex-direction: column;
  }
}
</style>
