Source: https://vercel.com/design/guidelines (Vercel, "Web Interface Guidelines"; repository https://github.com/vercel-labs/web-interface-guidelines), read 24.11.2026 and condensed to what a work screen with forms needs. Contrast and target sizes: WCAG 2.2 AA (https://www.w3.org/TR/WCAG22/).

# Web Interface Guidelines (for the screens of Tailor)

The rules an interface here is checked against, with how this site meets each. Their marketing, media and
animation parts are left out: there is nothing of the kind here.

## Interactions

- Every flow works from the keyboard and follows the WAI-ARIA patterns. A control that only a mouse can reach is
  a bug.
- Every focusable element has a visible focus ring (`:focus-visible`, the kit's `outline-ring`; `:focus-within`
  for a group such as the tag input). Sticky UI never covers it: `scroll-padding-top` (the kit) and
  `scroll-padding-bottom` (`globals.css`, the save bar).
- Focus is managed: a dialog traps and returns it; after "move up" it goes with the item; a refused save
  focuses the first refused field; a new item's first field gets it.
- Hit targets: at least 24 px, at least 44 px under a finger (`pointer-coarse:size-11` on the icon buttons).
  Part of a control that looks clickable is clickable.
- Inputs are 16 px or larger on a phone (`text-base md:text-sm`), so iOS does not zoom. Never disable zoom.
  Never block paste.
- A button that started something shows an indicator and keeps its label ("Save" with a spinner, not "Saving").
- State that a reload or Back should keep is in the address: the section is `?section=cases`, and the
  sections are links.
- A destructive action is confirmed or can be undone for a while. Removing an item: a toast with "Undo", 10 s.
  Discarding the changes: a confirmation.
- `touch-action: manipulation` on controls; `overscroll-behavior: contain` in a dialog's or a sheet's scroller.
- Navigation is an `<a>`, an action a `<button>`: modifier-click and middle-click must work on links.
- What happens without a page load is announced: toasts (Sonner, polite), `role="status"` for the save state,
  `role="alert"` for a field's error.

## Forms

- Every control has a label, and clicking the label focuses it. A checkbox and its label are one target.
- Errors stand next to their fields; a refused save focuses the first one. They say how to fix the value, in
  the reader's language (`src/lib/profile/issue-text.ts`).
- Never block typing: accept the keystroke, show what is wrong. Spaces around a typed value are trimmed on blur.
- The submit button is not disabled to hide errors: an incomplete form may be sent to learn what is missing.
  (Save here is off only while nothing has changed since the last save: a save makes a version.)
- While a submission runs the button is off and shows it; a repeated submission must not double the effect
  (`baseVersion` makes a second save of the same edit a 409).
- Ctrl+S / ⌘S saves. Enter in a tag input adds the tag and never submits.
- `autocomplete`, a meaningful `name`, the right `type` and `inputmode`; `spellcheck` off for emails, ids, codes.
- A placeholder is an example or a pattern and ends with an ellipsis.
- Leaving with unsaved changes asks first.
- A `<select>` sets its own `background-color` and `color` (Windows; `globals.css`).

## Content

- Empty, sparse, dense and error states are designed, each with a next step: no profile yet (fill or import),
  an empty list (its "add" button), a list of dozens (grouped, filtered, closed cards), the backend down (retry).
- Help is inline, under the field; no tooltip carries what a person needs.
- Status is never colour alone: a badge has a word or a number, a dot has an accessible name.
- An icon-only button has an `aria-label` that names its object ("Remove React"); decoration is `aria-hidden`.
- Native elements before ARIA; headings in order; a "Skip to content" link.
- Dates and numbers are formatted for the locale (`useFormatter`). Identifiers and codes are `translate="no"`.
- "…" not "...", curly quotes in English copy, «» in Russian.
- Copy: active voice, the fewest words, the same noun for the same thing, numerals for counts, an error says
  what to do next.

## Design and motion

- `color-scheme: dark` on `<html>`, `theme-color` equal to the background.
- Hover, active and focus have more contrast than rest. Text pairs pass WCAG AA (axe, every section, both locales).
- Motion only explains cause and effect, and stops with `prefers-reduced-motion` (`motion-reduce:`).
- Never `transition: all`.

## Performance

- A controlled input does little per keystroke: the form copies only the path it edits
  (`src/lib/profile/paths.ts`), and closed cards do not render their fields.
- A save should answer within half a second; what takes longer (the master CV) says that it is working.
