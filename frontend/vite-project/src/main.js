import { createApp } from 'vue'
import './styles/motion.css'
import './style.css'
import App from './App.vue'
import { vReveal } from './composables/useReveal'

createApp(App).directive('reveal', vReveal).mount('#app')
