'use client'

import { useQuery } from '@tanstack/react-query'
import { dayIn } from '@/lib/agenda/funnel'
import { agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'

/** The person's zone (the tracker's settings, else the browser's) and today's date in it. */
export function usePersonDay() {
    const settings = useQuery(agendaQueries.settings(browserApi))
    const timeZone = settings.data?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    return {
        timeZone,
        today: dayIn(new Date(), timeZone),
    }
}
