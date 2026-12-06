import { useEffect, useMemo, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, CSSProperties, FormEvent, ReactNode } from 'react'
import { Icon } from './components/Icon'
import { addDays, formatDate, localDate, startOfWeek, timeLabel, weekday } from './lib/date'
import { generateSchedule, hasSessionConflict } from './lib/scheduler'
import { loadData, saveData } from './lib/storage'
import type { AppData, Preferences, StudySession, StudyTask, Subject } from './lib/types'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Overview', icon: 'grid' as const },
  { id: 'planner', label: 'My planner', icon: 'calendar' as const },
  { id: 'tasks', label: 'Tasks & exams', icon: 'check-square' as const },
  { id: 'subjects', label: 'Subjects', icon: 'book' as const },
  { id: 'insights', label: 'Progress', icon: 'chart' as const },
  { id: 'timer', label: 'Focus timer', icon: 'timer' as const },
]

const colorOptions = ['#627d6c', '#7f83b5', '#d18a65', '#bd9a50', '#6e9caa', '#9a7c99']
const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`
const totalHours = (minutes: number) => `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)}h`

function Button({ children, variant = 'primary', size = 'md', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }) {
  return <button className={`btn btn-${variant} btn-${size} ${className}`} {...props}>{children}</button>
}

function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'purple' | 'blue' }) {
  return <span className={`pill pill-${tone}`}>{children}</span>
}

function ProgressBar({ value, color = 'var(--green)' }: { value: number; color?: string }) {
  return <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} /></div>
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><Icon name="target" size={22} /></div><strong>{title}</strong><p>{detail}</p>{action}</div>
}

function TaskDialog({ initial, subjects, onClose, onSave }: { initial?: StudyTask; subjects: Subject[]; onClose: () => void; onSave: (task: StudyTask) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? subjects[0]?.id ?? '')
  const [type, setType] = useState<StudyTask['type']>(initial?.type ?? 'Assignment')
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? addDays(localDate(), 3))
  const [priority, setPriority] = useState<StudyTask['priority']>(initial?.priority ?? 'Medium')
  const [difficulty, setDifficulty] = useState<StudyTask['difficulty']>(initial?.difficulty ?? 3)
  const [hours, setHours] = useState(String((initial?.estimateMinutes ?? 120) / 60))
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const estimateMinutes = Math.round(Number(hours) * 60)
    if (!title.trim()) return setError('Add a task title to continue.')
    if (!subjectId) return setError('Create a subject before adding a task.')
    if (!Number.isFinite(estimateMinutes) || estimateMinutes < 25 || estimateMinutes > 1200) return setError('Study time must be between 25 minutes and 20 hours.')
    if (!dueDate) return setError('Choose a due date.')
    onSave({ id: initial?.id ?? uid('task'), title: title.trim(), subjectId, type, dueDate, priority, difficulty, estimateMinutes, completed: initial?.completed ?? false, notes: notes.trim(), createdAt: initial?.createdAt ?? localDate() })
  }
  return <Modal title={initial ? 'Edit task' : 'Add a task'} subtitle="Give the work a clear target. FocusGrid will help fit it into the week." onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <label className="field"><span>Task name</span><input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Review lecture notes" /></label>
      <div className="form-grid">
        <label className="field"><span>Subject</span><select value={subjectId} onChange={e => setSubjectId(e.target.value)}>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="field"><span>Work type</span><select value={type} onChange={e => setType(e.target.value as StudyTask['type'])}>{['Assignment', 'Exam', 'Reading', 'Revision', 'Project'].map(v => <option key={v}>{v}</option>)}</select></label>
      </div>
      <div className="form-grid">
        <label className="field"><span>Due date</span><input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
        <label className="field"><span>Estimated study hours</span><input type="number" min="0.5" max="20" step="0.5" value={hours} onChange={e => setHours(e.target.value)} /></label>
      </div>
      <div className="form-grid">
        <label className="field"><span>Priority</span><select value={priority} onChange={e => setPriority(e.target.value as StudyTask['priority'])}><option>Low</option><option>Medium</option><option>High</option></select></label>
        <label className="field"><span>Difficulty · {difficulty}/5</span><input type="range" min="1" max="5" value={difficulty} onChange={e => setDifficulty(Number(e.target.value) as StudyTask['difficulty'])} /></label>
      </div>
      <label className="field"><span>Notes <small>Optional</small></span><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="What needs extra attention?" /></label>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">{initial ? 'Save changes' : 'Add task'}</Button></div>
    </form>
  </Modal>
}

function SubjectDialog({ initial, onClose, onSave }: { initial?: Subject; onClose: () => void; onSave: (subject: Subject) => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [code, setCode] = useState(initial?.code ?? '')
  const [color, setColor] = useState(initial?.color ?? colorOptions[0])
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError('Enter a subject name.')
    onSave({ id: initial?.id ?? uid('subject'), name: name.trim(), code: code.trim() || name.trim().slice(0, 8).toUpperCase(), color, createdAt: initial?.createdAt ?? localDate() })
  }
  return <Modal title={initial ? 'Edit subject' : 'Add a subject'} subtitle="Keep coursework grouped by class." onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <label className="field"><span>Subject name</span><input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Introduction to Biology" /></label>
      <label className="field"><span>Course code <small>Optional</small></span><input value={code} onChange={e => setCode(e.target.value)} placeholder="BIO 110" /></label>
      <div className="field"><span>Subject colour</span><div className="color-picker">{colorOptions.map(c => <button type="button" key={c} aria-label={`Choose ${c}`} className={`color-dot ${color === c ? 'selected' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}</div></div>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">{initial ? 'Save changes' : 'Add subject'}</Button></div>
    </form>
  </Modal>
}

