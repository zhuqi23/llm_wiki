<script setup>
import { ref, computed } from 'vue'
import AppSidebar from './components/AppSidebar.vue'
import { NAV_ITEMS } from './navigation'
import { usePageTransition } from './composables/usePageTransition'

const activeId = ref('chat')
const current = computed(
  () => NAV_ITEMS.find((item) => item.id === activeId.value) ?? NAV_ITEMS[0],
)

const { switchTo } = usePageTransition(activeId)

function onNavigate(id) {
  if (typeof id === 'string') switchTo(id)
}
</script>

<template>
  <div class="app-shell">
    <AppSidebar :items="NAV_ITEMS" :active-id="activeId" @select="switchTo" />

    <main class="main">
      <!-- 页面过渡舞台：View Transitions API 只对这里做快照过渡，侧边栏保持静止 -->
      <div class="view-stage">
        <div :key="activeId" class="view-page">
          <header class="page-head">
            <div class="page-head-text">
              <h1>{{ current.title }}</h1>
              <p>{{ current.subtitle }}</p>
            </div>
            <span class="head-tag">
              <i class="status-dot" aria-hidden="true"></i>
              前端原型 · 演示数据
            </span>
          </header>

          <component
            :is="current.component"
            class="view-body"
            @navigate="onNavigate"
          />
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-app);
}

.main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 24px 30px 22px;
}

.view-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  /* View Transitions API 快照名：过渡规则见 styles/motion.css */
  view-transition-name: view-stage;
}

.view-page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 降级路径（不支持 View Transitions API 时）：新页面 fade + 上移进入；
   旧页面退出由 usePageTransition 的 WAAPI 动画完成 */
:global(html:not(.vt-native)) .view-page {
  animation: page-in var(--dur-page) var(--ease-out) both;
}

@keyframes page-in {
  from {
    opacity: 0;
    transform: translateY(var(--enter-y));
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.page-head-text {
  min-width: 0;
}

.page-head h1 {
  color: var(--text-1);
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.3;
}

.page-head p {
  margin-top: 4px;
  color: var(--text-3);
  font-size: 13px;
}

.head-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 28px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #fff;
  color: var(--text-2);
  font-size: 12px;
  box-shadow: var(--shadow-xs);
}

.head-tag .status-dot {
  background: #f59e0b;
}

.view-body {
  flex: 1;
  min-height: 0;
}

@media (max-width: 920px) {
  .main {
    padding: 18px 16px 16px;
  }

  .page-head h1 {
    font-size: 20px;
  }

  .head-tag {
    display: none;
  }
}
</style>
