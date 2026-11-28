import type { ModuleId } from './store/progress'

export type ModuleInfo = {
  id: ModuleId
  path: string
  phase: string
  title: string
  blurb: string
  minutes: number
  passMark: number
  vr: boolean
}

// ordered the way a shift actually runs
export const MODULES: ModuleInfo[] = [
  {
    id: 'inspection',
    path: '/inspection',
    phase: 'Before the shift',
    title: 'Pre-shift inspection',
    blurb: 'Walk round a 90 t haul truck and find what is wrong with it before it goes anywhere. Faults change every attempt.',
    minutes: 6,
    passMark: 80,
    vr: true,
  },
  {
    id: 'drill',
    path: '/drill',
    phase: 'Underground',
    title: 'Gas alarm and escape',
    blurb: 'Your gas monitor goes off at the face. Put on the self-rescuer and get to the refuge chamber before your air runs out.',
    minutes: 5,
    passMark: 70,
    vr: true,
  },
  {
    id: 'twin',
    path: '/twin',
    phase: 'On the plant',
    title: 'Conveyor digital twin',
    blurb: 'A live model of the main ore conveyor fed by simulated sensors. Spot the developing fault and act before it trips.',
    minutes: 8,
    passMark: 70,
    vr: false,
  },
  {
    id: 'explode',
    path: '/explode',
    phase: 'In the workshop',
    title: 'Slurry pump strip-down',
    blurb: 'Take a centrifugal slurry pump apart piece by piece, see how it runs, then rebuild it in the right order.',
    minutes: 6,
    passMark: 80,
    vr: false,
  },
]

export const moduleById = (id: ModuleId) => MODULES.find((m) => m.id === id)!
