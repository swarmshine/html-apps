const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { test, expect } = require('@playwright/test')

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'math-generator.html')).href

test('shows the correct answer if an incorrect answer is provided', async ({ page }) => {
    await page.goto(pageUrl)

    // The expression is random, e.g. "7×8=", so derive the expected answer from it.
    const expressionText = await page.locator('#expression').textContent()
    const match = expressionText.match(/^(\d+)×(\d+)=$/)
    expect(match, `unexpected expression "${expressionText}"`).not.toBeNull()
    const expected = String(Number(match[1]) * Number(match[2]))

    const answer = page.locator('#answer')
    const hint = page.locator('#correctAnswer')

    await expect(hint).toBeEmpty()

    await answer.fill('999')
    await answer.press('Enter')

    await expect(hint).toBeVisible()
    await expect(hint).toHaveText(expected)
    await expect(answer).toHaveValue('999')
    await expect(answer).toHaveCSS('color', 'rgb(255, 0, 0)')
})
