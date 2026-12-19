(() => {
    const HANDBOOK_TABLE = 'handbook_chapters';
    const OVERLAY_ID = 'cnl-handbook-overlay';

    const frontState = {
        view: 'toc', // 'toc' | 'reader'
        chapters: [],
        activeChapterId: null,
        loading: false,
        error: null,
        previousOverflow: ''
    };

   function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}


    function refreshIcons() {
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
    }

    function normalizeBlocks(rawBlocks) {
        let parsed = [];
        if (Array.isArray(rawBlocks)) {
            parsed = rawBlocks;
        } else if (typeof rawBlocks === 'string') {
            try {
                const attempt = JSON.parse(rawBlocks);
                if (Array.isArray(attempt)) parsed = attempt;
            } catch (_) {
                parsed = [];
            }
        }

        return parsed.map((b, i) => ({
            id: b.id || `blk_${i}`,
            type: b.type || 'paragraph',
            tone: b.tone || 'tip',
            text: b.text || '',
            url: b.url || '',
            path: b.path || '',
            caption: b.caption || ''
        }));
    }

   function ensureOverlay() {
    let overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.className = 'hidden bg-[#050a16]/95 backdrop-blur-md text-slate-100 overflow-y-auto';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;width:100vw;height:100vh;';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Clinical Neural Link Student Guide');
        document.body.appendChild(overlay);
    }
    return overlay;
}

    function getActiveChapter() {
        return frontState.chapters.find(
            c => String(c.id) === String(frontState.activeChapterId)
        ) || null;
    }

    async function fetchPublishedChapters() {
        const sb = window.supabase;
        frontState.loading = true;
        frontState.error = null;
        renderOverlay();

        if (!sb) {
            frontState.loading = false;
            frontState.error = 'Supabase client is not initialized.';
            renderOverlay();
            return;
        }

        try {
            const { data, error } = await sb
                .from(HANDBOOK_TABLE)
                .select('id, chapter_number, title, summary, is_published, blocks, updated_at')
                .eq('is_published', true)
                .order('chapter_number', { ascending: true });

            if (error) throw error;

            frontState.chapters = Array.isArray(data)
                ? data.map((row, idx) => ({
                    ...row,
                    chapter_number: Number(row.chapter_number ?? idx + 1),
                    title: row.title || `Chapter ${idx + 1}`,
                    summary: row.summary || '',
                    blocks: normalizeBlocks(row.blocks)
                }))
                : [];

            if (frontState.chapters.length > 0 && !getActiveChapter()) {
                frontState.activeChapterId = frontState.chapters[0].id;
            }
        } catch (err) {
            console.error('❌ HandbookFront load error:', err);
            frontState.error = err.message || 'Unable to load the Student Manual.';
        } finally {
            frontState.loading = false;
            renderOverlay();
        }
    }

        function renderBlocks(blocks) {
        if (!Array.isArray(blocks) || blocks.length === 0) {
            return `
                <div class="w-full rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                    No content blocks have been published for this chapter yet.
                </div>
            `;
        }

        return blocks.map(b => {
            if (b.type === 'callout') {
                const isWarning = b.tone === 'warning';
                const isAi = b.tone === 'ai';
                const toneLabel = isWarning ? 'Watch Out' : isAi ? 'AI Grading Note' : 'Study Tip';
                const boxClasses = isWarning
                    ? 'border-rose-400/80 bg-rose-950/20 text-rose-100/95'
                    : isAi
                        ? 'border-sky-400/80 bg-sky-950/20 text-sky-100/95'
                        : 'border-amber-400/80 bg-amber-950/20 text-amber-100/95';
                const labelClass = isWarning
                    ? 'text-rose-300'
                    : isAi
                        ? 'text-sky-300'
                        : 'text-amber-300';

                return `
                    <aside class="rounded-xl border-l-4 ${boxClasses} px-4 py-3 max-w-2xl w-fit" style="height:auto;min-height:0;">
                        <div class="text-[10px] font-bold uppercase tracking-wider ${labelClass}" style="margin:0 0 6px 0;line-height:1.2;">${toneLabel}</div>
                        <p class="text-sm leading-6 whitespace-pre-line" style="margin:0;">${escapeHtml(b.text)}</p>
                    </aside>
                `;
            }

                        if (b.type === 'image') {
                return `
                    <figure class="w-full max-w-md mx-auto rounded-xl border border-slate-800/90 bg-slate-950/60 p-2.5 space-y-2">
                        ${b.url
                            ? `<img src="${escapeHtml(b.url)}" alt="${escapeHtml(b.caption || 'Manual screenshot')}" class="w-full max-h-96 object-contain rounded-lg mx-auto">`
                            : `<div class="py-8 text-center text-xs text-slate-500">Screenshot unavailable.</div>`
                        }
                        ${b.caption ? `<figcaption class="text-[11px] text-slate-400 text-center leading-snug">${escapeHtml(b.caption)}</figcaption>` : ''}
                    </figure>
                `;
            }

            return `<p class="text-[15px] leading-7 text-slate-200 w-full whitespace-pre-line" style="margin:0;">${escapeHtml(b.text)}</p>`;
        }).join('');
    }

          function renderTocView() {
        return `
            <div class="min-h-full flex flex-col">
                <header class="sticky top-0 z-20 border-b border-slate-800/80 bg-[#060c1a]/90 backdrop-blur-md">
                    <div class="max-w-3xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
                        <div class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                            <i data-lucide="book-open" class="w-4 h-4 text-sky-400"></i>
                            <span>Contents</span>
                        </div>
                        <button type="button" data-action="return-dashboard"
                            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800 hover:border-sky-500/40 text-xs font-semibold text-slate-100 transition cursor-pointer">
                            <i data-lucide="arrow-left" class="w-3.5 h-3.5 text-sky-400"></i>
                            <span>Return to Dashboard</span>
                        </button>
                    </div>
                </header>

                <main class="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-8">
                    <section class="space-y-1 border-b border-slate-800 pb-5">
                        <div class="text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-400/90">
                            Table of Contents
                        </div>
                        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
                            Clinical Neural Link Student Guide
                        </h1>
                    </section>

                    ${frontState.loading ? `
                        <div class="py-12 text-sm text-slate-400">Loading chapters...</div>
                    ` : frontState.error ? `
                        <div class="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4 text-sm text-rose-200 flex items-center justify-between gap-4">
                            <span>${escapeHtml(frontState.error)}</span>
                            <button type="button" data-action="reload" class="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs font-semibold cursor-pointer">
                                Retry
                            </button>
                        </div>
                    ` : frontState.chapters.length === 0 ? `
                        <div class="py-12 text-sm text-slate-500">
                            No published chapters available yet.
                        </div>
                    ` : `
                        <nav aria-label="Chapters" class="divide-y divide-slate-800/80 border-b border-slate-800/80">
                            ${frontState.chapters.map((ch, idx) => {
                                const num = ch.chapter_number ?? idx + 1;
                                const blockCount = Array.isArray(ch.blocks) ? ch.blocks.length : 0;
                                return `
                                    <button type="button" data-action="open-chapter" data-chapter-id="${escapeHtml(ch.id)}"
                                        class="group w-full py-4 px-3 -mx-3 rounded-lg border border-transparent hover:border-sky-500/30 hover:bg-sky-950/20 flex items-center gap-3.5 text-left transition cursor-pointer">
                                        <span class="text-xs font-mono text-sky-400/90 shrink-0 tabular-nums">
                                            ${String(num).padStart(2, '0')}
                                        </span>
                                        <span class="text-[15px] font-medium text-slate-100 underline decoration-sky-500/40 underline-offset-4 group-hover:text-sky-200 group-hover:decoration-sky-400 transition">
                                            ${escapeHtml(ch.title)}
                                        </span>
                                        <span class="flex-1 border-b border-dotted border-slate-700/80 mx-1 translate-y-0.5"></span>
                                        <span class="text-xs text-slate-400 group-hover:text-slate-200 shrink-0 tabular-nums">
                                            ${blockCount} ${blockCount === 1 ? 'section' : 'sections'}
                                        </span>
                                        <i data-lucide="chevron-right" class="w-4 h-4 text-sky-400/80 shrink-0 group-hover:translate-x-0.5 group-hover:text-sky-300 transition"></i>
                                    </button>
                                `;
                            }).join('')}
                        </nav>
                    `}
                </main>
            </div>
        `;
    }

       function renderReaderView() {
        const active = getActiveChapter();
        const currentIdx = active
            ? frontState.chapters.findIndex(c => String(c.id) === String(active.id))
            : -1;
        const prevCh = currentIdx > 0 ? frontState.chapters[currentIdx - 1] : null;
        const nextCh = currentIdx >= 0 && currentIdx < frontState.chapters.length - 1
            ? frontState.chapters[currentIdx + 1]
            : null;

        return `
            <div class="min-h-full flex flex-col">
                <header class="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060c1a]/90 backdrop-blur-md">
                    <div class="max-w-5xl mx-auto px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-2">
                            <button type="button" data-action="back-toc"
                                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-bold text-sky-200 transition cursor-pointer">
                                <i data-lucide="list" class="w-3.5 h-3.5"></i>
                                <span>Table of Contents</span>
                            </button>
                            <button type="button" data-action="return-dashboard"
                                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-xs font-bold text-slate-200 transition cursor-pointer">
                                <i data-lucide="layout-dashboard" class="w-3.5 h-3.5 text-slate-400"></i>
                                <span>Dashboard</span>
                            </button>
                        </div>
                        <div class="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400 truncate">
                            Clinical Neural Link Student Guide
                        </div>
                    </div>
                </header>

                <main class="flex-1 px-5 sm:px-8 py-9 sm:py-12 pb-16">
                    ${!active ? `
                        <div class="max-w-xl mx-auto rounded-2xl border border-slate-800 bg-[#081022]/80 p-8 text-center space-y-4">
                            <p class="text-sm text-slate-400">Chapter not found.</p>
                            <button type="button" data-action="back-toc" class="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer">
                                Back to Table of Contents
                            </button>
                        </div>
                    ` : `
                        <article class="max-w-3xl mx-auto space-y-7">
                            <header class="border-b border-slate-800 pb-6 space-y-3">
                                <div class="text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-400">
                                    Chapter ${escapeHtml(active.chapter_number)} • Clinical Neural Link Student Guide
                                </div>
                                <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
                                    ${escapeHtml(active.title)}
                                </h1>
                                ${active.summary ? `
                                    <p class="text-[15px] font-medium leading-relaxed text-slate-100 w-full whitespace-pre-line border-l-2 border-sky-400/70 pl-3.5 py-0.5">
                                        ${escapeHtml(active.summary)}
                                    </p>
                                ` : ''}
                            </header>

                            <div class="flex flex-col items-start gap-4">
                                ${renderBlocks(active.blocks)}
                            </div>

                            <footer class="pt-7 mt-10 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                                ${prevCh ? `
                                    <button type="button" data-action="open-chapter" data-chapter-id="${escapeHtml(prevCh.id)}"
                                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-sky-500/40 text-xs font-bold text-slate-200 transition cursor-pointer">
                                        <i data-lucide="chevron-left" class="w-4 h-4"></i>
                                        <span>Previous: Ch. ${escapeHtml(prevCh.chapter_number)}</span>
                                    </button>
                                ` : `
                                    <button type="button" data-action="back-toc"
                                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-sky-500/40 text-xs font-bold text-slate-300 transition cursor-pointer">
                                        <i data-lucide="list" class="w-4 h-4 text-sky-400"></i>
                                        <span>All Chapters</span>
                                    </button>
                                `}

                                ${nextCh ? `
                                    <button type="button" data-action="open-chapter" data-chapter-id="${escapeHtml(nextCh.id)}"
                                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-bold text-sky-200 transition cursor-pointer">
                                        <span>Next: Ch. ${escapeHtml(nextCh.chapter_number)}</span>
                                        <i data-lucide="chevron-right" class="w-4 h-4"></i>
                                    </button>
                                ` : `
                                    <button type="button" data-action="back-toc"
                                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-bold text-sky-200 transition cursor-pointer">
                                        <span>Finish & Return to Contents</span>
                                        <i data-lucide="book-open" class="w-4 h-4"></i>
                                    </button>
                                `}
                            </footer>
                        </article>
                    `}
                </main>
            </div>
        `;
    }
    


    function renderOverlay() {
        const overlay = ensureOverlay();
        overlay.innerHTML = frontState.view === 'reader' ? renderReaderView() : renderTocView();
        bindOverlayEvents(overlay);
        refreshIcons();
    }

    async function returnToDashboard() {
        const overlay = document.getElementById(OVERLAY_ID);
        if (overlay) {
            overlay.classList.add('hidden');
            overlay.scrollTop = 0;
        }
        document.body.style.overflow = frontState.previousOverflow || '';

        if (typeof window.showDashboard === 'function') {
            await window.showDashboard();
        }
    }

    function bindOverlayEvents(overlay) {
        if (overlay.dataset.frontBound === '1') return;
        overlay.dataset.frontBound = '1';

        overlay.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;

            const action = btn.dataset.action;
            if (action === 'return-dashboard') {
                await returnToDashboard();
            } else if (action === 'reload') {
                await fetchPublishedChapters();
            } else if (action === 'open-chapter') {
                frontState.activeChapterId = btn.dataset.chapterId;
                frontState.view = 'reader';
                renderOverlay();
                overlay.scrollTop = 0;
            } else if (action === 'back-toc') {
                frontState.view = 'toc';
                renderOverlay();
                overlay.scrollTop = 0;
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
                if (frontState.view === 'reader') {
                    frontState.view = 'toc';
                    renderOverlay();
                    overlay.scrollTop = 0;
                } else {
                    returnToDashboard();
                }
            }
        });
    }

    window.openHandbookOverlay = async function openHandbookOverlay(chapterId = null) {
        const overlay = ensureOverlay();
        frontState.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        overlay.classList.remove('hidden');
        overlay.scrollTop = 0;

        if (chapterId) {
            frontState.activeChapterId = chapterId;
            frontState.view = 'reader';
        } else {
            frontState.view = 'toc';
        }

        await fetchPublishedChapters();
    };
})();
