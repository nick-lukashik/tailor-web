import { PoolNav } from './pool-nav'

/** A part of the applications: its heading and lead, the row of parts, then the part itself. */
export function PoolPart({
    heading,
    lead,
    action,
    children,
}: {
    heading: string
    lead: string
    action?: React.ReactNode
    children: React.ReactNode
}) {
    return (
        <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-7 py-8">
            <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <div className="grid gap-2">
                    <h1 className="display text-5xl">{heading}</h1>
                    <p className="max-w-3xl text-sm text-muted-foreground">{lead}</p>
                </div>
                {action}
            </header>
            <PoolNav />
            {children}
        </div>
    )
}
