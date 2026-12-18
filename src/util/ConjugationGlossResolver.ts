import { Exercise } from "../model/Exercise";
import { VocabularyItem } from "../model/VocabularyItem";

const CONJUGATION_DRILL_TYPE = "conjugation_drill";

/**
 * The part of the vocabulary store the resolver depends on.
 */
export interface VocabularyLookup {
    findByIds(ids: string[]): Promise<VocabularyItem[]>;
}

export interface ConjugationGlossResolverInput {
    vocabularyStore: VocabularyLookup;  // Store used to load the vocabulary items linked to conjugation drills.
}

/**
 * Populates `promptTranslation` for `conjugation_drill` exercises with the English gloss of the verb's infinitive.
 *
 * The gloss is only ever the infinitive's meaning (e.g. "to reach an agreement"), never the conjugated form,
 * so it does not give away the tense or the subject.
 */
export class ConjugationGlossResolver {

    private vocabularyStore: VocabularyLookup;

    constructor({ vocabularyStore }: ConjugationGlossResolverInput) {

        this.vocabularyStore = vocabularyStore;
    }

    /**
     * Returns the exercises with the gloss resolved for every conjugation drill. Input exercises are not mutated.
     *
     * Gloss resolution rules, in order of priority:
     * - the `english` translation of the vocabulary item linked through `vocabularyItemId`
     * - the gloss already stored on the exercise (`promptTranslation`)
     * - `null`, when neither exists
     *
     * All vocabulary items are loaded with a single batched lookup. Exercises of other types are returned as they are.
     *
     * @param {Exercise[]} exercises - The exercises about to be returned to a client.
     *
     * @returns {Promise<Exercise[]>} The exercises, in the same order, with conjugation drills carrying their gloss.
     */
    async resolve(exercises: Exercise[]): Promise<Exercise[]> {

        const drills = exercises.filter(e => e.type === CONJUGATION_DRILL_TYPE);
        const vocabularyItemIds = [...new Set(drills.map(e => e.vocabularyItemId).filter((id): id is string => !!id))];

        if (drills.length === 0) return exercises;

        const items = vocabularyItemIds.length > 0 ? await this.vocabularyStore.findByIds(vocabularyItemIds) : [];
        const glossByItemId = new Map(items.filter(i => i.english?.trim()).map((i): [string, string] => [i.id, i.english.trim()]));

        return exercises.map(exercise => exercise.type === CONJUGATION_DRILL_TYPE ? this.withGloss(exercise, glossByItemId) : exercise);
    }

    /**
     * Returns a copy of the exercise with its gloss resolved.
     *
     * @param {Exercise} exercise - The conjugation drill.
     * @param {Map<string, string>} glossByItemId - English glosses keyed by vocabulary item id.
     *
     * @returns {Exercise} A copy of the exercise whose promptTranslation is the resolved gloss, or null.
     */
    private withGloss(exercise: Exercise, glossByItemId: Map<string, string>): Exercise {

        const linkedGloss = exercise.vocabularyItemId ? glossByItemId.get(exercise.vocabularyItemId) : undefined;
        const gloss = linkedGloss ?? (exercise.promptTranslation?.trim() || null);

        return new Exercise({ ...exercise.toBSON(), promptTranslation: gloss });
    }
}
