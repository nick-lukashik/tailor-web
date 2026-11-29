/** `HH:MM` of an instant in a zone (24 h), for a time field. */
export function timeIn(at: string | null, timeZone: string) {
    if (!at) return ''
    return new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(new Date(at))
}

/** Whether a zone name is one this browser knows (`Europe/Berlin`), as the backend's Intl does. */
export function knownZone(timeZone: string) {
    try {
        new Intl.DateTimeFormat('en', {
            timeZone,
        })
        return timeZone.trim() !== ''
    } catch {
        return false
    }
}

/** The problems of an interview's day and times, by field; none when it may be sent. */
export function interviewProblems(input: { day: string; time: string; endTime: string }) {
    const problems: Partial<
        Record<'day' | 'time' | 'endTime', 'dayRequired' | 'timeInvalid' | 'endBeforeStart' | 'endWithoutStart'>
    > = {}
    const time = /^([01]?\d|2[0-3]):[0-5]\d$/
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day)) problems.day = 'dayRequired'
    if (input.time && !time.test(input.time)) problems.time = 'timeInvalid'
    if (input.endTime && !time.test(input.endTime)) problems.endTime = 'timeInvalid'
    else if (input.endTime && !input.time) problems.endTime = 'endWithoutStart'
    else if (input.endTime && input.time && time.test(input.time) && minutes(input.endTime) <= minutes(input.time))
        problems.endTime = 'endBeforeStart'
    return problems
}

const minutes = (value: string) => {
    const [hours, rest] = value.split(':').map(Number)
    return (hours ?? 0) * 60 + (rest ?? 0)
}
