import { spawn, type ChildProcess } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Builds math-generator.html, the page that GitHub Pages publishes from the repository root.
// The page is a single self-contained file: the template src/math-generator/index.html
// with the bundle of the TypeScript it loads put inline.
//
//     vite build            builds the page once
//     vite build --watch    builds it, then again whenever a source changes

const ROOT = import.meta.dirname
const PAGE = path.join(ROOT, 'math-generator.html')

/**
 * Writes the built page to `file` and takes it out of the bundle, which leaves Vite nothing to write.
 *
 * Vite itself only writes into an output directory, and it warns against one that holds the sources,
 * as the repository root does. The page is the only file of the build, so it is put in its place here.
 */
function writePageTo(file: string): Plugin {
    return {
        name: 'write-page',
        enforce: 'post',
        generateBundle: {
            order: 'post',
            async handler(_options, bundle) {
                const names = Object.keys(bundle)
                const page = names.length === 1 ? bundle[names[0]] : undefined
                if (page?.type !== 'asset' || typeof page.source !== 'string' || !page.fileName.endsWith('.html')) {
                    this.error(`The build has to give one HTML file with everything inline, but it gave: ${names.join(', ')}.`)
                }
                delete bundle[page.fileName]

                // A page that comes out the same is left untouched, so that its modification time only moves with its content.
                const current = await readFile(file, 'utf8').catch(() => null)
                if (page.source !== current) {
                    await writeFile(file, page.source)
                }
                this.info(`${path.basename(file)} is ${page.source !== current ? 'written' : 'up to date'}.`)
            },
        },
    }
}

/**
 * Vite compiles TypeScript without checking the types. While it watches the sources,
 * this runs the type checker next to it, so that type errors show up in the same terminal.
 */
function typeCheckWhileWatching(project: string): Plugin {
    let typeCheck: ChildProcess | undefined
    return {
        name: 'type-check-while-watching',
        buildStart() {
            if (!this.meta.watchMode || typeCheck) return
            const tsc = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc')
            typeCheck = spawn(process.execPath, [tsc, '-p', project, '--watch', '--preserveWatchOutput'], { stdio: 'inherit' })

            // Stop the type checker together with Vite, however it ends. A signal ends
            // the process without the 'exit' event unless it is turned into a normal exit.
            process.on('exit', () => typeCheck?.kill())
            for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
                process.on(signal, () => process.exit())
            }
        },
    }
}

export default defineConfig({
    root: path.join(ROOT, 'src', 'math-generator'),
    // There are no static files to copy next to the page.
    publicDir: false,
    build: {
        // Nothing is written there, see writePageTo. Vite still creates the directory,
        // so it is kept out of the sources; it is never emptied, as it is not Vite's own.
        outDir: path.join(ROOT, 'node_modules', '.vite', 'unused-output'),
        emptyOutDir: false,
        // Kept in step with the `target` of src/tsconfig.json.
        target: 'es2017',
        // Not minified: the built page is committed, and its diffs are meant to be read.
        minify: false,
        // Everything is in the page already, there is nothing to preload.
        modulePreload: false,
    },
    plugins: [
        // Puts the bundle inline, in place of the <script> tag of the template that loads it.
        viteSingleFile(),
        writePageTo(PAGE),
        typeCheckWhileWatching(path.join(ROOT, 'src')),
    ],
})
