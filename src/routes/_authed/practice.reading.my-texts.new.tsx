/* Add Text — /practice/reading/my-texts/new. Web port of ReadingAddTextView:
   five import sources (Paste / Photo OCR / PDF / AI Generate / Wikipedia
   Explore) + language/difficulty/focus/question/assistance setup. */
import { useMemo, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { LeaveGuardDialog } from '@/components/shell/LeaveGuardDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { ReadingLanguagePicker } from '@/components/reading/ReadingLanguagePicker';
import { ReadingModePage } from '@/components/reading/ReadingModePage';
import { useAddReadingItem } from '@/hooks/useReadingItems';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { Icon } from '@/components/primitives/Icon';
import { useReadingLanguage } from '@/hooks/useReadingLanguage';
import { useUid } from '@/hooks/useUid';
import { saveModeLanguage } from '@/lib/readingLanguagePrefs';
import { allowAI, countAI } from '@/stores/premiumStore';
import { AllowanceHint } from '@/components/premium/AllowanceHint';
import { detectTextLanguage } from '@/lib/textLanguageDetect';
import { extractTextFromImage, extractTextFromPDF } from '@/lib/readingImport';
import {
  exploreWikipedia,
  generateReadingText,
  READING_TEXT_LENGTHS,
  READING_TEXT_STYLES,
  type ReadingTextLength,
  type ReadingTextStyle,
} from '@/lib/readingGenerationService';
import {
  detectLevel,
  estimatedReadingMinutes,
  normalizeReadingText,
  readingPreview,
  readingWordCount,
} from '@/lib/readingTextAnalyzer';
import {
  assistanceToToggles,
  DEFAULT_ASSISTANCE,
  DEFAULT_QUESTION_TYPES,
  READING_ASSISTANCE_KEYS,
  READING_FOCUSES,
  READING_MANUAL_LEVELS,
  READING_QUESTION_TYPES,
  type ReadingAssistanceOptions,
} from '@/lib/readingTypes';
import type {
  ReadingDifficulty,
  ReadingFocus,
  ReadingLibraryItem,
  ReadingQuestionType,
  ReadingSourceType,
} from '@/lib/models';

type ImportSource = 'pasteText' | 'photo' | 'pdf' | 'generate' | 'explore';
const IMPORT_SOURCES: ImportSource[] = ['pasteText', 'photo', 'pdf', 'generate', 'explore'];

const SOURCE_TYPE_FOR: Record<ImportSource, ReadingSourceType> = {
  pasteText: 'pastedText',
  photo: 'photoImport',
  pdf: 'pdfImport',
  generate: 'aiGenerated',
  explore: 'exploredArticle',
};

export const Route = createFileRoute('/_authed/practice/reading/my-texts/new')({
  component: AddTextScreen,
});

/** iOS title suggestion: first non-empty line, ≤48 chars (else 45 + …). */
const suggestTitle = (content: string): string => {
  const firstLine = content.split('\n').find((l) => l.trim().length > 0)?.trim() ?? '';
  if (firstLine.length <= 48) return firstLine;
  return `${firstLine.slice(0, 45)}…`;
};

/* This screen is a dense multi-source form (paste / OCR / PDF / generate /
   wikipedia) with many small labels, so it keeps local helpers rather than the
   big SetupSection headings — but the pill and heading looks are brought in
   line with the shared iOS setup components (bold accent-dark headings, solid
   accent-fill selected pills). Reading's accent is the app's primary blue. */
const sectionTitle = 'text-[15px] font-bold text-(--color-primary-blue-dark)';

/** Shortest text worth building questions from (iOS parity). */
const MIN_WORDS = 20;

const pill = (selected: boolean) =>
  `h-11 rounded-[18px] border px-4 text-[14px] font-bold transition-all focus-visible:outline-none ${
    selected
      ? 'border-transparent bg-(--color-primary-blue) text-white shadow-[0_4px_10px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)]'
      : 'border-(--color-primary-blue)/22 bg-(--color-primary-blue)/10 text-(--color-primary-blue-dark) hover:brightness-[0.98]'
  }`;

function AddTextScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const saveItem = useAddReadingItem();

  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const language = useReadingLanguage('myTexts', uid);
  const languageId = language.languageId;
  /** The language last detected in pasted / imported text (null = none). */
  const [detectedLanguageId, setDetectedLanguageId] = useState<string | null>(null);
  const [source, setSource] = useState<ImportSource>('pasteText');
  /** Effective source of the CURRENT content (a generate/import fills this). */
  const [contentSource, setContentSource] = useState<ImportSource>('pasteText');
  const [sourceMeta, setSourceMeta] = useState<Record<string, string>>({});
  const [importBusy, setImportBusy] = useState(false);
  const [importProgress, setImportProgress] = useState<number | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [genTopic, setGenTopic] = useState('');
  const [genStyle, setGenStyle] = useState<ReadingTextStyle>('informative');
  const [genLength, setGenLength] = useState<ReadingTextLength>('medium');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [difficultyMode, setDifficultyMode] = useState<'autoDetect' | 'manual'>('autoDetect');
  const [manualLevel, setManualLevel] = useState<ReadingDifficulty>('B1');
  const [focus, setFocus] = useState<ReadingFocus>('mainIdea');
  const [questionTypes, setQuestionTypes] = useState<ReadingQuestionType[]>(DEFAULT_QUESTION_TYPES);
  const [assistance, setAssistance] = useState<ReadingAssistanceOptions>(DEFAULT_ASSISTANCE);
  /* Set by a refused save. The message itself is worked out from the text
     as it is now, so it changes or goes as the text is fixed — it used to
     stay ("Add at least 20 words.") over a 50-word text until Save (QA). */
  const [triedToSave, setTriedToSave] = useState(false);
  const [showMore, setShowMore] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches === true,
  );
  const keyboardInset = useKeyboardInset();

  const wordCount = useMemo(() => readingWordCount(content), [content]);
  const problem: 'empty' | 'tooShort' | null =
    content.trim().length === 0 ? 'empty' : wordCount < MIN_WORDS ? 'tooShort' : null;
  const validation = triedToSave ? problem : null;
  const detected = useMemo(
    () => (content.trim().length > 0 ? detectLevel(content) : 'A1'),
    [content],
  );

  const toggleQuestionType = (type: ReadingQuestionType) => {
    setQuestionTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((qt) => qt !== type) : prev;
      }
      return [...prev, type];
    });
  };

  /* The text and its title are the work worth protecting; the setup pills
     below are quick to pick again. */
  const guard = useLeaveGuard(content.trim() !== '' || title.trim() !== '');
  /* Back asks first when there is text (QA: it went straight out and the
     draft was gone); only a finished save leaves without asking. */
  const goBack = () => void navigate({ to: '/practice/reading/my-texts' });

  /* Pasted or imported text: pre-select the language it is written in. A
     language the learner picked by hand wins (the hook ignores the suggestion). */
  const autoDetectLanguage = (text: string) => {
    if (text.trim().length < 12) return;
    const detected = detectTextLanguage(text);
    if (!detected) return;
    setDetectedLanguageId(detected);
    language.suggest(detected);
  };

  const handleContentChange = (text: string) => {
    setContent(text);
    autoDetectLanguage(text);
  };

  /* iOS applyImportedText: set editor content + remember its source. */
  const applyImported = (text: string, from: ImportSource, meta: Record<string, string>) => {
    setContent(text);
    /* Generated / Wikipedia text is already in the picked language. */
    if (from === 'pdf' || from === 'pasteText') autoDetectLanguage(text);
    setContentSource(from);
    setSourceMeta(meta);
    setImportError(null);
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setImportBusy(true);
    setImportProgress(0);
    setImportError(null);
    try {
      const text = await extractTextFromImage(file, languageId, (ratio) =>
        setImportProgress(ratio),
      );
      applyImported(text, 'photo', { 'source.fileName': file.name });
    } catch {
      setImportError(t('reading.addText.import.imageError'));
    } finally {
      setImportBusy(false);
      setImportProgress(null);
    }
  };

  const handlePDFFile = async (file: File | undefined) => {
    if (!file) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const text = await extractTextFromPDF(file);
      applyImported(text, 'pdf', { 'source.fileName': file.name });
    } catch {
      setImportError(t('reading.addText.import.pdfError'));
    } finally {
      setImportBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (genTopic.trim().length === 0 || importBusy) return;
    if (!allowAI('ai')) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const level: ReadingDifficulty = difficultyMode === 'manual' ? manualLevel : 'B1';
      const result = await generateReadingText({
        topic: genTopic,
        languageId,
        level,
        length: genLength,
        style: genStyle,
        focus,
      });
      countAI('ai');
      void saveModeLanguage(uid, 'myTexts', languageId).catch(() => {});
      applyImported(result.body, 'generate', {
        'source.topic': result.topic,
        'source.style': genStyle,
        'source.generatedByAI': 'true',
      });
      if (title.trim().length === 0) setTitle(result.title);
    } catch {
      setImportError(t('reading.addText.import.generateError'));
    } finally {
      setImportBusy(false);
    }
  };

  const handleExplore = async () => {
    if (genTopic.trim().length === 0 || importBusy) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const result = await exploreWikipedia(genTopic, languageId);
      applyImported(result.body, 'explore', {
        'source.topic': result.topic,
        'source.originalSourceURL': result.sourceURL,
        'source.sourceLabel': 'Wikipedia',
      });
      if (title.trim().length === 0) setTitle(result.title);
    } catch {
      setImportError(t('reading.addText.import.exploreError'));
    } finally {
      setImportBusy(false);
    }
  };

  const handleSave = (start: boolean) => {
    if (problem) {
      setTriedToSave(true);
      return;
    }
    void saveModeLanguage(uid, 'myTexts', languageId).catch(() => {});

    const normalized = normalizeReadingText(content);
    const finalWordCount = readingWordCount(normalized);
    const detectedLevel = detectLevel(normalized);
    const now = Date.now();
    const item: ReadingLibraryItem = {
      id: crypto.randomUUID(),
      ownerUID: uid as string,
      modeID: 'my-texts',
      title: title.trim() || suggestTitle(normalized) || t('reading.addText.untitled'),
      preview: readingPreview(normalized, 120),
      fullText: normalized,
      difficulty: difficultyMode === 'manual' ? manualLevel : detectedLevel,
      estimatedMinutes: estimatedReadingMinutes(finalWordCount),
      createdAt: now,
      updatedAt: now,
      progress: 0,
      tags: [],
      sourceType: SOURCE_TYPE_FOR[contentSource],
      status: start ? 'inProgress' : 'new',
      selections: {
        manualDifficulty: difficultyMode === 'manual' ? manualLevel : '',
        detectedDifficulty: detectedLevel,
        ...sourceMeta,
      },
      toggles: assistanceToToggles(assistance),
      languageCode: languageId,
      wordCount: finalWordCount,
      characterCount: normalized.length,
      detectedDifficulty: detectedLevel,
      readingFocus: focus,
      enabledQuestionTypes: [...questionTypes].sort(),
      lastReadCharacterIndex: 0,
    };
    saveItem.mutate(item, {
      onSuccess: () => {
        if (start) {
          void guard.leave(() =>
            navigate({
              to: '/practice/reading/session/$itemId',
              params: { itemId: item.id },
            }),
          );
        } else {
          void guard.leave(() => navigate({ to: '/practice/reading/my-texts' }));
        }
      },
    });
  };

  return (
    <ReadingModePage mode="myTexts" className="max-w-(--size-setup-max)">
      <PageHeader
        back={{ label: t('reading.myTexts.title'), onClick: goBack, phoneOnly: true }}
        title={t('reading.addText.title')}
        subtitle={t('reading.addText.subtitle')}
      />

      <div className="flex w-full max-w-(--size-setup-max) flex-col gap-5">

        {/* Language — first: Generate / Explore write in it, Photo reads it,
            and for pasted text it is the text's language (auto-detected). */}
        <div className="flex flex-col gap-1.5">
          <span className={sectionTitle}>{t('reading.addText.language')}</span>
          <ReadingLanguagePicker
            value={languageId}
            onChange={language.pick}
            note={
              !language.isManual && detectedLanguageId === languageId
                ? t('reading.language.detected')
                : undefined
            }
          />
        </div>

        {/* Import source */}
        <div className="flex flex-wrap gap-1.5">
          {IMPORT_SOURCES.map((s) => (
            <button key={s} type="button" onClick={() => setSource(s)} className={pill(source === s)}>
              {t(`reading.addText.source.${s}`)}
            </button>
          ))}
        </div>

        {source === 'photo' && (
          <div className="flex flex-col gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) p-4">
            <p className="text-[13px] font-medium text-(--color-text-secondary)">
              {t('reading.addText.import.photoHint')}
            </p>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImageFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={importBusy}
              onClick={() => imageInputRef.current?.click()}
              className="h-11 w-fit rounded-2xl border border-(--color-primary-blue)/35 bg-(--color-surface) px-5 text-[14px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-primary-blue)/5 disabled:opacity-60"
            >
              {importBusy
                ? t('reading.addText.import.recognizing', {
                    percent: Math.round((importProgress ?? 0) * 100),
                  })
                : t('reading.addText.import.chooseImage')}
            </button>
          </div>
        )}

        {source === 'pdf' && (
          <div className="flex flex-col gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) p-4">
            <p className="text-[13px] font-medium text-(--color-text-secondary)">
              {t('reading.addText.import.pdfHint')}
            </p>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => void handlePDFFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={importBusy}
              onClick={() => pdfInputRef.current?.click()}
              className="h-11 w-fit rounded-2xl border border-(--color-primary-blue)/35 bg-(--color-surface) px-5 text-[14px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-primary-blue)/5 disabled:opacity-60"
            >
              {importBusy
                ? t('reading.addText.import.reading')
                : t('reading.addText.import.choosePDF')}
            </button>
          </div>
        )}

        {(source === 'generate' || source === 'explore') && (
          <div className="flex flex-col gap-3 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) p-4">
            <input
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder={t(
                source === 'generate'
                  ? 'reading.addText.import.topicPlaceholder'
                  : 'reading.addText.import.explorePlaceholder',
              )}
              className="w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3 text-[14px] font-medium text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
            />
            {source === 'generate' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {READING_TEXT_STYLES.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setGenStyle(style)}
                      className={pill(genStyle === style)}
                    >
                      {t(`reading.addText.style.${style}`)}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-1.5">
              {READING_TEXT_LENGTHS.map((length) => (
                <button
                  key={length}
                  type="button"
                  onClick={() => setGenLength(length)}
                  className={pill(genLength === length)}
                >
                  {t(`reading.addText.length.${length}`)}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={importBusy || genTopic.trim().length === 0}
              onClick={() => void (source === 'generate' ? handleGenerate() : handleExplore())}
              className="h-11 w-fit rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[14px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
            >
              {importBusy
                ? t('reading.addText.import.working')
                : t(
                    source === 'generate'
                      ? 'reading.addText.import.generateButton'
                      : 'reading.addText.import.exploreButton',
                  )}
            </button>
            {source === 'generate' && <AllowanceHint kind="ai" align="start" />}
            {contentSource === 'explore' && sourceMeta['source.originalSourceURL'] && (
              <p className="text-[12px] font-medium text-(--color-accent-green-text)">
                {t('reading.addText.import.exploredFrom')}{' '}
                <a
                  href={sourceMeta['source.originalSourceURL']}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Wikipedia
                </a>
              </p>
            )}
          </div>
        )}

        {importError && (
          <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
            {importError}
          </p>
        )}

        {/* Text */}
        <textarea
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          placeholder={t('reading.addText.pastePlaceholder')}
          aria-describedby={wordCount < MIN_WORDS ? 'add-text-min-words' : undefined}
          rows={8}
          className="w-full resize-y rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3 text-[15px] font-medium leading-relaxed text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
        />

        {/* Stats chips — with the minimum up front while the text is short,
            rather than only as an error after pressing Save (QA). */}
        <div className="flex flex-wrap gap-1.5">
          {wordCount < MIN_WORDS && (
            <span
              id="add-text-min-words"
              className="rounded-full bg-(--reading-accent-soft) px-2.5 py-1 text-[12px] font-bold text-(--reading-accent-text)"
            >
              {t('reading.addText.minWords', { min: MIN_WORDS, left: MIN_WORDS - wordCount })}
            </span>
          )}
          <span className="rounded-full bg-(--color-goal-bg) px-2.5 py-1 text-[12px] font-bold text-(--color-text-secondary)">
            {t('reading.addText.stats.words', { count: wordCount })}
          </span>
          <span className="rounded-full bg-(--color-goal-bg) px-2.5 py-1 text-[12px] font-bold text-(--color-text-secondary)">
            {t('reading.addText.stats.chars', { count: content.length })}
          </span>
          <span className="rounded-full bg-(--color-goal-bg) px-2.5 py-1 text-[12px] font-bold text-(--color-text-secondary)">
            ~{estimatedReadingMinutes(wordCount)} {t('reading.addText.stats.min')}
          </span>
          {content.trim().length > 0 && (
            <span className="rounded-full bg-(--reading-accent-soft) px-2.5 py-1 text-[12px] font-bold text-(--reading-accent-text)">
              {t('reading.addText.stats.detected', { level: detected })}
            </span>
          )}
        </div>

        {/* Title */}
        <label className="flex flex-col gap-1.5">
          <span className={sectionTitle}>{t('reading.addText.titleLabel')}</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('reading.addText.titlePlaceholder')}
            className="w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3 text-[15px] font-semibold text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
          />
        </label>

        {/* The rest has good defaults, so on a phone it starts folded away:
            the form is text → title → save, not a long scroll past settings
            to reach the buttons (QA). Open from tablet width up. */}
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
          aria-controls="add-text-more-options"
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-2.5 text-left"
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-[15px] font-bold text-(--color-primary-blue-dark)">
              {t('reading.addText.moreOptions')}
            </span>
            <span className="text-[13px] font-medium text-(--color-text-secondary)">
              {t('reading.addText.moreOptionsHint')}
            </span>
          </span>
          <Icon
            name="chevron.down"
            className={`size-5 shrink-0 text-(--color-primary-blue) transition-transform ${showMore ? 'rotate-180' : ''}`}
          />
        </button>

        {showMore && (
          <div id="add-text-more-options" className="flex flex-col gap-5">
            {/* Difficulty */}
            <div className="flex flex-col gap-1.5">
              <span className={sectionTitle}>{t('reading.addText.difficulty')}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDifficultyMode('autoDetect')}
                  className={pill(difficultyMode === 'autoDetect')}
                >
                  {t('reading.addText.autoDetect')}
                </button>
                <button
                  type="button"
                  onClick={() => setDifficultyMode('manual')}
                  className={pill(difficultyMode === 'manual')}
                >
                  {t('reading.addText.manual')}
                </button>
              </div>
              {difficultyMode === 'manual' && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {READING_MANUAL_LEVELS.map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setManualLevel(level)}
                      className={pill(manualLevel === level)}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Reading focus */}
            <div className="flex flex-col gap-1.5">
              <span className={sectionTitle}>{t('reading.addText.focus')}</span>
              <div className="flex flex-wrap gap-1.5">
                {READING_FOCUSES.map((f) => (
                  <button key={f} type="button" onClick={() => setFocus(f)} className={pill(focus === f)}>
                    {t(`reading.focus.${f}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Question types */}
            <div className="flex flex-col gap-1.5">
              <span className={sectionTitle}>{t('reading.addText.questionTypes')}</span>
              <div className="flex flex-wrap gap-1.5">
                {READING_QUESTION_TYPES.map((qt) => (
                  <button
                    key={qt}
                    type="button"
                    onClick={() => toggleQuestionType(qt)}
                    className={pill(questionTypes.includes(qt))}
                  >
                    {t(`reading.questionType.${qt}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Assistance */}
            <div className="flex flex-col gap-1.5">
              <span className={sectionTitle}>{t('reading.addText.assistance')}</span>
              <div className="flex flex-col gap-2">
                {READING_ASSISTANCE_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3"
                  >
                    <span className="text-[14px] font-semibold text-(--color-primary-blue-dark)">
                      {t(`reading.assistance.${key}`)}
                    </span>
                    <input
                      type="checkbox"
                      checked={assistance[key]}
                      onChange={(e) =>
                        setAssistance((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="size-5 accent-(--color-primary-blue)"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* On a phone the two buttons stay pinned to the bottom of the screen
            — above the on-screen keyboard while typing — so saving never means
            scrolling to the end of the form. From tablet width up they sit at
            the end of the form as before. (They used to shrink to ~24 px on a
            phone: `flex-1` in a column overrode their height — QA.) */}
        <div
          className="sticky z-20 flex flex-col gap-2 rounded-3xl border border-(--color-auth-field-border) bg-(--color-surface)/95 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.08)] backdrop-blur md:static md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none"
          style={{ bottom: `calc(${keyboardInset}px + max(12px, env(safe-area-inset-bottom)))` }}
        >
          {validation && (
            <p role="alert" className="px-2 pt-1 text-[14px] font-semibold text-(--color-cs-red) md:px-0 md:pt-0">
              {t(`reading.addText.validation.${validation}`)}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={saveItem.isPending}
              className="h-12 rounded-2xl border border-(--color-primary-blue)/35 bg-(--color-surface) text-[15px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-primary-blue)/5 disabled:opacity-60"
            >
              {t('reading.addText.save')}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saveItem.isPending}
              className="h-12 rounded-2xl bg-(--color-primary-blue-solid) text-[15px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
            >
              {saveItem.isPending ? t('reading.addText.saving') : t('reading.addText.saveAndStart')}
            </button>
          </div>

          {saveItem.isError && (
            <p role="alert" className="px-2 pb-1 text-[14px] font-semibold text-(--color-cs-red) md:px-0 md:pb-0">
              {t('reading.addText.saveError')}
            </p>
          )}
        </div>
      </div>
      <LeaveGuardDialog blocker={guard.blocker} />
    </ReadingModePage>
  );
}
