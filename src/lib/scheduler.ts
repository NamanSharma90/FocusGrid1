import type { Preferences, ScheduleResult, StudySession, StudyTask } from './types'
import { addDays, daysBetween, localDate } from './date'

type SchedulerInput = {
  tasks: StudyTask[]
  existingSessions: StudySession[]
  preferences: Preferences
  subjectNames?: Record<string, string>
  startDate?: string
  horizonDays?: number
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function priorityScore(task: StudyTask, today: string): number {
  const daysLeft = daysBetween(today, task.dueDate)
  const urgency = daysLeft < 0 ? 120 : daysLeft === 0 ? 100 : daysLeft === 1 ? 82 : daysLeft <= 3 ? 65 : daysLeft <= 7 ? 44 : daysLeft <= 14 ? 25 : 12
  const priority = task.priority === 'High' ? 18 : task.priority === 'Medium' ? 9 : 0
  const difficulty = task.difficulty * 3
  const workload = Math.min(task.estimateMinutes / 60, 8) * 1.5
  return urgency + priority + difficulty + workload
}

/**
 * Deterministic priority-based scheduler. Completed and locked sessions are immutable.
 * New work is placed in 30-minute-grid windows, with a 10-minute recovery gap between blocks.
 */
export function generateSchedule(input: SchedulerInput): ScheduleResult {
  const today = input.startDate ?? localDate()
  const horizon = input.horizonDays ?? 7
  const { preferences } = input
  const preserved = input.existingSessions.filter(session => session.status === 'completed' || session.locked)
  const generated: StudySession[] = [...preserved]
  const unscheduled: ScheduleResult['unscheduled'] = []

  const activeTasks = input.tasks.filter(task => !task.completed)
  const reservedByTask = new Map<string, number>()
  for (const session of preserved) {
    reservedByTask.set(session.taskId, (reservedByTask.get(session.taskId) ?? 0) + session.duration)
  }

  const dayUsage = new Map<string, number>()
  const daySessions = new Map<string, StudySession[]>()
  for (const session of preserved) {
    dayUsage.set(session.date, (dayUsage.get(session.date) ?? 0) + session.duration)
    const group = daySessions.get(session.date) ?? []
    group.push(session)
    daySessions.set(session.date, group)
  }

  const taskQueue = activeTasks
    .map(task => {
      const reserved = reservedByTask.get(task.id) ?? 0
      const remaining = Math.max(0, task.estimateMinutes - reserved)
      return { task, remaining, score: priorityScore(task, today) }
    })
    .filter(item => item.remaining > 0)
    .sort((a, b) => b.score - a.score || a.task.dueDate.localeCompare(b.task.dueDate) || a.task.title.localeCompare(b.task.title))

  for (const item of taskQueue) {
    let remaining = item.remaining
    const sessionLength = Math.max(25, Math.min(60, preferences.preferredSession || 50))
    const lastDate = item.task.dueDate < today ? today : item.task.dueDate
    const eligibleDays: string[] = []
    for (let offset = 0; offset < horizon; offset++) {
      const date = addDays(today, offset)
      const jsDay = new Date(`${date}T12:00:00`).getDay()
      if (!preferences.studyDays.includes(jsDay) || date > lastDate) continue
      eligibleDays.push(date)
    }

    // Spread each task over the earliest days with capacity; do not stack all work on one day.
    const perTaskDayUsage = new Map<string, number>()
    while (remaining > 0) {
      let chosen: { date: string; start: number } | null = null
      const chunk = Math.min(sessionLength, remaining, preferences.dailyLimit)
      for (const date of eligibleDays) {
        const used = dayUsage.get(date) ?? 0
        if (used + chunk > preferences.dailyLimit) continue
        const startOfDay = preferences.startHour * 60
        const endOfDay = preferences.endHour * 60
        const occupied = [...(daySessions.get(date) ?? [])].sort((a, b) => a.start.localeCompare(b.start))
        let cursor = startOfDay
        for (const session of occupied) {
          const existingStart = toMinutes(session.start)
          const existingEnd = existingStart + session.duration
          if (cursor + chunk <= existingStart) break
          cursor = Math.max(cursor, existingEnd + 10)
        }
        // Round forward to a half-hour boundary.
        cursor = Math.ceil(cursor / 30) * 30
        if (cursor + chunk <= endOfDay) {
          const spreadPenalty = perTaskDayUsage.get(date) ?? 0
          if (!chosen || spreadPenalty < (perTaskDayUsage.get(chosen.date) ?? 0)) {
            chosen = { date, start: cursor }
          }
        }
      }
      if (!chosen) break

      const reasonParts: string[] = []
      const daysLeft = daysBetween(today, item.task.dueDate)
      if (daysLeft <= 2) reasonParts.push('deadline is close')
      else if (daysLeft <= 7) reasonParts.push('due this week')
      else reasonParts.push('work is spread ahead of the deadline')
      if (item.task.difficulty >= 4) reasonParts.push('challenging material gets a focused block')
      const session: StudySession = {
        id: `auto-${item.task.id}-${chosen.date}-${chosen.start.toString().padStart(4, '0')}`, taskId: item.task.id, subjectId: item.task.subjectId, title: item.task.title,
        date: chosen.date, start: toTime(chosen.start), duration: chunk, status: 'planned', locked: false,
        reason: reasonParts.join('; '),
      }
      generated.push(session)
      const group = daySessions.get(chosen.date) ?? []
      group.push(session)
      daySessions.set(chosen.date, group)
      dayUsage.set(chosen.date, (dayUsage.get(chosen.date) ?? 0) + chunk)
      perTaskDayUsage.set(chosen.date, (perTaskDayUsage.get(chosen.date) ?? 0) + chunk)
      remaining -= chunk
    }

    if (remaining > 0) {
      const totalCapacity = eligibleDays.reduce((sum, date) => sum + Math.max(0, preferences.dailyLimit - (dayUsage.get(date) ?? 0)), 0)
      let reason = item.task.dueDate > addDays(today, horizon - 1)
        ? 'The remaining work does not fit in this 7-day planning window. Plan another block next week or reduce the estimated workload.'
        : 'No conflict-free time slots remain before the deadline.'
      if (eligibleDays.length === 0) reason = item.task.dueDate < today
        ? 'The deadline has passed and no study days are available in this planning window.'
        : 'No available study days fall before this deadline.'
      else if (totalCapacity === 0) reason = 'Daily study-hour limits and existing sessions use all available capacity.'
      else if (eligibleDays.every(date => (dayUsage.get(date) ?? 0) >= preferences.dailyLimit)) reason = 'Daily study limits have been reached. Increase available hours or extend the planning window.'
      unscheduled.push({ taskId: item.task.id, title: item.task.title, remainingMinutes: remaining, reason })
    }
  }

  // Stable, collision-safe order for display. The gap is enforced during placement.
  generated.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  return { sessions: generated, unscheduled }
}

export function hasSessionConflict(sessions: StudySession[]): boolean {
  const groups = new Map<string, StudySession[]>()
  for (const session of sessions.filter(item => item.status !== 'missed')) {
    const group = groups.get(session.date) ?? []
    group.push(session)
    groups.set(session.date, group)
  }
  for (const day of groups.values()) {
    const sorted = [...day].sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
    for (let i = 1; i < sorted.length; i++) {
      const previousEnd = toMinutes(sorted[i - 1].start) + sorted[i - 1].duration
      if (previousEnd + 10 > toMinutes(sorted[i].start)) return true
    }
  }
  return false
}

export function getTaskWorkRemaining(task: StudyTask, sessions: StudySession[]): number {
  const committed = sessions
    .filter(session => session.taskId === task.id && session.status !== 'missed')
    .reduce((sum, session) => sum + session.duration, 0)
  return Math.max(0, task.estimateMinutes - committed)
}

export function schedulerPriorityPreview(tasks: StudyTask[], today = localDate()): Array<{ task: StudyTask; score: number }> {
  return tasks.filter(task => !task.completed).map(task => ({ task, score: priorityScore(task, today) })).sort((a, b) => b.score - a.score)
}
