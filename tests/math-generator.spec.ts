import { test as base, expect } from '@playwright/test'
import {
    AUTO_ADVANCE_MS,
    GREEN,
    MathGeneratorPage,
    RED,
    WIN_TIMES_KEY,
} from './support/math-generator-page'

const test = base.extend<{ app: MathGeneratorPage; pageErrors: string[] }>({
    pageErrors: async ({ page }, use) => {
        const pageErrors: string[] = []
        page.on('pageerror', (error) => pageErrors.push(error.message))
        await use(pageErrors)
    },

    app: async ({ page, pageErrors }, use) => {
        await use(new MathGeneratorPage(page))

        // Every test also checks that the page did not throw while it was used.
        expect(pageErrors, 'the page threw uncaught errors').toEqual([])
    },
})

test.describe('starting a game', () => {
    test('shows an expression, an empty answer field and zeroed counters', async ({ app }) => {
        await app.open({ frozenClock: true })

        await expect(app.page).toHaveTitle('Math generator')
        await expect(app.expression).toHaveText(/^[2-9]×[2-9]=$/)
        await expect(app.answer).toBeEditable()
        await expect(app.answer).toHaveValue('')
        await expect(app.hint).toBeEmpty()
        await expect(app.stats).toHaveText('64/0')
        await expect(app.notLearned).toBeEmpty()
        await expect(app.timer).toHaveText('00:00')
        await expect(app.lastWins).toBeEmpty()
    })

    test('?trim shortens the game to 4 expressions', async ({ app }) => {
        await app.open({ trim: true })

        await expect(app.stats).toHaveText('4/0')
        const asked = await app.solveUntilWin()
        expect(asked.map((e) => e.text).sort()).toEqual(['2×2', '2×3', '2×4', '2×5'])
    })
})

test.describe('correct answer', () => {
    test('turns green and shows no hint', async ({ app }) => {
        await app.open({ frozenClock: true })

        const expression = await app.submitCorrect()

        await expect(app.answer).toHaveCSS('color', GREEN)
        await expect(app.answer).toHaveValue(String(expression.product))
        await expect(app.hint).toBeEmpty()
        await expect(app.expression).toHaveText(`${expression.text}=`)
    })

    test(`moves to the next expression by itself after ${AUTO_ADVANCE_MS} ms`, async ({ app }) => {
        await app.open({ frozenClock: true })
        const expression = await app.submitCorrect()

        await app.advanceTime(AUTO_ADVANCE_MS - 1)
        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.answer).toHaveValue(String(expression.product))

        await app.advanceTime(1)
        await expect(app.expression).not.toHaveText(`${expression.text}=`)
        await expect(app.expression).toHaveText(/^[2-9]×[2-9]=$/)
        await expect(app.answer).toHaveValue('')
        await expect(app.answer).not.toHaveCSS('color', GREEN)
        await expect(app.stats).toHaveText('63/0')
    })

    test('pressing Enter again moves on without waiting', async ({ app }) => {
        await app.open({ frozenClock: true })
        const first = await app.submitCorrect()

        await app.answer.press('Enter')

        await expect(app.expression).not.toHaveText(`${first.text}=`)
        await expect(app.answer).toHaveValue('')
        await expect(app.stats).toHaveText('63/0')

        // The pause that was skipped must not fire later and submit the empty field.
        const second = await app.currentExpression()
        await app.advanceTime(AUTO_ADVANCE_MS * 2)
        await expect(app.expression).toHaveText(`${second.text}=`)
        await expect(app.hint).toBeEmpty()
        await expect(app.stats).toHaveText('63/0')
    })

    test('the answer cannot be edited while it is shown in green', async ({ app }) => {
        await app.open({ frozenClock: true })
        const expression = await app.submitCorrect()

        await app.answer.press('End')
        await app.answer.pressSequentially('5')
        await app.answer.press('Backspace')
        await app.answer.press('Delete')

        await expect(app.answer).toHaveValue(String(expression.product))
        await expect(app.answer).toHaveCSS('color', GREEN)
    })

    test('answered at the first attempt, the expression is learned and not asked again', async ({ app }) => {
        await app.open({ trim: true })

        const first = await app.solve()
        await expect(app.stats).toHaveText('3/0')
        await expect(app.notLearned).toBeEmpty()

        const rest = await app.solveUntilWin()
        expect(rest).toHaveLength(3)
        expect(rest.map((e) => e.text)).not.toContain(first.text)
    })
})

