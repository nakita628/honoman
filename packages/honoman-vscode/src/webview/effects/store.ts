// Where the state of the panel lives. What it holds and how it changes is state.ts; this is
// only the one place that keeps the current value and tells the app when it changes.
import { create } from 'zustand'

import type { Action, State } from '../state.js'
import { initialState, reduce } from '../state.js'

export const usePanel = create<State>(() => initialState)

/** Changes the state by `action`. Every change goes through `reduce` of state.ts. */
export function dispatch(action: Action) {
  usePanel.setState((state) => reduce(state, action), true)
}
