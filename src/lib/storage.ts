import type { AppData } from './types'
import { sampleData } from './sampleData'

const STORAGE_KEY = 'focusgrid:v1'

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return sampleData
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return sampleData
    const value = parsed as Partial<AppData>
    if (!Array.isArray(value.subjects) || !Array.isArray(value.tasks) || !Array.isArray(value.sessions) || !value.preferences) return sampleData
    const preferences = value.preferences as AppData['preferences']
    if (!Array.isArray(preferences.studyDays) || !Number.isFinite(preferences.startHour) || !Number.isFinite(preferences.endHour) || !Number.isFinite(preferences.dailyLimit) || !Number.isFinite(preferences.preferredSession)) return sampleData
    const subjectIds = new Set(value.subjects.map(subject => subject.id))
    const taskIds = new Set(value.tasks.map(task => task.id))
    if (!value.subjects.every(subject => subject.id && subject.name) || !value.tasks.every(task => task.id && task.title && subjectIds.has(task.subjectId))) return sampleData
    if (!value.sessions.every(session => session.id && taskIds.has(session.taskId) && subjectIds.has(session.subjectId) && session.date && session.start)) return sampleData
    return value as AppData
  } catch {
    return sampleData
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (error) {
    console.error('FocusGrid could not save local data:', error)
    throw new Error('Browser storage is unavailable or full. Export a backup before continuing.')
  }
}

export function clearStoredData(): void {
  localStorage.removeItem(STORAGE_KEY)
}
