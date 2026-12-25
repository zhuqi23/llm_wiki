/**
 * v-reveal 滚动进入动画指令
 * ---------------------------------------------------------------------------
 * 规范（见 styles/motion.css）：
 * - 使用 IntersectionObserver，threshold 0.15
 * - 元素进入视口后 opacity 0→1 + translateY(12px→0)，只触发一次
 * - 同一批进入视口的元素按 70ms 间隔 stagger 依次出现
 * - 延迟通过 CSS 自定义属性 --reveal-order 写入，由 CSS 计算，不逐帧改样式
 *
 * 用法：<div v-reveal>...</div>；传 false 可跳过动画（v-reveal="false"）
 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const MAX_STAGGER_ORDER = 8

let observer = null

function getObserver() {
  if (observer) return observer
  observer = new IntersectionObserver(
    (entries) => {
      let order = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target
        el.style.setProperty('--reveal-order', String(Math.min(order, MAX_STAGGER_ORDER)))
        order += 1
        el.classList.add('is-revealed')
        // 只触发一次，避免来回闪烁
        observer.unobserve(el)
      }
    },
    { threshold: 0.15 },
  )
  return observer
}

export const vReveal = {
  mounted(el, binding) {
    if (
      binding.value === false ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    ) {
      el.classList.add('is-revealed')
      return
    }
    el.classList.add('reveal')
    getObserver().observe(el)
  },
  unmounted(el) {
    if (observer) observer.unobserve(el)
  },
}
