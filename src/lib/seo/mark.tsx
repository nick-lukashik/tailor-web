import { ImageResponse } from 'next/og'

/** The app mark ("NL", white on black with a white line, as the kit draws things), at any square size. */
export function mark(size: number) {
    return new ImageResponse(
        <div
            style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#000000',
                color: '#ffffff',
                fontSize: size * 0.5,
                fontWeight: 700,
                border: `${Math.max(1, Math.round(size / 32))}px solid #ffffff`,
            }}
        >
            NL
        </div>,
        {
            width: size,
            height: size,
        },
    )
}
