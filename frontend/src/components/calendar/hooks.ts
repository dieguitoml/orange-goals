import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useContent, useGoals } from '@/services/queries'

/** Opens a content card on the board (on its stage's column). */
export function useOpenCard() {
  const content = useContent()
  const navigate = useNavigate()
  return (id: string) => {
    const card = content.data?.find((c) => c.id === id)
    navigate(`/content?${card ? `stage=${card.stage}&` : ''}card=${id}`)
  }
}

/** goalId → title, for "→ Gimnasio 3 veces por semana" on plan rows. */
export function useGoalTitles() {
  const goals = useGoals()
  return useMemo(() => new Map(goals.data?.map((g) => [g.id, g.title])), [goals.data])
}
