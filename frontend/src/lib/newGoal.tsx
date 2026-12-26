import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { GoalFormSheet } from '@/screens/GoalFormSheet'

const Ctx = createContext<(areaId?: string) => void>(() => {})

/** `useNewGoal()(areaId?)` opens the "New goal" sheet from anywhere. */
export const useNewGoal = () => useContext(Ctx)

export function NewGoalProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; areaId?: string; key: number }>({ open: false, key: 0 })
  const open = useCallback((areaId?: string) => setState((s) => ({ open: true, areaId, key: s.key + 1 })), [])
  return (
    <Ctx.Provider value={open}>
      {children}
      <GoalFormSheet
        key={state.key}
        open={state.open}
        onOpenChange={(o) => setState((s) => ({ ...s, open: o }))}
        defaultAreaId={state.areaId}
      />
    </Ctx.Provider>
  )
}
