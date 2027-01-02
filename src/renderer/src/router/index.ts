import {
  Library as LibraryIcon,
  ListTodo as ListTodoIcon,
  Settings as SettingsIcon,
  SquarePlay as SquarePlayIcon
} from '@lucide/vue'
import Layout from '@renderer/layout/index.vue'
import Main from '@renderer/layout/Main.vue'
import FinishedIndex from '@renderer/pages/finished/index.vue'
import LibraryIndex from '@renderer/pages/library/index.vue'
import SettingIndex from '@renderer/pages/setting/index.vue'
import { useAuthStore } from '@renderer/store/auth'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'
import { findChildIndex, sectionRecord } from './utils'
import { lazyViews } from './views'

let lastLibraryTabName = 'library-created'
let lastFinishedTabName = 'finished-download'

export function defaultLibraryTabName(): string {
  return lastLibraryTabName
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: Layout,
    children: [
      {
        path: '',
        name: 'main',
        component: Main,
        children: [
          {
            path: 'library',
            name: 'library',
            component: LibraryIndex,
            redirect: () => ({ name: lastLibraryTabName }),
            meta: {
              switchTransition: true,
              menu: { label: '片库', icon: LibraryIcon, description: '收藏、追番与追剧' }
            },
            children: [
              {
                path: 'created',
                name: 'library-created',
                component: lazyViews.libraryCreated,
                meta: {
                  tab: { label: '收藏' }
                }
              },
              {
                path: 'bangumi',
                name: 'library-bangumi',
                component: lazyViews.libraryFollow,
                props: { catalog: 'bangumi' },
                meta: {
                  tab: { label: '追番' }
                }
              },
              {
                path: 'cinema',
                name: 'library-cinema',
                component: lazyViews.libraryFollow,
                props: { catalog: 'cinema' },
                meta: {
                  tab: { label: '追剧' }
                }
              }
            ]
          },
          {
            path: 'finished',
            name: 'finished',
            component: FinishedIndex,
            redirect: () => ({ name: lastFinishedTabName }),
            meta: {
              switchTransition: true,
              menu: { label: '成片', icon: SquarePlayIcon, description: '本地下载与缓存成片' }
            },
            children: [
              {
                path: 'download',
                name: 'finished-download',
                component: lazyViews.finishedView,
                props: { source: 'download' },
                meta: {
                  tab: { label: '下载视频' }
                }
              },
              {
                path: 'cache',
                name: 'finished-cache',
                component: lazyViews.finishedView,
                props: { source: 'cache' },
                meta: {
                  tab: { label: '本地缓存' }
                }
              }
            ]
          },
          {
            path: 'tasks',
            name: 'tasks',
            component: lazyViews.tasksList,
            meta: {
              switchTransition: true,
              menu: { label: '任务', icon: ListTodoIcon, description: '下载与转换任务' }
            }
          },
          {
            path: 'prefer',
            name: 'prefer',
            component: SettingIndex,
            meta: {
              switchTransition: true,
              menu: { label: '设置', icon: SettingsIcon, description: '偏好与账号管理' }
            }
          }
        ]
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

const router = createRouter({
  history: createMemoryHistory(),
  routes
})

router.beforeEach(async to => {
  const authStore = useAuthStore()
  if (to.name === 'library') {
    await authStore.ensureReady()
    return { name: defaultLibraryTabName() }
  }
  return
})

router.afterEach((to, from) => {
  if (to.meta.switchTransition && typeof to.name === 'string') {
    const section = sectionRecord(to)
    if (section?.name === 'library' && to.meta.tab) {
      lastLibraryTabName = to.name
    } else if (section?.name === 'finished' && to.meta.tab) {
      lastFinishedTabName = to.name
    }
  }

  if (to.matched.length < 3 || from.matched.length < 3) {
    return
  }

  const toSection = sectionRecord(to)
  const fromSection = sectionRecord(from)
  const toPageIndex = findChildIndex(to.matched[1], toSection)
  const fromPageIndex = findChildIndex(from.matched[1], fromSection)

  if (
    from.meta.switchTransition &&
    to.meta.switchTransition &&
    toSection?.name &&
    toSection.name === fromSection?.name
  ) {
    const toGroupIndex = findChildIndex(toSection, to.matched[3])
    const fromGroupIndex = findChildIndex(fromSection, from.matched[3])
    to.meta.transition = toGroupIndex >= fromGroupIndex ? 'slide-left' : 'slide-right'
  } else {
    to.meta.transition = toPageIndex >= fromPageIndex ? 'slide-up' : 'slide-down'
  }
})

export default router