test.describe('incorrect answer', () => {
    test('turns red and shows the correct answer next to it', async ({ app }) => {
        await app.open()
        const expression = await app.currentExpression()

        await app.submit(expression.product + 1)

        await expect(app.answer).toHaveCSS('color', RED)
        await expect(app.answer).toHaveValue(String(expression.product + 1))
        await expect(app.hint).toBeVisible()
        await expect(app.hint).toHaveText(String(expression.product))
        await expect(app.hint).toHaveCSS('color', GREEN)
    })

    test('an empty answer counts as incorrect', async ({ app }) => {
        await app.open()
        const expression = await app.currentExpression()

        await app.answer.press('Enter')

        await expect(app.hint).toHaveText(String(expression.product))
        await expect(app.stats).toHaveText('64/1')
    })

    test('the expression stays until the correct answer is typed', async ({ app }) => {
        await app.open({ frozenClock: true })
        const expression = await app.submitIncorrect()

        // Waiting or answering wrongly again does not move on.
        await app.advanceTime(AUTO_ADVANCE_MS * 4)
        await app.submit(expression.product + 2)
        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.answer).toHaveCSS('color', RED)
        await expect(app.hint).toHaveText(String(expression.product))

        // The correct answer does: green first, then the next expression.
        await app.submit(expression.product)
        await expect(app.answer).toHaveCSS('color', GREEN)
        await expect(app.hint).toBeEmpty()
        await expect(app.expression).toHaveText(`${expression.text}=`)

        await app.advanceTime(AUTO_ADVANCE_MS)
        await expect(app.expression).not.toHaveText(`${expression.text}=`)
        await expect(app.answer).toHaveValue('')
    })

    test('the red colour is cleared as soon as the user starts typing again', async ({ app }) => {
        await app.open()
        const expression = await app.submitIncorrect()
        await expect(app.answer).toHaveCSS('color', RED)

        await app.answer.press('Backspace')

        await expect(app.answer).not.toHaveCSS('color', RED)
        await expect(app.hint).toHaveText(String(expression.product))
    })

    test('is recorded once in the "not learned" list', async ({ app }) => {
        await app.open()
        const expression = await app.submitIncorrect()

        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${expression.text} [✗]`)

        // Further wrong attempts at the same question are not counted again.
        await app.submit(expression.product + 2)
        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${expression.text} [✗]`)

        // Typing the correct answer after the hint does not count as knowing it.
        await app.submit(expression.product)
        await app.skipPause()
        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${expression.text} [✗]`)
    })
})

test.describe('learning', () => {
    test('a missed expression is asked again until it is answered correctly 5 times in a row', async ({ app }) => {
        await app.open({ trim: true })
        const missed = await app.failThenCorrect()

        const asked = await app.solveUntilWin()

        const timesAsked = new Map<string, number>()
        for (const expression of asked) {
            timesAsked.set(expression.text, (timesAsked.get(expression.text) ?? 0) + 1)
        }
        expect(Object.fromEntries(timesAsked)).toEqual({
            '2×2': 1,
            '2×3': 1,
            '2×4': 1,
            '2×5': 1,
            [missed.text]: 5,
        })
    })

    test('the "not learned" list shows the latest results of a missed expression', async ({ app }) => {
        await app.open({ trim: true })
        const missed = await app.failThenCorrect()

        // Learn the other three, so that only the missed expression is left.
        while ((await app.stats.textContent()) !== '1/1') {
            const current = await app.currentExpression()
            if (current.text === missed.text) {
                // Keep its history at a single ✗ while the others are being solved.
                await app.failThenCorrect()
            } else {
                await app.solve()
            }
        }
        const failures = (await app.notLearned.innerText()).match(/✗/g)?.length ?? 0
        const history = Array<string>(failures).fill('✗')

        for (let i = 0; i < 4; i++) {
            const current = await app.solve()
            expect(current.text).toBe(missed.text)
            history.push('✓')
            await expect(app.notLearned).toHaveText(`${missed.text} [${history.slice(-5).join(',')}]`)
            await expect(app.stats).toHaveText('1/1')
        }
    })

    test('the same expression is never asked twice in a row while others remain', async ({ app }) => {
        await app.open({ trim: true })

        // Missed expressions stay in the game, so the pool keeps its 4 expressions.
        let previous = await app.failThenCorrect()
        for (let i = 0; i < 25; i++) {
            const current = await app.failThenCorrect()
            expect(current.text, `question ${i + 2} repeats the previous one`).not.toBe(previous.text)
            previous = current
        }
        await expect(app.stats).toHaveText('4/4')
    })
})

test.describe('winning', () => {
    test('a full game asks every expression from 2×2 to 9×9 exactly once', async ({ app }) => {
        await app.open()

        const asked = await app.solveUntilWin()

        const wholeTable: string[] = []
        for (let left = 2; left <= 9; left++) {
            for (let right = 2; right <= 9; right++) {
                wholeTable.push(`${left}×${right}`)
            }
        }
        expect(asked.map((e) => e.text).sort()).toEqual(wholeTable.sort())
    })

    test('shows "Win!" in green once everything is learned', async ({ app }) => {
        await app.open({ trim: true })

        await app.solveUntilWin()

        await expect(app.expression).toHaveText('Win!')
        await expect(app.expression).toHaveCSS('color', GREEN)
        await expect(app.answer).toHaveValue('')
        await expect(app.hint).toBeEmpty()
        await expect(app.stats).toHaveText('0/0')
        await expect(app.notLearned).toBeEmpty()
    })

    // Regression: the Enter press that ended the game used to reach the input
    // handlers, which read the state of an expression that no longer existed and
    // threw "Cannot read properties of undefined (reading 'state')".
    test('does not throw errors, also when the user keeps typing after the win', async ({ app, pageErrors }) => {
        await app.open({ trim: true })

        await app.solveUntilWin()
        await expect(app.expression).toHaveText('Win!')
        expect(pageErrors).toEqual([])

        await app.answer.pressSequentially('12')
        await app.answer.press('Backspace')
        await app.answer.press('Enter')

        expect(pageErrors).toEqual([])
        await expect(app.expression).toHaveText('Win!')
        await expect(app.answer).toHaveValue('')
        await expect(app.hint).toBeEmpty()
        await expect(app.stats).toHaveText('0/0')
    })
})

test.describe('animal visualization', () => {
    test('sits between the expression and the timer', async ({ app }) => {
        await app.open()

        const order = await app.visualization.evaluate((element) => ({
            tag: element.tagName,
            previous: element.previousElementSibling?.className,
            next: element.nextElementSibling?.id,
        }))
        expect(order).toEqual({ tag: 'DIV', previous: 'expression', next: 'timer' })
    })

    test('draws each factor with as many faces of one animal, a different animal per factor', async ({ app }) => {
        await app.open()

        for (let i = 0; i < 10; i++) {
            const expression = await app.currentExpression()
            const { left, right } = await app.currentVisualization()

            expect(left, `left side of ${expression.text}`).toHaveLength(expression.left)
            expect(right, `right side of ${expression.text}`).toHaveLength(expression.right)
            expect(new Set(left).size, `left side of ${expression.text} mixes animals`).toBe(1)
            expect(new Set(right).size, `right side of ${expression.text} mixes animals`).toBe(1)
            expect(left[0], `${expression.text} uses one animal for both factors`).not.toBe(right[0])
            expect(left[0]).toMatch(/^\p{Extended_Pictographic}$/u)
            expect(right[0]).toMatch(/^\p{Extended_Pictographic}$/u)

            await app.solve()
        }
    })

    test('draws the factors on two lines, the left one above the right one', async ({ app }) => {
        await app.open()

        for (let i = 0; i < 10; i++) {
            const expression = await app.currentExpression()
            const { left, right, lines } = await app.currentVisualization()

            expect(lines, `lines of ${expression.text}`).toHaveLength(2)
            expect(lines[0], `first line of ${expression.text}`).toContain(left.join(''))
            expect(lines[0], `first line of ${expression.text}`).not.toContain(right[0])
            expect(lines[1], `second line of ${expression.text}`).toBe(right.join(''))

            await app.solve()
        }
    })

    test('every factor fits on its own line of a phone screen', async ({ app }) => {
        await app.page.setViewportSize({ width: 320, height: 568 })
        await app.open()

        // A line that is too long wraps, which makes that drawing taller than the others.
        const heights = new Set<number>()
        while (!(await app.isWon())) {
            heights.add((await app.visualization.boundingBox())!.height)
            await app.solve()
        }
        expect(heights.size, `drawings differ in height: ${[...heights].join(', ')} px`).toBe(1)
    })

    test('the faces are never larger than the text of the expression', async ({ app }) => {
        await app.open()
        const fontSize = (element: Element) => parseFloat(getComputedStyle(element).fontSize)

        // From a small phone to a wide desktop screen.
        for (const width of [320, 390, 768, 1024, 1280, 1920, 2560]) {
            await app.page.setViewportSize({ width, height: 800 })

            const faces = await app.visualization.evaluate(fontSize)
            const text = await app.expression.evaluate(fontSize)
            expect(faces, `faces on a ${width}px wide screen`).toBeLessThanOrEqual(text)
        }
    })

    test('picks the animals at random', async ({ app }) => {
        await app.open()

        const pairs = new Set<string>()
        for (let i = 0; i < 10; i++) {
            const { left, right } = await app.currentVisualization()
            pairs.add(left[0] + right[0])
            await app.solve()
        }
        // 24 animals: ten identical pairs in a row cannot reasonably happen by chance.
        expect(pairs.size).toBeGreaterThan(1)
    })

    test('stays the same while the expression is being answered', async ({ app }) => {
        await app.open({ frozenClock: true })
        const shown = await app.visualization.textContent()

        const expression = await app.submitIncorrect()
        await expect(app.visualization).toHaveText(shown!)

        await app.submit(expression.product)
        await expect(app.visualization).toHaveText(shown!)
    })

    test('is cleared when the game is won', async ({ app }) => {
        await app.open({ trim: true })

        await app.solveUntilWin()

        await expect(app.visualization).toBeEmpty()
    })
})

test.describe('timer', () => {
    test('counts the time since the game started as mm:ss', async ({ app }) => {
        await app.open({ frozenClock: true })
        await expect(app.timer).toHaveText('00:00')

        await app.advanceTime(1_000)
        await expect(app.timer).toHaveText('00:01')

        await app.advanceTime(58_000)
        await expect(app.timer).toHaveText('00:59')

        await app.advanceTime(1_000)
        await expect(app.timer).toHaveText('01:00')

        await app.advanceTime(9 * 60_000 + 5_000)
        await expect(app.timer).toHaveText('10:05')
    })

    test('stops when the game is won', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(42_000)

        await app.solveUntilWin()
        await expect(app.timer).toHaveText('00:42')

        await app.advanceTime(60_000)
        await expect(app.timer).toHaveText('00:42')
    })
})

test.describe('last winning times', () => {
    test('the time of a win is shown at the bottom of the page', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(42_000)

        await app.solveUntilWin()

        await expect(app.lastWins).toHaveText('Last wins: [00:42]')
        // It is the last entry on the page.
        expect(await app.lastWins.evaluate((element) => element.parentElement?.lastElementChild === element)).toBe(true)
    })

    test('are kept between launches and listed from the oldest to the newest', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(42_000)
        await app.solveUntilWin()

        await app.relaunch()
        await expect(app.lastWins).toHaveText('Last wins: [00:42]')
        await expect(app.timer).toHaveText('00:00')

        await app.advanceTime(65_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:42, 01:05]')
    })

    test('only the last 5 are kept', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })

        for (let seconds = 1; seconds <= 6; seconds++) {
            await app.advanceTime(seconds * 1_000)
            await app.solveUntilWin()
            await app.relaunch()
        }

        await expect(app.lastWins).toHaveText('Last wins: [00:02, 00:03, 00:04, 00:05, 00:06]')
    })

    test('a ?trim game and a full game share the same list', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(7_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:07]')

        await app.open()
        await expect(app.lastWins).toHaveText('Last wins: [00:07]')

        await app.advanceTime(90_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:07, 01:30]')
    })

    test('unreadable saved data is ignored and replaced by the next win', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.page.evaluate((key) => localStorage.setItem(key, 'not json'), WIN_TIMES_KEY)

        await app.relaunch()
        await expect(app.lastWins).toBeEmpty()

        await app.advanceTime(3_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:03]')

        await app.relaunch()
        await expect(app.lastWins).toHaveText('Last wins: [00:03]')
    })
})
