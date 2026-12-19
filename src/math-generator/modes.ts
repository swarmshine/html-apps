/** The games of the page, one per tab. */
export type Mode = "multiplication" | "addition" | "mix"

const MODES: readonly string[] = ["multiplication", "addition", "mix"] satisfies Mode[]
const DEFAULT_MODE: Mode = "multiplication"
const MODE_KEY = "mathGenerator.mode"

export function isMode(value: unknown): value is Mode {
    return typeof value === "string" && MODES.includes(value)
}

//The mode of the last game, so that the page opens on the tab it was left on.
//localStorage may be unavailable or hold garbage; the game has to work anyway.
export function loadMode(): Mode {
    try {
        const stored = localStorage.getItem(MODE_KEY)
        return isMode(stored) ? stored : DEFAULT_MODE
    } catch {
        return DEFAULT_MODE
    }
}

export function saveMode(mode: Mode): void {
    try {
        localStorage.setItem(MODE_KEY, mode)
    } catch {
        //not saved; the page opens on the default tab next time
    }
}
