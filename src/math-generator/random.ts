/** A random integer between `min` and `max`, both included. */
export function randomInclusive(min: number, max: number): number {
    return min + Math.floor(Math.random() * (max - min + 1))
}

/** Puts the items in a random order. Changes the list that it is given, and returns it. */
export function shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
        const j = randomInclusive(0, i)
        const item = items[i]
        items[i] = items[j]
        items[j] = item
    }
    return items
}