function SessionDialog({ initial, tasks, onClose, onSave }: { initial?: StudySession; tasks: StudyTask[]; onClose: () => void; onSave: (session: StudySession) => void }) {
  const [taskId, setTaskId] = useState(initial?.taskId ?? tasks[0]?.id ?? '')
  const [date, setDate] = useState(initial?.date ?? localDate())
  const [start, setStart] = useState(initial?.start ?? '14:00')
  const [duration, setDuration] = useState(String(initial?.duration ?? 50))
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const task = tasks.find(t => t.id === taskId)
    const minutes = Number(duration)
    if (!task) return setError('Choose a task for this study session.')
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 180) return setError('Session length must be 15–180 minutes.')
    onSave({ id: initial?.id ?? uid('session'), taskId, subjectId: task.subjectId, title: task.title, date, start, duration: minutes, status: initial?.status ?? 'planned', locked: initial?.locked ?? false, reason: 'Added manually' })
  }
  return <Modal title={initial ? 'Edit study session' : 'Add a study session'} subtitle="Place a focused block into the weekly calendar." onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <label className="field"><span>Task</span><select value={taskId} onChange={e => setTaskId(e.target.value)}>{tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <div className="form-grid"><label className="field"><span>Date</span><input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label className="field"><span>Start time</span><input type="time" value={start} onChange={e => setStart(e.target.value)} /></label></div>
      <label className="field"><span>Duration in minutes</span><input type="number" min="15" max="180" step="5" value={duration} onChange={e => setDuration(e.target.value)} /></label>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Save session</Button></div>
    </form>
  </Modal>
}

function SettingsDialog({ initial, onClose, onSave }: { initial: Preferences; onClose: () => void; onSave: (prefs: Preferences) => void }) {
  const [startHour, setStartHour] = useState(String(initial.startHour))
  const [endHour, setEndHour] = useState(String(initial.endHour))
  const [dailyLimit, setDailyLimit] = useState(String(initial.dailyLimit))
  const [preferredSession, setPreferredSession] = useState(String(initial.preferredSession))
  const [studyDays, setStudyDays] = useState(initial.studyDays)
  const weekDays = [{ value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' }, { value: 4, label: 'Thu' }, { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' }, { value: 0, label: 'Sun' }]
  const toggleDay = (day: number) => setStudyDays(days => days.includes(day) ? days.filter(d => d !== day) : [...days, day])
  const valid = Number(startHour) < Number(endHour) && Number(dailyLimit) >= 30 && Number(dailyLimit) <= 480 && Number(preferredSession) >= 25 && Number(preferredSession) <= 60 && studyDays.length > 0
  return <Modal title="Study preferences" subtitle="Set the hours available for automatic planning." onClose={onClose}>
    <div className="form-stack">
      <div className="form-grid"><label className="field"><span>Start of study day</span><select value={startHour} onChange={e => setStartHour(e.target.value)}>{Array.from({ length: 5 }, (_, i) => i + 8).map(h => <option key={h} value={h}>{timeLabel(`${String(h).padStart(2, '0')}:00`)}</option>)}</select></label><label className="field"><span>End of study day</span><select value={endHour} onChange={e => setEndHour(e.target.value)}>{Array.from({ length: 7 }, (_, i) => i + 14).map(h => <option key={h} value={h}>{timeLabel(`${String(h).padStart(2, '0')}:00`)}</option>)}</select></label></div>
      <label className="field"><span>Daily study limit · {totalHours(Number(dailyLimit))}</span><input type="range" min="30" max="480" step="30" value={dailyLimit} onChange={e => setDailyLimit(e.target.value)} /></label>
      <label className="field"><span>Preferred session length</span><select value={preferredSession} onChange={e => setPreferredSession(e.target.value)}><option value="25">25 minutes</option><option value="40">40 minutes</option><option value="50">50 minutes</option><option value="60">60 minutes</option></select></label>
      <div className="field"><span>Available study days</span><div className="day-picker">{weekDays.map(d => <button type="button" key={d.value} className={studyDays.includes(d.value) ? 'day-chip active' : 'day-chip'} onClick={() => toggleDay(d.value)}>{d.label}</button>)}</div></div>
      {!valid && <p className="form-error">Choose at least one day, a valid time window, and a daily limit of 30 minutes to 8 hours.</p>}
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!valid} onClick={() => onSave({ startHour: Number(startHour), endHour: Number(endHour), dailyLimit: Number(dailyLimit), preferredSession: Number(preferredSession), studyDays })}>Save preferences</Button></div>
    </div>
  </Modal>
}

