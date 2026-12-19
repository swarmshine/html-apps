import type { Mode } from "./modes"

const MAX_WIN_TIMES = 5
const WIN_TIMES_KEY = "mathGenerator.lastWinTimes"

//Every mode has its own list: the games differ, and so do their times.
//Multiplication was the only game at first; its list stays under the key that it had then.
function keyOf(mode: Mode): string {
    return mode === "multiplication" ? WIN_TIMES_KEY : `${WIN_TIMES_KEY}.${mode}`
}

//Winning times in seconds, the oldest first.
//localStorage may be unavailable or hold garbage; the game has to work anyway.
export function loadWinTimes(mode: Mode): number[] {
    try {
        //Nothing saved yet reads as null, which is not a list either.
        const stored: unknown = JSON.parse(localStorage.getItem(keyOf(mode)) ?? "null")
        if (!Array.isArray(stored)) return []
        return stored.filter((t): t is number => Number.isInteger(t) && t >= 0).slice(-MAX_WIN_TIMES)
    } catch {
        return []
    }
}

/** Adds a win to the list of the mode and saves it. Returns the new list, cut to the last few wins. */
export function addWinTime(mode: Mode, winTimes: number[], seconds: number): number[] {
    const updated = [...winTimes, seconds].slice(-MAX_WIN_TIMES)
    try {
        localStorage.setItem(keyOf(mode), JSON.stringify(updated))
    } catch {
        //not saved; the time is still shown until the page is closed
    }
    return updated
}
