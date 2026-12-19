import type { Mode } from "./modes"
import { shuffle } from "./random"

/**
 * Where the expression is in the dialogue with the user:
 * - "notShown": not asked yet, or not on screen at the moment.
 * - "demonstrated": on screen, waiting for the first answer.
 * - "incorrectAnswerAccepted": a wrong answer was given; the right one has to be typed to move on.
 * - "correctAnswerEntered": the right answer is shown in green until the next expression replaces it.
 */
export type ExpressionState = "notShown" | "demonstrated" | "incorrectAnswerAccepted" | "correctAnswerEntered"

export type Operation = "multiplication" | "addition"

export interface Expression {
    left: number
    right: number
    operation: Operation
    state: ExpressionState
    /** How the last 5 first attempts went, the oldest first: true for a correct answer. */
    lastResults: boolean[]
}

const SYMBOLS: Record<Operation, string> = { multiplication: "×", addition: "+" }

/** The operations that a game of each mode asks. */
const OPERATIONS: Record<Mode, Operation[]> = {
    multiplication: ["multiplication"],
    addition: ["addition"],
    mix: ["multiplication", "addition"],
}

/** The sign of the operation of the expression: "×" or "+". */
export function symbolOf(expression: Expression): string {
    return SYMBOLS[expression.operation]
}

/** The expression as it is shown, without the "=": "7×8" or "7+8". */
export function textOf(expression: Expression): string {
    return `${expression.left}${symbolOf(expression)}${expression.right}`
}

/** The answer that the expression asks for. */
export function resultOf(expression: Expression): number {
    return expression.operation === "multiplication"
        ? expression.left * expression.right
        : expression.left + expression.right
}

/**
 * The expressions of a game, all of them still to be learned: one for every pair of numbers from 2 and 2 to 9 and 9.
 *
 * A game of one operation asks the whole table of it, from 2×2 to 9×9 or from 2+2 to 9+9.
 * The mix is as long as they are: every pair is asked once, half of the pairs multiplied and half added.
 * Which pair gets which operation is random, so every game of the mix is different.
 */
export function createKnowledge(mode: Mode): Expression[] {
    const pairs: { left: number, right: number }[] = []
    for (let left = 2; left <= 9; left++) {
        for (let right = 2; right <= 9; right++) {
            pairs.push({ left, right })
        }
    }

    //Dealt out evenly first, then shuffled: the operations get the same number of pairs each.
    const operations = OPERATIONS[mode]
    const dealt = shuffle(pairs.map((_, i) => operations[i % operations.length]))

    return pairs.map(({ left, right }, i) => ({ left, right, operation: dealt[i], state: "notShown", lastResults: [] }))
}

export function pushAndKeepLast5(results: boolean[], value: boolean): void {
    results.push(value)
    if (results.length > 5) {
        results.splice(0, results.length - 5)
    }
}
