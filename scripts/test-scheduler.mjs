import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, '.scheduler-test-build')
fs.rmSync(out, { recursive: true, force: true })
execFileSync('tsc', [
  'src/lib/scheduler.ts', 'src/lib/date.ts', 'src/lib/types.ts',
  '--target', 'ES2020', '--module', 'commonjs', '--strict', '--outDir', out,
], { cwd: root, stdio: 'inherit' })
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}')
const require = createRequire(import.meta.url)
const { generateSchedule, hasSessionConflict } = require(path.join(out, 'scheduler.js'))

const startDate = '2026-12-07' // Monday
const dayIndex = new Date(`${startDate}T12:00:00`).getDay()
const preferences = {
  startHour: 9, endHour: 18, dailyLimit: 180,
  studyDays: [dayIndex, (dayIndex + 1) % 7, (dayIndex + 2) % 7, (dayIndex + 3) % 7, (dayIndex + 4) % 7],
  preferredSession: 50,
}
const task = (id, dueDate, overrides = {}) => ({
  id, title: `Task ${id}`, subjectId: 'subject-1', type: 'Assignment', dueDate,
  priority: 'Medium', difficulty: 3, estimateMinutes: 100, completed: false, createdAt: startDate, ...overrides,
})
const session = (id, taskId, date, start, duration, overrides = {}) => ({
  id, taskId, subjectId: 'subject-1', title: `Task ${taskId}`, date, start, duration,
  status: 'planned', locked: false, ...overrides,
})

// 1. Baseline: due-date-aware schedule produces work blocks without overlaps.
const baseline = generateSchedule({
  tasks: [task('urgent', '2026-12-08', { priority: 'High' }), task('later', '2026-12-12')],
  existingSessions: [], preferences, startDate, horizonDays: 5,
})
assert.ok(baseline.sessions.some(s => s.taskId === 'urgent'), 'urgent task should be scheduled')
assert.equal(hasSessionConflict(baseline.sessions), false, 'generated sessions must not overlap')

// 2. A locked block is respected; the next task is moved after the recovery gap.
const locked = session('locked-1', 'other', startDate, '09:00', 50, { locked: true })
const withLock = generateSchedule({ tasks: [task('work', startDate, { estimateMinutes: 50 })], existingSessions: [locked], preferences, startDate, horizonDays: 1 })
assert.ok(withLock.sessions.some(s => s.id === 'locked-1'), 'locked session must be preserved')
const scheduledWork = withLock.sessions.find(s => s.taskId === 'work')
assert.ok(scheduledWork, 'task should still find a slot')
assert.ok(Number(scheduledWork.start.slice(0, 2)) * 60 + Number(scheduledWork.start.slice(3)) >= 10 * 60, 'new work should respect the 10-minute recovery gap')
assert.equal(hasSessionConflict(withLock.sessions), false)

// 3. Missed work is not preserved and gets a fresh planned slot.
const missed = session('missed-1', 'recover', startDate, '09:00', 50, { status: 'missed' })
const replanned = generateSchedule({ tasks: [task('recover', startDate, { estimateMinutes: 50 })], existingSessions: [missed], preferences, startDate, horizonDays: 1 })
assert.ok(!replanned.sessions.some(s => s.id === 'missed-1'), 'missed session should be removed from the new plan')
assert.ok(replanned.sessions.some(s => s.taskId === 'recover' && s.status === 'planned'), 'missed task should be rescheduled')

// 4. Completed sessions remain unchanged and count toward completed workload.
const completed = session('done-1', 'partly-done', startDate, '09:00', 50, { status: 'completed' })
const completionPlan = generateSchedule({ tasks: [task('partly-done', '2026-12-09', { estimateMinutes: 100 })], existingSessions: [completed], preferences, startDate, horizonDays: 2 })
assert.ok(completionPlan.sessions.some(s => s.id === 'done-1' && s.status === 'completed'), 'completed session must be preserved')
assert.ok(completionPlan.sessions.some(s => s.taskId === 'partly-done' && s.id !== 'done-1'), 'remaining work should be scheduled')

// 5. Urgent deadline wins the earliest capacity slot.
const priorityPlan = generateSchedule({
  tasks: [task('soon', '2026-12-07', { estimateMinutes: 50, priority: 'High' }), task('later', '2026-12-11', { estimateMinutes: 50, priority: 'Low' })],
  existingSessions: [], preferences: { ...preferences, dailyLimit: 50 }, startDate, horizonDays: 3,
})
const soonSlot = priorityPlan.sessions.find(s => s.taskId === 'soon')
const laterSlot = priorityPlan.sessions.find(s => s.taskId === 'later')
assert.ok(soonSlot && laterSlot, 'both tasks should be placed when capacity is sufficient')
assert.ok(soonSlot.date <= laterSlot.date, 'urgent work should receive the earlier date')

// 6. Insufficient time is reported explicitly, never silently dropped.
const tightPlan = generateSchedule({
  tasks: [task('too-much', startDate, { estimateMinutes: 180 })],
  existingSessions: [], preferences: { ...preferences, dailyLimit: 30, studyDays: [dayIndex] }, startDate, horizonDays: 1,
})
assert.equal(tightPlan.sessions.reduce((sum, s) => sum + s.duration, 0), 30, 'daily capacity should be respected')
assert.equal(tightPlan.unscheduled[0]?.remainingMinutes, 150, 'unscheduled workload should be reported')
assert.ok(tightPlan.unscheduled[0]?.reason, 'unscheduled work should include an explanation')

console.log('Scheduler checks passed: baseline, conflict avoidance, missed sessions, completed preservation, deadline priority, insufficient capacity.')
fs.rmSync(out, { recursive: true, force: true })
