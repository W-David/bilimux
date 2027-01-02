<template>
  <div
    class="task-status-capsule"
    :class="`is-${tone}`"
    :role="hasProgress ? 'progressbar' : 'status'"
    :aria-label="accessibleLabel"
    :aria-valuemin="hasProgress ? 0 : undefined"
    :aria-valuemax="hasProgress ? 100 : undefined"
    :aria-valuenow="hasProgress ? clamped : undefined">
    <span
      class="task-status-capsule__side task-status-capsule__side--left"
      aria-hidden="true">
      <svg
        v-if="isProgressState"
        class="task-status-capsule__ring"
        viewBox="0 0 24 24">
        <circle
          class="task-status-capsule__ring-track"
          cx="12"
          cy="12"
          r="9.5" />
        <circle
          class="task-status-capsule__ring-value"
          cx="12"
          cy="12"
          r="9.5"
          pathLength="100"
          transform="rotate(-90 12 12)"
          :stroke-dashoffset="100 - clamped" />
      </svg>
      <RefreshCwIcon
        v-else-if="isConvertingState"
        class="task-status-capsule__convert-icon" />
      <component
        :is="icon"
        v-else-if="icon"
        class="task-status-capsule__status-icon" />
    </span>

    <Transition
      name="task-capsule-content"
      mode="out-in">
      <span
        :key="stateKey"
        class="task-status-capsule__label">
        {{ label }}
        <span
          v-if="detail"
          class="task-status-capsule__detail">
          · {{ detail }}
        </span>
      </span>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { computed } from 'vue'
import { RefreshCw as RefreshCwIcon } from '@lucide/vue'

type Tone = 'active' | 'paused' | 'success' | 'danger' | 'muted'

const props = withDefaults(
  defineProps<{
    stateKey: string
    label: string
    detail?: string
    percent?: number | null
    tone?: Tone
    icon?: Component
    busy?: boolean
    ariaLabel?: string
  }>(),
  {
    detail: '',
    percent: null,
    tone: 'active',
    icon: undefined,
    busy: false,
    ariaLabel: ''
  }
)

const clamped = computed(() => {
  if (props.percent == null || !Number.isFinite(props.percent)) return 0
  return Math.min(100, Math.max(0, props.percent))
})

const hasProgress = computed(() => props.percent != null && Number.isFinite(props.percent))
const isProgressState = computed(() => props.stateKey === 'download-downloading')
const isConvertingState = computed(() => props.busy)

const accessibleLabel = computed(() => props.ariaLabel || [props.label, props.detail].filter(Boolean).join(' · '))
</script>

<style scoped>
.task-status-capsule {
  --tone: var(--foreground);
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  flex-shrink: 0;
  height: 24px;
  border: 1px solid rgb(255 255 255 / 8%);
  border-radius: 999px;
  background: var(--card);
  color: var(--foreground);
  transition: color 220ms ease;
}

.task-status-capsule.is-active {
  --tone: var(--foreground);
  color: var(--foreground);
}

.task-status-capsule.is-paused {
  --tone: var(--muted-foreground);
  color: var(--muted-foreground);
}

.task-status-capsule.is-success {
  --tone: var(--foreground);
  color: var(--foreground);
}

.task-status-capsule.is-danger {
  --tone: var(--destructive-soft);
  color: var(--destructive-soft);
}

.task-status-capsule.is-muted {
  --tone: var(--muted-foreground);
  color: var(--muted-foreground);
}

.task-status-capsule__side {
  position: absolute;
  top: 50%;
  display: flex;
  width: 14px;
  height: 14px;
  align-items: center;
  justify-content: center;
  color: var(--tone);
  transform: translateY(-50%);
}

.task-status-capsule__side--left {
  left: 4px;
}

.task-status-capsule__status-icon,
.task-status-capsule__convert-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.task-status-capsule__status-icon,
.task-status-capsule__ring {
  stroke-width: 2;
}

.task-status-capsule__ring {
  display: block;
  width: 14px;
  height: 14px;
  overflow: visible;
  fill: none;
}

.task-status-capsule__ring-track {
  stroke: rgb(255 255 255 / 16%);
  stroke-width: 2.4;
  fill: none;
}

.task-status-capsule__ring-value {
  stroke: var(--tone);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-dasharray: 100;
  fill: none;
  transition: stroke-dashoffset 440ms cubic-bezier(0.22, 1, 0.36, 1);
}

.task-status-capsule__convert-icon {
  color: var(--tone);
  animation: task-capsule-spin 1.8s linear infinite;
}

.task-status-capsule__label {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  padding: 0 9px 0 21px;
  text-align: right;
  overflow: hidden;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}

.task-status-capsule__detail {
  min-width: 0;
  overflow: hidden;
  font-size: 10px;
  font-weight: 400;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.7;
}

.task-capsule-content-enter-active,
.task-capsule-content-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.task-capsule-content-enter-from {
  opacity: 0;
  transform: translateY(4px) scale(0.98);
}

.task-capsule-content-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@keyframes task-capsule-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .task-status-capsule__ring-value {
    transition: none;
  }

  .task-status-capsule__convert-icon {
    animation-duration: 3.6s;
  }

  .task-capsule-content-enter-active,
  .task-capsule-content-leave-active {
    transition: none;
  }
}
</style>
