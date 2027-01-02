import { createApp } from 'vue'
import 'vue-sonner/style.css'
import App from './App.vue'
import './styles/base.css'

import { createPinia } from 'pinia'
import router from './router'
import { preloadAllRouteViews } from './router/views'
import { scheduleLibraryPrefetch } from './services/libraryPrefetch'
import { useAuthStore } from './store/auth'
import { usePreferenceStore } from './store/preference'
import { notifyStartupReady, reportStartupProgress } from './utils/startup'
import { applyTheme } from './utils/theme'

const pinia = createPinia()
const app = createApp(App)

applyTheme()

app.use(pinia)
app.use(router)

const nextPaint = (): Promise<void> =>
  new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

const initApp = () => {
  reportStartupProgress({ stage: 'preference', label: '正在加载界面', percent: 60 })
  usePreferenceStore()
    .fetchPreference()
    .then(() => {
      reportStartupProgress({ stage: 'page', label: '正在准备内容', percent: 72 })
      app.mount('#app')
      // 挂载后立即在后台预热其余页面分包，登录态检查和首屏路由加载期间即可完成
      preloadAllRouteViews()
      // 应用挂载后再检查登录态，确保失效提示的 toast 监听已就绪
      const authStore = useAuthStore()
      reportStartupProgress({ stage: 'auth', label: '正在准备内容', percent: 80 })
      void authStore.ensureReady().then(async () => {
        reportStartupProgress({ stage: 'page', label: '正在准备内容', percent: 92 })
        try {
          await router.push({ name: authStore.isAuthenticated ? 'library-created' : 'finished-download' })
        } finally {
          await nextPaint()
          notifyStartupReady()
          if (authStore.isAuthenticated) {
            const mid = usePreferenceStore().preference['user-info']?.mid
            if (mid) scheduleLibraryPrefetch(mid)
          }
        }
      })
    })
    .catch(error => {
      reportStartupProgress({ stage: 'page', label: '正在准备内容', percent: 95 })
      notifyStartupReady()
      throw error
    })
}

router.isReady().then(() => initApp())
