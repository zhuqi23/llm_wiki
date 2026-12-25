<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useSimulatedLoad } from '../composables/useSimulatedLoad'
import SkeletonBlock from '../components/SkeletonBlock.vue'

const { loading, reload } = useSimulatedLoad('chat', 550)

const modes = [
  { id: 'wiki', label: '知识页 RAG' },
  { id: 'raw', label: '仅原始文档' },
]
const mode = ref('wiki')
const modeIndex = computed(() =>
  Math.max(
    0,
    modes.findIndex((m) => m.id === mode.value),
  ),
)

const suggestions = ['系统最大并发是多少？', '存储引擎是什么？', '缓存有效期与失效策略？']

const input = ref('')
const inputRef = ref(null)
const listRef = ref(null)
const messages = ref([])
const thinking = ref(false)
const timers = []
const later = (fn, ms) => timers.push(setTimeout(fn, ms))

const seedMessages = [
  { id: 'seed-1', role: 'user', text: '系统最大并发是多少？存储引擎是什么？' },
  {
    id: 'seed-2',
    role: 'assistant',
    text: '知识页中这两项都存在未消解冲突，以下并列呈现两种说法：① 最大并发：1000（产品技术规范 v1，2026-01-01）与 2000（产品技术规范 v2，2026-03-01，权威级别更高）；② 存储引擎：v1 为 SQLite，v2 改为 PostgreSQL，当前标记为争议中。',
    citations: ['page:concurrency', 'page:storage'],
    conflict: '命中页面存在未消解冲突，回答已并列呈现双方及各自来源',
  },
]

watch(
  loading,
  (isLoading) => {
    if (!isLoading) {
      messages.value = seedMessages.map((m) => ({ ...m }))
      scrollToBottom()
    }
  },
  { immediate: true },
)

function scrollToBottom() {
  nextTick(() => {
    const el = listRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

let seq = 0
function send(text) {
  const content = (typeof text === 'string' ? text : input.value).trim()
  if (!content || loading.value || thinking.value) return
  messages.value.push({ id: `u-${++seq}`, role: 'user', text: content })
  input.value = ''
  thinking.value = true
  scrollToBottom()
  // 演示回复：接入后端后替换为 POST /api/chat
  later(() => {
    thinking.value = false
    messages.value.push({
      id: `a-${++seq}`,
      role: 'assistant',
      text: `（演示回复）已按「${mode.value === 'wiki' ? '知识页 RAG' : '仅原始文档'}」模式检索「${content}」。接入后端 POST /api/chat 后，此处会返回带 [page:slug] 引用与冲突提示的真实回答。`,
      citations: mode.value === 'wiki' ? ['page:index'] : [],
    })
    scrollToBottom()
  }, 700)
}

function useSuggestion(q) {
  input.value = q
  inputRef.value?.focus()
}

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="chat">
    <div class="chat-toolbar">
      <div
        class="segmented"
        :style="{ '--seg-count': modes.length, '--seg-index': modeIndex }"
        role="tablist"
        aria-label="问答模式"
      >
        <span class="seg-thumb" aria-hidden="true"></span>
        <button
          v-for="m in modes"
          :key="m.id"
          class="seg-btn"
          :class="{ 'is-active': mode === m.id }"
          type="button"
          role="tab"
          :aria-selected="mode === m.id"
          @click="mode = m.id"
        >
          {{ m.label }}
        </button>
      </div>
      <button class="btn btn-ghost btn-sm pressable" type="button" @click="reload">
        重新加载
      </button>
    </div>

    <!-- 加载态：骨架屏 shimmer，加载完 fade 切换到真实内容 -->
    <Transition name="fade-swap" mode="out-in">
      <div v-if="loading" key="skeleton" class="chat-skeleton">
        <div class="sk-row is-end">
          <SkeletonBlock width="46%" height="44px" radius="16px" />
        </div>
        <div class="sk-row">
          <SkeletonBlock width="32px" height="32px" circle />
          <div class="sk-col">
            <SkeletonBlock width="74%" height="14px" />
            <SkeletonBlock width="58%" height="14px" />
            <SkeletonBlock width="40%" height="14px" />
          </div>
        </div>
        <div class="sk-row is-end">
          <SkeletonBlock width="38%" height="40px" radius="16px" />
        </div>
        <div class="sk-row">
          <SkeletonBlock width="32px" height="32px" circle />
          <div class="sk-col">
            <SkeletonBlock width="64%" height="14px" />
            <SkeletonBlock width="44%" height="14px" />
          </div>
        </div>
      </div>

      <div v-else key="content" ref="listRef" class="msg-scroll">
        <TransitionGroup name="list" tag="div" class="msg-list">
          <div
            v-for="m in messages"
            :key="m.id"
            class="msg"
            :class="`is-${m.role}`"
          >
            <span v-if="m.role === 'assistant'" class="avatar" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
              </svg>
            </span>
            <div class="bubble">
              <p class="msg-text">{{ m.text }}</p>
              <div v-if="m.conflict" class="conflict-banner">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
                <span>{{ m.conflict }}</span>
              </div>
              <div v-if="m.citations?.length" class="cite-row">
                <span class="cite-label">引用</span>
                <span v-for="c in m.citations" :key="c" class="cite-chip">{{ c }}</span>
              </div>
            </div>
          </div>

          <div v-if="thinking" key="thinking" class="msg is-assistant">
            <span class="avatar" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
              </svg>
            </span>
            <div class="bubble thinking-bubble">
              <span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>
              正在检索知识页…
            </div>
          </div>
        </TransitionGroup>
      </div>
    </Transition>

    <div class="composer-wrap">
      <div class="suggest-row">
        <button
          v-for="q in suggestions"
          :key="q"
          class="suggest-chip pressable"
          type="button"
          :disabled="loading"
          @click="useSuggestion(q)"
        >
          {{ q }}
        </button>
      </div>
      <form class="composer card" @submit.prevent="send()">
        <input
          ref="inputRef"
          v-model="input"
          class="composer-input"
          type="text"
          placeholder="向知识库提问，例如：系统最大并发是多少？"
          :disabled="loading"
        />
        <button
          class="btn btn-primary composer-send pressable"
          type="submit"
          :disabled="!input.trim() || thinking || loading"
        >
          发送
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 19V5" />
            <path d="m5 12 7-7 7 7" />
          </svg>
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}

.chat-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

/* ---- 骨架屏 ---- */
.chat-skeleton {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 8px 4px;
  overflow: hidden;
}

.sk-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.sk-row.is-end {
  justify-content: flex-end;
}

.sk-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
}

/* ---- 消息列表 ---- */
.msg-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 6px 6px 2px;
}

