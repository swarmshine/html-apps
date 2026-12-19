Project is served from `https://swarmshine.github.io/html-apps/math-generator.html`. Github pages publish `math-generator.html` file.

## Development

`math-generator.html` is a generated file. Its sources are in `src/math-generator`: the template `index.html`
with the markup and the styles, and the TypeScript that the template loads. Vite, configured in `vite.config.mts`,
puts both into the single `math-generator.html` in the repository root. Change the sources, not the built page.

    npm install        # once
    npm run dev        # rebuilds math-generator.html on every change of the sources, and reports type errors
    npm run build      # checks the types and builds math-generator.html once
    npm test           # builds the page and runs the Playwright tests against it

The built page is committed: GitHub Pages publishes it as it is in the repository. Commit `math-generator.html`
together with the sources it was built from.
