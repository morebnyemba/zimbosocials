import MarketingLayout from '@/Layouts/MarketingLayout';
import { HeroGlow } from '@/Components/Marketing/Kit';
import { Head } from '@inertiajs/react';

interface PortfolioItem { id: number; title: string; platform: string; url: string; thumbnail_url?: string; description?: string; metrics?: any; }
interface SocialLink { id: number; platform: string; url: string; username?: string; }
interface Props { marketer: { id: number; name: string; company_name?: string; bio?: string; profile_image_url?: string }; portfolio: PortfolioItem[]; socials: SocialLink[]; stats: { completed_contracts: number; social_accounts: number }; }

const platformColors: Record<string, string> = {
    instagram: 'from-pink-600 to-purple-600', tiktok: 'from-gray-800 to-gray-600', youtube: 'from-red-600 to-red-800',
    twitter: 'from-blue-500 to-blue-700', facebook: 'from-blue-600 to-blue-800', linkedin: 'from-blue-700 to-blue-900',
};

export default function Portfolio({ marketer, portfolio, socials, stats }: Props) {
    return (
        <MarketingLayout>
            <Head title={`${marketer.name} - Portfolio`} />
            {/* Profile header on the site's dark band so white text is readable. */}
            <section className="relative overflow-hidden bg-brand-ink text-white">
                <HeroGlow />
                <div className="relative mx-auto max-w-4xl space-y-5 px-5 py-14 text-center sm:px-6">
                    <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-brand-gold font-display text-3xl font-bold text-brand-ink ring-4 ring-white/10">
                        {marketer.profile_image_url ? <img src={marketer.profile_image_url} alt={marketer.name} className="h-full w-full object-cover" /> : marketer.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <h1 className="font-display text-4xl font-extrabold tracking-tight">{marketer.name}</h1>
                        {marketer.company_name && <p className="mt-1 text-white/70">{marketer.company_name}</p>}
                        {marketer.bio && <p className="mx-auto mt-3 max-w-lg leading-relaxed text-white/70">{marketer.bio}</p>}
                    </div>
                    <div className="flex justify-center gap-3">
                        <div className="rounded-full bg-white/10 px-4 py-2"><span className="font-bold">{stats.completed_contracts}</span> <span className="text-sm text-white/65">contracts</span></div>
                        <div className="rounded-full bg-white/10 px-4 py-2"><span className="font-bold">{stats.social_accounts}</span> <span className="text-sm text-white/65">platforms</span></div>
                    </div>
                    {socials.length > 0 && (
                        <div className="flex flex-wrap justify-center gap-2">
                            {socials.map(s => (
                                <a key={s.id} href={s.url} target="_blank" rel="noopener" className={`rounded-full bg-gradient-to-r px-4 py-2 text-sm text-white transition-opacity hover:opacity-80 ${platformColors[s.platform.toLowerCase()] || 'from-gray-700 to-gray-800'}`}>
                                    {s.platform} {s.username && `@${s.username}`}
                                </a>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            <div className="mx-auto max-w-4xl px-5 py-12 sm:px-6">
                {portfolio.length > 0 ? (
                    <div>
                        <h2 className="mb-5 font-display text-2xl font-bold text-brand-ink">Portfolio</h2>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {portfolio.map(item => (
                                <a key={item.id} href={item.url} target="_blank" rel="noopener" className="group rounded-[1.5rem] bg-white p-5 ring-1 ring-brand-ink/10 transition hover:ring-brand-ink/30">
                                    <span className={`inline-block rounded-full bg-gradient-to-r px-2.5 py-0.5 text-xs text-white ${platformColors[item.platform.toLowerCase()] || 'from-gray-700 to-gray-800'}`}>{item.platform}</span>
                                    <h3 className="mt-3 font-semibold text-brand-ink group-hover:text-brand-orange">{item.title}</h3>
                                    {item.description && <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{item.description}</p>}
                                </a>
                            ))}
                        </div>
                    </div>
                ) : (
                    <p className="py-12 text-center text-zinc-500">No portfolio items yet</p>
                )}
            </div>
        </MarketingLayout>
    );
}
