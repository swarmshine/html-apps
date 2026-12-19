import { createKnowledge, pushAndKeepLast5, resultOf, symbolOf, textOf, type Expression } from "./knowledge"
import { isMode, loadMode, saveMode, type Mode } from "./modes"
import { randomInclusive } from "./random"
import { formatTime } from "./time"
import { visualize } from "./visualization"
import { addWinTime, loadWinTimes } from "./win-times"

/** How long a correct answer stays green before the next expression is shown by itself. */
const AUTO_CONFIRMATION_MS = 750

function element<T extends HTMLElement>(id: string, type: new () => T): T {
    const found = document.getElementById(id)
    if (!(found instanceof type)) {
        throw new Error(`The page has no ${type.name} with the id "${id}".`)
    }
    return found
}

const expression = element("expression", HTMLElement)
const answer = element("answer", HTMLInputElement)
const correctAnswer = element("correctAnswer", HTMLElement)
const knowledgeElement = element("knowledge", HTMLElement)
const notLearnedElement = element("not_learned", HTMLElement)
const visualizationElement = element("visualization", HTMLElement)
const timerElement = element("timer", HTMLElement)
const lastWinsElement = element("last_wins", HTMLElement)

//The tabs, one per mode. The tab of the game on screen is the pressed one.
const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("#modes button"))

function modeOf(button: HTMLButtonElement): Mode {
    const mode = button.dataset.mode
    if (!isMode(mode)) {
        throw new Error(`The page has a tab of an unknown mode "${mode}".`)
    }
    return mode
}

//trim list of expressions for debug purpose
const isTrimmed = Boolean(new URLSearchParams(window.location.search).get("trim"))

//The game on screen. startGame sets all of it, for the first game and for every one after it.
let mode: Mode = loadMode()
//The expressions that are still to be learned; a learned one is removed from the list.
let knowledge: Expression[] = []
let expressionIndex = 0
let isWin = false
let winTimes: number[] = []
let gameStartTime = Date.now()
let timePassedTimerIntervalId: number | null = null

function secondsPassed(): number {
    return Math.floor((Date.now() - gameStartTime) / 1000)
}
function updateTimer(): void {
    timerElement.textContent = formatTime(secondsPassed())
}
function stopTimer(): void {
    if (timePassedTimerIntervalId != null) {
        clearInterval(timePassedTimerIntervalId)
        timePassedTimerIntervalId = null
    }
}

function recordWinTime(seconds: number): void {
    winTimes = addWinTime(mode, winTimes, seconds)
    updateLastWins()
}

function updateLastWins(): void {
    lastWinsElement.textContent = winTimes.length == 0
        ? ""
        : `Last wins: [${winTimes.map(formatTime).join(', ')}]`
}

//The expression on screen. There is none once the game is won, so check isWin first.
function expr(): Expression {
    return knowledge[expressionIndex]
}

let autoConfirmationTimeoutId: number | null = null

function selectNewExpression(): void {
    if (knowledge.length == 0) {
        expression.textContent = "Win!"
        expression.style.color = "green"
        visualizationElement.innerText = ""
        isWin = true
        stopTimer()
        updateTimer()
        recordWinTime(secondsPassed())
    } else {
        if (knowledge.length == 1) {
            expressionIndex = 0
        } else {
            const prevExpressionIndex = expressionIndex

            const options: number[] = []
            for (let i = 0; i <= Math.min(9, knowledge.length - 1); i++) {
                if (i != prevExpressionIndex) {
                    options.push(i)
                }
            }
            if (options.length === 0) {
                throw new Error(`No available expression to select: ${knowledge.length} expressions left, previous index ${prevExpressionIndex}.`)
            }

            expressionIndex = options[randomInclusive(0, options.length - 1)]
        }

        expression.textContent = `${textOf(expr())}=`
        visualizationElement.innerText = visualize(expr().left, symbolOf(expr()), expr().right)
        expr().state = "demonstrated"
    }
    answer.value = ""
    answer.style.color = ""
    correctAnswer.textContent = ""
    updateStats()
}

function updateStats(): void {
    const attempted = knowledge.filter(e => e.lastResults.length > 0)
    knowledgeElement.textContent = `${knowledge.length}/${attempted.length}`
    notLearnedElement.innerText = attempted
        .map(e => `${textOf(e)} [${e.lastResults.map(r => r ? '✓' : '✗').join(',')}]`)
        .join('\n')
}

