<script setup>
import { computed } from 'vue'

/**
 * 骨架屏占位块：shimmer 扫光动画定义在 styles/motion.css 的 .skeleton 中
 */
const props = defineProps({
  width: { type: String, default: '100%' },
  height: { type: String, default: '16px' },
  radius: { type: String, default: '8px' },
  circle: { type: Boolean, default: false },
})

const style = computed(() => ({
  width: props.width,
  height: props.circle ? props.width : props.height,
  borderRadius: props.circle ? '50%' : props.radius,
}))
</script>

<template>
  <span class="skeleton sk-block" :style="style" aria-hidden="true"></span>
</template>

<style scoped>
.sk-block {
  display: block;
  flex: none;
}
</style>
