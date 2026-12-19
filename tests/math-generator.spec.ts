import { test as base, expect } from '@playwright/test'
import {
    AUTO_ADVANCE_MS,
    GREEN,
    MathGeneratorPage,
    MODE_KEY,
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

test.describe('game modes', () => {
    /** Every pair of numbers from 2 and 2 to 9 and 9 as "2,2", in the order of sort(). */
    function allPairs(): string[] {
        const pairs: string[] = []
        for (let left = 2; left <= 9; left++) {
            for (let right = 2; right <= 9; right++) {
                pairs.push(`${left},${right}`)
            }
        }
        return pairs.sort()
    }

    test('the tabs are at the top of the page, with multiplication selected at first', async ({ app }) => {
        await app.open()

        await expect(app.modes.getByRole('button')).toHaveText(['×', '+', '× +'])
        await expect(app.tab('Multiplication')).toHaveAttribute('aria-pressed', 'true')
        await expect(app.tab('Addition')).toHaveAttribute('aria-pressed', 'false')
        await expect(app.tab('Mix')).toHaveAttribute('aria-pressed', 'false')
        expect(await app.modes.evaluate((element) => element.parentElement?.firstElementChild === element)).toBe(true)
    })

    test('the tabs fit on a phone screen and are large enough to tap', async ({ app }) => {
        await app.page.setViewportSize({ width: 320, height: 568 })
        await app.open()

        for (const mode of ['Multiplication', 'Addition', 'Mix'] as const) {
            const box = (await app.tab(mode).boundingBox())!
            expect(box.x, `left edge of the ${mode} tab`).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width, `right edge of the ${mode} tab`).toBeLessThanOrEqual(320)
            expect(box.height, `height of the ${mode} tab`).toBeGreaterThanOrEqual(44)
        }
    })

    test('the addition tab starts a game of sums', async ({ app }) => {
        await app.open()

        await app.selectMode('Addition')

        await expect(app.tab('Addition')).toHaveAttribute('aria-pressed', 'true')
        await expect(app.tab('Multiplication')).toHaveAttribute('aria-pressed', 'false')
        await expect(app.expression).toHaveText(/^[2-9]\+[2-9]=$/)
        await expect(app.stats).toHaveText('64/0')
    })

    test('a full game of addition asks every sum from 2+2 to 9+9 exactly once', async ({ app }) => {
        await app.open()
        await app.selectMode('Addition')

        const asked = await app.solveUntilWin()

        expect(asked.map((e) => e.operation)).toEqual(Array(64).fill('+'))
        expect(asked.map((e) => `${e.left},${e.right}`).sort()).toEqual(allPairs())
        await expect(app.expression).toHaveText('Win!')
    })

    test('a sum is answered like a product: green when right, red with the sum as the hint when wrong', async ({ app }) => {
        await app.open({ frozenClock: true })
        await app.selectMode('Addition')

        const missed = await app.submitIncorrect()
        await expect(app.answer).toHaveCSS('color', RED)
        await expect(app.hint).toHaveText(String(missed.left + missed.right))
        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${missed.left}+${missed.right} [✗]`)

        await app.submit(missed.left + missed.right)
        await expect(app.answer).toHaveCSS('color', GREEN)
        await expect(app.hint).toBeEmpty()

        await app.advanceTime(AUTO_ADVANCE_MS)
        await expect(app.expression).not.toHaveText(`${missed.text}=`)
        await expect(app.expression).toHaveText(/^[2-9]\+[2-9]=$/)
    })

    test('a sum is drawn with animal faces and "+"', async ({ app }) => {
        await app.open()
        await app.selectMode('Addition')

        for (let i = 0; i < 5; i++) {
            const expression = await app.currentExpression()
            const { left, right, lines } = await app.currentVisualization()

            expect(left, `left side of ${expression.text}`).toHaveLength(expression.left)
            expect(right, `right side of ${expression.text}`).toHaveLength(expression.right)
            expect(left[0], `${expression.text} uses one animal for both numbers`).not.toBe(right[0])
            expect(lines, `lines of ${expression.text}`).toEqual([`${left.join('')} +`, right.join('')])

            await app.solve()
        }
    })

    test('a full game of the mix asks every pair of numbers once, half multiplied and half added', async ({ app }) => {
        await app.open()
        await app.selectMode('Mix')
        await expect(app.stats).toHaveText('64/0')

        const asked = await app.solveUntilWin()

        expect(asked.map((e) => `${e.left},${e.right}`).sort()).toEqual(allPairs())
        expect(asked.filter((e) => e.operation === '×')).toHaveLength(32)
        expect(asked.filter((e) => e.operation === '+')).toHaveLength(32)
    })

    test('the mix draws every expression with its own sign', async ({ app }) => {
        await app.open()
        await app.selectMode('Mix')

        for (let i = 0; i < 12; i++) {
            const expression = await app.currentExpression()
            const { lines } = await app.currentVisualization()
            expect(lines[0], `first line of ${expression.text}`).toMatch(new RegExp(`\\${expression.operation}$`))

            await app.solve()
        }
    })

    test('a tab starts a new game: the timer, the counters and the answer start over', async ({ app }) => {
        await app.open({ frozenClock: true })
        await app.advanceTime(5_000)
        await app.submitIncorrect()
        await expect(app.timer).toHaveText('00:05')
        await expect(app.stats).toHaveText('64/1')

        await app.selectMode('Addition')

        await expect(app.timer).toHaveText('00:00')
        await expect(app.stats).toHaveText('64/0')
        await expect(app.notLearned).toBeEmpty()
        await expect(app.answer).toHaveValue('')
        await expect(app.answer).toBeEditable()
        await expect(app.hint).toBeEmpty()

        await app.advanceTime(3_000)
        await expect(app.timer).toHaveText('00:03')
    })

    test('a correct answer of the game before does not move the new game on', async ({ app }) => {
        await app.open({ frozenClock: true })
        await app.submitCorrect()

        // The answer is still green, waiting to be confirmed, when the tab is tapped.
        await app.selectMode('Addition')
        const expression = await app.currentExpression()

        await app.advanceTime(AUTO_ADVANCE_MS * 2)
        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.hint).toBeEmpty()
        await expect(app.stats).toHaveText('64/0')
    })

    test('the answer field has the focus after a tab is tapped', async ({ app }) => {
        await app.open()

        await app.selectMode('Mix')
        await expect(app.answer).toBeFocused()

        await app.selectMode('Mix')
        await expect(app.answer).toBeFocused()
    })

    test('the tab of the game in progress leaves the game alone', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(5_000)
        await app.solve()
        const expression = await app.currentExpression()

        await app.selectMode('Multiplication')

        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.stats).toHaveText('3/0')
        await expect(app.timer).toHaveText('00:05')
    })

    test('after a win, the tab of the same game starts it again', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(5_000)
        await app.solveUntilWin()
        await expect(app.expression).toHaveCSS('color', GREEN)

        await app.selectMode('Multiplication')

        await expect(app.expression).toHaveText(/^[2-9]×[2-9]=$/)
        await expect(app.expression).not.toHaveCSS('color', GREEN)
        await expect(app.stats).toHaveText('4/0')
        await expect(app.timer).toHaveText('00:00')

        await app.advanceTime(2_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:05, 00:02]')
    })

    test('the selected tab is kept between launches', async ({ app }) => {
        await app.open()
        await app.selectMode('Addition')

        await app.relaunch()

        await expect(app.tab('Addition')).toHaveAttribute('aria-pressed', 'true')
        await expect(app.expression).toHaveText(/^[2-9]\+[2-9]=$/)
    })

    test('an unreadable saved tab is ignored', async ({ app }) => {
        await app.open()
        await app.page.evaluate((key) => localStorage.setItem(key, 'division'), MODE_KEY)

        await app.relaunch()

        await expect(app.tab('Multiplication')).toHaveAttribute('aria-pressed', 'true')
        await expect(app.expression).toHaveText(/^[2-9]×[2-9]=$/)
    })

    test('every game has its own list of winning times', async ({ app }) => {
        await app.open({ trim: true, frozenClock: true })
        await app.advanceTime(7_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:07]')

        await app.selectMode('Addition')
        await expect(app.lastWins).toBeEmpty()
        await app.advanceTime(9_000)
        await app.solveUntilWin()
        await expect(app.lastWins).toHaveText('Last wins: [00:09]')

        await app.selectMode('Mix')
        await expect(app.lastWins).toBeEmpty()

        await app.selectMode('Multiplication')
        await expect(app.lastWins).toHaveText('Last wins: [00:07]')

        // The lists are kept between launches too; the page opens on the last tab.
        await app.relaunch()
        await expect(app.lastWins).toHaveText('Last wins: [00:07]')
        await app.selectMode('Addition')
        await expect(app.lastWins).toHaveText('Last wins: [00:09]')
    })
})

test.describe('correct answer', () => {
    test('turns green and shows no hint', async ({ app }) => {
        await app.open({ frozenClock: true })

        const expression = await app.submitCorrect()

        await expect(app.answer).toHaveCSS('color', GREEN)
        await expect(app.answer).toHaveValue(String(expression.result))
        await expect(app.hint).toBeEmpty()
        await expect(app.expression).toHaveText(`${expression.text}=`)
    })

    test(`moves to the next expression by itself after ${AUTO_ADVANCE_MS} ms`, async ({ app }) => {
        await app.open({ frozenClock: true })
        const expression = await app.submitCorrect()

        await app.advanceTime(AUTO_ADVANCE_MS - 1)
        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.answer).toHaveValue(String(expression.result))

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

        await expect(app.answer).toHaveValue(String(expression.result))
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

        await app.submit(expression.result + 1)

        await expect(app.answer).toHaveCSS('color', RED)
        await expect(app.answer).toHaveValue(String(expression.result + 1))
        await expect(app.hint).toBeVisible()
        await expect(app.hint).toHaveText(String(expression.result))
        await expect(app.hint).toHaveCSS('color', GREEN)
    })

    test('an empty answer counts as incorrect', async ({ app }) => {
        await app.open()
        const expression = await app.currentExpression()

        await app.answer.press('Enter')

        await expect(app.hint).toHaveText(String(expression.result))
        await expect(app.stats).toHaveText('64/1')
    })

    test('the expression stays until the correct answer is typed', async ({ app }) => {
        await app.open({ frozenClock: true })
        const expression = await app.submitIncorrect()

        // Waiting or answering wrongly again does not move on.
        await app.advanceTime(AUTO_ADVANCE_MS * 4)
        await app.submit(expression.result + 2)
        await expect(app.expression).toHaveText(`${expression.text}=`)
        await expect(app.answer).toHaveCSS('color', RED)
        await expect(app.hint).toHaveText(String(expression.result))

        // The correct answer does: green first, then the next expression.
        await app.submit(expression.result)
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
        await expect(app.hint).toHaveText(String(expression.result))
    })

    test('is recorded once in the "not learned" list', async ({ app }) => {
        await app.open()
        const expression = await app.submitIncorrect()

        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${expression.text} [✗]`)

        // Further wrong attempts at the same question are not counted again.
        await app.submit(expression.result + 2)
        await expect(app.stats).toHaveText('64/1')
        await expect(app.notLearned).toHaveText(`${expression.text} [✗]`)

        // Typing the correct answer after the hint does not count as knowing it.
        await app.submit(expression.result)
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

        await app.submit(expression.result)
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
