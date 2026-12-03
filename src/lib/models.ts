/* Firestore domain models (shared with the iOS app). Timestamps are stored as
   Firestore Timestamps; in-app we carry `createdAt`/`updatedAt` as epoch millis
   (converted at the service boundary — see firestore.ts / *Service.ts). */

export interface Folder {
  id: string;
  ownerUID: string;
  title: string;
  description: string;
  colorHex: string;
  createdAt: number;
  updatedAt: number;
  /** Position in the manually arranged list. Web-only — iOS has no such field
      and ignores it; see lib/collectionOrder.ts. Absent until first arranged. */
  order?: number;
}

/* --- Flashcard sets (used from slice 3B; defined here so the model lives in
   one place). SetIconType mirrors the iOS enum encoded as { type, value }. --- */

export type SetIconType =
  | { type: 'systemName'; value: string }
  | { type: 'emoji'; value: string }
  | { type: 'customImageURL'; value: string };

export interface Flashcard {
  id: string;
  word: string;
  translation: string;
  example: string;
  imageURL?: string;
}

export interface FlashcardSet {
  id: string;
  ownerUID: string;
  ownerEmail: string;
  title: string;
  description: string;
  privacy: string;
  folderID?: string | null;
  folderName?: string | null;
  colorHex: string;
  icon: SetIconType;
  cards: Flashcard[];
  createdAt: number;
  updatedAt: number;
  /** Position in the manually arranged list — same as Folder.order. */
  order?: number;
  /** Set when this is someone else's set, opened from a share link. In memory
      only — never written to Firestore (setService.toFirestore lists its
      fields one by one). The learner can study it but not edit it, and their
      progress lives in users/{uid}/sharedSetProgress. */
  sharedFrom?: SharedSetOrigin;
}

export interface SharedSetOrigin {
  ownerId: string;
  /** Display name at the time of sharing; may be empty. */
  ownerName: string;
}

/* --- Grammar notes (Phase 4D) — subset of the iOS GrammarNotes models.
   Persisted under users/{uid}/grammarNoteTopics/{topicId}/notes/{noteId}. --- */

export type GrammarNoteType =
  | 'standard'
  | 'mistake'
  | 'rule'
  | 'comparison'
  | 'cheatSheet'
  | 'exercise';

/* All 15 iOS GrammarNoteBlockType cases. */
export type GrammarBlockType =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'bulletList'
  | 'numberedList'
  | 'checklist'
  | 'rule'
  | 'example'
  | 'warning'
  | 'comparison'
  | 'exercise'
  | 'quote'
  | 'quiz'
  | 'image'
  | 'divider';

export interface GrammarNoteBlock {
  id: string;
  type: GrammarBlockType;
  text: string;
  /** example → translation/detail; rule → sub-detail; comparison → side B. */
  secondaryText?: string;
  /** bulletList / numberedList / checklist entries. */
  items: string[];
  /** image blocks: uploaded picture + its caption. */
  imageURL?: string;
  imageCaption?: string;
  order: number;
}

export interface GrammarNoteTopic {
  id: string;
  ownerUID: string;
  title: string;
  description: string;
  icon: string;
  colorHex: string;
  /** Language this topic is about (iOS GrammarLanguage raw value + title). */
  languageCode: string;
  languageName: string;
  notesCount: number;
  isPinned: boolean;
  isMistakesTopic: boolean;
  /** Manual order set by dragging in the list; absent = never reordered. */
  sortIndex?: number;
  createdAt: number;
  updatedAt: number;
}

export interface GrammarNote {
  id: string;
  ownerUID: string;
  topicId: string;
  title: string;
  noteType: GrammarNoteType;
  /** Derived from blocks on save — shown in the note-list row. */
  previewText: string;
  contentBlocks: GrammarNoteBlock[];
  /** Free-form labels (iOS `tags`) — searchable, shown on the note row. */
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  /** Saved from a correction (quick mistake / essay issue). */
  isMistakeNote: boolean;
  /** Language of the note (inherited from the topic unless overridden). */
  languageCode: string;
  languageName: string;
  /** Every block's text joined — the body of the search index. */
  plainTextContent: string;
  /** Normalized search blob (iOS GrammarNoteSearchIndexer). */
  searchableText: string;
  /** True while the note has ≥1 saved quiz (kept in sync by grammarQuizService). */
  hasQuiz?: boolean;
  /** Dedup key for notes saved from grammar issues (4D5) — normalized
      pipe-join of the mistake parts; absent on regular notes. */
  savedIssueKey?: string;
  /** Manual order set by dragging in the list; absent = never reordered. */
  sortIndex?: number;
  /** Id of the template this note was created from, when any. */
  templateId?: string;
  createdAt: number;
  updatedAt: number;
  lastEditedAt: number;
}

