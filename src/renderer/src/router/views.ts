export const lazyViews = {
  libraryCreated: () => import('@renderer/pages/library/created.vue'),
  libraryFollow: () => import('@renderer/pages/library/follow.vue'),
  libraryCache: () => import('@renderer/pages/library/cache.vue'),
  tasksList: () => import('@renderer/pages/tasks/list.vue'),
  settingNormal: () => import('@renderer/pages/setting/normal.vue'),
  settingConvert: () => import('@renderer/pages/setting/convert.vue'),
  settingDownload: () => import('@renderer/pages/setting/download.vue'),
  settingAbout: () => import('@renderer/pages/About.vue')
} as const

export type LazyViewKey = keyof typeof lazyViews

const ROUTE_VIEWS: Record<string, LazyViewKey[]> = {
  library: ['libraryCreated', 'libraryFollow', 'libraryCache'],
  'library-created': ['libraryCreated'],
  'library-bangumi': ['libraryFollow'],
  'library-cinema': ['libraryFollow'],
  'library-cache': ['libraryCache'],
  tasks: ['tasksList'],
  'tasks-all': ['tasksList'],
  'tasks-active': ['tasksList'],
  'tasks-complete': ['tasksList'],
  prefer: ['settingNormal', 'settingConvert', 'settingDownload', 'settingAbout'],
  'prefer-normal': ['settingNormal'],
  'prefer-convert': ['settingConvert'],
  'prefer-download': ['settingDownload'],
  'prefer-about': ['settingAbout']
}

const loadedViews = new Set<LazyViewKey>()

function loadView(key: LazyViewKey): Promise<void> {
  if (loadedViews.has(key)) return Promise.resolve()
  return lazyViews[key]()
    .then(() => {
      loadedViews.add(key)
    })
    .catch(() => {
      // 预加载失败不阻塞；真正导航时 Vue Router 会重新加载
    })
}

/** 按路由名或分组名预加载对应页面模块（鼠标悬停/聚焦即可调用） */
export function preloadRouteViews(target: string): void {
  const keys = ROUTE_VIEWS[target]
  if (!keys) return
  for (const key of keys) void loadView(key)
}

/** 空闲时预加载全部页面分包，避免首次切换路由时等待动态 import */
export function preloadAllRouteViews(): void {
  for (const key of Object.keys(lazyViews) as LazyViewKey[]) {
    void loadView(key)
  }
}
