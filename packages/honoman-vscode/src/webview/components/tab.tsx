import { useCallback } from 'react'

/** A tab: its name, and beside it how much it holds. */
export function Tab<T extends string>({
  name,
  label,
  count,
  active,
  onSelect,
}: {
  readonly name: T
  readonly label: string
  readonly count: string
  readonly active: boolean
  readonly onSelect: (name: T) => void
}) {
  const handleClick = useCallback(() => {
    onSelect(name)
  }, [onSelect, name])
  return (
    <button type="button" className={active ? 'active' : ''} onClick={handleClick}>
      {label}
      <span className="count">{count}</span>
    </button>
  )
}
