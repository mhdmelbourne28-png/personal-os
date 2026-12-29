import {
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FileUp,
  Globe,
  Layers,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccountSlot,
  Goal,
  PortableSkill,
  SkillCategory,
  SkillSource,
  SkillStatus,
  WorkspaceAccount,
} from '../types';
import {
  buildAntigravityMcpSnippet,
  buildGeminiGemInstructions,
  buildSkillMarkdown,
  parseSkillMarkdown,
  SKILL_TEMPLATES,
  slugifySkillName,
  validateSkillDraft,
  type SkillDraft,
} from '../services/skillParser';

type StudioTab = 'library' | 'build' | 'import';
type ImportMethod = 'file' | 'paste' | 'url';
type PreviewFormat = 'skill_md' | 'gemini_gem';

const SOURCE_LABELS: Record<SkillSource, string> = {
  builder: 'Built in Studio',
  imported_file: 'Imported File',
  imported_paste: 'Pasted Markdown',
  imported_url: 'GitHub Import',
  template: 'Template',
};

const STATUS_BADGE: Record<SkillStatus, string> = {
  active: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  draft: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  archived: 'border-slate-700 bg-slate-800/80 text-slate-400',
};

function createBlankDraft(): SkillDraft {
  return {
    slug: '',
    title: '',
    description: '',
    category: 'custom',
    instructions: '',
    guardrails: '',
    tagsText: '',
    source: 'builder',
    sourceOrigin: '',
    status: 'active',
  };
}

