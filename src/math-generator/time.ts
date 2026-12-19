/** Formats a number of seconds as "mm:ss". */
export function formatTime(seconds: number): string {
    const min = Math.floor(seconds / 60).toString().padStart(2, '0')
    const sec = (seconds % 60).toString().padStart(2, '0')
    return `${min}:${sec}`
}
