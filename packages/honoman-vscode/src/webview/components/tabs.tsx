import type { MouseEvent } from 'react'
import { useCallback } from 'react'

type Props<T extends string> = {
  /** The tabs in the order they are drawn, each with its label. */
  readonly tabs: readonly (readonly [name: T, label: string])[]
  readonly active: T
  /** What each tab shows beside its name: how much it holds. */
  readonly counts: { readonly [K in T]: string }
  readonly onSelect: (name: T) => void
}

/** A row of tabs. */
export function Tabs<T extends string>({ tabs, active, counts, onSelect }: Props<T>) {
  // One handler for every tab: the button says which one it is.
  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const tab = tabs.find(([name]) => name === event.currentTarget.value)
      if (tab) onSelect(tab[0])
    },
    [tabs, onSelect],
  )
  return (
    <div className="tabs">
      {tabs.map(([name, label]) => (
        <button
          key={name}
          type="button"
          value={name}
          className={name === active ? 'active' : ''}
          onClick={handleClick}
        >
          {label}
          <span className="count">{counts[name]}</span>
        </button>
      ))}
    </div>
  )
}