.msg-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.msg.is-user {
  justify-content: flex-end;
}

.avatar {
  width: 32px;
  height: 32px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff;
  box-shadow: 0 6px 14px -6px rgba(99, 102, 241, 0.5);
}

.avatar svg {
  width: 16px;
  height: 16px;
}

.bubble {
  max-width: min(78%, 640px);
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 16px;
  border-top-left-radius: 4px;
  background: #fff;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.7;
  box-shadow: var(--shadow-xs);
}

.msg.is-user .bubble {
  border-color: transparent;
  border-top-left-radius: 16px;
  border-top-right-radius: 4px;
  background: linear-gradient(135deg, #5457d6, #6d5ce7);
  color: #fff;
}

.msg-text {
  white-space: pre-wrap;
  word-break: break-word;
}

.conflict-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 10px;
  padding: 8px 10px;
  border: 1px solid #fecaca;
  border-radius: 10px;
  background: var(--danger-soft);
  color: #b91c1c;
  font-size: 12px;
  line-height: 1.55;
}

.conflict-banner svg {
  width: 14px;
  height: 14px;
  flex: none;
  margin-top: 2px;
}

.cite-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
}

.cite-label {
  color: var(--text-3);
  font-size: 11px;
}

.cite-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-family: var(--font-mono);
  font-size: 11px;
}

.thinking-bubble {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-3);
  font-size: 13px;
}

.typing {
  display: inline-flex;
  gap: 4px;
}

.typing i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
  animation: typing-bounce 1.1s var(--ease-out) infinite;
}

.typing i:nth-child(2) {
  animation-delay: 0.15s;
}

.typing i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes typing-bounce {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  30% {
    transform: translateY(-4px);
    opacity: 1;
  }
}

/* ---- 输入区 ---- */
.composer-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.suggest-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.suggest-chip {
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #fff;
  color: var(--text-2);
  font-size: 12px;
  box-shadow: var(--shadow-xs);
  transition:
    transform var(--dur-micro) var(--ease-out),
    border-color var(--dur-micro) var(--ease-out),
    color var(--dur-micro) var(--ease-out),
    box-shadow var(--dur-micro) var(--ease-out);
}

.suggest-chip:hover:not(:disabled) {
  border-color: rgba(91, 91, 214, 0.45);
  color: var(--accent-strong);
  box-shadow: 0 6px 14px -8px rgba(91, 91, 214, 0.45);
}

.suggest-chip:disabled {
  opacity: 0.55;
}

.composer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 16px;
  border-radius: 16px;
}

.composer-input {
  flex: 1;
  min-width: 0;
  height: 38px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-1);
  font-size: 14px;
}

.composer-input:focus-visible {
  outline: none;
}

.composer-input::placeholder {
  color: var(--text-3);
}

.composer-input:disabled {
  cursor: not-allowed;
}

.composer-send {
  height: 38px;
  padding: 0 16px;
  border-radius: 12px;
}

.composer-send svg {
  width: 15px;
  height: 15px;
}
</style>
