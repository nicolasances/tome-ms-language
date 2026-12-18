# F04 — Exercises

![Status](https://img.shields.io/badge/status-implemented-brightgreen?style=flat-square)

## 1. Purpose & Scope

Each module owns a pool of ~50 exercises. An exercise is a single interactive task (translation, multiple choice, fill-in-the-blank, sentence reorder, error correction, conjugation drill), linked to exactly one vocabulary item **or** one grammar concept. This feature defines the Exercise entity and its write/read access.

The exercise pool (bank) for a module is a **logical concept** — it is the set of all exercises stored with that `moduleId`. There is no separate bank entity or bank metadata document. An external tool submits exercises via `POST /exercises`; this microservice stores them and makes them queryable.

Selection logic lives in [F08](./F08-mastery-aware-exercise-selection.md).

**Out of scope**:
- Selecting which exercises appear in a session/test (→ [F08](./F08-mastery-aware-exercise-selection.md))
- Level test exercises, which live in a separate bank (→ [F20](./F20-level-test-bank.md))
- Answer checking at runtime (lives in the session/test features that consume exercises)

---

## 2. Core Concepts & Requirements

### 2.1. Core Concepts

| Term | Definition |
|------|-----------|
| Exercise | One interactive task of a given type, testing one vocab item or one grammar concept |
| Exercise type | translation_active, multiple_choice, fill_blank, sentence_reorder, error_correction, conjugation_drill |
| Exercise pool | The set of all exercises for a module — queried from the exercises collection by `moduleId`; not a stored entity |
| Duplicate exercise | An exercise with the same `(moduleId, type, prompt)` as one already in the collection |
| Alternative answers | Additional accepted answers stored alongside the canonical answer |
| User-contributed answers | Answers validated on-demand by AI at answer time (translation_active only) |

### 2.2. Requirements

#### 2.2.1. Data Models

**Exercise**

| Field | Type | Description | Rules |
|-------|------|-------------|-------|
| id | ObjectId | Unique identifier | Auto-generated |
| moduleId | string | Owning module | Nullable (null for level-test exercises) |
| type | string | Exercise type | Must be one of: translation_active, multiple_choice, fill_blank, sentence_reorder, error_correction, conjugation_drill |
| prompt | string | The question or task shown to the user | Required |
| promptTranslation | string | English translation of the prompt | Required for multiple_choice, fill_blank, error_correction; null for translation_active, sentence_reorder. For conjugation_drill the stored value is only a fallback: when exercises are served, it is overridden by the verb's English gloss (see §6) |
| answer | string | Canonical correct answer | Required |
| alternativeAnswers | string[] | Additional accepted answers | May be empty |
| userContributedAnswers | string[] | User translations validated by AI at answer time | Appended at runtime; starts empty |
| words | string[] | Scrambled words for the exercise | Required for sentence_reorder only; null otherwise |
| distractors | string[] | Wrong answer options | Required for multiple_choice only; null otherwise |
| vocabularyItemId | string | Linked vocabulary item | Exactly one of vocabularyItemId / grammarConceptId must be set; permitted for multiple_choice, conjugation_drill, fill_blank, translation_active |
| grammarConceptId | string | Linked grammar concept | Exactly one of vocabularyItemId / grammarConceptId must be set; permitted for sentence_reorder, error_correction, fill_blank, translation_active |
| timesShown | number | How many times shown to users | Default: 0 |

#### 2.2.2. Endpoints

- `POST /exercises` — batch-insert exercises for a module (body: `{ moduleId, exercises[] }`). Can be called multiple times to grow the pool. Duplicate exercises (same `moduleId`, `type`, `prompt`) are silently skipped — not rejected. Returns `{ inserted: string[], duplicatesSkipped: number }`.
- `GET /exercises/:id` — get a single exercise by id.

> **Note — pool retrieval and runtime mutations are not REST endpoints.** `ExerciseStore.listByModuleId(moduleId)`, `ExerciseStore.incrementTimesShown(id)`, and `ExerciseStore.appendUserContributedAnswer(id, answer)` are called directly, in-process: the selection engine (F08) lists a module's pool; the practice/test features (F10/F11) increment `timesShown` as exercises are shown; F13 appends a verified translation. All of these consumers live inside this microservice, so HTTP endpoints (formerly `GET /exercises`, `PUT /exercises/:id/timesShown`, `PUT /exercises/:id/userContributedAnswers`) had no external consumer and were removed per the coding standard. See [the change record](./changes/2026-06-08-remove-internal-only-rest-endpoints.md).

#### 2.2.4. Business Logic

- A dedicated store is the sole DB accessor for exercises. Supports: batch-insert exercises with duplicate detection, list exercises by moduleId, find exercise by id, increment `timesShown`, append a string to `userContributedAnswers`.
- Per-type linkage rule: `vocabularyItemId` is set for multiple_choice and conjugation_drill; `grammarConceptId` is set for sentence_reorder and error_correction; **`fill_blank` and `translation_active` may link to either**, chosen by what the exercise actually tests. Exactly one of the two must be set per exercise; the other must be null.
  - The two flexible types exist to make the practice ladder ([F10](./F10-practice-session.md)) expressible: under a fixed binding, grammar concepts would have no rung-2 (cued production) exercise type at all, so a rung-2 phase covering grammar could never complete. A grammar-linked `fill_blank` or `translation_active` must be authored so the structure under test is **unavoidable** in a correct answer — a fronted adverbial forcing inversion, a blank placed where negation must land — and not incidental to it. That authoring constraint is enforced by the generation tooling, not by this microservice.
- **Deduplication**: `(moduleId, type, prompt)` is the uniqueness key for exercises. On `POST /exercises`, each exercise in the batch is checked against this key before insert. Duplicates are skipped (not inserted, not errored); the rest are inserted normally. The response reports how many were inserted and how many were skipped.
- Pool size for a module is derived at query time (count of exercises with that `moduleId`). There is no stored counter.

---

## 3. Key Consumer Stories

| # | As a Consumer, I want to… | So that… |
|---|--------------------------|----------|
| CS-01 | Submit a batch of exercises for a module | the module has a content pool ready for sessions and tests |
| CS-02 | Submit additional exercises for a module | the pool can be topped up asynchronously when it runs low |
| CS-03 | Fetch all exercises for a module | the selection engine (F08) can draw from the full pool |
| CS-04 | Append a user-validated translation to an exercise's accepted answers | valid paraphrases are remembered and accepted in future attempts |

---

## 4. Constraints and Assumptions

- **Constraint** — Exercises are inserted by an external tool; this microservice stores and serves them.
- **Constraint** — The pool must contain ≥1 exercise per vocabulary item and ≥1 per grammar concept in the module (enforced by the external tool, relied upon here).
- **Constraint** — Exercise *content* is fixed once inserted; only `timesShown` and `userContributedAnswers` mutate at runtime.
- **Assumption** — ~50 exercises per module pool is the target initial size.

---

## 5. Open Questions

All open questions resolved.

## 6. Technical Decisions

- **No bank entity** — The exercise pool for a module is the set of exercises with that `moduleId`. Pool membership and size are derived from the exercises collection directly — no separate bank document, no exerciseIds list to maintain in sync.
- **Exercise ids are server-generated** — The caller submits exercise content only; ids are assigned server-side.
- **Exercise validation is shared** — `src/util/ExerciseValidation.ts` exports `parseExerciseInput`, used by `PostExercises` to enforce per-type validation rules.
- **`promptTranslation` for `sentence_reorder` is null** — For `multiple_choice`, `fill_blank`, and `error_correction` the `prompt` is a Danish sentence and `promptTranslation` provides the English meaning. For `sentence_reorder`, the `prompt` carries the English meaning directly (what the user is constructing), mirroring `translation_active`. Storing the same text in both fields would be redundant.
- **`promptTranslation` for `conjugation_drill` is the infinitive's gloss, resolved at read time** — The prompt has the form `verb | tense | subject`. Whenever exercises are returned (`POST /users/:userId/modules/:moduleId/practiceSessions`, `GET /users/:userId/practiceSessions/:sessionId`, the module test start/get endpoints and the level test start/get endpoints), `src/util/ConjugationGlossResolver.ts` sets `promptTranslation` to the `english` field of the vocabulary item linked through `vocabularyItemId`. It translates the **infinitive only**, never the conjugated form, so the tense and subject are not given away. If the linked item is missing or has a blank translation, the gloss stored on the exercise is used; if there is none, `promptTranslation` is `null` and the client hides the gloss. All vocabulary items are loaded in one batched lookup. Review endpoints and `GET /exercises/:id` are unchanged. Backfill: conjugation drills without a `vocabularyItemId` can't be resolved; `parseExerciseInput` already requires the link for this type, so only legacy data written before that rule could be affected (not verified against the database).
