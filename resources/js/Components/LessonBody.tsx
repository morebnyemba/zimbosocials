import { Fragment, ReactNode } from 'react';

/**
 * Renders lesson text written in a small markdown subset:
 *   ## Heading / ### Subheading
 *   - bullet   ·   1. numbered step
 *   > tip (callout)
 *   **bold** inline
 * Blank lines separate paragraphs. Output is React elements only (no HTML
 * injection), so admin-entered text can never run script.
 */
function inline(text: string): ReactNode[] {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4
            ? <strong key={i} className="font-semibold text-zinc-900">{part.slice(2, -2)}</strong>
            : <Fragment key={i}>{part}</Fragment>,
    );
}

type Block =
    | { kind: 'h2' | 'h3' | 'p' | 'tip'; text: string }
    | { kind: 'ul' | 'ol'; items: string[] };

function parse(src: string): Block[] {
    const blocks: Block[] = [];
    let para: string[] = [];
    const flush = () => {
        if (para.length) blocks.push({ kind: 'p', text: para.join(' ') });
        para = [];
    };
    for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
        const line = raw.trim();
        const last = blocks[blocks.length - 1];
        let m: RegExpMatchArray | null;
        if (!line) { flush(); continue; }
        if ((m = line.match(/^(#{2,3})\s+(.*)$/))) { flush(); blocks.push({ kind: m[1].length === 2 ? 'h2' : 'h3', text: m[2] }); continue; }
        if ((m = line.match(/^[-*]\s+(.*)$/))) {
            flush();
            if (last?.kind === 'ul') last.items.push(m[1]); else blocks.push({ kind: 'ul', items: [m[1]] });
            continue;
        }
        if ((m = line.match(/^\d+[.)]\s+(.*)$/))) {
            flush();
            if (last?.kind === 'ol') last.items.push(m[1]); else blocks.push({ kind: 'ol', items: [m[1]] });
            continue;
        }
        if ((m = line.match(/^>\s?(.*)$/))) {
            flush();
            if (last?.kind === 'tip') last.text += ' ' + m[1]; else blocks.push({ kind: 'tip', text: m[1] });
            continue;
        }
        para.push(line);
    }
    flush();
    return blocks;
}

export default function LessonBody({ text }: { text: string }) {
    return (
        <div className="space-y-4 text-[17px] leading-relaxed text-zinc-800">
            {parse(text).map((b, i) => {
                switch (b.kind) {
                    case 'h2': return <h2 key={i} className="pt-4 text-xl font-bold tracking-tight text-zinc-900">{inline(b.text)}</h2>;
                    case 'h3': return <h3 key={i} className="pt-2 text-lg font-semibold text-zinc-900">{inline(b.text)}</h3>;
                    case 'tip': return <p key={i} className="rounded-xl border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-[16px] text-emerald-950">{inline(b.text)}</p>;
                    case 'ul': return <ul key={i} className="list-disc space-y-1.5 pl-6">{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>;
                    case 'ol': return <ol key={i} className="list-decimal space-y-1.5 pl-6">{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>;
                    default: return <p key={i}>{inline(b.text)}</p>;
                }
            })}
        </div>
    );
}
