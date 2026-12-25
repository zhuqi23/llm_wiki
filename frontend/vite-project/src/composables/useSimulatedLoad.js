import { ref, onMounted, onBeforeUnmount } from 'vue'

/**
 * 视图级模拟加载：首次进入某个视图时展示骨架屏，加载完成后 fade 切换到内容。
 * 模块级 visited 记录保证每个视图只在首次进入时展示骨架屏，避免重复闪烁。
 * 后端接口就绪后，将 start() 内的定时器替换为真实 fetch 即可。
 */
const visited = new Set()

export function useSimulatedLoad(key, delay = 480) {
  const loading = ref(!visited.has(key))
  let timer = null

  function start() {
    loading.value = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      loading.value = false
      visited.add(key)
    }, delay)
  }

  onMounted(() => {
    if (loading.value) start()
  })

  onBeforeUnmount(() => {
    clearTimeout(timer)
  })

  /** 手动重新加载（演示骨架屏） */
  function reload() {
    start()
  }

  return { loading, reload }
}
