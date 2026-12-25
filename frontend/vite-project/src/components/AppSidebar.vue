<script setup>
import { computed } from 'vue'

const props = defineProps({
  items: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select'])

const activeIndex = computed(() =>
  Math.max(
    0,
    props.items.findIndex((item) => item.id === props.activeId),
  ),
)

const ICONS = {
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
  wiki: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>',
  sources:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
  graph:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="8" r="2.6"/><circle cx="12" cy="18" r="2.6"/><path d="M8.2 7.2 15.6 8.1"/><path d="M7.4 8.2 10.8 15.8"/><path d="M16.6 10.3 13.2 15.8"/></svg>',
  conflicts:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
}
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
          <path d="M9 7h7" />
          <path d="M9 11h5" />
        </svg>
      </span>
      <span class="brand-text">
        <strong>LLM Wiki</strong>
        <span>冲突感知知识库</span>
      </span>
    </div>

    <div class="nav-wrap">
      <p class="nav-label">导航</p>
      <nav
        class="nav"
        :style="{ '--active-index': activeIndex }"
        aria-label="主导航"
      >
        <span class="nav-indicator" aria-hidden="true"></span>
        <button
          v-for="item in items"
          :key="item.id"
          class="nav-item"
          :class="{ 'is-active': item.id === activeId }"
          type="button"
          :aria-current="item.id === activeId ? 'page' : undefined"
          @click="emit('select', item.id)"
        >
          <span class="nav-icon" v-html="ICONS[item.id]" aria-hidden="true"></span>
          <span class="nav-text">{{ item.label }}</span>
          <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
        </button>
      </nav>
    </div>

    <div class="sidebar-foot">
      <span class="foot-dot" aria-hidden="true"></span>
      <span class="foot-text">演示数据模式</span>
      <span class="foot-ver">v0.1</span>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 232px;
  flex: none;
  display: flex;
  flex-direction: column;
  padding: 20px 14px 14px;
  color: #cbd5e1;
  background:
    radial-gradient(120% 55% at 0% 0%, #1c2747 0%, transparent 62%),
    linear-gradient(180deg, #0d1424 0%, #0a101d 100%);
}

/* ---- 品牌 ---- */
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 2px 8px 0;
}

.brand-mark {
  width: 36px;
  height: 36px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 11px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff;
  box-shadow: 0 8px 18px -6px rgba(99, 102, 241, 0.55);
}

.brand-mark svg {
  width: 19px;
  height: 19px;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.brand-text strong {
  color: #f1f5f9;
  font-size: 15px;
  letter-spacing: 0.01em;
}

.brand-text span {
  margin-top: 2px;
  color: #7c8aa5;
  font-size: 11px;
}

/* ---- 导航 ---- */
.nav-wrap {
  flex: 1;
  margin-top: 26px;
}

.nav-label {
  padding: 0 10px 10px;
  color: #5d6b85;
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.nav {
  --item-h: 46px;
  --item-gap: 6px;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--item-gap);
}

/* 选中态滑块：纯 transform 位移 */
.nav-indicator {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: var(--item-h);
  border-radius: 12px;
  background: linear-gradient(135deg, #5b5bd6 0%, #7c3aed 100%);
  box-shadow: 0 10px 22px -8px rgba(91, 91, 214, 0.65);
  transform: translateY(calc(var(--active-index, 0) * (var(--item-h) + var(--item-gap))));
  transition: transform var(--dur-page) var(--ease-out);
  will-change: transform;
}

.nav-item {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: var(--item-h);
  padding: 0 13px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: #93a0b8;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.01em;
  text-align: left;
  transition:
    color var(--dur-micro) var(--ease-out),
    background-color var(--dur-micro) var(--ease-out),
    transform var(--dur-micro) var(--ease-out);
}

.nav-item:hover:not(.is-active) {
  color: #e2e8f0;
  background: rgba(255, 255, 255, 0.055);
}

.nav-item:active {
  transform: scale(var(--press-scale));
}

.nav-item.is-active {
  color: #fff;
}

.nav-item:focus-visible {
  outline: 2px solid #a5b4fc;
  outline-offset: 2px;
}

.nav-icon {
  display: inline-flex;
  width: 18px;
  height: 18px;
  flex: none;
}

.nav-icon :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}

.nav-text {
  flex: 1;
}

.nav-badge {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  transition: background-color var(--dur-micro) var(--ease-out);
}

.nav-item.is-active .nav-badge {
  background: rgba(15, 15, 35, 0.3);
}

/* ---- 底部状态 ---- */
.sidebar-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  color: #8b98b0;
  font-size: 12px;
}

.foot-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.16);
}

.foot-ver {
  margin-left: auto;
  color: #5d6b85;
}

/* ---- 窄屏折叠为图标栏 ---- */
@media (max-width: 920px) {
  .sidebar {
    width: 68px;
    padding: 18px 10px 12px;
    align-items: center;
  }

  .brand {
    padding: 0;
  }

  .brand-text,
  .nav-label,
  .nav-text,
  .foot-text,
  .foot-ver {
    display: none;
  }

  .nav-wrap {
    width: 100%;
    margin-top: 22px;
  }

  .nav-item {
    justify-content: center;
    padding: 0;
  }

  .nav-badge {
    position: absolute;
    top: 7px;
    right: 8px;
    min-width: 8px;
    width: 8px;
    height: 8px;
    padding: 0;
    font-size: 0;
  }

  .sidebar-foot {
    padding: 8px;
    justify-content: center;
  }
}
</style>
