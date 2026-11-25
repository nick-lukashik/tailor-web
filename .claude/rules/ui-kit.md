Source: the kit's README and source (repository `packages`, folder `ui`; installed at `node_modules/@nick-lukashik/ui`), https://ui.shadcn.com/docs for the components it restyles.

# @nick-lukashik/ui 0.3 ("Mono Brutal")

The design of every site of the platform: black ground, white text, square corners, 1px lines, no shadows, one
green (`signal`, `#b9ff3d`) for "live" and focus, Sofia Sans Extra Condensed caps for titles, Martian Mono for the
rest. The components are shadcn/ui (radix-ui) restyled, plus the kit's own (`Monogram`, `Wordmark`, `LiveDot`,
`PageHead`, `SectionHead`, `FilterList`). This site owns no copies of them and has no `components.json`.

## Setup here

- Import each component from its own file: `import { Button } from '@nick-lukashik/ui/button'`,
  `@nick-lukashik/ui/brand/wordmark`. The index re-exports everything, and importing from it ships every client
  component of the kit to the browser.
- `src/app/globals.css` imports `@nick-lukashik/ui/styles.css` (tokens, theme, utilities) with `source(none)` and
  `@source` lines that name `src/` and the kit files this site renders. A newly used kit file goes into that
  `@source` list, or its classes are missing.
- Fonts: the kit's two families through `next/font/local` (`src/app/fonts.ts`), Latin preloaded, Cyrillic on
  demand. `--font-sans` and `--font-display` point at them in `globals.css`.
- `cn` comes from `@/lib/utils` (the `cn` package). Icons from `lucide-react`.
- The package comes from GitHub Packages (`.npmrc`); Renovate updates it.

## Using it

- Titles: `display` with a size (`display text-5xl`). Field labels, meta lines, counts: `label` with
  `text-muted-foreground`. Body copy a step below white: `text-soft`. Quiet lines `border-line`, strong ones
  `border-foreground`.
- The chosen item inverts (white ground, black text): the current section, a pressed filter.
- States: `Badge` variants `ok`, `warn`, `danger`, `info`, always with a word. Errors `text-destructive`.
- A component the kit lacks is built here from its tokens, in its style, and says so in its comment (the tag
  input, the repeatable list and its cards, the save bar, the section navigation, under
  `src/app/(private)/profile/_components/`). Never a second palette, a radius or a shadow.
- Every visible or accessible string comes from next-intl. The kit hardcodes a few English ones: render
  `DialogContent` / `SheetContent` with `showCloseButton={false}` and add a close button with a translated
  `aria-label`; do not use `Spinner` (its `aria-label="Loading"`), use a `lucide-react` icon.
- Links styled as buttons: `<Button asChild><Link href="/">...</Link></Button>`.

## Focus rings

- The kit's controls pair `outline-none` with `focus-visible:outline-2`. In Tailwind 4 `outline-none` sets the outline
  style to none and `outline-2` keeps it, so a focused button showed no ring. `src/app/globals.css` gives a focused
  element `--tw-outline-style: solid` (unlayered); write new controls the same way (`outline-none focus-visible:outline-2
  focus-visible:outline-ring`) and they get the ring. To be fixed in the kit (`outline-hidden`).

## CSP

- Production `style-src` has a nonce and no `'unsafe-inline'`: a `style` attribute in server-rendered HTML is
  blocked. That is why the CV's page image is a plain `<img>` with its size, not `next/image` (which writes one). Styles React sets in the browser (after hydration, through the DOM) are not.
- Radix parts that render `style` on the server: `Switch` and `Checkbox` (their hidden input), `VisuallyHidden`
  (and what uses it, such as `Select`'s native fallback: use `NativeSelect`), Popper-positioned content open on
  first render, ScrollArea, Tabs. The profile form has switches, so it is rendered in the browser only
  (`ProfileScreen` shows a skeleton until hydration). Check the HTML of a new server-rendered component with `curl`.
- `Dialog` and `Sheet` lock the page's scroll with a `<style>` element added at runtime (react-remove-scroll).
  It gets the page's nonce: `setNonce` from `get-nonce` in `src/app/providers.tsx`.
- Sonner injects its stylesheet as a `<style>` element that cannot take a nonce: its hash is in `STYLE_HASHES`
  (`src/lib/security/csp.ts`), and `csp.test.ts` recomputes it from `node_modules/sonner`.
- `pnpm test:e2e` fails on any CSP violation in the console.
