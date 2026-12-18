import { assert } from "chai";
import { Exercise } from "../../src/model/Exercise";
import { VocabularyItem } from "../../src/model/VocabularyItem";
import { ConjugationGlossResolver } from "../../src/util/ConjugationGlossResolver";

function makeExercise(overrides: Partial<ConstructorParameters<typeof Exercise>[0]> = {}): Exercise {

    return new Exercise({
        id: "ex-1",
        moduleId: "mod-1",
        type: "conjugation_drill",
        prompt: "at nå til enighed | present tense | de",
        promptTranslation: null,
        answer: "når til enighed",
        vocabularyItemId: "vocab-1",
        grammarConceptId: null,
        ...overrides,
    });
}

function makeVocabItem(id: string, english: string): VocabularyItem {

    return new VocabularyItem({ id, danish: "at nå til enighed", english, type: "verb", context: null, cefrLevel: "B1", source: "curriculum", addedByUserId: null });
}

class FakeVocabularyStore {

    requestedIds: string[][] = [];
    private items: VocabularyItem[];

    constructor(items: VocabularyItem[]) {

        this.items = items;
    }

    async findByIds(ids: string[]): Promise<VocabularyItem[]> {

        this.requestedIds.push(ids);

        return this.items.filter(i => ids.includes(i.id));
    }
}

describe("ConjugationGlossResolver.resolve", () => {

    it("sets promptTranslation to the english gloss of the linked vocabulary item", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]) });

        const [result] = await resolver.resolve([makeExercise()]);

        assert.equal(result.promptTranslation, "to reach an agreement");
    });

    it("prefers the vocabulary gloss over a gloss stored on the exercise", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]) });

        const [result] = await resolver.resolve([makeExercise({ promptTranslation: "stale gloss" })]);

        assert.equal(result.promptTranslation, "to reach an agreement");
    });

    it("falls back to the gloss stored on the exercise when the vocabulary item is not found", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([]) });

        const [result] = await resolver.resolve([makeExercise({ promptTranslation: "to reach an agreement" })]);

        assert.equal(result.promptTranslation, "to reach an agreement");
    });

    it("falls back to the stored gloss when the exercise has no vocabularyItemId", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([]) });

        const [result] = await resolver.resolve([makeExercise({ vocabularyItemId: null, promptTranslation: "to reach an agreement" })]);

        assert.equal(result.promptTranslation, "to reach an agreement");
    });

    it("returns null when there is neither a vocabulary gloss nor a stored gloss", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([]) });

        const [result] = await resolver.resolve([makeExercise({ vocabularyItemId: null })]);

        assert.isNull(result.promptTranslation);
    });

    it("treats a blank vocabulary translation as missing", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "  ")]) });

        const [result] = await resolver.resolve([makeExercise({ promptTranslation: "stored gloss" })]);

        assert.equal(result.promptTranslation, "stored gloss");
    });

    it("leaves exercises of other types untouched", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]) });
        const exercise = makeExercise({ id: "ex-mc", type: "multiple_choice", promptTranslation: "Choose" });

        const [result] = await resolver.resolve([exercise]);

        assert.equal(result.promptTranslation, "Choose");
    });

    it("preserves exercise order and all other fields", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]) });
        const first = makeExercise({ id: "ex-a", type: "translation_active" });
        const second = makeExercise({ id: "ex-b", timesShown: 7 });

        const results = await resolver.resolve([first, second]);

        assert.deepEqual(results.map(e => e.id), ["ex-a", "ex-b"]);
        assert.equal(results[1].timesShown, 7);
        assert.equal(results[1].answer, "når til enighed");
    });

    it("does not mutate the input exercises", async () => {

        const resolver = new ConjugationGlossResolver({ vocabularyStore: new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]) });
        const exercise = makeExercise();

        await resolver.resolve([exercise]);

        assert.isNull(exercise.promptTranslation);
    });

    it("loads vocabulary items in a single batched lookup restricted to conjugation drills", async () => {

        const store = new FakeVocabularyStore([makeVocabItem("vocab-1", "to reach an agreement")]);
        const resolver = new ConjugationGlossResolver({ vocabularyStore: store });

        await resolver.resolve([makeExercise({ id: "a" }), makeExercise({ id: "b" }), makeExercise({ id: "c", type: "multiple_choice", vocabularyItemId: "vocab-2" })]);

        assert.deepEqual(store.requestedIds, [["vocab-1"]]);
    });

    it("does not query the store when there are no conjugation drills", async () => {

        const store = new FakeVocabularyStore([]);
        const resolver = new ConjugationGlossResolver({ vocabularyStore: store });

        await resolver.resolve([makeExercise({ type: "translation_active" })]);

        assert.deepEqual(store.requestedIds, []);
    });
});
