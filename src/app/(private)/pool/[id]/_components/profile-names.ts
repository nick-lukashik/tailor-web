'use client'

import { useQuery } from '@tanstack/react-query'
import { browserApi } from '@/lib/api/browser'
import { profileQueries } from '@/lib/api/profile'

/** Names from the profile for what a match or a CV refers to by id: cases and employments. */
export function useProfileNames() {
    const profile = useQuery(profileQueries.current(browserApi))
    const document = profile.data?.document
    const employments = new Map(
        (document?.employments ?? []).map(employment => [
            employment.id,
            employment.company.name,
        ]),
    )
    const cases = new Map(
        (document?.cases ?? []).map(item => [
            item.id,
            {
                title: item.title,
                company: employments.get(item.employmentId) ?? item.employmentId,
            },
        ]),
    )
    return {
        cases,
        employments,
    }
}
