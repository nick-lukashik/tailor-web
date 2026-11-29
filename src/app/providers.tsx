'use client'

import { Toaster } from '@nick-lukashik/ui/sonner'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { setNonce } from 'get-nonce'
import { type ReactNode } from 'react'
import { getQueryClient } from '@/lib/query/get-query-client'

type ProvidersProps = {
    children: ReactNode
    nonce?: string
    toastLabels: {
        region: string
        close: string
    }
}

/**
 * Client-side providers. The QueryClient comes from getQueryClient (a
 * singleton in the browser), not useState: a render that suspends before
 * mounting would throw a useState client away.
 */
export function Providers({ children, nonce, toastLabels }: ProvidersProps) {
    const queryClient = getQueryClient()
    // An open dialog or sheet of the kit locks the page's scroll with a <style> element
    // it adds at runtime (react-remove-scroll). `get-nonce` is where that library looks
    // for the nonce to put on it; without one the CSP refuses the element.
    if (nonce) setNonce(nonce)
    return (
        <QueryClientProvider client={queryClient}>
            {children}
            <Toaster
                // Above the save bar, clear of the header and its actions.
                position="bottom-center"
                offset={{
                    bottom: 96,
                }}
                mobileOffset={{
                    bottom: 150,
                }}
                containerAriaLabel={toastLabels.region}
                closeButton
                toastOptions={{
                    closeButtonAriaLabel: toastLabels.close,
                    classNames: {
                        toast: 'cn-toast font-sans',
                        // The kit's button, in Sonner's slot: square, caps, inverted.
                        actionButton:
                            'label h-8! rounded-none! bg-foreground! px-3! font-bold! text-background! focus-visible:outline-2 focus-visible:outline-ring',
                    },
                }}
            />
            {/* Renders nothing outside `next dev`, and is left out of production bundles. */}
            <ReactQueryDevtools
                initialIsOpen={false}
                buttonPosition="bottom-left"
                styleNonce={nonce}
            />
        </QueryClientProvider>
    )
}
