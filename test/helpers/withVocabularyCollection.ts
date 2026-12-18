import { VocabularyItem } from "../../src/model/VocabularyItem";

/**
 * Wraps a mock config so that the "vocabulary" collection serves the given items (looked up by `id.$in`),
 * while every other collection is served by the wrapped config.
 */
export function withVocabularyCollection(config: any, items: VocabularyItem[]): any {

    const docs = items.map(i => i.toBSON());

    const vocabulary = {
        find: (filter: any) => ({ toArray: async () => docs.filter(d => (filter?.id?.$in ?? []).includes(d.id)) }),
    };

    return {
        getDBName: () => config.getDBName(),
        getMongoDb: async (dbName: string) => {

            const db = await config.getMongoDb(dbName);

            return { collection: (name: string) => name === "vocabulary" ? vocabulary : db.collection(name) };
        },
    };
}

/**
 * Builds a verb vocabulary item whose english field is the infinitive gloss.
 */
export function makeVerbItem(id: string, english: string): VocabularyItem {

    return new VocabularyItem({ id, danish: "at nå til enighed", english, type: "verb", context: null, cefrLevel: "B1", source: "curriculum", addedByUserId: null });
}