export function SkillStudio({
  skills,
  accounts,
  activeGoals,
  slotLabels,
  wakeTime,
  workWindow,
  coachTone,
  onChangeWakeTime,
  onChangeWorkWindow,
  onChangeCoachTone,
  onSaveSkill,
  onToggleSkillStatus,
  onRequestDeleteSkill,
  onFetchRemoteSkill,
  onCopyWithFeedback,
  copiedKey,
  onRunSkillInAssistant,
  onNotify,
}: {
  skills: PortableSkill[];
  accounts: WorkspaceAccount[];
  activeGoals: Goal[];
  slotLabels: Record<AccountSlot, string>;
  wakeTime: string;
  workWindow: string;
  coachTone: string;
  onChangeWakeTime: (val: string) => void;
  onChangeWorkWindow: (val: string) => void;
  onChangeCoachTone: (val: string) => void;
  onSaveSkill: (draft: SkillDraft) => Promise<boolean>;
  onToggleSkillStatus: (skill: PortableSkill, nextStatus: SkillStatus) => Promise<void>;
  onRequestDeleteSkill: (skill: PortableSkill) => void;
  onFetchRemoteSkill: (url: string) => Promise<{ content: string; resolvedUrl: string }>;
  onCopyWithFeedback: (key: string, value: string) => Promise<void>;
  copiedKey: string | null;
  onRunSkillInAssistant?: (skill: PortableSkill) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [studioTab, setStudioTab] = useState<StudioTab>('library');
  const [importMethod, setImportMethod] = useState<ImportMethod>('file');

  // Library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SkillStatus>('all');
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null);
  const [libraryPreviewFormat, setLibraryPreviewFormat] = useState<PreviewFormat>('skill_md');

  // Builder state
  const [draft, setDraft] = useState<SkillDraft>(() => createBlankDraft());
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [builderErrors, setBuilderErrors] = useState<string[]>([]);
  const [builderPreviewFormat, setBuilderPreviewFormat] = useState<PreviewFormat>('skill_md');

  // Import state
  const [pasteInput, setPasteInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importedDraft, setImportedDraft] = useState<SkillDraft | null>(null);
  const [savingImport, setSavingImport] = useState(false);

  const fileInputId = useId();
  const formHeadingId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const templateContext = useMemo(() => {
    const accountLines = ([1, 2, 3] as AccountSlot[])
      .map(
        (slot) =>
          `- **Slot ${slot} (${slotLabels[slot]})**: ${
            accounts.find((a) => a.slot === slot)?.email || 'Connect in 3-Account Hub'
          }`
      )
      .join('\n');
    const goalLines =
      activeGoals.length > 0
        ? activeGoals
            .map(
              (g) =>
                `- **[${g.domain}]** ${g.title} (${g.progress}%)${
                  g.nextAction ? ` — Next: ${g.nextAction}` : ''
                }`
            )
            .join('\n')
        : '- Add active goals in Future Goals to hydrate this section.';
    return { accountLines, goalLines, wakeTime, workWindow, coachTone };
  }, [accounts, activeGoals, slotLabels, wakeTime, workWindow, coachTone]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return skills.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.tagsText || '').toLowerCase().includes(q)
      );
    });
  }, [skills, searchQuery, statusFilter]);

  const liveBuilderMarkdown = useMemo(() => buildSkillMarkdown(draft), [draft]);
  const liveBuilderGem = useMemo(
    () => buildGeminiGemInstructions(draft, templateContext.accountLines),
    [draft, templateContext.accountLines]
  );
  const mcpConfigSnippet = useMemo(() => buildAntigravityMcpSnippet(), []);
  const liveValidation = useMemo(() => validateSkillDraft(draft), [draft]);
  const importedMarkdown = useMemo(
    () => (importedDraft ? buildSkillMarkdown(importedDraft) : ''),
    [importedDraft]
  );

  function downloadMarkdown(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openNewSkillBuilder(templateId?: string) {
    setBuilderErrors([]);
    if (templateId) {
      const tpl = SKILL_TEMPLATES.find((t) => t.id === templateId);
      if (tpl) {
        setDraft(tpl.build(templateContext));
        setSlugTouched(true);
        setStudioTab('build');
        return;
      }
    }
    setDraft(createBlankDraft());
    setSlugTouched(false);
    setStudioTab('build');
  }

  function openEditSkill(skill: PortableSkill) {
    setBuilderErrors([]);
    setDraft({
      id: skill.id,
      slug: skill.slug,
      title: skill.title,
      description: skill.description,
      category: skill.category,
      instructions: skill.instructions,
      guardrails: skill.guardrails || '',
      tagsText: skill.tagsText || '',
      source: skill.source,
      sourceOrigin: skill.sourceOrigin || '',
      status: skill.status,
    });
    setSlugTouched(true);
    setStudioTab('build');
  }

  async function handleBuilderSubmit(e: FormEvent) {
    e.preventDefault();
    const check = validateSkillDraft(draft);
    if (!check.valid) {
      setBuilderErrors(check.errors);
      onNotify(check.errors[0], true);
      return;
    }
    setBuilderErrors([]);
    setSaving(true);
    try {
      const ok = await onSaveSkill(draft);
      if (ok) {
        setDraft(createBlankDraft());
        setSlugTouched(false);
        setStudioTab('library');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (file.size > 64 * 1024) {
      onNotify('Skill file exceeds 64 KB limit. Trim large reference docs into separate files.', true);
      return;
    }
    const text = await file.text();
    const parsed = parseSkillMarkdown(text, {
      source: 'imported_file',
      sourceOrigin: file.name,
      fallbackName: file.name,
    });
    setImportWarnings(parsed.warnings);
    setImportedDraft(parsed.draft);
    onNotify(`Parsed "${file.name}" — review below and save to your library.`);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void handleFileSelected(file);
  }

  function handleParsePasted(e: FormEvent) {
    e.preventDefault();
    if (!pasteInput.trim()) {
      onNotify('Paste an existing SKILL.md or prompt instructions first.', true);
      return;
    }
    const parsed = parseSkillMarkdown(pasteInput, {
      source: 'imported_paste',
      sourceOrigin: 'pasted-markdown',
    });
    setImportWarnings(parsed.warnings);
    setImportedDraft(parsed.draft);
    onNotify('Parsed pasted skill — review below and save to your library.');
  }

  async function handleImportFromUrl(e: FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onNotify('Enter a GitHub or Gist SKILL.md URL first.', true);
      return;
    }
    setFetchingUrl(true);
    setImportWarnings([]);
    try {
      const { content, resolvedUrl } = await onFetchRemoteSkill(trimmed);
      const filename = resolvedUrl.split('/').pop() || 'imported-skill.md';
      const fallback =
        filename.toLowerCase() === 'skill.md'
          ? resolvedUrl.split('/').slice(-2, -1)[0] || 'github-skill'
          : filename;
      const parsed = parseSkillMarkdown(content, {
        source: 'imported_url',
        sourceOrigin: resolvedUrl,
        fallbackName: fallback,
      });
      setImportWarnings(parsed.warnings);
      setImportedDraft(parsed.draft);
      onNotify(`Fetched and parsed skill from GitHub (${parsed.draft.slug}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setFetchingUrl(false);
    }
  }

  async function handleCommitImport() {
    if (!importedDraft) return;
    const check = validateSkillDraft(importedDraft);
    if (!check.valid) {
      onNotify(check.errors[0], true);
      return;
    }
    setSavingImport(true);
    try {
      const ok = await onSaveSkill(importedDraft);
      if (ok) {
        setImportedDraft(null);
        setImportWarnings([]);
        setPasteInput('');
        setUrlInput('');
        setStudioTab('library');
      }
    } finally {
      setSavingImport(false);
    }
  }

  function sendImportedToBuilder() {
    if (!importedDraft) return;
    setDraft(importedDraft);
    setSlugTouched(true);
    setImportedDraft(null);
    setImportWarnings([]);
    setStudioTab('build');
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Skill Studio</h2>
          <p className="text-sm text-slate-400">
            Build new custom skills, import existing <code className="text-sky-300">SKILL.md</code> files from anywhere, and carry your portable library across devices.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openNewSkillBuilder()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            <span>Build New Skill</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('import')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
          >
            <Upload className="h-4 w-4" />
            <span>Import Skill</span>
          </button>
        </div>
      </div>

      {/* Studio Mode Switcher */}
      <div
        role="tablist"
        aria-label="Skill Studio views"
        className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-800 bg-slate-900/80 p-1.5"
      >
        {(
          [
            { id: 'library', label: `My Library (${skills.length})`, icon: BookOpen },
            {
              id: 'build',
              label: draft.id ? 'Editing Skill' : 'Build New Skill',
              icon: Sparkles,
            },
            { id: 'import', label: 'Import Existing Skill', icon: FileUp },
          ] as Array<{ id: StudioTab; label: string; icon: typeof BookOpen }>
        ).map(({ id, label, icon: Icon }) => {
          const active = studioTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStudioTab(id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW 1: MY SKILL LIBRARY                                       */}
      {/* ================================================================= */}
      {studioTab === 'library' && (
        <div className="space-y-5">
          {/* Search & Filter */}
          <search className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <label htmlFor="skill-library-search" className="visually-hidden">
                Search skills
              </label>
              <input
                id="skill-library-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search skills by name, slug, trigger, or tag..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'active', 'draft', 'archived'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                    statusFilter === st
                      ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                      : 'border border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </search>

          {/* Saved Skills Grid */}
          {filteredSkills.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredSkills.map((skill) => {
                const md = buildSkillMarkdown(skill);
                const gemText = buildGeminiGemInstructions(skill, templateContext.accountLines);
                const isExpanded = expandedPreviewId === skill.id;
                const tags = (skill.tagsText || '')
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean);
                return (
                  <article
                    key={skill.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-white">{skill.title}</h3>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                STATUS_BADGE[skill.status]
                              }`}
                            >
                              {skill.status}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-xs text-sky-300">/{skill.slug}</p>
                        </div>

                        <span className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1 text-[10px] font-medium text-slate-300">
                          {SOURCE_LABELS[skill.source]}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">{skill.description}</p>

                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[10px] text-slate-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {isExpanded && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[10px]">
                              <button
                                type="button"
                                onClick={() => setLibraryPreviewFormat('skill_md')}
                                className={`cursor-pointer rounded-md px-2 py-1 font-semibold transition ${
                                  libraryPreviewFormat === 'skill_md'
                                    ? 'bg-sky-500/20 text-sky-200'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                SKILL.md (Antigravity)
                              </button>
                              <button
                                type="button"
                                onClick={() => setLibraryPreviewFormat('gemini_gem')}
                                className={`cursor-pointer rounded-md px-2 py-1 font-semibold transition ${
                                  libraryPreviewFormat === 'gemini_gem'
                                    ? 'bg-indigo-500/25 text-indigo-200'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Gemini Gem (All 3 Accounts)
                              </button>
                            </div>
                          </div>
                          <pre className="scrollbar-thin max-h-60 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed text-sky-100">
                            {libraryPreviewFormat === 'skill_md' ? md : gemText}
                          </pre>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {onRunSkillInAssistant && skill.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => onRunSkillInAssistant(skill)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" /> Run
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditSkill(skill)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPreviewId(isExpanded ? null : skill.id)
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          <FileCode2 className="h-3.5 w-3.5" />
                          {isExpanded ? 'Hide' : 'Preview'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onCopyWithFeedback(`skill_${skill.id}`, md)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedKey === `skill_${skill.id}` ? 'Copied MD' : 'SKILL.md'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onCopyWithFeedback(`gem_${skill.id}`, gemText)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          {copiedKey === `gem_${skill.id}` ? 'Copied Gem!' : 'Copy for Gemini'}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadMarkdown(`${skill.slug}-SKILL.md`, md)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
                        >
                          <Download className="h-3.5 w-3.5" /> Export
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleSkillStatus(
                              skill,
                              skill.status === 'active' ? 'draft' : 'active'
                            )
                          }
                          className="cursor-pointer rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-white"
                        >
                          {skill.status === 'active' ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteSkill(skill)}
                          aria-label={`Delete skill ${skill.title}`}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-sky-400" />
              <h3 className="mt-3 text-base font-semibold text-white">
                {skills.length === 0
                  ? 'Start your portable Skill Library'
                  : 'No skills match your current filter'}
              </h3>
              <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
                {skills.length === 0
                  ? 'Build a new skill from scratch, load a ready-made Personal OS template, or import an existing SKILL.md from your computer, clipboard, or GitHub.'
                  : 'Try clearing your search query or switching the status filter.'}
              </p>
              {skills.length === 0 && (
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openNewSkillBuilder('personal-os-orchestrator')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Start from Personal OS Template
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTab('import')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import Existing SKILL.md
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick-Start Templates Strip */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Starter Skill Blueprints</h3>
                <p className="text-xs text-slate-400">
                  Load any blueprint into the builder and customize it to your workflow.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-400">
                  <span>Wake:</span>
                  <input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => onChangeWakeTime(e.target.value)}
                    className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-400">
                  <span>Work:</span>
                  <input
                    type="text"
                    value={workWindow}
                    onChange={(e) => onChangeWorkWindow(e.target.value)}
                    className="w-28 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-400">
                  <span>Tone:</span>
                  <input
                    type="text"
                    value={coachTone}
                    onChange={(e) => onChangeCoachTone(e.target.value)}
                    className="w-40 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                </label>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SKILL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openNewSkillBuilder(tpl.id)}
                  className="flex cursor-pointer flex-col items-start rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-left transition hover:border-sky-500/40 hover:bg-slate-900"
                >
                  <span className="text-xs font-semibold text-white">{tpl.label}</span>
                  <span className="mt-1 text-[11px] leading-snug text-slate-400">
                    {tpl.tagline}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 2: BUILD NEW / EDIT SKILL                                 */}
      {/* ================================================================= */}
      {studioTab === 'build' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleBuilderSubmit}
            aria-labelledby={formHeadingId}
            noValidate
            className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={formHeadingId} className="text-base font-semibold text-white">
                {draft.id ? `Edit Skill: ${draft.title || draft.slug}` : 'Build a New Portable Skill'}
              </h3>
              <button
                type="button"
                onClick={() => openNewSkillBuilder()}
                className="cursor-pointer text-xs font-medium text-slate-400 hover:text-white"
              >
                Reset Form
              </button>
            </div>

            {builderErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <p className="font-semibold text-rose-300">Please fix before saving:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {builderErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="studio-field space-y-1">
                <label htmlFor="skill-title" className="block text-xs font-medium text-slate-200">
                  Skill Title <span aria-hidden="true" className="text-rose-400">*</span>
                </label>
                <span id="skill-title-hint" className="block text-[11px] text-slate-400">
                  Human-friendly display name (max 120 chars).
                </span>
                <input
                  id="skill-title"
                  name="title"
                  type="text"
                  required
                  maxLength={120}
                  value={draft.title}
                  aria-describedby="skill-title-hint"
                  placeholder="e.g., Weekly Career Review"
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      title: nextTitle,
                      slug: slugTouched ? prev.slug : slugifySkillName(nextTitle),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <p className="field-error text-[11px] text-rose-400">
                  Error: Enter a skill title.
                </p>
              </div>

              <div className="studio-field space-y-1">
                <label htmlFor="skill-slug" className="block text-xs font-medium text-slate-200">
                  Skill Slug <span aria-hidden="true" className="text-rose-400">*</span>
                </label>
                <span id="skill-slug-hint" className="block text-[11px] text-slate-400">
                  Lowercase letters, numbers, and hyphens only.
                </span>
                <input
                  id="skill-slug"
                  name="slug"
                  type="text"
                  required
                  maxLength={64}
                  pattern="^[a-z0-9][a-z0-9-]{0,63}$"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={draft.slug}
                  aria-describedby="skill-slug-hint"
                  placeholder="weekly-career-review"
                  onChange={(e) => {
                    setSlugTouched(true);
                    setDraft((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }));
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-sky-300 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <p className="field-error text-[11px] text-rose-400">
                  Error: Use lowercase letters, numbers, and hyphens (start with letter/number).
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="skill-category" className="block text-xs font-medium text-slate-200">
                  Category
                </label>
                <select
                  id="skill-category"
                  name="category"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, category: e.target.value as SkillCategory }))
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="orchestration">Daily Orchestration</option>
                  <option value="workspace">Google Workspace</option>
                  <option value="fitness">Fitness & Health</option>
                  <option value="career">Career & Goals</option>
                  <option value="coding">Engineering & Coding</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <fieldset className="space-y-1">
                <legend className="text-xs font-medium text-slate-200">Status</legend>
                <div className="flex gap-2 pt-1">
                  {(['active', 'draft', 'archived'] as SkillStatus[]).map((st) => (
                    <label
                      key={st}
                      className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium capitalize transition ${
                        draft.status === st
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <input
                        type="radio"
                        name="status"
                        value={st}
                        checked={draft.status === st}
                        onChange={() => setDraft((prev) => ({ ...prev, status: st }))}
                        className="accent-sky-500"
                      />
                      <span>{st}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="studio-field space-y-1">
              <label htmlFor="skill-description" className="block text-xs font-medium text-slate-200">
                Trigger Description <span aria-hidden="true" className="text-rose-400">*</span>
              </label>
              <span id="skill-desc-hint" className="block text-[11px] text-slate-400">
                Tell the assistant <strong>what</strong> this skill does and <strong>when</strong> to activate it (start with &ldquo;Use when...&rdquo;).
              </span>
              <textarea
                id="skill-description"
                name="description"
                required
                minLength={12}
                maxLength={600}
                rows={2}
                value={draft.description}
                aria-describedby="skill-desc-hint"
                placeholder="Use when the user asks to plan their weekly study roadmap and align tasks to career goals."
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <p className="field-error text-[11px] text-rose-400">
                Error: Write at least 12 characters explaining when to use this skill.
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="skill-tags" className="block text-xs font-medium text-slate-200">
                Tags (optional)
              </label>
              <span id="skill-tags-hint" className="block text-[11px] text-slate-400">
                Comma-separated keywords (max 200 chars).
              </span>
              <input
                id="skill-tags"
                name="tagsText"
                type="text"
                maxLength={200}
                value={draft.tagsText}
                aria-describedby="skill-tags-hint"
                placeholder="daily, gmail, planning, fitness"
                onChange={(e) => setDraft((prev) => ({ ...prev, tagsText: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="studio-field space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="skill-instructions" className="block text-xs font-medium text-slate-200">
                  Step-by-Step Instructions (Markdown) <span aria-hidden="true" className="text-rose-400">*</span>
                </label>
                <span className="text-[10px] text-slate-500">
                  {draft.instructions.length.toLocaleString()} / 16,000
                </span>
              </div>
              <textarea
                id="skill-instructions"
                name="instructions"
                required
                minLength={20}
                maxLength={16000}
                rows={9}
                value={draft.instructions}
                placeholder={'## Workflow\n1. Gather current priorities...\n2. Check calendar conflicts...\n3. Output a 3-block action plan.'}
                onChange={(e) => setDraft((prev) => ({ ...prev, instructions: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <p className="field-error text-[11px] text-rose-400">
                Error: Add at least 20 characters of instructions.
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="skill-guardrails" className="block text-xs font-medium text-slate-200">
                Safety Guardrails & Constraints (optional)
              </label>
              <textarea
                id="skill-guardrails"
                name="guardrails"
                maxLength={4000}
                rows={3}
                value={draft.guardrails}
                placeholder="- Always ask before sending emails or modifying external data."
                onChange={(e) => setDraft((prev) => ({ ...prev, guardrails: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudioTab('library')}
                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{saving ? 'Saving...' : draft.id ? 'Update Skill' : 'Save to Skill Library'}</span>
              </button>
            </div>
          </form>

          {/* Live Portable Output Preview (SKILL.md + Gemini Gem) */}
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Live Portable Output</h3>
                <p className="text-[11px] text-slate-400">
                  {builderPreviewFormat === 'skill_md'
                    ? 'Open SKILL.md format (Antigravity & CLI)'
                    : 'Ready to paste into a Gemini Gem (share to all 3 accounts)'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    void onCopyWithFeedback(
                      builderPreviewFormat === 'skill_md' ? 'builder_md' : 'builder_gem',
                      builderPreviewFormat === 'skill_md' ? liveBuilderMarkdown : liveBuilderGem
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedKey === (builderPreviewFormat === 'skill_md' ? 'builder_md' : 'builder_gem')
                    ? 'Copied'
                    : builderPreviewFormat === 'skill_md'
                      ? 'Copy MD'
                      : 'Copy Gem'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadMarkdown(
                      `${slugifySkillName(draft.slug || draft.title || 'custom-skill')}-SKILL.md`,
                      liveBuilderMarkdown
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            </div>

            <div className="inline-flex w-fit rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setBuilderPreviewFormat('skill_md')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                  builderPreviewFormat === 'skill_md'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                SKILL.md (Antigravity)
              </button>
              <button
                type="button"
                onClick={() => setBuilderPreviewFormat('gemini_gem')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                  builderPreviewFormat === 'gemini_gem'
                    ? 'bg-indigo-500/25 text-indigo-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Gemini Gem (3 Accounts)
              </button>
            </div>

            <pre className="scrollbar-thin max-h-[420px] flex-1 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-[11px] leading-relaxed text-sky-100">
              {builderPreviewFormat === 'skill_md' ? liveBuilderMarkdown : liveBuilderGem}
            </pre>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Quality Check</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    liveValidation.valid
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {liveValidation.valid ? 'Ready to Save' : `${liveValidation.errors.length} item(s) left`}
                </span>
              </div>
              {liveValidation.tips.length > 0 && (
                <ul className="space-y-1 text-slate-400">
                  {liveValidation.tips.map((tip) => (
                    <li key={tip}>• {tip}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 3: IMPORT EXISTING SKILL (FILE / PASTE / GITHUB URL)     */}
      {/* ================================================================= */}
      {studioTab === 'import' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-base font-semibold text-white">
              Bring an Existing Skill Into Your Personal OS
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Works with portable <code className="text-sky-300">SKILL.md</code> files, Claude Code / Codex skills, GitHub repos, or even plain prompt instructions (we auto-wrap missing YAML frontmatter).
            </p>

            {/* 3 Import Methods */}
            <fieldset className="mt-4">
              <legend className="visually-hidden">Choose import method</legend>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      id: 'file',
                      title: 'Upload .md / .txt File',
                      subtitle: 'Drag & drop or pick from device',
                      icon: FileUp,
                    },
                    {
                      id: 'paste',
                      title: 'Paste SKILL.md / Prompt',
                      subtitle: 'Copy from any tool or doc',
                      icon: ClipboardPaste,
                    },
                    {
                      id: 'url',
                      title: 'Import from GitHub URL',
                      subtitle: 'Public GitHub file or Gist link',
                      icon: Globe,
                    },
                  ] as Array<{
                    id: ImportMethod;
                    title: string;
                    subtitle: string;
                    icon: typeof FileUp;
                  }>
                ).map(({ id, title, subtitle, icon: Icon }) => {
                  const active = importMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setImportMethod(id)}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-sky-500/50 bg-sky-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                      <div>
                        <p className="text-xs font-semibold">{title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Method A: File Upload */}
            {importMethod === 'file' && (
              <div className="mt-5">
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".md,.markdown,.txt,text/markdown,text/plain"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                  className="visually-hidden"
                />
                <label
                  htmlFor={fileInputId}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                    dragActive
                      ? 'border-sky-400 bg-sky-500/10'
                      : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                  }`}
                >
                  <Upload className="h-8 w-8 text-sky-400" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    Drop a <code className="text-sky-300">SKILL.md</code> file here, or click to browse
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Supports Markdown (.md, .markdown) and plain text (.txt) up to 64 KB.
                  </p>
                </label>
              </div>
            )}

            {/* Method B: Paste Markdown */}
            {importMethod === 'paste' && (
              <form onSubmit={handleParsePasted} className="mt-5 space-y-3">
                <label htmlFor="paste-skill-input" className="block text-xs font-medium text-slate-200">
                  Paste raw SKILL.md or existing assistant instructions
                </label>
                <textarea
                  id="paste-skill-input"
                  name="pasteInput"
                  rows={8}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder={'---\nname: my-existing-skill\ndescription: Use when...\n---\n\n# My Existing Skill\n1. Step one...'}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Parse &amp; Preview Skill
                </button>
              </form>
            )}

            {/* Method C: Import from GitHub URL */}
            {importMethod === 'url' && (
              <form onSubmit={handleImportFromUrl} className="mt-5 space-y-3">
                <label htmlFor="github-skill-url" className="block text-xs font-medium text-slate-200">
                  Public GitHub or Gist SKILL.md URL
                </label>
                <span id="github-url-hint" className="block text-[11px] text-slate-400">
                  Accepts <code className="text-sky-300">github.com/.../blob/.../SKILL.md</code>,{' '}
                  <code className="text-sky-300">raw.githubusercontent.com</code>, or{' '}
                  <code className="text-sky-300">gist.githubusercontent.com</code> links.
                </span>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="github-skill-url"
                    name="urlInput"
                    type="url"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-describedby="github-url-hint"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://github.com/owner/repo/blob/main/skills/my-skill/SKILL.md"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={fetchingUrl}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{fetchingUrl ? 'Fetching...' : 'Fetch & Parse'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Parsed Import Review Panel */}
          {importedDraft && (
            <div className="space-y-4 rounded-2xl border border-emerald-500/35 bg-slate-900/80 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Ready to Import
                  </span>
                  <h3 className="mt-1.5 text-base font-semibold text-white">
                    {importedDraft.title}{' '}
                    <span className="font-mono text-xs font-normal text-sky-300">
                      /{importedDraft.slug}
                    </span>
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">{importedDraft.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={sendImportedToBuilder}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Before Saving
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommitImport()}
                    disabled={savingImport}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{savingImport ? 'Importing...' : 'Save to My Skill Library'}</span>
                  </button>
                </div>
              </div>

              {importWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {importWarnings.map((w) => (
                    <p key={w}>• {w}</p>
                  ))}
                </div>
              )}

              <pre className="scrollbar-thin max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-[11px] leading-relaxed text-sky-100">
                {importedMarkdown}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Carry Across All 3 Accounts (Antigravity + Gemini) & Remote Assistant Endpoint */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-indigo-200">
                Hosted Remote Assistant Endpoint (Mobile &amp; Remote Agents)
              </p>
              <p className="mt-1 text-slate-400">
                Attach this live HTTPS endpoint to Antigravity or any compatible assistant to call your briefing, conflict checker, readiness score, and skill validator from anywhere.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void onCopyWithFeedback('mcp', 'https://my-personal-os.cloud.run/mcp')
                }
                className="cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                {copiedKey === 'mcp' ? 'Copied URL' : 'Copy URL'}
              </button>
              <button
                type="button"
                onClick={() => void onCopyWithFeedback('mcp_json', mcpConfigSnippet)}
                className="cursor-pointer rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
              >
                {copiedKey === 'mcp_json' ? 'Copied JSON' : 'Copy Config JSON'}
              </button>
            </div>
          </div>
          <div className="mt-2.5 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2">
            <code className="block truncate font-mono text-sky-300">
              https://my-personal-os.cloud.run/mcp
            </code>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-white">
              <Layers className="h-3.5 w-3.5 text-sky-400" />
              Run Across All 3 Accounts in Antigravity
            </p>
            <ol className="mt-2 space-y-1.5 leading-relaxed text-slate-400">
              <li>
                1. Open <strong className="text-slate-200">Plugins → Installed</strong> and connect{' '}
                <strong className="text-slate-200">Gmail, Google Calendar, Google Drive, Docs &amp; Sheets</strong>, then add{' '}
                <strong className="text-sky-300">Accounts 2 &amp; 3</strong> inside each plugin so one session reads all 3 together.
              </li>
              <li>
                2. Click <strong className="text-slate-200">Export</strong> on any saved skill above and upload its{' '}
                <code className="text-sky-300">SKILL.md</code> under <strong className="text-slate-200">Plugins → Skills</strong> (carries across Desktop, Mobile, and CLI).
              </li>
              <li>
                3. Ask Antigravity in plain English to triage all 3 inboxes, check cross-account overlaps, or run any skill you saved here.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-white">
              <Share2 className="h-3.5 w-3.5 text-indigo-400" />
              Carry 1 Skill Across All 3 Accounts in Gemini
            </p>
            <ol className="mt-2 space-y-1.5 leading-relaxed text-slate-400">
              <li>
                1. Click <strong className="text-indigo-200">Copy for Gemini</strong> on any skill card above (auto-formatted without YAML headers).
              </li>
              <li>
                2. In Gemini (Account 1), open <strong className="text-slate-200">Gem Manager → New Gem</strong>, paste the instructions, and turn on{' '}
                <strong className="text-slate-200">Google Workspace</strong> apps (<code className="text-sky-300">@Gmail</code>, <code className="text-sky-300">@Google Calendar</code>, <code className="text-sky-300">@Google Drive</code>).
              </li>
              <li>
                3. Click <strong className="text-slate-200">Share</strong> on the Gem (via Google Drive) and add{' '}
                <strong className="text-indigo-200">Accounts 2 &amp; 3</strong> — edit once, use from every email ID, and pair with <strong className="text-slate-200">Tasks in Gemini</strong> for daily routines.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
