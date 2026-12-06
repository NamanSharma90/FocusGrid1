export const DAY_MS = 86_400_000

export function localDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(dateString: string, amount: number): string {
  const date = new Date(`${dateString}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return localDate(date)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / DAY_MS)
}

export function formatDate(dateString: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  if (!dateString) return 'No date'
  return new Intl.DateTimeFormat('en-US', options).format(new Date(`${dateString}T12:00:00`))
}

export function weekday(dateString: string, options: Intl.DateTimeFormatOptions = { weekday: 'short' }): string {
  return new Intl.DateTimeFormat('en-US', options).format(new Date(`${dateString}T12:00:00`))
}

export function startOfWeek(date = new Date()): string {
  const d = new Date(date)
  const weekdayIndex = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - weekdayIndex)
  return localDate(d)
}

export function humanDay(dateString: string, today = localDate()): string {
  if (dateString === today) return 'Today'
  if (dateString === addDays(today, 1)) return 'Tomorrow'
  return weekday(dateString, { weekday: 'long' })
}

export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`
}
