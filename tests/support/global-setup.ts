import { execFileSync } from 'node:child_process'
import path from 'node:path'

/**
 * Builds math-generator.html before the tests start, so that they never run
 * against a page that is older than its sources.
 */
export default function globalSetup(): void {
    const root = path.join(__dirname, '..', '..')
    const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
    execFileSync(process.execPath, [vite, 'build', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' })
}
