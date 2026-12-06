import type { AppData, Subject, StudyTask, StudySession } from './types'
import { addDays, localDate } from './date'

const today = localDate()
const offsetToDate = (offset: number) => addDays(today, offset)

const subjects: Subject[] = [
  { id: 'sub-cs', name: 'Computer Science', code: 'CS 204', color: '#627d6c', createdAt: today },
  { id: 'sub-math', name: 'Calculus II', code: 'MATH 221', color: '#7f83b5', createdAt: today },
  { id: 'sub-psych', name: 'Psychology', code: 'PSY 101', color: '#d18a65', createdAt: today },
  { id: 'sub-writing', name: 'Academic Writing', code: 'WRIT 110', color: '#bd9a50', createdAt: today },
]

const tasks: StudyTask[] = [
  { id: 'task-algo', title: 'Algorithm analysis problem set', subjectId: 'sub-cs', type: 'Assignment', dueDate: offsetToDate(2), priority: 'High', difficulty: 4, estimateMinutes: 150, completed: false, notes: 'Focus on Big-O proofs and recurrence trees.', createdAt: today },
  { id: 'task-calc', title: 'Integration techniques quiz', subjectId: 'sub-math', type: 'Exam', dueDate: offsetToDate(4), priority: 'High', difficulty: 5, estimateMinutes: 180, completed: false, notes: 'Review substitution, parts, and partial fractions.', createdAt: today },
  { id: 'task-psych', title: 'Memory & cognition reading', subjectId: 'sub-psych', type: 'Reading', dueDate: offsetToDate(5), priority: 'Medium', difficulty: 2, estimateMinutes: 90, completed: false, createdAt: today },
  { id: 'task-essay', title: 'Research essay draft', subjectId: 'sub-writing', type: 'Project', dueDate: offsetToDate(8), priority: 'Medium', difficulty: 3, estimateMinutes: 180, completed: false, notes: 'Draft the argument and structure the sources.', createdAt: today },
  { id: 'task-cs-review', title: 'Data structures flashcards', subjectId: 'sub-cs', type: 'Revision', dueDate: offsetToDate(7), priority: 'Low', difficulty: 2, estimateMinutes: 60, completed: false, createdAt: today },
]

const sessions: StudySession[] = [
  { id: 'session-1', taskId: 'task-algo', subjectId: 'sub-cs', title: 'Algorithm analysis problem set', date: offsetToDate(0), start: '09:30', duration: 50, status: 'planned', locked: false, reason: 'High priority and near deadline' },
  { id: 'session-2', taskId: 'task-calc', subjectId: 'sub-math', title: 'Integration techniques quiz', date: offsetToDate(0), start: '11:00', duration: 50, status: 'planned', locked: false, reason: 'High difficulty; spaced practice' },
  { id: 'session-3', taskId: 'task-psych', subjectId: 'sub-psych', title: 'Memory & cognition reading', date: offsetToDate(1), start: '10:00', duration: 45, status: 'planned', locked: false, reason: 'Short reading block' },
  { id: 'session-4', taskId: 'task-essay', subjectId: 'sub-writing', title: 'Research essay draft', date: offsetToDate(1), start: '13:00', duration: 50, status: 'planned', locked: false, reason: 'Start early to spread project work' },
]

export const sampleData: AppData = {
  subjects,
  tasks,
  sessions,
  preferences: { startHour: 9, endHour: 18, dailyLimit: 180, studyDays: [1, 2, 3, 4, 5, 6], preferredSession: 50 },
  onboardingComplete: true,
}

export function createEmptyData(): AppData {
  return {
    subjects: [], tasks: [], sessions: [],
    preferences: { startHour: 9, endHour: 18, dailyLimit: 180, studyDays: [1, 2, 3, 4, 5], preferredSession: 50 },
    onboardingComplete: true,
  }
}