function Modal({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true"><div className="modal-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>{children}</section></div>
}

function SessionCard({ session, subject, onComplete, onMiss, onEdit, onDelete, onLock }: { session: StudySession; subject?: Subject; onComplete: () => void; onMiss: () => void; onEdit: () => void; onDelete: () => void; onLock: () => void }) {
  return <div className={`session-card ${session.status === 'completed' ? 'session-completed' : ''}`} style={{ '--subject-color': subject?.color ?? '#627d6c' } as CSSProperties}>
    <div className="session-time"><span>{timeLabel(session.start)}</span><small>{session.duration} min</small></div>
    <div className="session-colorbar" />
    <div className="session-info"><strong>{session.title}</strong><span>{subject?.code ?? 'Study block'} · {session.reason ?? (session.locked ? 'Locked session' : 'Study session')}</span></div>
    <div className="session-actions">
      {session.status === 'planned' ? <><button className="tiny-icon success" title="Mark complete" onClick={onComplete}><Icon name="check" size={15} /></button><button className="tiny-icon" title={session.locked ? 'Unlock session' : 'Lock session'} onClick={onLock}><Icon name={session.locked ? 'unlock' : 'lock'} size={14} /></button><button className="tiny-icon" title="More options: edit" onClick={onEdit}><Icon name="edit" size={14} /></button></> : <Pill tone={session.status === 'completed' ? 'green' : 'red'}>{session.status === 'completed' ? 'Done' : 'Missed'}</Pill>}
      {session.status === 'planned' && <button className="tiny-icon muted" title="Mark missed" onClick={onMiss}><Icon name="x" size={14} /></button>}
      <button className="tiny-icon muted" title="Delete session" onClick={onDelete}><Icon name="trash" size={14} /></button>
    </div>
  </div>
}

function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [activePage, setActivePage] = useState('dashboard')
  const [dialog, setDialog] = useState<'task' | 'subject' | 'session' | 'settings' | null>(null)
  const [editingTask, setEditingTask] = useState<StudyTask | undefined>()
  const [editingSubject, setEditingSubject] = useState<Subject | undefined>()
  const [editingSession, setEditingSession] = useState<StudySession | undefined>()
  const [toast, setToast] = useState('')
  const [preview, setPreview] = useState<{ sessions: StudySession[]; unscheduled: { taskId: string; title: string; remainingMinutes: number; reason: string }[]; removedCount: number; label: string } | null>(null)
  const [weekOffset, setWeekOffset] = useState(0)
  const [taskFilter, setTaskFilter] = useState<'All' | 'Open' | 'Completed'>('All')
  const [timerMode, setTimerMode] = useState<'Focus' | 'Short break' | 'Long break'>('Focus')
  const [timerSeconds, setTimerSeconds] = useState(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerCycles, setTimerCycles] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try { saveData(data) } catch (error) { setToast(error instanceof Error ? error.message : 'Could not save data.') }
  }, [data])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!timerRunning) return
    const interval = window.setInterval(() => setTimerSeconds(seconds => Math.max(0, seconds - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  useEffect(() => {
    if (!timerRunning || timerSeconds !== 0) return
    setTimerRunning(false)
    if (timerMode === 'Focus') {
      setTimerCycles(cycles => cycles + 1)
      setToast('Focus session complete. Take a short break.')
    } else setToast('Break complete. Ready for another focus block?')
  }, [timerSeconds, timerRunning, timerMode])

  const today = localDate()
  const subjectById = useMemo(() => Object.fromEntries(data.subjects.map(subject => [subject.id, subject])) as Record<string, Subject>, [data.subjects])
  const taskById = useMemo(() => Object.fromEntries(data.tasks.map(task => [task.id, task])) as Record<string, StudyTask>, [data.tasks])
  const weekStart = addDays(startOfWeek(), weekOffset * 7)
  const weekDates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const currentWeekSessions = data.sessions.filter(session => weekDates.includes(session.date)).sort((a, b) => a.start.localeCompare(b.start))
  const todaySessions = data.sessions.filter(session => session.date === today).sort((a, b) => a.start.localeCompare(b.start))
  const openTasks = data.tasks.filter(task => !task.completed)
  const completedTasks = data.tasks.filter(task => task.completed)
  const upcomingTasks = openTasks.filter(task => task.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4)
  const completedSessionsThisWeek = data.sessions.filter(s => weekDates.includes(s.date) && s.status === 'completed')
  const focusMinutesThisWeek = completedSessionsThisWeek.reduce((sum, session) => sum + session.duration, 0)
  const plannedMinutesThisWeek = data.sessions.filter(s => weekDates.includes(s.date) && s.status === 'planned').reduce((sum, session) => sum + session.duration, 0)
  const completionRate = data.tasks.length ? Math.round(completedTasks.length / data.tasks.length * 100) : 0
  const overdueTasks = openTasks.filter(task => task.dueDate < today)

  function patchData(updater: (current: AppData) => AppData) { setData(current => updater(current)) }
  function openTaskForm(task?: StudyTask) { setEditingTask(task); setDialog('task') }
  function openSubjectForm(subject?: Subject) { setEditingSubject(subject); setDialog('subject') }
  function openSessionForm(session?: StudySession) { setEditingSession(session); setDialog('session') }
  function closeDialog() { setDialog(null); setEditingTask(undefined); setEditingSubject(undefined); setEditingSession(undefined) }

  function saveTask(task: StudyTask) {
    patchData(current => ({ ...current, tasks: current.tasks.some(t => t.id === task.id) ? current.tasks.map(t => t.id === task.id ? task : t) : [...current.tasks, task], sessions: current.sessions.map(session => session.taskId === task.id ? { ...session, title: task.title, subjectId: task.subjectId } : session) }))
    closeDialog(); setToast(editingTask ? 'Task updated.' : 'Task added.')
  }
  function saveSubject(subject: Subject) {
    patchData(current => ({ ...current, subjects: current.subjects.some(s => s.id === subject.id) ? current.subjects.map(s => s.id === subject.id ? subject : s) : [...current.subjects, subject] }))
    closeDialog(); setToast(editingSubject ? 'Subject updated.' : 'Subject added.')
  }
  function deleteSubject(subject: Subject) {
    const linkedTasks = data.tasks.filter(task => task.subjectId === subject.id)
    if (linkedTasks.length) {
      setToast(`Cannot delete ${subject.name}: remove or move its ${linkedTasks.length} linked task${linkedTasks.length === 1 ? '' : 's'} first.`)
      return
    }
    patchData(current => ({ ...current, subjects: current.subjects.filter(s => s.id !== subject.id) }))
    setToast('Subject deleted.')
  }
  function saveSession(session: StudySession) {
    const others = data.sessions.filter(s => s.id !== session.id && s.status !== 'missed')
    const proposed = [...others, session]
    const startMinutes = Number(session.start.slice(0, 2)) * 60 + Number(session.start.slice(3))
    if (startMinutes < data.preferences.startHour * 60 || startMinutes + session.duration > data.preferences.endHour * 60) { setToast('Choose a time inside the available study window.'); return }
    const usedMinutes = others.filter(s => s.date === session.date).reduce((sum, s) => sum + s.duration, 0)
    if (usedMinutes + session.duration > data.preferences.dailyLimit) { setToast('That session would exceed the daily study limit.'); return }
    if (hasSessionConflict(proposed)) { setToast('That time overlaps another session or leaves less than a 10-minute recovery break.'); return }
    patchData(current => ({ ...current, sessions: current.sessions.some(s => s.id === session.id) ? current.sessions.map(s => s.id === session.id ? session : s) : [...current.sessions, session] }))
    closeDialog(); setToast(editingSession ? 'Session updated.' : 'Study session added.')
  }
  function toggleTask(task: StudyTask) {
    const completed = !task.completed
    patchData(current => ({ ...current, tasks: current.tasks.map(t => t.id === task.id ? { ...t, completed } : t), sessions: completed ? current.sessions.filter(session => session.taskId !== task.id || session.status === 'completed') : current.sessions }))
    setToast(completed ? 'Task marked complete.' : 'Task reopened.')
  }
  function deleteTask(task: StudyTask) {
    patchData(current => ({ ...current, tasks: current.tasks.filter(t => t.id !== task.id), sessions: current.sessions.filter(s => s.taskId !== task.id) }))
    setToast('Task and related study sessions deleted.')
  }
  function mutateSession(session: StudySession, changes: Partial<StudySession>) {
    patchData(current => ({ ...current, sessions: current.sessions.map(s => s.id === session.id ? { ...s, ...changes } : s) }))
  }
  function completeSession(session: StudySession) {
    mutateSession(session, { status: 'completed' })
    const allForTask = data.sessions.filter(s => s.taskId === session.taskId && s.id !== session.id && s.status === 'completed').reduce((sum, s) => sum + s.duration, session.duration)
    const task = taskById[session.taskId]
    if (task && allForTask >= task.estimateMinutes) patchData(current => ({ ...current, tasks: current.tasks.map(t => t.id === task.id ? { ...t, completed: true } : t) }))
    setToast('Nice work — study block completed.')
  }
  function removeSession(session: StudySession) {
    patchData(current => ({ ...current, sessions: current.sessions.filter(s => s.id !== session.id) }))
    setToast('Study session removed.')
  }
  function startOptimization(label: string) {
    const result = generateSchedule({ tasks: data.tasks, existingSessions: data.sessions, preferences: data.preferences, startDate: today, horizonDays: 7 })
    const replaced = data.sessions.filter(session => session.status === 'planned' && !session.locked).length
    setPreview({ ...result, removedCount: replaced, label })
  }
  function applySchedule() {
    if (!preview) return
    patchData(current => ({ ...current, sessions: preview.sessions }))
    setToast(`${preview.label} applied. ${preview.sessions.filter(s => s.status === 'planned').length} planned blocks are on the calendar.`)
    setPreview(null)
    setActivePage('planner')
  }
  function savePreferences(preferences: Preferences) {
    patchData(current => ({ ...current, preferences }))
    closeDialog(); setToast('Study preferences saved. Run Optimize My Week to update the calendar.')
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'FocusGrid', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a'); link.href = url; link.download = `focusgrid-backup-${today}.json`; link.click(); URL.revokeObjectURL(url)
    setToast('Backup downloaded.')
  }
  async function importBackup(file?: File) {
    if (!file) return
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const candidate = parsed && typeof parsed === 'object' && 'data' in parsed ? (parsed as { data: AppData }).data : parsed as AppData
      if (!candidate || !Array.isArray(candidate.subjects) || !Array.isArray(candidate.tasks) || !Array.isArray(candidate.sessions) || !candidate.preferences) throw new Error('The selected file is not a valid FocusGrid backup.')
      const subjectIds = new Set(candidate.subjects.map(subject => subject.id))
      const taskIds = new Set(candidate.tasks.map(task => task.id))
      const prefs = candidate.preferences
      if (!candidate.subjects.every(subject => subject.id && subject.name) || !candidate.tasks.every(task => task.id && task.title && subjectIds.has(task.subjectId)) || !candidate.sessions.every(session => session.id && taskIds.has(session.taskId) && subjectIds.has(session.subjectId) && session.date && session.start)) throw new Error('The backup contains incomplete records or tasks/sessions linked to missing records.')
      if (!Array.isArray(prefs.studyDays) || !prefs.studyDays.every(day => Number.isInteger(day) && day >= 0 && day <= 6) || !Number.isFinite(prefs.startHour) || !Number.isFinite(prefs.endHour) || prefs.startHour >= prefs.endHour || !Number.isFinite(prefs.dailyLimit) || prefs.dailyLimit < 30 || prefs.dailyLimit > 480 || !Number.isFinite(prefs.preferredSession) || prefs.preferredSession < 25 || prefs.preferredSession > 60) throw new Error('The backup contains invalid study preferences.')
      if (hasSessionConflict(candidate.sessions)) throw new Error('The backup contains overlapping sessions or sessions without a 10-minute recovery gap.')
      setData(candidate); setToast('Backup imported successfully.')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Could not import this backup.') }
    finally { if (fileInputRef.current) fileInputRef.current.value = '' }
  }
  function setPage(page: string) { setActivePage(page) }

  const sessionsForDate = (date: string) => currentWeekSessions.filter(session => session.date === date).sort((a, b) => a.start.localeCompare(b.start))
  const getTaskTone = (task: StudyTask) => task.priority === 'High' ? 'red' : task.priority === 'Medium' ? 'amber' : 'neutral'

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><span /><span /><span /><span /></div><span>focus<span className="brand-light">grid</span></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="main-nav">{NAV_ITEMS.map(item => <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}><Icon name={item.icon} size={18} /><span>{item.label}</span>{item.id === 'tasks' && openTasks.length > 0 && <em>{openTasks.length}</em>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="sidebar-tip"><div className="tip-icon"><Icon name="sparkles" size={17} /></div><strong>A little progress adds up.</strong><p>Small, consistent sessions beat last-minute cramming.</p><button onClick={() => setPage('planner')}>View weekly plan <Icon name="arrow-up-right" size={14} /></button></div>
        <button className="nav-item" onClick={() => setDialog('settings')}><Icon name="settings" size={18} /><span>Study preferences</span></button>
        <div className="profile-row"><div className="avatar">S</div><div><strong>Student workspace</strong><span>Personal study space</span></div><button className="icon-btn small" title="Export backup" onClick={exportBackup}><Icon name="download" size={16} /></button></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><div className="brand-mark"><span /><span /><span /><span /></div>focus<span>grid</span></div><div className="breadcrumb"><span>Workspace</span><i>/</i><strong>{NAV_ITEMS.find(item => item.id === activePage)?.label ?? 'Overview'}</strong></div><div className="topbar-right"><span className="today-chip"><Icon name="calendar" size={15} /> {formatDate(today, { weekday: 'short', month: 'short', day: 'numeric' })}</span><Button size="sm" onClick={() => openTaskForm()}><Icon name="plus" size={16} /> Add task</Button></div></header>
      <div className="page-wrap">
        {activePage === 'dashboard' && <>
          <section className="welcome-row"><div><div className="eyebrow">{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>A clearer path to <em>getting it done.</em></h1><p>Make room for focused work, one session at a time.</p></div><div className="welcome-actions"><Button variant="secondary" onClick={() => { setActivePage('planner'); startOptimization('Optimized week') }}><Icon name="sparkles" size={16} /> Optimize week</Button><Button onClick={() => openSessionForm()}><Icon name="calendar-plus" size={16} /> Add session</Button></div></section>
          <section className="stats-grid">
            <div className="stat-card"><div className="stat-head"><span>Focused this week</span><span className="stat-icon green"><Icon name="clock" /></span></div><div className="stat-value">{totalHours(focusMinutesThisWeek)}</div><div className="stat-foot"><span className="stat-soft">{totalHours(plannedMinutesThisWeek)} still planned</span><span className="mini-sparkline"><i /><i /><i /><i /><i /><i /><i /></span></div></div>
            <div className="stat-card"><div className="stat-head"><span>Tasks completed</span><span className="stat-icon purple"><Icon name="check-square" /></span></div><div className="stat-value">{completedTasks.length}<small> / {data.tasks.length}</small></div><div className="stat-foot"><span className="stat-soft">{completionRate}% overall completion</span><div className="stat-progress"><ProgressBar value={completionRate} color="#817eb5" /></div></div></div>
            <div className="stat-card"><div className="stat-head"><span>Study consistency</span><span className="stat-icon amber"><Icon name="flame" /></span></div><div className="stat-value">{focusMinutesThisWeek > 0 ? 'On track' : 'Ready'} </div><div className="stat-foot"><span className="stat-soft">{completedSessionsThisWeek.length} focused blocks this week</span><span className="stat-trend">Keep going</span></div></div>
            <div className="stat-card"><div className="stat-head"><span>Open deadlines</span><span className="stat-icon coral"><Icon name="target" /></span></div><div className="stat-value">{openTasks.length}</div><div className="stat-foot"><span className="stat-soft">{overdueTasks.length ? `${overdueTasks.length} need attention` : 'Nothing overdue'}</span>{overdueTasks.length > 0 && <span className="stat-alert">Review</span>}</div></div>
          </section>
          <section className="dashboard-grid">
            <div className="panel today-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR DAY</div><h2>Today's focus</h2></div><button className="text-link" onClick={() => setActivePage('planner')}>Full calendar <Icon name="arrow-up-right" size={14} /></button></div>
              {todaySessions.length ? <div className="session-list">{todaySessions.map(session => <SessionCard key={session.id} session={session} subject={subjectById[session.subjectId]} onComplete={() => completeSession(session)} onMiss={() => { mutateSession(session, { status: 'missed' }); setToast('Session marked missed. Replan to find a new slot.') }} onEdit={() => openSessionForm(session)} onDelete={() => removeSession(session)} onLock={() => { mutateSession(session, { locked: !session.locked }); setToast(session.locked ? 'Session unlocked.' : 'Session locked in place.') }} />)}</div> : <EmptyState title="A little breathing room" detail="No study sessions planned for today." action={<Button size="sm" onClick={() => openSessionForm()}>Add a session</Button>} />}
              <div className="today-footer"><span><span className="dot green-dot" /> Completed sessions stay saved</span><span>{todaySessions.filter(s => s.status === 'completed').length}/{todaySessions.length} complete</span></div>
            </div>
            <div className="panel deadlines-panel"><div className="panel-heading"><div><div className="eyebrow">STAY AHEAD</div><h2>Coming up</h2></div><button className="icon-btn" title="View all tasks" onClick={() => setActivePage('tasks')}><Icon name="arrow-up-right" /></button></div>
              {upcomingTasks.length ? <div className="deadline-list">{upcomingTasks.map(task => <div className="deadline-item" key={task.id}><div className="deadline-date"><strong>{new Date(`${task.dueDate}T12:00:00`).getDate()}</strong><span>{formatDate(task.dueDate, { month: 'short' })}</span></div><div className="deadline-copy"><strong>{task.title}</strong><span>{subjectById[task.subjectId]?.code ?? 'Untitled subject'} · {task.type}</span></div><Pill tone={getTaskTone(task)}>{task.priority}</Pill></div>)}</div> : <EmptyState title="All caught up" detail="No upcoming deadlines. Add a task whenever something comes up." />}
              <button className="deadline-add" onClick={() => openTaskForm()}><Icon name="plus" size={15} /> Add another deadline</button>
            </div>
          </section>
          <section className="panel week-strip-panel"><div className="panel-heading"><div><div className="eyebrow">THE BIG PICTURE</div><h2>This week at a glance</h2></div><button className="text-link" onClick={() => setActivePage('planner')}>Open planner <Icon name="arrow-up-right" size={14} /></button></div><div className="week-strip">{Array.from({ length: 7 }, (_, i) => { const date = addDays(startOfWeek(), i); const daySessions = data.sessions.filter(s => s.date === date); const done = daySessions.filter(s => s.status === 'completed').length; const total = daySessions.length; return <button key={date} className={`week-day ${date === today ? 'current' : ''}`} onClick={() => { setWeekOffset(Math.floor((new Date(`${date}T12:00:00`).getTime() - new Date(`${startOfWeek()}T12:00:00`).getTime()) / (7 * 86400000))); setActivePage('planner') }}><span>{weekday(date)}</span><strong>{new Date(`${date}T12:00:00`).getDate()}</strong><div className="week-day-dots">{Array.from({ length: Math.min(total, 4) }, (_, j) => <i key={j} className={j < done ? 'done' : ''} />)}</div></button> })}</div></section>
        </>}

        {activePage === 'planner' && <>
          <section className="page-title-row"><div><div className="eyebrow">PLAN WITH INTENTION</div><h1>Weekly planner</h1><p>Make a realistic plan, then let the week unfold.</p></div><div className="title-actions"><Button variant="secondary" onClick={() => setDialog('settings')}><Icon name="settings" size={16} /> Availability</Button><Button variant="secondary" onClick={() => startOptimization('Replanned week')}><Icon name="refresh" size={16} /> Replan week</Button><Button onClick={() => openSessionForm()}><Icon name="plus" size={16} /> Add session</Button></div></section>
          <section className="panel calendar-panel"><div className="calendar-toolbar"><div className="calendar-range"><button className="icon-btn" onClick={() => setWeekOffset(offset => offset - 1)} aria-label="Previous week"><Icon name="chevron-left" /></button><h2>{formatDate(weekStart, { month: 'long', day: 'numeric' })} <span>—</span> {formatDate(addDays(weekStart, 6), { month: 'long', day: 'numeric', year: 'numeric' })}</h2><button className="icon-btn" onClick={() => setWeekOffset(offset => offset + 1)} aria-label="Next week"><Icon name="chevron-right" /></button><button className="today-link" onClick={() => setWeekOffset(0)}>Today</button></div><div className="calendar-legend"><span><i className="legend-dot" /> Planned</span><span><i className="legend-dot completed" /> Completed</span><span><i className="legend-dot locked" /> Locked</span></div></div>
            <div className="calendar-grid"><div className="calendar-time-column"><div className="calendar-day-head" /><div className="time-labels">{Array.from({ length: 12 }, (_, i) => <div key={i}>{timeLabel(`${String(i + 8).padStart(2, '0')}:00`)}</div>)}</div></div>{weekDates.map(date => <div className={`calendar-day-column ${date === today ? 'today-column' : ''}`} key={date}><div className="calendar-day-head"><span>{weekday(date)}</span><strong>{new Date(`${date}T12:00:00`).getDate()}</strong></div><div className="calendar-slots">{Array.from({ length: 12 }, (_, i) => <div className="calendar-hour-line" key={i} />)}{sessionsForDate(date).map(session => { const subject = subjectById[session.subjectId]; const top = (Number(session.start.slice(0, 2)) - 8) * 60 + Number(session.start.slice(3)); const duration = Math.max(35, session.duration); return <div className={`calendar-event ${session.status === 'completed' ? 'is-completed' : ''} ${session.status === 'missed' ? 'is-missed' : ''} ${session.locked ? 'is-locked' : ''}`} key={session.id} style={{ top: `${top}px`, height: `${Math.max(42, duration)}px`, '--subject-color': subject?.color ?? '#627d6c' } as CSSProperties} title={`${session.title} · ${timeLabel(session.start)}`}><strong>{session.title}</strong><span>{timeLabel(session.start)} · {session.duration}m</span><div className="calendar-event-actions">{session.status === 'planned' && <button onClick={() => { mutateSession(session, { locked: !session.locked }); setToast(session.locked ? 'Session unlocked.' : 'Session locked in place.') }} aria-label={session.locked ? `Unlock ${session.title}` : `Lock ${session.title}`}><Icon name={session.locked ? 'unlock' : 'lock'} size={12} /></button>}<button onClick={() => openSessionForm(session)} aria-label={`Edit ${session.title}`}><Icon name="edit" size={12} /></button><button onClick={() => removeSession(session)} aria-label={`Delete ${session.title}`}><Icon name="trash" size={12} /></button></div></div> })}</div></div>)}</div>
            <div className="calendar-foot"><span><Icon name="coffee" size={15} /> Short recovery gaps are built between generated sessions.</span><span>{currentWeekSessions.length} sessions scheduled</span></div>
          </section>
          <section className="planner-bottom-grid"><div className="panel"><div className="panel-heading"><div><div className="eyebrow">SCHEDULING ENGINE</div><h2>Make the week work</h2></div><div className="planner-orb"><Icon name="sparkles" /></div></div><p className="panel-description">FocusGrid ranks work by urgency, difficulty, and workload, then places focused blocks into available time without overlaps.</p><div className="algorithm-steps"><div><b>01</b><span><strong>Prioritize</strong><small>Deadlines, difficulty and effort</small></span></div><div><b>02</b><span><strong>Distribute</strong><small>Split large work into focused blocks</small></span></div><div><b>03</b><span><strong>Protect</strong><small>Completed and locked sessions stay put</small></span></div></div><Button onClick={() => startOptimization('Optimized week')}><Icon name="sparkles" size={16} /> Optimize my week</Button></div><div className="panel capacity-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR CAPACITY</div><h2>Study availability</h2></div><button className="icon-btn" onClick={() => setDialog('settings')}><Icon name="edit" /></button></div><div className="capacity-big">{totalHours(data.preferences.dailyLimit)}<span> per day max</span></div><div className="capacity-row"><span>Study window</span><strong>{timeLabel(`${String(data.preferences.startHour).padStart(2, '0')}:00`)} – {timeLabel(`${String(data.preferences.endHour).padStart(2, '0')}:00`)}</strong></div><div className="capacity-row"><span>Study days</span><strong>{data.preferences.studyDays.length} days / week</strong></div><div className="capacity-row"><span>Preferred session</span><strong>{data.preferences.preferredSession} minutes</strong></div><button className="text-link capacity-link" onClick={() => setDialog('settings')}>Adjust availability <Icon name="arrow-up-right" size={14} /></button></div></section>
        </>}

        {activePage === 'tasks' && <>
          <section className="page-title-row"><div><div className="eyebrow">KEEP THE IMPORTANT THINGS MOVING</div><h1>Tasks & exams</h1><p>Every deadline starts with a manageable next step.</p></div><Button onClick={() => openTaskForm()}><Icon name="plus" size={16} /> Add task</Button></section>
          <section className="task-summary-row"><div className="task-summary"><span className="summary-icon green"><Icon name="check-square" /></span><div><strong>{openTasks.length}</strong><span>Open tasks</span></div></div><div className="task-summary"><span className="summary-icon purple"><Icon name="check" /></span><div><strong>{completedTasks.length}</strong><span>Completed</span></div></div><div className="task-summary"><span className="summary-icon coral"><Icon name="alert" /></span><div><strong>{overdueTasks.length}</strong><span>Overdue</span></div></div></section>
          <section className="panel tasks-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR COURSEWORK</div><h2>All tasks <span className="count-badge">{data.tasks.length}</span></h2></div><div className="filter-tabs">{(['All', 'Open', 'Completed'] as const).map(filter => <button key={filter} className={taskFilter === filter ? 'selected' : ''} onClick={() => setTaskFilter(filter)}>{filter}</button>)}</div></div>
            {data.tasks.filter(task => taskFilter === 'All' || (taskFilter === 'Open' ? !task.completed : task.completed)).length ? <div className="task-table"><div className="task-table-head"><span>TASK</span><span>SUBJECT</span><span>DUE DATE</span><span>PRIORITY</span><span>STATUS</span><span /></div>{data.tasks.filter(task => taskFilter === 'All' || (taskFilter === 'Open' ? !task.completed : task.completed)).sort((a, b) => Number(a.completed) - Number(b.completed) || a.dueDate.localeCompare(b.dueDate)).map(task => <div className={`task-row ${task.completed ? 'is-done' : ''}`} key={task.id}><button className={`task-check ${task.completed ? 'checked' : ''}`} onClick={() => toggleTask(task)} aria-label={task.completed ? 'Reopen task' : 'Complete task'}>{task.completed && <Icon name="check" size={13} />}</button><div className="task-name"><strong>{task.title}</strong><span>{task.type} · {task.estimateMinutes / 60}h estimated</span></div><div className="task-subject"><i style={{ background: subjectById[task.subjectId]?.color ?? '#888' }} />{subjectById[task.subjectId]?.code ?? 'No subject'}</div><div className="task-due"><span className={task.dueDate < today && !task.completed ? 'overdue-text' : ''}>{formatDate(task.dueDate, { month: 'short', day: 'numeric' })}</span>{task.dueDate < today && !task.completed && <small>Overdue</small>}</div><div><Pill tone={getTaskTone(task)}>{task.priority}</Pill></div><div><Pill tone={task.completed ? 'green' : 'neutral'}>{task.completed ? 'Complete' : 'Open'}</Pill></div><div className="row-actions"><button className="tiny-icon" title="Edit task" onClick={() => openTaskForm(task)}><Icon name="edit" size={14} /></button><button className="tiny-icon muted" title="Delete task" onClick={() => deleteTask(task)}><Icon name="trash" size={14} /></button></div></div>)}</div> : <EmptyState title={taskFilter === 'Completed' ? 'No completed tasks yet' : 'Nothing on the list'} detail="Add an assignment, exam, or reading task to start building a plan." action={<Button onClick={() => openTaskForm()}><Icon name="plus" size={15} /> Add a task</Button>} />}
          </section>
        </>}

        {activePage === 'subjects' && <>
          <section className="page-title-row"><div><div className="eyebrow">YOUR SEMESTER, ORGANIZED</div><h1>Subjects</h1><p>One home for every course and its upcoming work.</p></div><Button onClick={() => openSubjectForm()}><Icon name="plus" size={16} /> Add subject</Button></section>
          {data.subjects.length ? <section className="subjects-grid">{data.subjects.map(subject => { const tasks = data.tasks.filter(task => task.subjectId === subject.id); const done = tasks.filter(task => task.completed).length; const mins = data.sessions.filter(session => session.subjectId === subject.id && session.status === 'completed').reduce((sum, session) => sum + session.duration, 0); return <article className="subject-card" key={subject.id}><div className="subject-card-top"><div className="subject-monogram" style={{ background: `${subject.color}1c`, color: subject.color }}>{subject.code.slice(0, 2)}</div><div className="subject-card-actions"><button className="tiny-icon" title="Edit subject" onClick={() => openSubjectForm(subject)}><Icon name="edit" size={14} /></button><button className="tiny-icon muted" title="Delete subject" onClick={() => deleteSubject(subject)}><Icon name="trash" size={14} /></button></div></div><span className="subject-code">{subject.code}</span><h2>{subject.name}</h2><div className="subject-progress-copy"><span>Coursework progress</span><strong>{tasks.length ? Math.round(done / tasks.length * 100) : 0}%</strong></div><ProgressBar value={tasks.length ? done / tasks.length * 100 : 0} color={subject.color} /><div className="subject-meta"><span>{tasks.length} task{tasks.length === 1 ? '' : 's'}</span><span>{totalHours(mins)} focused</span></div><button className="subject-view" onClick={() => { setActivePage('tasks'); setTaskFilter('All') }}>View coursework <Icon name="arrow-up-right" size={14} /></button></article> })}<button className="add-subject-card" onClick={() => openSubjectForm()}><span><Icon name="plus" size={20} /></span><strong>Add another subject</strong><small>Build out the semester workspace</small></button></section> : <section className="panel"><EmptyState title="Start with a subject" detail="Create a course first, then add assignments and exams to it." action={<Button onClick={() => openSubjectForm()}>Add first subject</Button>} /></section>}
        </>}

        {activePage === 'insights' && <>
          <section className="page-title-row"><div><div className="eyebrow">NOTICE THE MOMENTUM</div><h1>Your progress</h1><p>Small wins, visible over time.</p></div><Button variant="secondary" onClick={exportBackup}><Icon name="download" size={16} /> Export data</Button></section>
          <section className="insight-stat-grid"><div className="insight-hero"><div className="eyebrow">TOTAL FOCUSED TIME</div><div className="insight-value">{totalHours(data.sessions.filter(s => s.status === 'completed').reduce((sum, s) => sum + s.duration, 0))}</div><p>Across {data.sessions.filter(s => s.status === 'completed').length} completed study sessions.</p><div className="insight-hero-mark"><Icon name="target" size={54} /></div></div><div className="insight-mini"><span className="stat-icon purple"><Icon name="check-square" /></span><strong>{completionRate}%</strong><span>Task completion rate</span><ProgressBar value={completionRate} color="#817eb5" /></div><div className="insight-mini"><span className="stat-icon amber"><Icon name="flame" /></span><strong>{completedSessionsThisWeek.length}</strong><span>Completed this week</span><ProgressBar value={Math.min(100, completedSessionsThisWeek.length / 10 * 100)} color="#c89b58" /></div></section>
          <section className="insights-grid"><div className="panel"><div className="panel-heading"><div><div className="eyebrow">WEEKLY RHYTHM</div><h2>Study time by day</h2></div><Pill tone="green">This week</Pill></div><div className="bar-chart">{Array.from({ length: 7 }, (_, i) => { const date = addDays(startOfWeek(), i); const mins = data.sessions.filter(s => s.date === date && s.status === 'completed').reduce((sum, s) => sum + s.duration, 0); const max = Math.max(180, ...Array.from({ length: 7 }, (_, j) => data.sessions.filter(s => s.date === addDays(startOfWeek(), j) && s.status === 'completed').reduce((sum, s) => sum + s.duration, 0))); return <div className="bar-column" key={date}><span>{mins ? totalHours(mins) : ''}</span><div className="bar-track"><i style={{ height: `${mins / max * 100}%` }} /></div><small>{weekday(date)}</small></div> })}</div></div><div className="panel subject-breakdown"><div className="panel-heading"><div><div className="eyebrow">WHERE TIME GOES</div><h2>By subject</h2></div></div>{data.subjects.length ? data.subjects.map(subject => { const mins = data.sessions.filter(s => s.subjectId === subject.id && s.status === 'completed').reduce((sum, s) => sum + s.duration, 0); const all = data.sessions.filter(s => s.status === 'completed').reduce((sum, s) => sum + s.duration, 0); return <div className="breakdown-row" key={subject.id}><div><i style={{ background: subject.color }} /><span>{subject.name}</span><strong>{totalHours(mins)}</strong></div><ProgressBar value={all ? mins / all * 100 : 0} color={subject.color} /></div> }) : <EmptyState title="No subjects yet" detail="Add subjects to see a study-time breakdown." />}</div></section>
          <section className="panel insight-tip"><div className="tip-icon"><Icon name="sparkles" /></div><div><strong>Consistency is more useful than a perfect week.</strong><p>FocusGrid tracks completed sessions, not just planned ones. A small finished block is progress worth keeping.</p></div></section>
        </>}

        {activePage === 'timer' && <>
          <section className="page-title-row"><div><div className="eyebrow">ONE THING AT A TIME</div><h1>Focus timer</h1><p>Protect a little uninterrupted time for meaningful work.</p></div><Pill tone="green">{timerCycles} focus blocks completed this visit</Pill></section>
          <section className="timer-layout"><div className="panel timer-panel"><div className="timer-mode-tabs">{(['Focus', 'Short break', 'Long break'] as const).map(mode => <button key={mode} className={timerMode === mode ? 'active' : ''} onClick={() => { setTimerMode(mode); setTimerRunning(false); setTimerSeconds(mode === 'Focus' ? 25 * 60 : mode === 'Short break' ? 5 * 60 : 15 * 60) }}>{mode}</button>)}</div><div className="timer-ring" style={{ '--timer-progress': `${100 - timerSeconds / (timerMode === 'Focus' ? 1500 : timerMode === 'Short break' ? 300 : 900) * 100}%` } as CSSProperties}><div className="timer-ring-inner"><span>{String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:{String(timerSeconds % 60).padStart(2, '0')}</span><small>{timerRunning ? 'STAY WITH IT' : timerSeconds === 0 ? 'COMPLETE' : 'READY WHEN YOU ARE'}</small></div></div><div className="timer-controls"><Button onClick={() => { if (timerSeconds === 0) setTimerSeconds(timerMode === 'Focus' ? 25 * 60 : timerMode === 'Short break' ? 5 * 60 : 15 * 60); setTimerRunning(running => !running) }}><Icon name={timerRunning ? 'pause' : 'play'} size={17} /> {timerRunning ? 'Pause timer' : 'Start focus'}</Button><Button variant="secondary" onClick={() => { setTimerRunning(false); setTimerSeconds(timerMode === 'Focus' ? 25 * 60 : timerMode === 'Short break' ? 5 * 60 : 15 * 60) }}><Icon name="refresh" size={16} /> Reset</Button></div><p className="timer-note"><Icon name="coffee" size={15} /> After a focus block, step away from the screen for a few minutes.</p></div><div className="timer-side"><div className="panel"><div className="eyebrow">A GENTLE RHYTHM</div><h2>How it works</h2><div className="rhythm-row"><span className="rhythm-number">01</span><div><strong>Focus for 25 minutes</strong><p>Choose one clear task and give it a full block.</p></div></div><div className="rhythm-row"><span className="rhythm-number">02</span><div><strong>Take a 5-minute break</strong><p>Stretch, hydrate, or look away from the screen.</p></div></div><div className="rhythm-row"><span className="rhythm-number">03</span><div><strong>Repeat, then reset</strong><p>After four focus blocks, take a longer break.</p></div></div></div><div className="panel timer-today"><span className="stat-icon green"><Icon name="target" /></span><div><strong>{completedSessionsThisWeek.length} planner sessions</strong><p>Completed study blocks are tracked in Progress.</p><button className="text-link" onClick={() => setActivePage('insights')}>See progress <Icon name="arrow-up-right" size={13} /></button></div></div></div></section>
        </>}

        <footer className="page-footer"><span>FocusGrid <i>·</i> A calmer way to study</span><div><button onClick={exportBackup}><Icon name="download" size={13} /> Export backup</button><button onClick={() => fileInputRef.current?.click()}><Icon name="upload" size={13} /> Import backup</button><input ref={fileInputRef} type="file" accept="application/json,.json" hidden onChange={e => void importBackup(e.target.files?.[0])} /></div></footer>
      </div>
    </main>

    {dialog === 'task' && <TaskDialog initial={editingTask} subjects={data.subjects} onClose={closeDialog} onSave={saveTask} />}
    {dialog === 'subject' && <SubjectDialog initial={editingSubject} onClose={closeDialog} onSave={saveSubject} />}
    {dialog === 'session' && <SessionDialog initial={editingSession} tasks={data.tasks.filter(t => !t.completed || t.id === editingSession?.taskId)} onClose={closeDialog} onSave={saveSession} />}
    {dialog === 'settings' && <SettingsDialog initial={data.preferences} onClose={closeDialog} onSave={savePreferences} />}
    {preview && <Modal title={preview.label} subtitle="Review the proposed changes before updating the calendar." onClose={() => setPreview(null)}>
      <div className="preview-summary"><div><strong>{preview.sessions.filter(s => s.status === 'planned').length}</strong><span>planned blocks</span></div><div><strong>{preview.removedCount}</strong><span>old blocks replaced</span></div><div><strong>{preview.unscheduled.length}</strong><span>tasks need more time</span></div></div>
      {preview.unscheduled.length > 0 && <div className="unscheduled-list"><div className="unscheduled-title"><Icon name="alert" size={16} /> Needs a little more room</div>{preview.unscheduled.map(item => <div key={item.taskId} className="unscheduled-item"><strong>{item.title}</strong><span>{totalHours(item.remainingMinutes)} remaining · {item.reason}</span></div>)}</div>}
      <div className="preview-session-list"><strong>Next sessions</strong>{preview.sessions.filter(s => s.status === 'planned').slice(0, 5).map(session => <div key={session.id}><span>{formatDate(session.date, { weekday: 'short', month: 'short', day: 'numeric' })} · {timeLabel(session.start)}</span><strong>{session.title}</strong></div>)}</div>
      <p className="preview-note"><Icon name="lock" size={14} /> Completed and manually locked sessions will remain unchanged.</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setPreview(null)}>Keep current plan</Button><Button onClick={applySchedule}>Apply new plan</Button></div>
    </Modal>}
    {toast && <div className="toast"><Icon name="check" size={16} /> {toast}<button onClick={() => setToast('')} aria-label="Dismiss"><Icon name="x" size={14} /></button></div>}
  </div>
}

export default App
