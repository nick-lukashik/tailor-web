import { getTranslations } from 'next-intl/server'
import { serverEnv } from '@/lib/env/server'

const link = 'label hover:text-foreground'

export async function SiteFooter() {
    const t = await getTranslations('footer')
    return (
        <footer className="border-t border-line bg-background">
            <div className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-6 text-muted-foreground">
                <p className="label">
                    {t('version', {
                        version: serverEnv.APP_VERSION,
                    })}
                </p>
                <nav aria-label={t('links')}>
                    <ul className="flex flex-wrap gap-5">
                        <li>
                            <a
                                className={link}
                                href="/robots.txt"
                            >
                                robots.txt
                            </a>
                        </li>
                        <li>
                            <a
                                className={link}
                                href="/health/ready"
                            >
                                /health/ready
                            </a>
                        </li>
                    </ul>
                </nav>
            </div>
        </footer>
    )
}
