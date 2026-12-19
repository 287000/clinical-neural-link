async function openHandbookStudio() {
    const sidebar = document.getElementById('sidebar-container');

    // Locate the Admin Control Center workspace container using known IDs first,
    // then fall back to the sibling panel next to the sidebar or the placeholder text.
    const placeholderText = Array.from(document.querySelectorAll('div, main, section')).find(el =>
        el.children.length <= 4 &&
        /ADMIN CONTROL CENTER/i.test(el.textContent || '') &&
        !el.contains(sidebar)
    );

    const canvas =
        document.getElementById('admin-canvas-content') ||
        document.getElementById('admin-workspace-canvas') ||
        document.getElementById('admin-canvas') ||
        document.getElementById('admin-main-content') ||
        document.getElementById('admin-workspace') ||
        document.querySelector('[data-admin-canvas]') ||
        sidebar?.parentElement?.querySelector(':scope > main, :scope > div:not(#sidebar-container)') ||
        placeholderText?.parentElement ||
        null;

    if (!canvas) {
        console.warn('⚠️ HandbookStudio: Admin canvas container not found.');
        window.showNotification?.({
            title: 'Canvas Missing',
            message: 'Could not find the Admin Control Center canvas container.',
            type: 'error'
        });
        return;
    }

    // Reset active styling across all sidebar buttons
    const activeClasses = [
        'bg-sky-950/20', 'bg-blue-600/20', 'bg-emerald-950/20', 'bg-purple-950/20',
        'text-sky-400', 'text-white', 'text-emerald-400', 'text-purple-400',
        'border-sky-500/20', 'border-blue-500/40', 'border-emerald-500/20', 'border-purple-500/20'
    ];
    document.querySelectorAll('[id^="admin-nav-"]').forEach(btn => {
        btn.classList.remove(...activeClasses);
        btn.classList.add('text-slate-400', 'border-transparent');
    });

    // Highlight Student System Manual button
    const navBtn = document.getElementById('admin-nav-handbook');
    if (navBtn) {
        navBtn.classList.remove('text-slate-400', 'border-transparent');
        navBtn.classList.add('bg-sky-950/20', 'text-sky-400', 'border-sky-500/20');
    }

    // Clear the canvas so we can build the studio from scratch
    canvas.replaceChildren();
    canvas.dataset.activeWorkspace = 'handbook_studio';

    // Empty mount root for the studio
    const studioRoot = document.createElement('div');
    studioRoot.id = 'handbook-studio-root';
    studioRoot.className = 'w-full h-full min-h-0 flex flex-col';
    canvas.appendChild(studioRoot);

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

(() => {
    const HANDBOOK_TABLE = 'handbook_chapters';

    const studioState = {
        chapters: [],
        activeChapterId: null,
        previewMode: false,
        loading: false,
        error: null
    };

    function notify(title, message, type = 'info') {
        if (typeof window.showToast === 'function') {
            window.showToast(title, message, type);
        } else if (typeof window.showNotification === 'function') {
            window.showNotification({ title, message, type });
        } else {
            console.log(`[${type.toUpperCase()}] ${title}: ${message}`);
        }
    }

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
    function getStudioRoot() {
        const sidebar = document.getElementById('sidebar-container');

        const placeholderText = Array.from(document.querySelectorAll('div, main, section')).find(el =>
            el.children.length <= 4 &&
            /ADMIN CONTROL CENTER/i.test(el.textContent || '') &&
            (!sidebar || !el.contains(sidebar))
        );

        const canvas =
            document.getElementById('admin-canvas-content') ||
            document.getElementById('admin-workspace-canvas') ||
            document.getElementById('admin-canvas') ||
            document.getElementById('admin-main-content') ||
            document.getElementById('admin-workspace') ||
            document.querySelector('[data-admin-canvas]') ||
            sidebar?.parentElement?.querySelector(':scope > main, :scope > div:not(#sidebar-container)') ||
            placeholderText?.parentElement ||
            null;

        if (!canvas) return null;

        let root = document.getElementById('handbook-studio-root');
        if (!root || !canvas.contains(root)) {
            canvas.replaceChildren();
            canvas.dataset.activeWorkspace = 'handbook_studio';
            root = document.createElement('div');
            root.id = 'handbook-studio-root';
            root.className = 'w-full h-full min-h-0 flex flex-col';
            canvas.appendChild(root);
        }
        return root;
    }

    
    async function loadHandbookChapters() {
        const sb = window.supabase;
        studioState.loading = true;
        studioState.error = null;
        renderStudioShell();

        if (!sb) {
            studioState.loading = false;
            studioState.error = 'Supabase client not initialized.';
            renderStudioShell();
            return;
        }

        try {
            const { data, error } = await sb
                .from(HANDBOOK_TABLE)
                .select('id, chapter_number, title, summary, is_published, blocks, updated_at')
                .order('chapter_number', { ascending: true });

            if (error) throw error;

            studioState.chapters = Array.isArray(data) ? data : [];
            if (studioState.chapters.length > 0 && !studioState.activeChapterId) {
                studioState.activeChapterId = studioState.chapters[0].id;
            }
        } catch (err) {
            console.error('❌ HandbookStudio load error:', err);
            studioState.error = err.message || 'Failed to load handbook_chapters.';
            notify('Load Failed', studioState.error, 'error');
        } finally {
            studioState.loading = false;
            renderStudioShell();
        }
    }

    function renderChapterList() {
        if (studioState.loading) {
            return `<div class="py-10 text-center text-xs text-slate-500">Loading chapters...</div>`;
        }
        if (studioState.error) {
            return `
                <div class="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs text-rose-200">
                    ${escapeHtml(studioState.error)}
                </div>
            `;
        }
        if (studioState.chapters.length === 0) {
            return `
                <div class="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                    No chapters found yet. Step 2 will add chapter creation.
                </div>
            `;
        }

        return `
            <div class="space-y-1.5">
                ${studioState.chapters.map((ch, idx) => {
                    const isActive = String(ch.id) === String(studioState.activeChapterId);
                    const num = ch.chapter_number ?? idx + 1;
                    return `
                        <button type="button" data-action="select-chapter" data-chapter-id="${escapeHtml(ch.id)}"
                            class="w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                                isActive
                                    ? 'border-sky-500/40 bg-sky-950/25'
                                    : 'border-slate-800/70 bg-slate-950/40 hover:border-slate-700'
                            }">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10px] font-black uppercase tracking-wider text-sky-400">
                                    Ch. ${escapeHtml(num)}
                                </span>
                                <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                    ch.is_published
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : 'bg-slate-800 text-slate-400'
                                }">
                                    ${ch.is_published ? 'Live' : 'Draft'}
                                </span>
                            </div>
                            <div class="mt-1 text-xs font-bold text-slate-100 truncate">
                                ${escapeHtml(ch.title || 'Untitled Chapter')}
                            </div>
                        </button>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderStudioShell() {
        const root = getStudioRoot();
        if (!root) return;

        const active = studioState.chapters.find(
            c => String(c.id) === String(studioState.activeChapterId)
        );

        root.innerHTML = `
            <div class="h-full min-h-0 flex flex-col bg-[#060c1a] text-slate-100">
                <header class="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800/80 bg-[#070e1e]/80">
                    <div>
                        <div class="text-[10px] font-black uppercase tracking-[0.25em] text-sky-400">
                            Back-Office Studio • Step 1 Shell
                        </div>
                        <h1 class="text-base font-black uppercase tracking-wide text-white">
                            Student System Manual
                        </h1>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" data-action="reload"
                            class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 text-xs font-bold text-slate-300 hover:bg-slate-800/60 cursor-pointer">
                            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                            <span>Refresh</span>
                        </button>
                        <button type="button" data-action="toggle-preview"
                            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border ${
                                studioState.previewMode
                                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                    : 'border-slate-800 text-slate-200 hover:bg-slate-800/60'
                            } text-xs font-bold cursor-pointer">
                            <i data-lucide="eye" class="w-3.5 h-3.5"></i>
                            <span>${studioState.previewMode ? 'Editor View' : 'Preview View'}</span>
                        </button>
                        <button type="button" disabled
                            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500/40 text-slate-950/70 text-xs font-black uppercase tracking-wider cursor-not-allowed"
                            title="Wired in Step 3">
                            <i data-lucide="save" class="w-3.5 h-3.5"></i>
                            <span>Save</span>
                        </button>
                    </div>
                </header>

                <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[290px_1fr]">
                    <aside class="border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#070e1e]/50 p-4 overflow-y-auto space-y-3">
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                Table of Contents (${studioState.chapters.length})
                            </span>
                        </div>
                        ${renderChapterList()}
                    </aside>

                    <main class="p-6 overflow-y-auto">
                        ${!active ? `
                            <div class="h-full flex flex-col items-center justify-center text-center text-slate-500 gap-2">
                                <i data-lucide="book-open" class="w-8 h-8 text-slate-600"></i>
                                <p class="text-sm">Shell mounted. Select a chapter or proceed to Step 2 for CRUD.</p>
                            </div>
                        ` : `
                            <div class="max-w-3xl space-y-3">
                                <div class="text-[10px] font-black uppercase tracking-[0.2em] text-sky-400">
                                    Chapter ${escapeHtml(active.chapter_number ?? '')} • ${studioState.previewMode ? 'Preview' : 'Metadata'}
                                </div>
                                <h2 class="text-2xl font-black text-white">${escapeHtml(active.title || 'Untitled Chapter')}</h2>
                                <p class="text-sm text-slate-300">${escapeHtml(active.summary || 'No summary yet.')}</p>
                                <div class="rounded-xl border border-dashed border-slate-800 p-5 text-xs text-slate-400">
                                    Block editor mounts here in Step 2.
                                </div>
                            </div>
                        `}
                    </main>
                </div>
            </div>
        `;

        bindShellEvents();
        refreshIcons();
    }

    function bindShellEvents() {
        const root = document.getElementById('handbook-studio-root');
        if (!root || root.dataset.step1Bound === '1') return;
        root.dataset.step1Bound = '1';

        root.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;

            const action = btn.dataset.action;
            if (action === 'reload') loadHandbookChapters();
            if (action === 'toggle-preview') {
                studioState.previewMode = !studioState.previewMode;
                renderStudioShell();
            }
            if (action === 'select-chapter') {
                studioState.activeChapterId = btn.dataset.chapterId;
                renderStudioShell();
            }
        });
    }

    window.openHandbookStudio = async function openHandbookStudio() {
        const activeClasses = [
            'bg-sky-950/20', 'bg-blue-600/20', 'bg-emerald-950/20', 'bg-purple-950/20',
            'text-sky-400', 'text-white', 'text-emerald-400', 'text-purple-400',
            'border-sky-500/20', 'border-blue-500/40', 'border-emerald-500/20', 'border-purple-500/20'
        ];
        document.querySelectorAll('[id^="admin-nav-"]').forEach(btn => {
            btn.classList.remove(...activeClasses);
            btn.classList.add('text-slate-400', 'border-transparent');
        });

        const navBtn = document.getElementById('admin-nav-handbook');
        if (navBtn) {
            navBtn.classList.remove('text-slate-400', 'border-transparent');
            navBtn.classList.add('bg-sky-950/20', 'text-sky-400', 'border-sky-500/20');
        }

        if (!getStudioRoot()) {
            notify('Canvas Missing', 'Could not find the Admin Control Center canvas container.', 'error');
            return;
        }

        await loadHandbookChapters();
    };
})();
(() => {
    const HANDBOOK_TABLE = 'handbook_chapters';
    const HANDBOOK_BUCKET = 'handbook-media';

    const studioState = {
        chapters: [],
        activeChapterId: null,
        previewMode: false,
        loading: false,
        saving: false,
        dirty: false,
        uploadingBlockId: null,
        error: null
    };

    function notify(title, message, type = 'info') {
        if (typeof window.showToast === 'function') {
            window.showToast(title, message, type);
        } else if (typeof window.showNotification === 'function') {
            window.showNotification({ title, message, type });
        } else {
            console.log(`[${type.toUpperCase()}] ${title}: ${message}`);
        }
    }

    function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}


    function uid(prefix = 'blk') {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }

    function refreshIcons() {
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
    }

    function createBlock(type = 'paragraph') {
        if (type === 'callout') {
            return { id: uid('callout'), type: 'callout', tone: 'tip', text: '' };
        }
        if (type === 'image') {
            return { id: uid('img'), type: 'image', url: '', path: '', caption: '' };
        }
        return { id: uid('p'), type: 'paragraph', text: '' };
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
            id: b.id || uid(`b${i}`),
            type: b.type || 'paragraph',
            tone: b.tone || 'tip',
            text: b.text || '',
            url: b.url || '',
            path: b.path || '',
            caption: b.caption || ''
        }));
    }

    function getActiveChapter() {
        return studioState.chapters.find(
            c => String(c.id) === String(studioState.activeChapterId)
        ) || null;
    }

    function reindexChapters() {
        studioState.chapters.forEach((ch, idx) => {
            ch.chapter_number = idx + 1;
        });
    }

    function getStudioRoot() {
        const sidebar = document.getElementById('sidebar-container');

        const placeholderText = Array.from(document.querySelectorAll('div, main, section')).find(el =>
            el.children.length <= 4 &&
            /ADMIN CONTROL CENTER/i.test(el.textContent || '') &&
            (!sidebar || !el.contains(sidebar))
        );

        const canvas =
            document.getElementById('admin-canvas-content') ||
            document.getElementById('admin-workspace-canvas') ||
            document.getElementById('admin-canvas') ||
            document.getElementById('admin-main-content') ||
            document.getElementById('admin-workspace') ||
            document.querySelector('[data-admin-canvas]') ||
            sidebar?.parentElement?.querySelector(':scope > main, :scope > div:not(#sidebar-container)') ||
            placeholderText?.parentElement ||
            null;

        if (!canvas) return null;

        let root = document.getElementById('handbook-studio-root');
        if (!root || !canvas.contains(root)) {
            canvas.replaceChildren();
            canvas.dataset.activeWorkspace = 'handbook_studio';
            root = document.createElement('div');
            root.id = 'handbook-studio-root';
            root.className = 'w-full h-full min-h-0 flex flex-col';
            canvas.appendChild(root);
        }
        return root;
    }

    async function loadHandbookChapters() {
        const sb = window.supabase;
        studioState.loading = true;
        studioState.error = null;
        renderStudioShell();

        if (!sb) {
            studioState.loading = false;
            studioState.error = 'Supabase client not initialized.';
            renderStudioShell();
            return;
        }

        try {
            const { data, error } = await sb
                .from(HANDBOOK_TABLE)
                .select('id, chapter_number, title, summary, is_published, blocks, updated_at')
                .order('chapter_number', { ascending: true });

            if (error) throw error;

            studioState.chapters = Array.isArray(data)
                ? data.map((row, idx) => ({
                    ...row,
                    chapter_number: Number(row.chapter_number ?? idx + 1),
                    title: row.title || `Chapter ${idx + 1}`,
                    summary: row.summary || '',
                    is_published: Boolean(row.is_published),
                    blocks: normalizeBlocks(row.blocks),
                    _isNew: false
                }))
                : [];

            if (studioState.chapters.length > 0 && !getActiveChapter()) {
                studioState.activeChapterId = studioState.chapters[0].id;
            }
            studioState.dirty = false;
        } catch (err) {
            console.error('❌ HandbookStudio load error:', err);
            studioState.error = err.message || 'Failed to load handbook_chapters.';
            notify('Load Failed', studioState.error, 'error');
        } finally {
            studioState.loading = false;
            renderStudioShell();
        }
    }

    function createChapter() {
        const nextNum = studioState.chapters.length + 1;
        const draft = {
            id: uid('draft'),
            chapter_number: nextNum,
            title: `Untitled Chapter ${nextNum}`,
            summary: '',
            is_published: false,
            blocks: [createBlock('paragraph')],
            _isNew: true
        };

        studioState.chapters.push(draft);
        studioState.activeChapterId = draft.id;
        studioState.previewMode = false;
        studioState.dirty = true;
        renderStudioShell();
    }

    function moveChapter(chapterId, delta) {
        const idx = studioState.chapters.findIndex(c => String(c.id) === String(chapterId));
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= studioState.chapters.length) return;

        const [item] = studioState.chapters.splice(idx, 1);
        studioState.chapters.splice(target, 0, item);
        reindexChapters();
        studioState.dirty = true;
        renderStudioShell();
    }

    async function deleteChapter(chapterId) {
        const ch = studioState.chapters.find(c => String(c.id) === String(chapterId));
        if (!ch) return;

        const ok = window.confirm(`Delete "${ch.title || 'Untitled Chapter'}" from the Student System Manual?`);
        if (!ok) return;

        if (!ch._isNew && window.supabase) {
            try {
                const { error } = await window.supabase
                    .from(HANDBOOK_TABLE)
                    .delete()
                    .eq('id', ch.id);

                if (error) throw error;
            } catch (err) {
                console.error('❌ Delete chapter error:', err);
                notify('Delete Failed', err.message || 'Could not delete chapter from Supabase.', 'error');
                return;
            }
        }

        studioState.chapters = studioState.chapters.filter(c => String(c.id) !== String(chapterId));
        reindexChapters();

        if (String(studioState.activeChapterId) === String(chapterId)) {
            studioState.activeChapterId = studioState.chapters[0]?.id ?? null;
        }
        studioState.dirty = false;
        notify('Chapter Deleted', `"${ch.title || 'Chapter'}" removed.`, 'success');
        renderStudioShell();
    }

    async function saveActiveChapter() {
        const ch = getActiveChapter();
        if (!ch) return;

        const sb = window.supabase;
        if (!sb) {
            notify('Supabase Missing', 'Cannot save without an initialized Supabase client.', 'error');
            return;
        }

        studioState.saving = true;
        renderStudioShell();

        const payload = {
            chapter_number: Number(ch.chapter_number) || 1,
            title: (ch.title || '').trim() || 'Untitled Chapter',
            summary: (ch.summary || '').trim(),
            is_published: Boolean(ch.is_published),
            blocks: Array.isArray(ch.blocks) ? ch.blocks : [],
            updated_at: new Date().toISOString()
        };

        try {
            let result;
            if (ch._isNew) {
                result = await sb
                    .from(HANDBOOK_TABLE)
                    .insert(payload)
                    .select('id, chapter_number, title, summary, is_published, blocks, updated_at')
                    .single();
            } else {
                result = await sb
                    .from(HANDBOOK_TABLE)
                    .update(payload)
                    .eq('id', ch.id)
                    .select('id, chapter_number, title, summary, is_published, blocks, updated_at')
                    .single();
            }

            if (result.error) throw result.error;

            const saved = {
                ...result.data,
                chapter_number: Number(result.data.chapter_number ?? payload.chapter_number),
                title: result.data.title || payload.title,
                summary: result.data.summary || '',
                is_published: Boolean(result.data.is_published),
                blocks: normalizeBlocks(result.data.blocks),
                _isNew: false
            };

            const idx = studioState.chapters.findIndex(c => String(c.id) === String(ch.id));
            if (idx >= 0) {
                studioState.chapters[idx] = saved;
            }
            studioState.activeChapterId = saved.id;
            studioState.dirty = false;

            notify(
                saved.is_published ? 'Saved & Published' : 'Draft Saved',
                `Chapter ${saved.chapter_number}: "${saved.title}" synced to Supabase.`,
                'success'
            );
        } catch (err) {
            console.error('❌ Save chapter error:', err);
            notify('Save Failed', err.message || 'Could not save chapter to Supabase.', 'error');
        } finally {
            studioState.saving = false;
            renderStudioShell();
        }
    }

    function addBlock(type) {
        const ch = getActiveChapter();
        if (!ch) return;
        ch.blocks.push(createBlock(type));
        studioState.dirty = true;
        renderStudioShell();
    }

    function moveBlock(blockId, delta) {
        const ch = getActiveChapter();
        if (!ch) return;
        const idx = ch.blocks.findIndex(b => b.id === blockId);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= ch.blocks.length) return;

        const [blk] = ch.blocks.splice(idx, 1);
        ch.blocks.splice(target, 0, blk);
        studioState.dirty = true;
        renderStudioShell();
    }

    function removeBlock(blockId) {
        const ch = getActiveChapter();
        if (!ch) return;
        ch.blocks = ch.blocks.filter(b => b.id !== blockId);
        studioState.dirty = true;
        renderStudioShell();
    }

    async function uploadScreenshot(blockId, file) {
        const ch = getActiveChapter();
        const block = ch?.blocks.find(b => b.id === blockId);
        if (!ch || !block || !file) return;

        const sb = window.supabase;
        if (!sb) {
            notify('Supabase Missing', 'Cannot upload screenshot without Supabase.', 'error');
            return;
        }

        const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
        const storagePath = `chapters/${ch.id}/${block.id}-${Date.now()}.${ext || 'png'}`;

        studioState.uploadingBlockId = blockId;
        renderStudioShell();

        try {
            const { error: uploadError } = await sb.storage
                .from(HANDBOOK_BUCKET)
                .upload(storagePath, file, { cacheControl: '3600', upsert: true });

            if (uploadError) throw uploadError;

            const { data: pubData } = sb.storage
                .from(HANDBOOK_BUCKET)
                .getPublicUrl(storagePath);

            block.path = storagePath;
            block.url = pubData?.publicUrl || '';
            studioState.dirty = true;
            notify('Screenshot Uploaded', 'Stored in handbook-media. Click Save to persist.', 'success');
        } catch (err) {
            console.error('❌ Screenshot upload error:', err);
            notify('Upload Failed', err.message || 'Could not upload to handbook-media.', 'error');
        } finally {
            studioState.uploadingBlockId = null;
            renderStudioShell();
        }
    }

    function renderBlockEditor(block, index, total) {
        const moveButtons = `
            <div class="flex items-center gap-1">
                <button type="button" data-action="move-block" data-block-id="${escapeHtml(block.id)}" data-delta="-1" ${index === 0 ? 'disabled' : ''}
                    class="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60 disabled:opacity-30 cursor-pointer" title="Move Up">
                    <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" data-action="move-block" data-block-id="${escapeHtml(block.id)}" data-delta="1" ${index === total - 1 ? 'disabled' : ''}
                    class="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60 disabled:opacity-30 cursor-pointer" title="Move Down">
                    <i data-lucide="arrow-down" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" data-action="remove-block" data-block-id="${escapeHtml(block.id)}"
                    class="p-1.5 rounded-lg border border-rose-500/20 text-rose-400 hover:bg-rose-950/30 cursor-pointer" title="Delete Block">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
            </div>
        `;

        if (block.type === 'callout') {
            return `
                <div class="rounded-2xl border border-amber-500/25 bg-amber-950/15 p-4 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2">
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                Callout / Tip
                            </span>
                            <select data-block-field="tone" data-block-id="${escapeHtml(block.id)}"
                                class="bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-amber-500/50">
                                <option value="tip" ${block.tone === 'tip' ? 'selected' : ''}>Study Tip</option>
                                <option value="warning" ${block.tone === 'warning' ? 'selected' : ''}>Watch Out</option>
                                <option value="ai" ${block.tone === 'ai' ? 'selected' : ''}>AI Grading Note</option>
                            </select>
                        </div>
                        ${moveButtons}
                    </div>
                    <textarea data-block-field="text" data-block-id="${escapeHtml(block.id)}" rows="3"
                        placeholder="Highlight key study habits, warnings, or AI grading feedback pointers..."
                        class="w-full rounded-xl bg-[#070e1e]/90 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/50">${escapeHtml(block.text)}</textarea>
                </div>
            `;
        }

        if (block.type === 'image') {
            const isUploading = studioState.uploadingBlockId === block.id;
            return `
                <div class="rounded-2xl border border-sky-500/25 bg-sky-950/10 p-4 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            Screenshot + Caption
                        </span>
                        ${moveButtons}
                    </div>

                    <div class="flex flex-wrap items-center gap-3">
                        <label class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-200 text-xs font-bold cursor-pointer">
                            <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                            <span>${isUploading ? 'Uploading...' : 'Upload Screenshot'}</span>
                            <input type="file" accept="image/*" class="hidden" data-upload-block="${escapeHtml(block.id)}" ${isUploading ? 'disabled' : ''}>
                        </label>
                        ${block.path ? `<span class="text-[11px] text-slate-400 truncate max-w-xs">${escapeHtml(block.path)}</span>` : ''}
                    </div>

                    ${block.url ? `
                        <div class="rounded-xl overflow-hidden border border-slate-800 bg-slate-950/70">
                            <img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.caption || 'Manual screenshot')}" class="max-h-64 w-full object-contain">
                        </div>
                    ` : ''}

                    <input type="text" data-block-field="caption" data-block-id="${escapeHtml(block.id)}"
                        value="${escapeHtml(block.caption)}"
                        placeholder="Caption (e.g., Mobile money confirmation screen or AI feedback breakdown)..."
                        class="w-full rounded-xl bg-[#070e1e]/90 border border-slate-800 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/50">
                </div>
            `;
        }

        return `
            <div class="rounded-2xl border border-slate-800/80 bg-[#070e1e]/70 p-4 space-y-3">
                <div class="flex items-center justify-between gap-3">
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-slate-800 text-slate-300">
                        Text / Notes
                    </span>
                    ${moveButtons}
                </div>
                <textarea data-block-field="text" data-block-id="${escapeHtml(block.id)}" rows="5"
                    placeholder="Write or paste chapter notes, workflows, or question-type explanations..."
                    class="w-full rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/50">${escapeHtml(block.text)}</textarea>
            </div>
        `;
    }

    function renderChapterList() {
        if (studioState.loading) {
            return `<div class="py-10 text-center text-xs text-slate-500">Loading chapters...</div>`;
        }
        if (studioState.error) {
            return `
                <div class="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs text-rose-200">
                    ${escapeHtml(studioState.error)}
                </div>
            `;
        }
        if (studioState.chapters.length === 0) {
            return `
                <div class="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500 space-y-2">
                    <p>No chapters yet.</p>
                    <button type="button" data-action="create-chapter" class="text-sky-400 font-bold underline cursor-pointer">
                        Create Chapter 1
                    </button>
                </div>
            `;
        }

        return `
            <div class="space-y-1.5">
                ${studioState.chapters.map((ch, idx) => {
                    const isActive = String(ch.id) === String(studioState.activeChapterId);
                    const num = ch.chapter_number ?? idx + 1;
                    return `
                        <div class="group rounded-xl border p-2.5 transition ${
                            isActive
                                ? 'border-sky-500/40 bg-sky-950/25'
                                : 'border-slate-800/70 bg-slate-950/40 hover:border-slate-700'
                        }">
                            <button type="button" data-action="select-chapter" data-chapter-id="${escapeHtml(ch.id)}"
                                class="w-full text-left cursor-pointer">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="text-[10px] font-black uppercase tracking-wider text-sky-400">
                                        Ch. ${escapeHtml(num)}
                                    </span>
                                    <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                        ch.is_published
                                            ? 'bg-emerald-500/15 text-emerald-300'
                                            : 'bg-slate-800 text-slate-400'
                                    }">
                                        ${ch.is_published ? 'Live' : 'Draft'}
                                    </span>
                                </div>
                                <div class="mt-1 text-xs font-bold text-slate-100 truncate">
                                    ${escapeHtml(ch.title || 'Untitled Chapter')}
                                </div>
                            </button>

                            <div class="mt-2 flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100">
                                <button type="button" data-action="move-chapter" data-chapter-id="${escapeHtml(ch.id)}" data-delta="-1"
                                    ${idx === 0 ? 'disabled' : ''}
                                    class="p-1 rounded border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer" title="Move Up">
                                    <i data-lucide="chevron-up" class="w-3 h-3"></i>
                                </button>
                                <button type="button" data-action="move-chapter" data-chapter-id="${escapeHtml(ch.id)}" data-delta="1"
                                    ${idx === studioState.chapters.length - 1 ? 'disabled' : ''}
                                    class="p-1 rounded border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer" title="Move Down">
                                    <i data-lucide="chevron-down" class="w-3 h-3"></i>
                                </button>
                                <button type="button" data-action="delete-chapter" data-chapter-id="${escapeHtml(ch.id)}"
                                    class="p-1 rounded border border-rose-500/20 text-rose-400 hover:bg-rose-950/30 cursor-pointer" title="Delete Chapter">
                                    <i data-lucide="trash-2" class="w-3 h-3"></i>
                                </button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

      function renderChapterContent(active) {
        if (studioState.previewMode) {
            return `
                <article class="max-w-3xl mx-auto space-y-6 py-2">
                    <header class="border-b border-slate-800 pb-5 space-y-3">
                        <div class="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-400">
                            Chapter ${escapeHtml(active.chapter_number)} • ${active.is_published ? 'Published Preview' : 'Draft Preview'}
                        </div>
                        <h2 class="text-2xl font-bold tracking-tight text-white">
                            ${escapeHtml(active.title || 'Untitled Chapter')}
                        </h2>
                        ${active.summary ? `
                            <p class="text-[15px] font-medium leading-relaxed text-slate-100 max-w-[65ch] whitespace-pre-line border-l-2 border-sky-400/70 pl-3.5 py-0.5">
                                ${escapeHtml(active.summary)}
                            </p>
                        ` : ''}
                    </header>

                    <div class="flex flex-col items-start gap-4">
                        ${active.blocks.length === 0 ? `
                            <div class="w-full rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                                No content blocks yet. Switch to Editor View to add Text, Callout, or Screenshot blocks.
                            </div>
                        ` : active.blocks.map(b => {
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
                                    <aside class="rounded-xl border-l-4 ${boxClasses} px-4 py-3 max-w-[65ch] w-fit" style="height:auto;min-height:0;">
                                        <div class="text-[10px] font-bold uppercase tracking-wider ${labelClass}" style="margin:0 0 6px 0;line-height:1.2;">${toneLabel}</div>
                                        <p class="text-sm leading-6 whitespace-pre-line" style="margin:0;">${escapeHtml(b.text)}</p>
                                    </aside>
                                `;
                            }
                            if (b.type === 'image') {
                                return `
                                    <figure class="w-full rounded-2xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                                        ${b.url ? `<img src="${escapeHtml(b.url)}" alt="${escapeHtml(b.caption || '')}" class="w-full max-h-96 object-contain rounded-xl">` : `<div class="py-8 text-center text-xs text-slate-500">No screenshot uploaded yet.</div>`}
                                        ${b.caption ? `<figcaption class="text-xs text-slate-400 text-center">${escapeHtml(b.caption)}</figcaption>` : ''}
                                    </figure>
                                `;
                            }
                            return `<p class="text-[15px] leading-7 text-slate-200 max-w-[65ch] whitespace-pre-line" style="margin:0;">${escapeHtml(b.text)}</p>`;
                        }).join('')}
                    </div>
                </article>
            `;
        }

        return `
            <div class="max-w-4xl space-y-5">
                <div class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
                    <div>
                        <label for="handbook-chapter-title" class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                            Chapter Title
                        </label>
                        <input id="handbook-chapter-title" type="text" value="${escapeHtml(active.title)}"
                            class="w-full rounded-xl bg-[#070e1e]/90 border border-slate-800 px-4 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-sky-500/50">
                    </div>
                    <label class="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-800 bg-[#070e1e]/90 text-xs font-bold text-slate-200 cursor-pointer">
                        <input id="handbook-chapter-published" type="checkbox" ${active.is_published ? 'checked' : ''} class="accent-sky-400">
                        <span>Published</span>
                    </label>
                </div>

                <div>
                    <label for="handbook-chapter-summary" class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                        Chapter Summary
                    </label>
                    <textarea id="handbook-chapter-summary" rows="2"
                        placeholder="Short overview shown in the student Table of Contents..."
                        class="w-full rounded-xl bg-[#070e1e]/90 border border-slate-800 px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-sky-500/50">${escapeHtml(active.summary)}</textarea>
                </div>

                <!-- Block Toolbar -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                    <span class="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                        Content Blocks (${active.blocks.length})
                    </span>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" data-action="add-block" data-block-type="paragraph"
                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900/70 text-xs font-bold text-slate-200 hover:border-sky-500/40 cursor-pointer">
                            <i data-lucide="align-left" class="w-3.5 h-3.5"></i>
                            <span>+ Text</span>
                        </button>
                        <button type="button" data-action="add-block" data-block-type="callout"
                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-950/20 text-xs font-bold text-amber-200 hover:bg-amber-950/35 cursor-pointer">
                            <i data-lucide="lightbulb" class="w-3.5 h-3.5"></i>
                            <span>+ Callout</span>
                        </button>
                        <button type="button" data-action="add-block" data-block-type="image"
                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-950/20 text-xs font-bold text-sky-200 hover:bg-sky-950/35 cursor-pointer">
                            <i data-lucide="image" class="w-3.5 h-3.5"></i>
                            <span>+ Screenshot</span>
                        </button>
                    </div>
                </div>

                <!-- Block Stack -->
                <div class="space-y-3">
                    ${active.blocks.length === 0 ? `
                        <div class="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                            Use the buttons above to add your first Text, Callout, or Screenshot block.
                        </div>
                    ` : active.blocks.map((blk, i) => renderBlockEditor(blk, i, active.blocks.length)).join('')}
                </div>
            </div>
        `;
    }


    function renderStudioShell() {
        const root = getStudioRoot();
        if (!root) return;

        const active = getActiveChapter();

        root.innerHTML = `
            <div class="h-full min-h-0 flex flex-col bg-[#060c1a] text-slate-100">
                <header class="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800/80 bg-[#070e1e]/80">
                    <div>
                        <div class="text-[10px] font-black uppercase tracking-[0.25em] text-sky-400">
                            Back-Office Studio • Step 4 Content Blocks
                        </div>
                        <h1 class="text-base font-black uppercase tracking-wide text-white">
                            Student System Manual
                        </h1>
                    </div>
                    <div class="flex items-center gap-2">
                        ${studioState.dirty ? `
                            <span class="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                Unsaved Changes
                            </span>
                        ` : ''}
                        <button type="button" data-action="reload"
                            class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 text-xs font-bold text-slate-300 hover:bg-slate-800/60 cursor-pointer">
                            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                            <span>Refresh</span>
                        </button>
                        <button type="button" data-action="toggle-preview"
                            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border ${
                                studioState.previewMode
                                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                    : 'border-slate-800 text-slate-200 hover:bg-slate-800/60'
                            } text-xs font-bold cursor-pointer">
                            <i data-lucide="eye" class="w-3.5 h-3.5"></i>
                            <span>${studioState.previewMode ? 'Editor View' : 'Preview View'}</span>
                        </button>
                        <button type="button" data-action="save-chapter" ${!active || studioState.saving ? 'disabled' : ''}
                            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer">
                            <i data-lucide="save" class="w-3.5 h-3.5"></i>
                            <span>${studioState.saving ? 'Saving...' : 'Save'}</span>
                        </button>
                    </div>
                </header>

                <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[290px_1fr]">
                    <aside class="border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#070e1e]/50 p-4 overflow-y-auto space-y-3">
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                Table of Contents (${studioState.chapters.length})
                            </span>
                            <button type="button" data-action="create-chapter"
                                class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-bold cursor-pointer">
                                <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                                <span>New</span>
                            </button>
                        </div>
                        ${renderChapterList()}
                    </aside>

                    <main class="p-6 overflow-y-auto">
                        ${!active ? `
                            <div class="h-full flex flex-col items-center justify-center text-center text-slate-500 gap-2">
                                <i data-lucide="book-open" class="w-8 h-8 text-slate-600"></i>
                                <p class="text-sm">Click <strong>New</strong> in the TOC to create your first chapter.</p>
                            </div>
                        ` : renderChapterContent(active)}
                    </main>
                </div>
            </div>
        `;

        bindStudioEvents();
        refreshIcons();
    }

    function bindStudioEvents() {
        const root = document.getElementById('handbook-studio-root');
        if (!root || root.dataset.step4Bound === '1') return;
        root.dataset.step4Bound = '1';

        root.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;

            const action = btn.dataset.action;
            if (action === 'reload') return loadHandbookChapters();
            if (action === 'create-chapter') return createChapter();
            if (action === 'save-chapter') return saveActiveChapter();
            if (action === 'toggle-preview') {
                studioState.previewMode = !studioState.previewMode;
                return renderStudioShell();
            }
            if (action === 'select-chapter') {
                studioState.activeChapterId = btn.dataset.chapterId;
                studioState.previewMode = false;
                return renderStudioShell();
            }
            if (action === 'move-chapter') {
                return moveChapter(btn.dataset.chapterId, Number(btn.dataset.delta || 0));
            }
            if (action === 'delete-chapter') {
                return deleteChapter(btn.dataset.chapterId);
            }
            if (action === 'add-block') {
                return addBlock(btn.dataset.blockType);
            }
            if (action === 'move-block') {
                return moveBlock(btn.dataset.blockId, Number(btn.dataset.delta || 0));
            }
            if (action === 'remove-block') {
                return removeBlock(btn.dataset.blockId);
            }
        });

        root.addEventListener('input', (e) => {
            const active = getActiveChapter();
            if (!active) return;

            if (e.target.id === 'handbook-chapter-title') {
                active.title = e.target.value;
                studioState.dirty = true;
                return;
            }
            if (e.target.id === 'handbook-chapter-summary') {
                active.summary = e.target.value;
                studioState.dirty = true;
                return;
            }

            const blockId = e.target.dataset.blockId;
            const field = e.target.dataset.blockField;
            if (blockId && field) {
                const blk = active.blocks.find(b => b.id === blockId);
                if (blk) {
                    blk[field] = e.target.value;
                    studioState.dirty = true;
                }
            }
        });

        root.addEventListener('change', async (e) => {
            const active = getActiveChapter();
            if (!active) return;

            if (e.target.id === 'handbook-chapter-published') {
                active.is_published = e.target.checked;
                studioState.dirty = true;
                return;
            }

            const blockId = e.target.dataset.blockId;
            const field = e.target.dataset.blockField;
            if (blockId && field) {
                const blk = active.blocks.find(b => b.id === blockId);
                if (blk) {
                    blk[field] = e.target.value;
                    studioState.dirty = true;
                }
                return;
            }

            const uploadBlockId = e.target.dataset.uploadBlock;
            if (uploadBlockId && e.target.files?.[0]) {
                await uploadScreenshot(uploadBlockId, e.target.files[0]);
            }
        });
    }

    window.openHandbookStudio = async function openHandbookStudio() {
        const activeClasses = [
            'bg-sky-950/20', 'bg-blue-600/20', 'bg-emerald-950/20', 'bg-purple-950/20',
            'text-sky-400', 'text-white', 'text-emerald-400', 'text-purple-400',
            'border-sky-500/20', 'border-blue-500/40', 'border-emerald-500/20', 'border-purple-500/20'
        ];
        document.querySelectorAll('[id^="admin-nav-"]').forEach(btn => {
            btn.classList.remove(...activeClasses);
            btn.classList.add('text-slate-400', 'border-transparent');
        });

        const navBtn = document.getElementById('admin-nav-handbook');
        if (navBtn) {
            navBtn.classList.remove('text-slate-400', 'border-transparent');
            navBtn.classList.add('bg-sky-950/20', 'text-sky-400', 'border-sky-500/20');
        }

        if (!getStudioRoot()) {
            notify('Canvas Missing', 'Could not find the Admin Control Center canvas container.', 'error');
            return;
        }

        await loadHandbookChapters();
    };
})();
