export type Priority = 'Low' | 'Medium' | 'High'
export type Difficulty = 1 | 2 | 3 | 4 | 5
export type SessionStatus = 'planned' | 'completed' | 'missed'

export interface Subject {
  id: string
  name: string
  code: string
  color: string
  createdAt: string
}

export interface StudyTask {
  id: string
  title: string
  subjectId: string
  type: 'Assignment' | 'Exam' | 'Reading' | 'Revision' | 'Project'
  dueDate: string
  priority: Priority
  difficulty: Difficulty
  estimateMinutes: number
  completed: boolean
  notes?: string
  createdAt: string
}

export interface StudySession {
  id: string
  taskId: string
  subjectId: string
  title: string
  date: string
  start: string
  duration: number
  status: SessionStatus
  locked: boolean
  reason?: string
}

export interface Preferences {
  startHour: number
  endHour: number
  dailyLimit: number
  studyDays: number[]
  preferredSession: number
}

export interface AppData {
  subjects: Subject[]
  tasks: StudyTask[]
  sessions: StudySession[]
  preferences: Preferences
  onboardingComplete: boolean
}

export interface UnscheduledTask {
  taskId: string
  title: string
  remainingMinutes: number
  reason: string
}

export interface ScheduleResult {
  sessions: StudySession[]
  unscheduled: UnscheduledTask[]
}
