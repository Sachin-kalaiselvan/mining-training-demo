import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ModuleId = 'inspection' | 'drill' | 'twin' | 'explode'

export type Attempt = {
  id: string
  module: ModuleId
  at: number
  score: number // 0-100
  passed: boolean
  seconds: number
  notes: string[]
}

type State = {
  trainee: string
  attempts: Attempt[]
  seenIntro: boolean
  setTrainee: (n: string) => void
  addAttempt: (a: Omit<Attempt, 'id' | 'at'>) => void
  markIntro: () => void
  reset: () => void
}

export const useProgress = create<State>()(
  persist(
    (set) => ({
      trainee: '',
      attempts: [],
      seenIntro: false,
      setTrainee: (trainee) => set({ trainee }),
      addAttempt: (a) =>
        set((s) => ({
          attempts: [{ ...a, id: Math.random().toString(36).slice(2, 9), at: Date.now() }, ...s.attempts].slice(0, 200),
        })),
      markIntro: () => set({ seenIntro: true }),
      reset: () => set({ attempts: [], seenIntro: false }),
    }),
    { name: 'mine-training-progress-v1' },
  ),
)

export const bestFor = (attempts: Attempt[], m: ModuleId) =>
  attempts.filter((a) => a.module === m).reduce<Attempt | null>((b, a) => (!b || a.score > b.score ? a : b), null)