function onEnter(): void {
    if (isWin) return

    const result = resultOf(expr())

    //An empty field reads as 0, which is never a result: the smallest one is 2+2.
    if (Number(answer.value) === result) {
        //correct answer
        answer.style.color = "green"
        correctAnswer.textContent = ""

        if (expr().state === "demonstrated") {
            //correct answer from the first attempt
            expr().state = "correctAnswerEntered"
            pushAndKeepLast5(expr().lastResults, true)
            //keep the green result
            scheduleAutoConfirmation()
        }
        else if (expr().state === "incorrectAnswerAccepted") {
            expr().state = "correctAnswerEntered"
            //keep the green result
            scheduleAutoConfirmation()
        }
        else if (expr().state === "correctAnswerEntered") {
            cancelAutoConfirmation()
            if (!expr().lastResults.includes(false)) {
                // correct answer from the the first attempt
                // or last 5 attempts are correct
                knowledge.splice(expressionIndex, 1)
            }
            selectNewExpression()
        }

    } else {
        // incorrect answer
        answer.style.color = "red"
        correctAnswer.textContent = String(result)

        if (expr().state === "demonstrated") {
            expr().state = "incorrectAnswerAccepted"
            pushAndKeepLast5(expr().lastResults, false)
            updateStats()
        } else if (expr().state === "incorrectAnswerAccepted") {
            //do nothing until correct answer is provided
        } else if (expr().state === "correctAnswerEntered") {
            //correct answer was replaced because of the ui bug
            selectNewExpression()
        }
    }
}

function cancelAutoConfirmation(): void {
    if (autoConfirmationTimeoutId != null) {
        clearTimeout(autoConfirmationTimeoutId)
        autoConfirmationTimeoutId = null
    }
}

function scheduleAutoConfirmation(): void {
    cancelAutoConfirmation()
    autoConfirmationTimeoutId = setTimeout(onEnter, AUTO_CONFIRMATION_MS)
}

answer.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        onEnter()
    } else {
        if (answer.style.color != "" &&
            (expr().state === "incorrectAnswerAccepted" || expr().state === "demonstrated")) {
            answer.style.color = ""
        }
    }
})

//Toggling readOnly on the input can lose the focus and dismiss the virtual keyboard on phones.
function isInputForbidden(): boolean {
    return isWin || expr().state === "correctAnswerEntered"
}

answer.addEventListener('beforeinput', (event) => {
    if (isInputForbidden()) {
        event.preventDefault()
    }
})

//On Android with virtual keyboards 'beforeinput' is not sufficient, the event can still propagate.
//Therefore using 'input' and 'compositionend'
answer.addEventListener('input', (event) => {
    if (isInputForbidden()) {
        event.preventDefault()
    }
})

answer.addEventListener('compositionend', (event) => {
    if (isInputForbidden()) {
        event.preventDefault()
    }
})

/** Starts a new game of the mode from the beginning, in place of the game on screen. */
function startGame(newMode: Mode): void {
    //A correct answer of the game on screen may still be waiting for its confirmation.
    cancelAutoConfirmation()

    mode = newMode
    for (const button of modeButtons) {
        button.setAttribute("aria-pressed", String(modeOf(button) === mode))
    }

    knowledge = createKnowledge(mode)
    if (isTrimmed) {
        knowledge.splice(4)
    }
    expressionIndex = 0
    isWin = false
    //"Win!" of the game before is green.
    expression.style.color = ""

    winTimes = loadWinTimes(mode)
    updateLastWins()

    gameStartTime = Date.now()
    stopTimer()
    timePassedTimerIntervalId = setInterval(updateTimer, 1000)
    updateTimer()

    selectNewExpression()
}

for (const button of modeButtons) {
    button.addEventListener('click', () => {
        const selected = modeOf(button)
        //The tab of the game on screen leaves a game in progress alone, so that a stray tap
        //does not throw it away. Once that game is won, the tab starts it again.
        if (selected !== mode || isWin) {
            saveMode(selected)
            startGame(selected)
        }
        //The tap took the focus, and on phones the virtual keyboard with it. The next thing to do is to answer.
        answer.focus()
    })
}

startGame(mode)
