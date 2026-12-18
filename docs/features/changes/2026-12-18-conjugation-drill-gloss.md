# Change: Verb gloss for conjugation drills   (2026-12-18)

Backend scope of [issue #116](https://github.com/nicolasances/tome-ms-language/issues/116). Frontend counterpart: nicolasances/tome#357.

## What changed

- **F04 (Exercises)** — `promptTranslation` of `conjugation_drill` exercises is now populated when exercises are returned: it is the English gloss (`english`) of the linked vocabulary item, i.e. the infinitive only. Fallbacks: the gloss stored on the exercise, then `null`.
- **F10 / F11 / F21** — start and resume endpoints for practice sessions, module tests and level tests return exercises through the same resolver, so the field is populated consistently.

## Why

The prompt `at nå til enighed | present tense | de` let learners produce the right form without learning the verb's meaning. The UI already renders `promptTranslation` next to the infinitive when present.

## Impact (add / modify / remove)

- **Add**: `src/util/ConjugationGlossResolver.ts` (single batched vocabulary lookup, input exercises not mutated).
- **Modify**: `StartPracticeSession`, `GetPracticeSession`, `StartModuleTest`, `GetModuleTest`, `StartLevelTest`, `GetLevelTest` pass their exercises through the resolver.
- **No change**: stored data, request shapes, review endpoints, `GET /exercises/:id`.

## Open point

Whether existing `conjugation_drill` exercises lack a `vocabularyItemId` could not be checked from the repo (needs a database query). Validation already requires the link for this type, so a backfill is only needed for legacy rows.
