import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Locator, type Page } from '@playwright/test'

const PAGE_URL = pathToFileURL(path.join(__dirname, '..', '..', 'math-generator.html')).href

export const GREEN = 'rgb(0, 128, 0)'
export const RED = 'rgb(255, 0, 0)'

/** How long a correct answer stays on screen before the next expression is shown. */
export const AUTO_ADVANCE_MS = 750

/** Start of the fake clock used by tests that control time. */
export const CLOCK_START = new Date('2026-01-01T10:00:00')

/** localStorage key under which the app keeps the times of the last wins. */
export const WIN_TIMES_KEY = 'mathGenerator.lastWinTimes'

/** localStorage key under which the app keeps the tab that was selected last. */
export const MODE_KEY = 'mathGenerator.mode'

/** The games of the page, by the names of their tabs. */
export type Mode = 'Multiplication' | 'Addition' | 'Mix'

export interface Expression {
    left: number
    right: number
    /** The sign between the numbers. */
    operation: '×' | '+'
    /** The text as displayed without the trailing "=", e.g. "7×8" or "7+8". */
    text: string
    /** The answer that the expression asks for. */
    result: number
}

/**
 * Page object for math-generator.html.
 *
 * Tests talk to the app only through what the user sees and does, so they keep
 * working when the internals are refactored. If the markup changes, this is the
 * only file that has to follow.
 */
export class MathGeneratorPage {
    readonly modes: Locator
    readonly expression: Locator
    readonly answer: Locator
    readonly hint: Locator
    readonly stats: Locator
    readonly visualization: Locator
    readonly timer: Locator
    readonly notLearned: Locator
    readonly lastWins: Locator

    constructor(readonly page: Page) {
        this.modes = page.locator('#modes')
        this.expression = page.locator('#expression')
        this.answer = page.locator('#answer')
        this.hint = page.locator('#correctAnswer')
        this.stats = page.locator('#knowledge')
        this.visualization = page.locator('#visualization')
        this.timer = page.locator('#timer')
        this.notLearned = page.locator('#not_learned')
        this.lastWins = page.locator('#last_wins')
    }

    /**
     * Opens the app. `trim` shortens the game to 4 expressions (the app's debug switch).
     * `frozenClock` installs a fake clock paused at CLOCK_START, so that time only
     * moves when the test calls `advanceTime`.
     */
    async open(options: { trim?: boolean; frozenClock?: boolean } = {}): Promise<void> {
        if (options.frozenClock) {
            await this.page.clock.install({ time: CLOCK_START })
            await this.page.clock.pauseAt(CLOCK_START)
        }
        await this.page.goto(options.trim ? `${PAGE_URL}?trim=1` : PAGE_URL)
    }

    /** The tab of a game. The selected one is pressed (`aria-pressed`). */
    tab(mode: Mode): Locator {
        return this.modes.getByRole('button', { name: mode, exact: true })
    }

    /** Taps the tab of a game, which starts that game from the beginning. */
    async selectMode(mode: Mode): Promise<void> {
        await this.tab(mode).click()
    }

    /** Starts a new game in the same browser, as if the user reopened the page. */
    async relaunch(): Promise<void> {
        await this.page.reload()
    }

    /** Moves the fake clock forward, firing the timers that become due. */
    async advanceTime(ms: number): Promise<void> {
        await this.page.clock.runFor(ms)
    }

    async isWon(): Promise<boolean> {
        return (await this.expression.textContent()) === 'Win!'
    }

    /** Reads the expression on screen, e.g. "7×8=" or "7+8=". */
    async currentExpression(): Promise<Expression> {
        const shown = (await this.expression.textContent()) ?? ''
        const match = shown.match(/^(\d+)([×+])(\d+)=$/)
        if (!match) {
            throw new Error(`Expected an expression like "7×8=" or "7+8=", but the page shows "${shown}"`)
        }
        const left = Number(match[1])
        const operation = match[2] as Expression['operation']
        const right = Number(match[3])
        const result = operation === '×' ? left * right : left + right
        return { left, right, operation, text: `${left}${operation}${right}`, result }
    }

    /**
     * Reads the animal faces drawn under the expression, e.g. 2×5 as
     *
     *     🐵🐵 ×
     *     🦊🦊🦊🦊🦊
     *
     * and 2+5 the same way with "+". Each side is returned as a list of faces, one entry
     * per face, without the sign and the spacing around it. `lines` is the drawing as the
     * user sees it, line by line.
     */
    async currentVisualization(): Promise<{ left: string[]; right: string[]; lines: string[] }> {
        // innerText, unlike textContent, keeps the line breaks of the rendered page,
        // however they are made (<br>, block elements, CSS white-space).
        const shown = await this.visualization.innerText()
        const sides = shown.split(/[×+]/)
        if (sides.length !== 2) {
            throw new Error(`Expected faces like "🐵🐵 × 🦊🦊🦊" or "🐵🐵 + 🦊🦊🦊", but the page shows "${shown}"`)
        }
        // Array.from splits by code point; a face is one code point but two UTF-16 units.
        return {
            left: Array.from(sides[0].trim()),
            right: Array.from(sides[1].trim()),
            lines: shown.split('\n').map((line) => line.trim()).filter((line) => line !== ''),
        }
    }

    /** Types a value into the answer field and presses Enter. */
    async submit(value: number | string): Promise<void> {
        await this.answer.fill(String(value))
        await this.answer.press('Enter')
    }

    /** Submits the right answer; the page is left showing it in green. */
    async submitCorrect(): Promise<Expression> {
        const expression = await this.currentExpression()
        await this.submit(expression.result)
        return expression
    }

    /** Submits a wrong answer; the page is left showing it in red with the hint. */
    async submitIncorrect(): Promise<Expression> {
        const expression = await this.currentExpression()
        await this.submit(expression.result + 1)
        return expression
    }

    /** Presses Enter on a green answer to skip the pause before the next expression. */
    async skipPause(): Promise<void> {
        await expect(this.answer).toHaveCSS('color', GREEN)
        await this.answer.press('Enter')
    }

    /** Answers correctly and moves straight on to the next expression. */
    async solve(): Promise<Expression> {
        const expression = await this.submitCorrect()
        await this.skipPause()
        return expression
    }

    /** Answers wrongly, then types the right answer and moves on to the next expression. */
    async failThenCorrect(): Promise<Expression> {
        const expression = await this.submitIncorrect()
        await this.submit(expression.result)
        await this.skipPause()
        return expression
    }

    /** Solves expressions until "Win!"; returns them in the order they were asked. */
    async solveUntilWin(maxSteps = 500): Promise<Expression[]> {
        const asked: Expression[] = []
        while (!(await this.isWon())) {
            if (asked.length >= maxSteps) {
                throw new Error(`The game was not won after ${maxSteps} correct answers`)
            }
            asked.push(await this.solve())
        }
        return asked
    }
}
