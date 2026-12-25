import { nextTick } from 'vue'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 从 motion.css 的 token 中读取时长 / 缓动，保持动效参数单一来源 */
function readToken(name, fallback) {
  if (typeof window === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

/**
 * 页面切换过渡
 * ---------------------------------------------------------------------------
 * 优先使用 View Transitions API（只对右侧内容舞台 .view-stage 做快照过渡，
 * 过渡样式见 styles/motion.css 的 ::view-transition-old/new(view-stage)）；
 * 不支持或用户偏好减少动效时降级：
 *   旧页面 WAAPI fade + scale(0.98) 退出 → 切换状态 → 新页面由 CSS 动画进入
 *   （见 App.vue 中 html:not(.vt-native) .view-page 的 page-in 动画）
 */
export function usePageTransition(activeId) {
  const reduced = prefersReducedMotion()
  const useNative =
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !reduced

  if (useNative) {
    document.documentElement.classList.add('vt-native')
  }

  let switching = false

  async function switchTo(id) {
    if (id === activeId.value || switching) return

    if (useNative) {
      document.startViewTransition(async () => {
        activeId.value = id
        await nextTick()
      })
      return
    }

    // ---- CSS / WAAPI 降级 ----
    switching = true
    try {
      const el = document.querySelector('.view-page')
      if (el && !reduced) {
        const duration = parseFloat(readToken('--dur-micro-slow', '250ms')) || 250
        const easing = readToken('--ease-out', 'cubic-bezier(0.22, 1, 0.36, 1)')
        try {
          await el.animate(
            [
              { opacity: 1, transform: 'scale(1)' },
              { opacity: 0, transform: 'scale(0.98)' },
            ],
            { duration, easing, fill: 'forwards' },
          ).finished
        } catch {
          // 动画被取消时直接切换
        }
      }
      activeId.value = id
      await nextTick()
    } finally {
      switching = false
    }
  }

  return { switchTo }
}
