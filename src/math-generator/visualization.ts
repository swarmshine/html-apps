import { randomInclusive } from "./random"

//Single code point faces only, so that every animal is exactly one glyph.
const ANIMALS = [
    '🐵', '🐶', '🐺', '🦊', '🐱', '🦁', '🐯', '🐴', '🦄', '🐮', '🐷', '🐗',
    '🐭', '🐹', '🐰', '🐻', '🐨', '🐼', '🐸', '🐔', '🐧', '🐙', '🐥'
]

//Draws the expression with animal faces on two lines, e.g. 2×5 as "🐵🐵 ×\n🦊🦊🦊🦊🦊".
//`symbol` is the sign of the operation, "×" or "+"; it ends the first line.
//The "\n" becomes a line break only when the text is assigned to innerText, not to textContent.
//The two animals are always different, so the two numbers are easy to tell apart.
export function visualize(left: number, symbol: string, right: number): string {
    const leftIndex = randomInclusive(0, ANIMALS.length - 1)
    const rightIndex = (leftIndex + randomInclusive(1, ANIMALS.length - 1)) % ANIMALS.length
    return `${ANIMALS[leftIndex].repeat(left)} ${symbol}\n${ANIMALS[rightIndex].repeat(right)}`
}