/* --- Grammar quizzes (Phase 4D2) — port of the iOS GrammarNoteQuiz models.
   Persisted under users/{uid}/grammarNoteTopics/{topicId}/notes/{noteId}/quizzes. --- */

export type GrammarQuizQuestionType =
  | 'multipleChoice'
  | 'trueFalse'
  | 'fillGap'
  | 'shortAnswer';

export interface GrammarQuizQuestion {
  id: string;
  type: GrammarQuizQuestionType;
  questionText: string;
  /** multipleChoice/trueFalse options; empty for fillGap/shortAnswer. */
  options: string[];
  correctAnswer: string;
  explanation?: string;
  order: number;
}

export interface GrammarNoteQuiz {
  id: string;
  ownerUID: string;
  topicId: string;
  noteId: string;
  title: string;
  sourceNoteTitle: string;
  questions: GrammarQuizQuestion[];
  createdAt: number;
  updatedAt: number;
}

/* --- Reading (Phase 5) — port of the iOS ReadingLibraryItem. ONE Firestore
   collection users/{uid}/readingItems backs every reading mode, discriminated
   by modeID ('my-texts' | 'reading-from-sets' | 'story-mode' | 'speed-reading').
   Shared with iOS — the Firestore field for the owner is `userId`. --- */

export type ReadingSourceType =
  | 'generated'
  | 'pastedText'
  | 'photoImport'
  | 'pdfImport'
  | 'flashcardSet'
  | 'story'
  | 'speedPractice'
  | 'interactive'
  | 'aiGenerated'
  | 'exploredArticle';

export type ReadingFocus =
  | 'mainIdea'
  | 'vocabulary'
  | 'detailedComprehension'
  | 'grammarAwareness'
  | 'speedFluency';

export type ReadingQuestionType =
  | 'comprehension'
  | 'trueFalse'
  | 'fillGap'
  | 'vocabulary'
  | 'findEvidence'
  | 'orderReconstruction';

export type ReadingDifficulty = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'Native';

export type ReadingItemStatus = 'new' | 'inProgress' | 'completed';

export interface ReadingLibraryItem {
  id: string;
  /** Firestore field name is `userId` (iOS parity). */
  ownerUID: string;
  modeID: string;
  title: string;
  preview: string;
  fullText: string;
  difficulty: ReadingDifficulty;
  estimatedMinutes: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  /** 0–1; capped at 0.99 until completed. */
  progress: number;
  /** 0–1 (iOS stores comprehension percent / 100). */
  comprehensionScore?: number;
  tags: string[];
  sourceType: ReadingSourceType;
  sourceId?: string;
  status: ReadingItemStatus;
  /** Mode/source metadata (e.g. source.topic, source.setId, config picks). */
  selections: Record<string, string>;
  /** Assistance toggles (highlightUnknownWords / translationOnTap /
      vocabularyHints / readingTimer). */
  toggles: Record<string, boolean>;
  languageCode: string;
  wordCount: number;
  characterCount: number;
  detectedDifficulty: ReadingDifficulty;
  readingFocus: ReadingFocus;
  enabledQuestionTypes: ReadingQuestionType[];
  readingTimeSeconds?: number;
  lastReadCharacterIndex: number;
}

/* --- Grammar spaced review (Phase 4D3) — port of the iOS GrammarReviewItem.
   Persisted under users/{uid}/grammarReviewItems/{id} with deterministic ids
   (see reviewItemId* in grammarReview.ts). --- */

export type GrammarReviewSourceType = 'note' | 'mistake' | 'quiz';

/** Stored for iOS parity; the queue builder never reads it. */
export type GrammarReviewPriority = 'low' | 'normal' | 'high';

export type GrammarReviewResult = 'forgot' | 'hard' | 'good' | 'easy';

export interface GrammarReviewItem {
  id: string;
  ownerUID: string;
  sourceType: GrammarReviewSourceType;
  topicId: string;
  noteId?: string;
  quizId?: string;
  title: string;
  previewText: string;
  priority: GrammarReviewPriority;
  dueAt: number;
  lastReviewedAt?: number;
  nextReviewAt?: number;
  reviewCount: number;
  correctStreak: number;
  incorrectStreak: number;
  mistakeCount: number;
  /** FSRS stability in days (web-only; absent on items never rated here). */
  stability?: number;
  /** FSRS difficulty, 1–10 (web-only). */
  difficulty?: number;
  createdAt: number;
  updatedAt: number;
}
