import type { Component } from 'vue'

export type TaskMoreMenuItem = {
  key: string
  label: string
  icon: Component
  danger?: boolean
}
