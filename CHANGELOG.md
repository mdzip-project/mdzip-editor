# Changelog

## [2.10.1] - 2026-12-31

Also publishes `@mdzip/renderer` 0.3.1, which has the fix.

### Fixed
- **Footnotes keep their numbers and notes in the preview.** In a long document, which the preview draws in parts, footnotes could be numbered 7 and 8 instead of 1 and 2 after the document was drawn again, as it is while you type. With another document drawn in between, they could show that one's notes. In `@mdzip/renderer`, the same happened to tokens from `tokenizeMdzipMarkdown()` rendered after another call to it.

## [2.10.0] - 2026-12-31

Also publishes `@mdzip/renderer` 0.3.0, which this version needs.

### Added
- **Math.** LaTeX formulas can be drawn in the preview with KaTeX: `$x$` in text, `$$x$$` on one line or several, and ` ```math ` blocks, as on GitHub. Prices, `$HOME` and other dollar signs stay text. Turn it on with the new `mdzipMathExtension()` from `@mdzip/editor/math`, in `markdownExtensions`. KaTeX and its fonts (640 KB, 344 KB compressed) are built in, and load only when a document has a formula, with nothing requested from another site; `loadMath` lets a host supply its own copy. Formulas follow the color scheme and the text size, punctuation stays on a formula's line, and a formula wider than the page scrolls by itself. A mistake in a formula shows its source and the reason. Copies and the outline have a formula's TeX. A formula can't add links, images or attributes, and its length, size and macro expansion are limited. For a print or HTML document made from the preview, `getMdzipMathStyles()` gives the style sheet formulas need. The rendered diff still shows formulas as text.
- **For extensions:** `finishHtml` changes the HTML after sanitizing, for markup the document itself isn't allowed to have, and `syntax: { math: true }` turns on formulas in the default parser.
- **`@mdzip/renderer`: formulas.** With the new option `math: true`, `renderMdzipMarkdown()` and `tokenizeMdzipMarkdown()` recognize formulas and mark them up as `<code class="language-math math-inline">` and `<pre><code class="language-math math-display">` for a math library to draw. Off by default. Sanitizing can allow MathML (`allowMathMl`).

## [2.9.0] - 2026-12-28

### Added
- **Choose the source editor's formatting colors.** The colors of headings, bold, links, code and other formatting in the source editor were fixed. Each now has its own CSS variable, `--theme-syntax-heading-color` and so on, with today's color as the default. The [theming guide](docs/theming.md#source-editor-formatting) lists all 15.

## [2.8.1] - 2026-12-28

### Fixed
- **Undo stays in the file you're editing.** After opening another file in an `.mdz`, Ctrl+Z replaced its text with the text of the file you came from, and saving kept that. Opening another file now starts its undo history afresh. Renaming the open file keeps it.

## [2.8.0] - 2026-12-20

### Added
- **Copy a document's web images into it.** `downloadWebImagesIntoArchive()` copies an `.mdz`'s images from the web into `images/` and points their links at the copies, with the download supplied by the host app (`MdzipWebImageFetcher`). It handles `![](https://…)`, `<img src>` and reference-style images, leaves status badges and `http:` images as links, checks that each download really is an image, says why any image couldn't be copied, and can record where each came from in the manifest (`assetSources`). `scanArchiveWebImages()` and `scanMarkdownWebImages()` count them without contacting anything. `findImageSources()` lists every image address in a document, local or on the web.

### Fixed
- **Added table rows line up in the rendered diff.** A row added to a table could push its cells into an extra column. Each cell now stays in its own column.

## [2.7.1] - 2026-12-01

### Fixed
- **The search button's tip says Find in View.** In View the button only finds, but its tip still said "Find/replace". It also named the shortcut as "Mod-F"; it now says Ctrl+F (⌘F on a Mac).

## [2.7.0] - 2026-11-30

Also publishes `@mdzip/renderer` 0.2.0.

### Added
- **Video in the preview.** An image reference to a video file (`![Reel 1](media/reel1.mp4)`; `.mp4`, `.m4v`, `.webm`, `.ogv`, `.mov`) is now a player instead of a broken image, and raw-HTML `<video>` and `<source>` tags that point into the archive play too. A video loads from the archive as it scrolls near; one over 64 MB waits for a **Load video** button, since loading reads the whole file into memory. Video skips the image cache in IndexedDB, and the document can't make a video start by itself (`autoplay` is dropped). The host's file actions (`hostFileActions`, Studio's "Open in Default App") show as buttons under the player, and when the browser can't play the format (most play H.264 or VP9 in `.mp4` or `.webm`) the player becomes a card saying so, with those buttons. Opening a video file from the contents pane shows it in the same player (loaded at once, whatever its size) instead of "Binary file preview unavailable". A link to the video with a media fragment, `[The party](media/reel1.mp4#t=1:23)`, plays it in the preview from that time (seconds, `m:ss` or `h:mm:ss`); without one it plays from where it is. Copy as HTML gives the archive path again. A video outside the archive (`../reel.mp4`, beside the `.mdz`) never loads by itself: with the new option `resolveOutsideVideo`, the player names the file in its hover tip and plays it once the reader clicks it (at once when the host says the reader trusts that folder); without it, a card says the video is outside the document. `@mdzip/renderer`: image references to video files render as `<video controls preload="metadata">` with the alt text as its label; `renderMdzPage()` saves videos beside the page (never as `data:` URIs, also with `inlineImages`), keeps `#t=` on their addresses, and picks up raw `<video>`/`<source>` `src` and `poster`; new `isMdzipVideoPath()`, `parseMdzipMediaTime()` and `MDZIP_VIDEO_EXTENSIONS`.

### Changed
- **Opening a raw draw.io file shows its card in View.** A `.drawio` or `.dio` file opened from the contents pane used to show its XML in View. It now gets the card an image of it gets (what it is, the host's file actions, such as **Open in VS Code Editor**), worded for the file itself. Edit still shows the XML.

### Fixed
- **A link to a picture or another file in the archive opens it.** Clicking a link to a file in the `.mdz` that isn't a Markdown document, such as `<a href="maps/places.png"><img …></a>` around a picture, did nothing: the link was left to the browser, which looked for the file next to the page hosting the editor. It now opens the file as a click in the contents pane does: a picture at full size, any other file as its card. New `resolveMdzipArchiveLinkEntry()` finds the entry a link points to, of any kind.

## [2.6.0] - 2026-11-23

### Added
- **A card for files the preview can't show.** A Word document, a ZIP or any other file that isn't Markdown, text or a picture used to show only "Binary file preview unavailable". It now shows a card with the file's name, what kind of file it is and its path, and buttons: the host's file actions that apply to it, then **Extract…** (or **Download**) and, in an editable document, **Replace…**. Under the buttons, a line for each says what it does (a host action's new `description`), and the new option `fileCardHelp` (`{ label, run }`) adds a link to the host's help. Desktop hosts use the card to open the file in the app the system opens it with.
- **File actions can be named for the file and marked as the main one.** A `hostFileActions` item's `label` can be a function of the file (for example "Open in Word" for a `.docx`), and `primary: true` puts its button first on the card and makes it stand out. New option `fileNote(file)` adds a line to the card for what the host knows about the file (for example "Open in Word: changes come back each time you save there."), and `refreshFileActions()` asks for the labels and the note again when they change. The Angular, React and Vue wrappers take `fileNote` and have `refreshFileActions()`.

- **Previews for printing load every image, and say how far they've got.** Images load as they come near the visible part of the preview, so in a preview nobody scrolls (an off-screen copy rendered for printing or a PDF) the images further down never loaded and `onAssetsHydrated` never fired: MDZip Studio's Print timed out on a long document with pictures. New option `eagerImages: true` loads them all as soon as the preview mounts, a few per frame. New `onAssetsProgress({ loaded, total })` reports them as they load, ending just before `onAssetsHydrated`, for a progress bar. The Angular, React and Vue wrappers take `eagerImages` and have the `assetsProgress` event (React: `onAssetsProgress`).

- **`setLayout(layout)` and `layoutMode`.** A host can switch to Edit (`'source'`), Split or View (`'preview'`), as the toolbar's buttons do, and read which one is showing: for example, to show an imported document in View. Opening a document still starts it in `initialLayout`. The Angular component, React handle and Vue exposed object have `setLayout()`.

### Changed
- **The outline button picks the side too.** Each click goes to the next of: outline on the left, on the right, hidden. The button's icon shows the side the outline is on (a page with the outline's column on that side; the table-of-contents icon while it's hidden), and its tooltip says what the next click does. The change is animated: the panel slides out toward its side, the document glides to its new place, and the panel slides in on its new side (instant when the system asks for reduced motion; `setOutlineVisible()` and `setOutlinePosition()` stay instant). It used to show and hide the panel on whichever side the host had set. New `onOutlinePositionChanged(position)` reports a change of side, as `onOutlineVisibilityChanged` reports showing and hiding; the Angular and Vue wrappers have the `outlinePositionChanged` event, and React `onOutlinePositionChanged`.
- **Going to a heading leaves a little space above it.** Clicking an outline entry or a `#link`, or calling `scrollToAnchor()` or `openPath(path, { anchor })`, used to put the heading flush against the top of the preview. Preview headings now have `scroll-margin-top: 16px`, and the preview's own scrolling honours it, as `scrollIntoView()` does; a host's CSS can set a different margin.

### Fixed
- **Empty table rows are a full line tall.** A cell with nothing in it had no line of text, so a row of empty cells (the blank rows of a revision log or a form, common in documents from Word) was only as tall as its padding. An empty cell now holds a line, as in Word and LibreOffice, through a no-break space added by CSS (`td:empty::after`); the document isn't changed and copies don't include it.
- **No dead end from the manifest form in preview-only hosts.** The form's **Edit as JSON** switches to the JSON editor, and the toolbar's View button brings the form back. A host without that button (`controls: 'preview'`, or `layout.preview: false`) left the reader in the JSON with no way back, so the link is now left out there. In a read-only document it says **View as JSON**.

## [2.5.1] - 2026-11-18

The Angular, React and Vue wrappers only; `@mdzip/editor` and `@mdzip/renderer` are unchanged.

### Added
- **The wrappers pass the 2.5.0 options through.** `onExtractFiles` (a function input/prop, so a desktop host's menu says **Extract…** and the host writes the files), `outline` (`visible` and `position` apply live), `showWhitespace` (live), `manifestView` and `jsonStatus`; and the events `outlineVisibilityChanged`, `outlineWidthChanged`, `whitespaceVisibilityChanged` and `jsonValidityChanged` (`{ validity, path }`; React: `onJsonValidityChanged(validity, path)`). New methods `setOutlineVisible()`, `setOutlinePosition()` and `extractFiles()` on the Angular component, the React handle and the Vue exposed object. Angular exports `MdzipJsonValidityChange`.

## [2.5.0] - 2026-11-18

Also publishes **`@mdzip/renderer` 0.1.0**, its first release, which the editor now depends on. Still requires `@mdzip/core-js` 2.2.1. The Angular, React and Vue wrappers have no changes of their own and require `@mdzip/editor` 2.5.0; they pass the new `markdown` and `readResource` side options through, and the rendered toggle works in their toolbar.

### Added
- **The outline panel can be resized and put on the left.** Drag the panel's edge to make it wider or narrower (160px up to half the editor). Hosts can set the starting width (`outline.width`) and remember the reader's choice through the new `onOutlineWidthChanged`. `outline.position: 'left'` puts the panel on the left of the document, between the contents pane and the document; `setOutlinePosition()` moves it later, and `outlineSide` says where it is. In Split, going to a heading from the outline (or a `#link`, or `scrollToAnchor()`) now scrolls the source along with the preview; before, only scrolling the preview yourself moved the source.
- **Select files in the contents pane and extract them** ([#69](https://github.com/mdzip-project/mdzip-editor/issues/69)). Ctrl+click / Cmd+click toggles a row, Shift+click selects a range, and Ctrl+A / Cmd+A selects every row; right-clicking outside the selection selects just that row. A folder or several rows can now be taken out of the archive, with their paths kept and their bytes as stored; `manifest.json` only when selected itself. On the web that's **Download as ZIP**, plus **Extract to Folder…** where the browser can write to a folder (it asks before replacing files). A desktop host passes the new `onExtractFiles` option and the menu says **Extract…** instead of Download, for single files too; the host gets `{ files: [{ path, bytes }], selection }` and writes them. Works in read-only workspaces; the archive isn't changed. New: `view.extractFiles(paths, { includeFolders })`. Folders closed in the tree now stay closed when it's redrawn.
- **Find in View without opening the source** ([#62](https://github.com/mdzip-project/mdzip-editor/issues/62)). In the View layout, Find (the toolbar button, Ctrl+F / Cmd+F with focus in the editor, or `openSearch()`) opens a find bar over the preview instead of switching to Split. It searches the rendered text, not the Markdown, and counts matches in the whole document, including parts the progressive preview hasn't drawn yet (going to one draws it). Matches are highlighted with the CSS Custom Highlight API, leaving the preview's DOM as it is; Enter / Shift+Enter, F3 / Shift+F3 and the arrow buttons move between them, **Aa** matches case, and Escape closes the bar. Spaces match any whitespace, and matches stay within a paragraph. The Find button now also shows in View for hosts without a source layout. Edit and Split keep the source editor's find and replace panel. New: `view.isFindOpen`; `closeSearch()` closes the bar too.
- **Split view scrolls block by block** ([#13](https://github.com/mdzip-project/mdzip-editor/issues/13)). The editor and preview used to scroll in proportion, so they lined up only at the top and bottom and drifted apart in between, most around tall images, tables and code blocks (by up to 700px in the test bench's sample). Now each block in the preview stays level with its Markdown, both ways, and after edits above it. Each scroll measures only the two blocks around the position, so it costs the same in a document of any length. The preview's blocks carry `data-mdzip-block` for this, left out of every copy; with a custom `markdownRenderer` the panes scroll in proportion as before. `@mdzip/renderer`: `parseMdzipTokens(tokens, { markBlocks: true })`, `applyMdzipBlockMarks()`, `stripMdzipBlockMarks()` and `MDZIP_BLOCK_ATTRIBUTE`; `MdzipChunkRenderInfo.markBlocks` in the editor's `renderChunk()`, where `transformHtml` extensions see the marks as comments.
- **The outline scrolls smoothly to a section.** Clicking a heading in the outline now glides the preview there in about half a second instead of jumping, so you can see where you went. Images that finish loading on the way bend the path rather than restarting it, and a wheel, touch or click in the preview stops it. Under `prefers-reduced-motion` it jumps as before. `scrollToAnchor(anchor, { smooth: true })` does the same for hosts (`MdzipScrollToAnchorOptions`); without the option it still jumps.
- **Search the comparison's source view.** Ctrl+F (Cmd+F on a Mac) in either side of `MdzipDiffView`'s source view opens the same search panel as the editor's source view, with match case, regular expressions and whole words, and finds text anywhere in that side, not only the lines on screen. An editable side can also replace. The panel follows the diff view's colour scheme.
- **Resolve merge conflicts** ([#66](https://github.com/mdzip-project/mdzip-editor/issues/66)). New `MdzipMergeView` (`@mdzip/editor/merge-view`) resolves a merge of an `.mdz` archive (as `mdz merge` leaves it) or a plain Markdown document. A tree lists the archive's files with a marker on each: text conflicts, an image both sides replaced (`chart.theirs.png`), a choice the merge made that's worth reviewing (a file one side deleted, manifest fields both changed), or merged. A text file is laid out as in the Visual Studio and VS Code merge editors: Incoming on the left and Current on the right, with branch names, over an editable result. Every change has a checkbox (one-sided changes start ticked; ticking both sides of a conflict keeps both, in the order ticked), each pane has **Take All Incoming** / **Take All Current**, and each conflict in the result has **Accept Incoming**, **Accept Current**, **Accept Both** and **Use Original**, with a count of the conflicts remaining. The panes scroll together: in the source view lined up line for line, in the rendered view anchored on matching headings; source or rendered like the preview. Images get **Take Incoming** / **Keep Current**, deleted files **Keep it** / **Delete it**, manifest fields **Take Incoming** / **Take Current**. Given the three versions Git holds during a merge, it shows every change and spots renamed files. `onChange` reports each change (the entry's text, and the archive's new bytes), `onResolved` fires when no conflicts are left, and `onComplete` adds a **Complete Merge** button. `findMergeConflicts()` and `resolveMergeConflict()` parse and resolve conflict markers in any text. The Angular, React and Vue wrappers don't wrap the view yet.
- **New package: `@mdzip/renderer`** ([#67](https://github.com/mdzip-project/mdzip-editor/issues/67)). The preview's Markdown-to-HTML pipeline (GitHub Flavored Markdown, footnotes, task lists, highlighted code, heading ids, Mermaid blocks left for a client-side renderer, the DOMPurify policy) now lives in its own package, which the editor uses, so anyone can render MDZip Markdown exactly as Studio, VS Code and the web editor show it. `@mdzip/renderer/page` turns an `.mdz` into a static page: the entry-point document's HTML, its title and description, and its pictures with content-hashed names, ready to save beside the page (`assetDir`, `assetUrl`, `withAssetUrls()` for addresses known only after upload, `inlineImages` for one self-contained page), with SVG diagrams that contain links put into the page so the links work. Both run in the browser and in Node; in Node, sanitizing uses jsdom (an optional peer dependency) or a window passed to `useMdzipDomWindow()`.
- **Outline panel** ([#64](https://github.com/mdzip-project/mdzip-editor/issues/64)). A table of contents from the document's headings beside the preview, which marks the section being read and jumps to a section on click. A new toolbar button (next to Find) shows and hides it; it's closed at start, and shows while a Markdown preview is visible (View or Split). Under progressive rendering it lists headings in chunks that haven't been drawn yet, and a click draws up to them. Options: `outline` (`true`, or `{ visible, levels, collapse, label }`; levels 1–3 by default), `onOutlineVisibilityChanged`, and `controls.outline` for the button (off in the `preview` preset). `setOutlineVisible()` and `isOutlineVisible` on the view. Below 760px the panel floats over the preview. The outline also works on its own on any page: `createMdzipHeadingOutline()` and `collectMdzipOutlineHeadings()` from `@mdzip/editor/outline` (the API of mdzip.org's `heading-outline.js`). The Angular, React and Vue wrappers pass `controls.outline` through but don't have `outline` / `onOutlineVisibilityChanged` props yet.
- **Edit JSON files and the manifest, with validation** ([#68](https://github.com/mdzip-project/mdzip-editor/issues/68)). `.json` files open with JSON highlighting and are checked as you type: problems are underlined with a message saying what's wrong, and a status line under the editor sums them up (`jsonStatus: false` hides it). `manifest.json`, read-only until now, can be edited and is checked against the spec: invalid JSON, a repeated property name, an invalid `spec`, `spec.version`, `mode` or `entryPoint` (or one that names no Markdown file in the archive), and a descriptive field with a wrong type or format are errors; a `cover` that names no file, and an edited `producer` or `spec.version`, are warnings; fields the spec doesn't define are listed and kept. While the manifest has an error, saving throws the new `MdzipManifestInvalidError` (`ERR_MANIFEST_INVALID`), and the save button opens the manifest to show why. A valid manifest is saved with its values, order and custom fields kept and `modified` refreshed; other JSON files are saved byte for byte. New: `onJsonValidityChanged`, `view.getManifestValidity()`, `workspace.validateJsonText()` and `manifestValidity()`, and `validateMdzipManifestText()` / `validateMdzipJsonText()`. `canEditMdzipPath()` now returns `true` for `manifest.json` in an editable workspace. Split is for Markdown only: with a JSON or other text file open, Split shows the editor alone (the preview only repeated the text) and the Split button is disabled; Markdown files still open split. In View, a text file is shown in the editor's font and size instead of the code-block style, and colored by its extension (JSON in the editor's colors; CSS, JavaScript, TypeScript, YAML, XML/SVG/HTML, Python, shell, SQL and a few more in the code-block colors), up to 512 KB (`renderPlainTextPreview()`).
- **The manifest as a form.** `manifest.json` now opens as **Document properties** (the View layout): Title, Description, Author, Keywords, Language, License and Document version, with the entry point (a list of the archive's Markdown files) and mode under **Advanced**, and the dates, spec version and producer as read-only details. A label that isn't the JSON key names the key in parentheses, e.g. "Opens with (`entryPoint`)". Edit shows the JSON editor and Split shows both, each following the other. A change in the form sets only that value in the JSON text, so key order, formatting and fields the form doesn't show (listed under Details) are kept, and Ctrl+Z in the JSON editor undoes it; clearing a field removes the property. Problems show under their field, the save block for an invalid manifest applies as before, and broken JSON shows a notice with **Fix in JSON**. The manifest remembers its own layout (View at first), apart from the other files'. Option `manifestView: 'json'` opens it in the JSON editor instead. New exports: `MdzipManifestForm` and `setMdzipJsonMember()`. Validation messages for descriptive fields now say what the value should look like ("language must be text, a language tag like \"en\" or \"fr-CA\""), and problems carry a `code` (`'syntax'`, `'duplicate'` or `'field'`).
- **Format JSON, matching brackets and folding in JSON files.** A **Format JSON** button (`{}`) in the editing toolbar, and Shift+Alt+F, re-indent the open JSON file with 2 spaces in one undo step, changing only whitespace: key order, numbers (`1.0`, `1e3`, integers too large for JavaScript) and strings stay exactly as typed. It's disabled while the text isn't valid JSON. In JSON files, matching brackets are highlighted, `{`, `[` and `"` close themselves, and gutter arrows (or Ctrl+Shift+[ / ]) fold objects and arrays. Markdown editing is unchanged. New: `view.formatJson()` and `formatMdzipJsonText()`. `@codemirror/autocomplete` becomes a direct dependency (it already came in through the Markdown language).
- **Show whitespace in the editor.** A new button (¶) at the end of the formatting toolbar shows spaces as faint dots and tabs as arrows in the source editor, in the muted text color so they stay in the background in light and dark. It appears while the editor is visible (Edit or Split); `controls.whitespace` hides it (it's off in the `preview` preset). Options: `showWhitespace` (start with them shown) and `onWhitespaceVisibilityChanged`; `setWhitespaceVisible()` and `isWhitespaceVisible` on the view. The Angular, React and Vue wrappers pass `controls.whitespace` through but don't have the other two as props yet.
- `collectMdzipHeadings(tokens)` in `@mdzip/renderer` lists a document's headings (`{ id, text, level }`) for a table of contents.
- **The archive diff view can show Markdown rendered.** The toolbar gets the editor's view-mode pair: **#** shows the Markdown source, and the eye (**Show rendered Markdown**) shows both versions of a Markdown entry the way the preview shows them, with images loaded from each version of the archive. Blocks that only one version has are marked, red for the old version and green for the new, so a changed paragraph shows on both sides; an image counts as changed when its file changes. The two sides scroll together, lined up on the blocks they share, and the view opens at the first change. Other entries show as before, and the pair is disabled for them. Mermaid diagrams and code highlighting aren't rendered in this view yet. When a paragraph, list, heading or table was edited rather than replaced, only the words that changed are marked (removed words struck through), and the block itself keeps just the bar at its edge. In an edited list or quote, only the items that changed are marked, so one edited bullet doesn't put a bar down the whole list.
- `MdzipDiffViewOptions` gets `rendered` (start rendered), `colorScheme` (`'light'` or `'dark'`, for rendered Markdown), `onRenderedChanged` (so a host can remember the choice) and `controls.rendered` (hide the pair). `MdzipDiffView` gets `setRendered()` and `isRendered`.
- **The diff view can compare plain `.md` files.** A side takes `markdown` (the document's text) instead of `bytes`, plus an optional `readResource(path)` that reads the images it links to for the rendered view, so each side can show its own version of an image. The comparison is then that one document, with the navigation pane hidden by default. A `.md` side compared with an `.mdz` side lines up with the archive's main document. A Markdown side with `editable: true` can be edited in the source view, and `onMarkdownChange` gets the text after each edit. `MdzipDiffView.updateMarkdown(side, text)` brings in a change made somewhere else (another editor, undo, revert) in place, keeping the cursor and scroll position. Toolbar actions can use a `'save'` icon, and the text cursor follows the host's foreground color, so it shows on dark themes.

### Changed
- **Heading ids follow one rule across MDZip tools.** The ids are the same slugs mdzip.org uses (and the Pandoc filter will): punctuation and emoji are removed, and each run of spaces and hyphens becomes one `-`, with none at either end. `## 🪟 Windows` was `user-content--windows` and is now `user-content-windows`; `## a - b` was `user-content-a---b` and is now `user-content-a-b`. Headings without such characters keep their ids, and repeats are still numbered `-1`, `-2` as on GitHub.
- **Markdown is parsed with marked 18** (was 15), which fixes slow parsing of some malformed Markdown and a set of CommonMark/GFM edge cases ([#65](https://github.com/mdzip-project/mdzip-editor/issues/65)). `dompurify` stays a dependency; `marked`, `marked-footnote` and `highlight.js` now come in through `@mdzip/renderer`.
- **Previous/next change step through the changes inside a file.** In the diff view they now move from one changed chunk (source) or changed block (rendered) to the next within the selected entry, and only then on to the next or previous changed entry, which opens at its first (or, going back, last) change. Both views open at the first change. Before, they only moved between entries, so a single-document comparison left them greyed out. A counter beside them ("2 of 5", or "No changes") shows where you are, so greyed-out arrows read as "no more changes".
- **The diff toolbar can match the editor's toolbar size.** `MdzipDiffViewOptions.toolbarDensity` takes `'comfortable'` (the default, as before), `'compact'` or `'dense'`, the same sizes as the workspace editor's `toolbarDensity`.
- **A plain Markdown comparison has no navigation toggle by default**, since it has one document. Set `controls.navigation` to show it.
- **The show-unchanged toolbar button is off by default.** Its eye icon meant "rendered" everywhere else, and the navigation list already shows unchanged entries, dimmed. Hosts that want it set `controls: { showUnchanged: true }`; it now uses a filter icon.

### Fixed
- **Switching files no longer loses unsaved edits.** Typing in one file and opening another from the file tree (or with `openPath()`) dropped the typing: the edits are now kept, and saved, even when the save happens while an image is selected. Hosts that saved on every change didn't see this; the standalone editor did.
- **An edit that keeps a text file's size is saved.** Changing `"v": 1` to `"v": 2` in a `.json` or other non-Markdown file was not written, because the editor only compared the file's length.
- **Renaming the cover image keeps the cover.** `renameFile()` on the image `manifest.cover` names now updates `cover` to the new path, as it already did for `entryPoint` ([#63](https://github.com/mdzip-project/mdzip-editor/issues/63)).
- **The diff toolbar looks like the editor's toolbar.** A pressed toggle (navigation, source or rendered) gets the same filled background and link-colored icon as the editor's view-mode toggles, in light and dark (`colorScheme`), instead of a colour change that some dark themes made invisible, and the source/rendered pair sits in the same rounded group, in the middle of the toolbar (it moves next to the other buttons when the toolbar is narrower than 420px). When a side is `editable`, the source button is the editor's pen (**Edit Markdown source**) instead of **#**. Hosts that set the editor's theme variables (`--mdzip-control-hover-background-color`, `--mdzip-link-color`, `--mdzip-widget-background-color`, `--mdzip-widget-border-color`) restyle both.

## [2.4.2] - 2026-11-02

Requires `@mdzip/core-js` 2.2.1. The Angular, React and Vue wrappers have no changes of their own and require `@mdzip/editor` 2.4.2.

### Fixed
- **Image syntax shown as an example inside an HTML table or `<pre>` is no longer reported as a missing image.** CommonMark shows Markdown inside an HTML block as plain text, but the image checks counted it (from `@mdzip/core-js` 2.2.1, mdzip-core-js#11).
- **The front matter panel no longer shows up a second time while you type.** Editing a document with front matter redraws only the changed part of the preview, and that part got its own copy of the panel, below whichever heading you were typing under. The panel now stays once at the top. Editing just the front matter now updates the panel too; before, it kept showing the old values until the document was reopened.

### Added
- `transformHtml` extensions get a third argument, `{ index }`, when the preview renders in chunks, so output meant for the top of the document can go on chunk 0 only (`MdzipChunkRenderInfo`). Also exports `frontMatterBlockText()`.

## [2.4.1] - 2026-11-02

Still requires `@mdzip/core-js` 2.1.1. The Angular, React and Vue wrappers have no changes of their own and require `@mdzip/editor` 2.4.1.

### Fixed
- **HTML wrappers like `<div align="right">` … `</div>` keep their content in the preview.** A long document is drawn in chunks, and a chunk could end between the opening and closing tags, so the content fell outside the wrapper and lost its alignment. Right-aligned "Me" messages in Google Voice exports, for example, showed on the left. Chunks no longer end inside an open HTML container.
- **Images used by a second document are no longer flagged as unused.** In an archive with several Markdown files, the contents pane's unused-image check looked only at the entry point, so an image used only by another document was marked unused and offered for deletion. The full check now scans every Markdown file, and the estimate that updates while you type keeps counting the other documents' images. In a multi-document archive, typing before the first full check no longer guesses. A reference like `../images/x.png` from a document in a subfolder now resolves to `images/x.png`.

## [2.4.0] - 2026-10-22

Still requires `@mdzip/core-js` 2.1.1. The Angular, React and Vue wrappers have no changes of their own and require `@mdzip/editor` 2.4.0.

### Added
- **A card in place of raw draw.io diagrams.** The preview can't draw a `.drawio` or `.dio` file yet (#59), so an image pointing at one showed as a broken image. It now shows a card: the image's alt text (or the file name), the file's path, why it isn't drawn, and how to show it, by saving it from draw.io as an editable SVG (`.drawio.svg`). The host's `hostFileActions` that apply to the file become buttons on the card; in VS Code, **Open in VS Code Editor** opens the diagram in Draw.io Integration. When the contents pane is available, the card also says the same actions are on the file's right-click menu there. Copying the preview as HTML gives the original `<img>` back, and plain-text copies leave the card out. Follows the light and dark themes. `.drawio.svg` and `.drawio.png` stay images.

## [2.3.0] - 2026-10-22

Requires `@mdzip/core-js` 2.1.1 (was 2.0.1). 2.1.1 keeps opening a workspace fast; avoid core-js 2.1.0, which made `openWorkspace()` read every document.

### Added
- **Add Files…** in the file tree's right-click menu on folders (and on the tree's empty space, for the archive root): pick one or more files to add to that folder, as if they'd been dropped there. Not shown in read-only workspaces.
- **`resolveDroppedUris`** option: reads files dropped as URIs rather than contents (a `text/uri-list` or `application/vnd.code.uri-list` drag, which is what VS Code's Explorer gives a webview) so they can be added like any dropped file. Without it, such drops are left alone.
- **Host actions in the file tree's right-click menu**: new option `hostFileActions` (`{ id, label, appliesTo?, run }`), shown on files above Download, in read-only workspaces too. `run` gets the file's path and kind. The VS Code extension uses it for **Open in VS Code Editor**. Also on the Angular, React and Vue wrappers.
- **Links in SVG diagrams can be clicked.** An archive SVG that contains links, such as a draw.io diagram saved as `.drawio.svg`, is shown inline in its own shadow root instead of as an `<img>` (an SVG image is a flat picture). Its links go through the preview's usual handling: `onLinkActivated`, links to other files in the archive, and the `externalLinks` policy. The SVG is cleaned first: no scripts, event handlers or `javascript:` links; nothing loaded from outside the archive except `data:` images; styles and ids kept inside the shadow root. It keeps the image's `alt` (as `aria-label`), `width` and alignment. draw.io's HTML labels inside `<foreignObject>` are kept, which DOMPurify 3.4 removes by default against mutation XSS: the cleaned SVG is placed as DOM nodes and never parsed again, so that risk doesn't apply. SVGs without links stay images. New option `inlineSvgLinks` (default `true`), also on the Angular, React and Vue wrappers.

### Fixed
- **The preview no longer asks the host's server for archive images** (#61). The rendered HTML went into the page before each image was pointed at its copy inside the archive, so the browser had already requested a path like `images/photo.png` from the host page's own server. Where the host had a file at that path, its image could show briefly instead of the archive's. The preview is now parsed in an inert `<template>` and archive images keep their path off `src` until the image pass, in both the full and the chunked preview. Web, `data:` and `blob:` images are unchanged.
- **Diff view line-number gutters follow the theme** (#60). They kept CodeMirror's light grey background and border in a dark theme; they're now transparent, with the host's border and muted text colors, like the main editor's.

### Changed
- `@mdzip/core-js` ^2.1.1: errors carry a `code`, `validate()` warns about missing images, and archives can record `producer.application`.
- README: "an `.mdz` paste" (was "a `.mdz`").

## [2.2.0] - 2026-10-16

Fixes a large-document slowdown introduced in 2.1.0; update from 2.1.0 if you open long documents. Still requires `@mdzip/core-js` 2.0.1.

### Added
- The color scheme menu's **System** choice can follow the host's own theme instead of the operating system's setting, with its own name and icon: new `systemColorScheme` option (`{ colorScheme, label?, icon? }`, e.g. `{ colorScheme: 'dark', label: 'VS Code theme', icon: '<svg…>' }`) and `setSystemColorScheme(source | null)` to report host theme changes (`null` goes back to the OS setting). While System is chosen the preview switches with the host theme, in place. The button's tooltip uses the name too ("Color scheme: VS Code theme (dark)"). The wrappers take a `systemColorScheme` input/prop and apply changes live. The test bench has a **System follows a host theme** control to try it.

### Fixed
- **Large documents open quickly again.** Since 2.1.0 (footnotes and task lists), every render ran marked's `walkTokens`, which is quadratic in the number of tokens: a 39MB Google Voice export took about 17 seconds to open in a browser instead of 1.5, and in VS Code drove the window past 4GB of memory until it crashed. The editor now walks the tokens itself, in linear time, with the same order and results.
- Tooltips on the toolbar's color scheme and page width menu items show beside the item, as in context menus, instead of covering the item above.
- Ctrl+A in the preview keeps its preview-only selection in hosts that run their own Select All after the key (a VS Code webview selects the whole page, source pane included), so Ctrl+A, Ctrl+C copies the whole document as Formatted Text there too.
- A document with footnotes no longer makes the host page scroll: the footnotes section's visually hidden "Footnotes" heading was positioned against the page, below the preview's scroll area, so a page sized to the window grew by the document's height and the editor slid over whatever sat below it.

## [2.1.0] - 2026-10-15

Still requires `@mdzip/core-js` 2.0.1, which has no changes in this release, so the editor's version now moves on its own.

### Changed
- The toolbar's right-hand buttons are evenly spaced: search, save and zoom now use the same compact button size and 18px icon as the menus beside them and the layout buttons, and the gap between them is 6px (was 10px) at the default density, 4px compact (was 6px) and 3px dense (was 4px). `--mdzip-toolbar-gap` still overrides it.
- `previewMaxWidth: 'narrow' | 'wide'` now scale with zoom like the default width (650 / 900 / 1200px at 100%), so the menu's choices keep their proportions when zoomed; `'default'` is now the same as unset. Pixel numbers are unchanged: exact, not scaled.
- Switching between light and dark no longer re-renders the preview: the existing DOM is kept and CSS re-colors it, so text, images and the scroll position don't move. Mermaid diagrams are redrawn in place with the new theme (only their SVG is replaced). New optional render-extension hook `updateColorScheme(root, context)` re-themes an extension's own output; while a registered extension that transforms or mounts content lacks it, or with a custom `markdownRenderer`, a scheme change re-renders the whole preview as before. The Mermaid and front-matter extensions implement it.
- The toolbar's light and dark buttons are now one icon-only dropdown with three choices: Light (sun), Dark (moon) and **System** (monitor), which follows the operating system's setting (`prefers-color-scheme`) and switches live when it changes. The button shows the current choice's icon; its tooltip names the scheme in effect ("Color scheme: System (dark)"). Choosing closes the menu; a click elsewhere or Escape closes it too. Items keep their `data-ref`s (`light-theme-btn`, `dark-theme-btn`, new `system-theme-btn`), labels and tooltips, and report state with `aria-checked` (menu item radios) instead of `aria-pressed`. Keyboard: opening it focuses the current choice; arrow keys move between them.
- **Default color scheme is now `'system'`** when `initialColorScheme` isn't given. It starts the same as before (the OS setting) but now also follows OS changes. Hosts that pass `'light'` or `'dark'` are unaffected.
- Supports Mermaid 12 (`peerDependencies.mermaid` is now `^11.0.0 || ^12.0.0`; tests run on 12.2.0). Mermaid 12 bundles ELK and makes it the default layout for ER, flowchart, state, class, requirement and use-case diagrams, so hosts on Mermaid 12 get right-angle lines with no options; a diagram can opt out with `config: layout: dagre`. `defaultLayouts` / `loadLayouts` are only needed on Mermaid 11. Mermaid's own default look is used, so on Mermaid 12 diagrams also get its new default styling.

### Added
- **Page-width menu** in the toolbar, between zoom and the color scheme menu: an icon-only dropdown with Narrow, Default, Wide and Full Width (the last fills the preview pane). It shows only while a rendered Markdown preview is on screen (split and view layouts), not in edit layout or for images and other files. Each item's tooltip gives the width it produces right now, e.g. "Wide (1200 px)", scaled by zoom; when the preview pane is narrower, it adds the width it fits to, e.g. "Wide (1200 px, fits to 461 px)". Full Width has no number. It works like the color scheme menu (keyboard, Escape, click elsewhere) and is on in the `viewer`, `standalone-editor` and `hosted-editor` presets; new control `previewWidth` hides it. `previewMaxWidth` / `setPreviewMaxWidth()` accept the new `'full'`, and the new `onPreviewWidthChanged(width)` reports the user's choice (Angular `previewWidthChanged`, Vue `previewWidthChanged`, React `onPreviewWidthChanged`). The wrappers take a `previewMaxWidth` input/prop and apply changes live.
- `MdzipColorSchemePreference` (`'light' | 'dark' | 'system'`). `initialColorScheme` and `setColorScheme()` accept `'system'` (view and every wrapper). New `onColorSchemePreferenceChanged(preference)` (Angular `colorSchemePreferenceChanged`, Vue `colorSchemePreferenceChanged`, React `onColorSchemePreferenceChanged`) reports the user's menu choice, `'system'` included, so hosts can remember it; `onColorSchemeChanged` still reports the light/dark scheme in effect, and only when a menu choice changes it.
- `openPath(path, { anchor })` on the view and every wrapper opens another file of the workspace and lands on a heading or anchor in it, with the same mount wait and pinning as `scrollToAnchor`. It resolves `false` for a path that isn't in the archive (the current file stays open) or an anchor that isn't found. `getCurrentPath()` returns the file shown. Closes #53.
- `initialPath` option on `open()` / `openWorkspace()`: show a file other than the entry point, e.g. the one the user was on before the host reloaded the archive. `setFileName(name)` renames the workspace (title bar, save name) in place without reopening. The wrappers now rename in place on a `fileName`-only change (Save As) instead of reopening, and take a new `preserveSelectionOnReopen` input/prop that keeps the current file when `bytes` or `workspace` change. Closes #51.
- GFM footnotes in the preview: `[^1]` / `[^name]` render as superscript links to a footnotes section at the end, with back-links. Definitions keep inline formatting and links; undefined references stay literal text. Footnote targets in not-yet-mounted progressive chunks are reachable. Adds the `marked-footnote` dependency. Closes #58.
- The preview's right-click menu names the format of every copy, with matching **Copy** (the selection) and **Copy All** (the whole document) submenus. Copy: **Plain Text** (was Copy), **Formatted Text** (new) and **HTML** (new). Copy All: **Plain Text** (was Copy All), **Formatted Text** (was Copy All with Images), **Markdown** and **HTML** (new). Formatted Text means headings, styles and images, for pasting into Word, Google Docs or email; Markdown and HTML are offered for Markdown documents. Each item has a hover tip. Closes #56.
  - **Copy All > Markdown** copies the document source exactly; **Copy All > HTML** copies the whole document's rendered markup as plain text, rendered fresh so images keep their archive-relative `src`, with the existing progress dialog for large documents.
  - **Copy > HTML** and **Copy > Formatted Text** copy the selected markup inside its enclosing elements (part of a list item is still `<ul><li>…`), without the editor's own chrome (code-block headers and buttons, image wrappers, chunk wrappers). HTML keeps images' archive paths; Formatted Text embeds the images. Both are offered for a selection of only an image too. There is no selection Markdown copy: the preview can't map a selection back to exact source characters; the source pane's Copy does that.
  - **Ctrl+A** in the preview now selects all of the rendered document, as everywhere else (it used to copy it as plain text); the preview menu has a matching **Select All** item, like the source editor's. **Ctrl+A then Ctrl+C** copies the whole document as Formatted Text, like Copy All > Formatted Text, including parts of a long document that haven't loaded yet; any other selection copies just itself.
  - **Ctrl+C** on a preview selection now copies Formatted Text, the same as the menu item. Before, it was the browser's own copy, whose images pointed at `blob:` URLs that only work inside the editor, so they pasted as broken images.
  - The copy confirmation for a formatted copy now says "Formatted text copied to clipboard" (was "HTML copied to clipboard").
- `@mdzip/editor/mermaid`: opt-in `defaultLayouts: { er: 'elk' }` with a host-supplied `loadLayouts` (e.g. `@mermaid-js/layout-elk@^0.2` on Mermaid 11) for right-angle ER diagrams like GitHub's. A layout the diagram declares itself wins; other diagram types are unaffected; the engine loads lazily and is registered once. Closes #52.

### Fixed
- Long tooltips wrap instead of being cut off at 320px, and a context-menu item's tooltip shows beside the item instead of covering the items above it.
- Plain-text copies (Copy and Copy All > Plain Text, and the plain-text part of Formatted Text) no longer include a Mermaid diagram's stylesheet or the code-block header labels; diagrams are left out of plain text.
- GFM task lists render checkboxes again (checked or not, disabled, nested too), with GitHub's `task-list-item` / `contains-task-list` classes. `<input>` in raw HTML is still stripped by the sanitizer. Closes #54.
- Opening an archive no longer fails outside a secure context (plain HTTP on a LAN host), where `crypto.subtle` is undefined; hashing falls back to a pure-JS SHA-256 with identical results, so the asset cache and diff view work unchanged. Closes #55.
- Consecutive horizontal rules no longer collapse into one thick band: `hr` has its own preview style (vertical margin, one themed line) in light and dark. Closes #57.

### Tests
- MDZip spec conformance test `T-016` (hostile content) for the default sanitizing renderer: `tests/hostile-content.test.mjs` renders the spec's `hostile-content.mdz` and checks that no script, event handler, inline SVG, `<base>`, `<meta>`, `<link>`, `<iframe>`, `<object>`, `<embed>`, `style` URL or `javascript:` link survives, that the archive's own image still renders, and that an `http:` image is left as a plain `<img>` for the host's policy. Fixtures copied from `mdzip-spec` into `tests/fixtures/spec/`.

## [2.0.1] - 2026-10-14

Versions now follow `@mdzip/core-js` (2.0.1), skipping 1.6–2.0.0, so the editor, its wrappers and core-js share one version line.

### Changed
- Requires `@mdzip/core-js` **2.0.1** (MDZip spec 1.2.0). Archives the editor saves always contain a `manifest.json` with `spec.version`, `title`, `entryPoint` and `mode`; unknown manifest fields and untouched entries are kept byte-for-byte. See the core-js 2.0.0 changelog for the full list.
- Archive paths now match case-sensitively after Unicode NFC normalization (spec §5.4.1): image and link resolution in the preview, Markdown link navigation, the file tree (folders that differ only in case are separate), the file menu, orphan and cover markers, and `removeFile`, `renameFile`, `removeAsset` and `setEntryPoint` lookups. `![](Images/Logo.png)` no longer shows `images/logo.png`.
- New names still may not differ from an existing file only in case (pasted images, new files, renames, drops), because such siblings collide on case-insensitive file systems. Renaming a file to a different case of its own name is allowed.

### Fixed
- A case-only rename (`Logo.png` to `logo.png`) saved both files: the pending write replaced the pending removal because both were keyed by the lowercased path.
- Adding a second root Markdown file to an archive whose manifest has no `entryPoint` no longer fails to save (`ERR_ENTRYPOINT_UNRESOLVED`); the current entry point is recorded (fixed in core-js 2.0.1).



## [1.5.0] - 2026-10-07

### Added
- `onLinkActivated(event)` view option (`linkActivated` output/event in Angular and Vue, `onLinkActivated` prop in React): fires for every preview link click before the view's own handling, with the parsed link: `kind` (`'anchor' | 'document' | 'relative' | 'external'`), `href`, `text`, `path`, `anchor`, `sourcePath`, `targetPath`, modifier keys and the DOM event. `event.preventDefault()` hands navigation to the host: no anchor scroll, document open or `onUnresolvedLinkClick`, and no browser navigation. Unprevented clicks behave as before. New exports: `parseMdzipLink`, `isMdzipExternalLink`, `isMdzipDefaultPolicyExternalLink`, `MdzipLinkActivatedEvent`, `MdzipLinkKind`. Closes #48.
- `externalLinks` view option and wrapper input/prop, plus `setExternalLinks(policy)`: a rendering policy for external links, e.g. `{ target: '_blank' }` (defaults `rel` to `noopener noreferrer`), with optional `rel` and `predicate(href)`. By default it covers `http:`, `https:`, `mailto:` and `//host` links. It applies to the mounted preview, raw-HTML links and later progressive chunks included, and changes re-apply without a re-render. Unset by default, so nothing changes for existing hosts. Exports `MdzipExternalLinkPolicy`. Closes #49.
- `scrollToAnchor(anchor)` and `getAvailableAnchors()` on the view and every wrapper. `scrollToAnchor` can be called at any time (right after `open()`, or from `onPreviewRendered`): it waits for the current preview to mount, mounts unrendered progressive chunks up to the target, and resolves whether it scrolled. `getAvailableAnchors` lists heading ids (without the `user-content-` prefix) and explicit `<a id>`/`<a name>` anchors in document order, including headings in unmounted chunks. Closes #50.

### Fixed
- Jumping to a heading (a clicked `#fragment` link since 1.4.5, or `scrollToAnchor`) could leave the target far off screen when images or diagrams above it were still loading: the preview scrolled once, then the content above grew. The target is now held at the top of the preview until the user scrolls either pane or the preview re-renders.
- Clicking a preview link whose href has malformed percent-encoding (e.g. `bad%E0%A4%A.md`) threw an uncaught `URIError` from the click handler. It is now treated as an unresolved relative link.

### Changed
- Package `description` fields are consistent across npm: `@mdzip/editor` is the "Framework-independent MDZip workspace editor", and `@mdzip/editor-ng` is now an "Angular wrapper for the MDZip workspace editor", matching React and Vue.

## [1.4.8] - 2026-09-24

### Fixed
- Opening another file in a large lazily-loaded archive (e.g. the 153MB `books.mdz` in VS Code) no longer times out ("Timed out reading … from the extension host"). Every workspace event, navigation included, exported the archive bytes for `onChanged`; for a workspace opened without `archiveBytes` that rebuilt the whole archive and read every lazy document first, so the one read that mattered queued behind hundreds of others.

### Changed
- `onChanged` (and the wrappers' `changed` event) no longer fires for navigation alone — an event whose `changes` are only `['selection']`. Nothing in the archive changes when another file is opened. Hosts that used it to track the current path should use `onSelectionChanged` or `onSnapshotChanged`, which still fire.
- `openWorkspace()` of a workspace with lazy documents and no `archiveBytes` no longer fires the initial `onChanged` on open: producing those bytes meant the same full rebuild, and the host that handed over the workspace already has them. Every other open (including `open(bytes)`) still reports its bytes on open.

## [1.4.7] - 2026-09-24

### Fixed
- A Mermaid diagram could fail with "Cannot read properties of null (reading 'firstChild')" after an edit that re-rendered the preview twice in quick succession (e.g. adding an image). Overlapping renders shared mermaid's global state, and the first to finish deleted the other's in-progress DOM. Renders now run one at a time.

## [1.4.6] - 2026-09-24

### Added
- `MdzipConversionContext.promptImageInsert(image)` and `formatImageInsert(src, decision)`: a host that writes a linked image file for a plain `.md` can reuse the editor's insert flow (`imageInsertHandler`, or the `'ask'` Markdown/HTML, alt text, size and alignment dialog). Exports `MdzipConversionImage`. mdzip-vscode#14.

## [1.4.5] - 2026-09-23

### Added
- Heading anchors: every rendered heading (including ones in blockquotes and lists) gets a GitHub-style slug `id` with `-1`/`-2` dedupe, so `[text](#some-heading)` links work. Ids are prefixed `user-content-`; the preview resolves the bare slug (case-insensitive, percent-decoded) and explicit `<a id>`/`<a name>` anchors. Clicking scrolls the preview to the target, mounting unrendered chunks first; `other.md#heading` links scroll after that document renders. New exports: `slugifyMdzipHeading`, `assignMdzipHeadingIds`, `collectMdzipHeadingIds`, `MDZIP_HEADING_ID_PREFIX`. Closes #47.
- `onUnresolvedLinkClick(href, snapshot)` view option: fires, and suppresses default navigation, for a preview link that doesn't resolve to a Markdown document in the archive (e.g. a relative link out to the workspace) so the host can act on it. External URLs and bare `#fragment`s are left alone. Also exports `isMdzipWorkspaceRelativeLink`. mdzip-vscode#13.
- `showSpellingSuggestionsHint` view option (default `true`): `false` hides the editor context menu's "Spelling Suggestions" hint for hosts that can't show native suggestions, e.g. VS Code webviews.

### Fixed
- Every keystroke appended another copy of the end of the document to the preview (present in 1.4.4). An edit re-mounted its one changed chunk with an unbounded batch that ran on into the already-mounted chunks after it, mounting them a second time.
- Shift+Right-Click never bypassed the editor's context menu, so native spell-check suggestions couldn't appear. The contextmenu handler now defers to the host on Shift, and the Shift+right mousedown is cancelled so Chromium doesn't extend the selection (which hid the misspelled word). mdzip-studio#22.

## [1.4.4] - 2026-09-23

### Added
- Front matter rendering: a leading `---`-delimited YAML block is now parsed
  (`parseFrontMatter`) instead of falling through to `marked` as a stray
  `<hr>` plus heading. Configurable via the new `frontMatter` option
  (`enabled`, `display`, `collapsible`, `label`), also exposed on the
  `editor-react`, `editor-vue`, and `editor-ng` wrappers. A `.md` file's
  `title:` front matter now also feeds `suggestedTitleFromMarkdown`. Closes
  #43.

### Changed
- Syntax highlighting now imports `highlight.js/lib/core` plus only the
  curated set of languages instead of the full `highlight.js` package,
  shrinking the VS Code extension's webview bundle from ~5.3MB to ~4.3MB.
  A fenced code block naming an uncurated language now renders unhighlighted
  instead of highlighted. Closes #45.

### Fixed
- Editor and preview both jumping scroll position when starting to edit, on
  documents with images or a mermaid diagram. Caused by (1) non-user
  `scroll` events — from CSS scroll anchoring or CodeMirror's own viewport
  recalculation — being mistaken for user scroll and propagated between
  panes, and (2) the preview's `scrollTop` getting clamped during a
  transient re-render shrink and never un-clamping. Closes #46.
- Every keystroke re-rendering an embedded mermaid diagram or image from
  scratch in short documents, because chunk grouping put expensive content
  in the same chunk as unrelated prose. Mermaid blocks, images, and
  headings now each force their own chunk boundary.
- `mdzipMermaidExtension`'s `transformHtml` always returning a Promise, even
  for a chunk with no mermaid block, forcing every chunk in every document
  onto a microtask chain once mermaid was registered.
- A chunk-mount progress race that could duplicate already-mounted chunks
  when an edit landed while a previous batch was still mounting.

## [1.4.0] - 2026-09-08

### Added
- Document-statistics helpers, exported from the package root:
  `computeDocumentStats(text)` returns
  `{ words, characters, charactersNoSpaces, lines, readingTimeMinutes }`
  (`MdzipDocumentStats`), alongside `MDZIP_DEFAULT_READING_WORDS_PER_MINUTE`
  (200) and the underlying `countWords` / `countLines` /
  `countCharactersExcludingWhitespace`. Operates on raw Markdown source (e.g.
  `MdzipWorkspaceSnapshot.currentText`) for a live word / character /
  reading-time readout in the host UI.
- The document-info panel shows more for `.mdz` archives: on-disk **Size**,
  **Documents** and **Assets** counts, and a **Read-only** row when the host
  opened the file read-only. Plain-Markdown **Size** reports the encoded text
  length (what a `.md` save actually writes), not the wrapped archive
  representation.
- Editor content inside fenced/indented code blocks, inline code spans, and
  link/image URLs is marked `spellcheck="false"`, so the browser spellchecker
  stops underlining shell syntax, filenames, and paths.

### Changed
- `@mdzip/core-js` updated to 1.5.0. Image-reference extraction now delegates
  to `MdzArchiveCore.extractImageReferences` instead of a private in-package
  copy of the regexes, and archive DEFLATE goes through `fflate` (via
  core-js), removing a large per-call `CompressionStream` overhead in
  Electron / VS Code webviews.

### Fixed
- The built-in "pack files" dialog could stay visible after the workspace was
  closed; its visibility now tracks whether a workspace is open.

## [1.3.21] - 2026-07-24

### Added
- `--mdzip-preview-content-max-width` CSS variable (default `900px`) caps
  the preview's reading-column width — previously hardcoded. Left unset, it
  now scales with the zoom control (`calc(900px * var(--mdz-zoom))`); an
  explicit value (via this variable or `previewMaxWidth` below) does not, so
  a host's own container-width choice is never silently multiplied by
  whatever zoom level happens to be active elsewhere. (#35, #36)
- `previewMaxWidth` constructor option + `setPreviewMaxWidth()` — a
  developer-facing config knob (no toolbar UI) wrapping the CSS variable
  above with a typed API: a number is an exact pixel value; `'narrow'` /
  `'default'` / `'wide'` are aliases for 650/900/1200px. (#38)

### Changed
- Explicit raw-HTML image `width`/`height` attributes (and the image-insert
  dialog's HTML-mode sizing) now scale with zoom, matching the preview
  column above — previously they stayed pinned at their literal pixel value
  while surrounding text grew, so images shrank relative to the page at
  higher zoom levels. (#36)

### Fixed
- Line-number gutter: removed its solid background and border, reduced its
  font size (`0.85em`) and opacity (`0.65`) so it reads as part of the page
  rather than a boxed sidebar, and tightened the editor content's left
  padding so text starts right after the numbers instead of leaving a wide
  gap. (#37)
- Line-number gutter text rendered top-aligned instead of matching its
  line's baseline: CodeMirror force-sets each gutter element's height to
  its content line's rendered height, but a unitless line-height resolves
  against the gutter's own (now smaller) font-size, leaving the text
  shorter than its box. Pinned the gutter's line-height to the content's
  absolute value instead. (#37)
- Zoom made gutter row heights drift out of alignment with their content
  lines, worsening with every line down the document: `EditorView` caches
  block-height measurements from its own measure pass and has no way to
  observe a `--mdz-zoom` CSS-variable change (font-size grows but the
  scroller's outer box doesn't, so no `ResizeObserver` fires either).
  `setZoom()` now explicitly calls `requestMeasure()` after updating the
  variable. (#37)

## [1.3.20] - 2026-07-22

### Added
- `packFilesAsWorkspace(files, options)` packs a host-collected file list
  (e.g. from a folder picker) into a new `.mdz` workspace. With zero or one
  Markdown file, it packs Document mode immediately with no prompt. With
  more than one, it surfaces a Document-vs-Project mode + entry-point
  decision — new `onPackRequested(request, context)` hook lets a host take
  over that decision (same `true`/`false`/throw contract as
  `onConversionRequested`), falling back to a built-in dialog otherwise.
  Document mode opens the packed archive in the view; Project mode returns
  the archive bytes without opening them, since only the host knows where a
  project archive should be saved. Addresses the shared "pack a folder into
  .mdz" decision UI both `mdzip-studio` and `mdzip-vscode` were about to
  build independently. (#34)

### Fixed
- `setControls()` didn't apply a `codeBlockTools` change to an already-open
  document. The chrome (language header, copy button, collapse toggle) is
  only attached when the preview HTML actually re-mounts, which is gated by
  a memo that skips re-rendering when nothing document-facing (path/text/
  colorScheme) changed — `setControls()` updated the policy but never busted
  that memo, unlike `setImageHydrationAnimation`, which already resets it
  correctly for its own preview-affecting option. `codeBlockTools` toggles
  now reset the memo too, so the change is reflected immediately.

## [1.3.19] - 2026-07-21

### Added
- "Select All" for the rendered preview pane. Right-clicking the preview now
  opens a small context menu (matching the source editor's) with a Select
  All item, and Ctrl/Cmd+A scopes to the preview's rendered content instead
  of the whole page when focus is inside it — split layout previously had no
  way to select just the rendered side without also grabbing the source
  editor's text. The same menu offers Copy whenever there's an existing
  selection, since taking over the right-click menu for Select All also
  suppresses the browser's native Copy entry. New `contextMenu` control-policy
  flag (`{ editor, preview }`, both default `true`) lets hosts opt out of
  either custom menu independently and fall back to the browser's native one
  — matches the granular shape `layout` already uses. Ctrl/Cmd+A scoping is
  unaffected by this flag; it only gates the right-click menus themselves.
- Native spell check in the source editor. The CodeMirror content DOM is
  `contenteditable`, but nothing previously set `spellcheck` on it, leaving
  the underline behavior up to each browser's unconfigured default; now set
  explicitly via `EditorView.contentAttributes.of({ spellcheck: 'true' })`.
  (#33)
- Raw HTML tags in the source (`<img ...>`, `<mark>`, `<citation ...>`, ...)
  no longer get spellcheck-underlined. Piggybacks `spellcheck="false"` onto
  the existing `htmlTagMarkerMatcher` decoration that already dims raw HTML
  visually — tag and attribute names aren't prose.
- Editor context menu: a disabled "Spelling Suggestions" row pointing at
  "Shift+Right-Click". There's no API to read the browser's own spellcheck
  suggestions into a custom menu, so right-clicking a misspelled word only
  ever showed our Cut/Copy/Paste/formatting menu with no way to fix the
  typo — the hint surfaces the escape hatch (Shift+right-click bypasses a
  page's `contextmenu` handling in Chrome/Firefox) instead of silently
  dropping the feature. New `MdzipNavMenuItem.disabled` renders a
  non-interactive, dimmed row for cases like this.

## [1.3.18] - 2026-07-15

### Fixed
- The split-layout scroll-sync fix in 1.3.17 was insufficient on
  Firefox/Linux: it deferred clearing the re-entrancy guard to the next
  `requestAnimationFrame`, assuming the echoed `scroll` event from a
  programmatic `scrollTop` write would arrive within one frame. That held on
  Chromium but not on Firefox/Linux, where the echo arrived later, slipped
  past the guard, and caused a large scroll-position swing rather than a
  stable sync. Replaced the timing assumption with a value comparison: each
  sync direction records the exact value it wrote to the other pane's
  `scrollTop` and ignores an incoming `scroll` event within 2px of that
  value, recognizing it as its own echo regardless of how long it took to
  arrive.

## [1.3.17] - 2026-07-15

### Fixed
- Split-layout scroll sync between the source editor and preview could drift
  upward over time with no further user input. The `syncing` re-entrancy
  guard was cleared synchronously right after setting `scrollTop`, but the
  browser dispatches the resulting echo `scroll` event asynchronously — the
  echo arrived after the guard was already clear, triggered a sync back in
  the other direction, and small rounding differences between the two panes'
  scroll ratios compounded with each round trip. The guard now clears on the
  next animation frame instead, after the echo has had its chance to fire.

## [1.3.16] - 2026-07-14

### Added
- Built-in code-block chrome in the preview: a language-name header and a
  copy-to-clipboard button on every block, plus a collapse/expand toggle on
  blocks long enough for it to do anything visible (>15 lines; auto-collapsed
  past 25). New `codeBlockTools` control-policy flag, on by default for every
  preset (including Preview). Not a `markdownExtensions` entry — every
  consumer gets it automatically with no wiring. (#29)

## [1.3.15] - 2026-07-06

### Added
- Find/replace search, available in every host with no per-framework wiring
  needed. New `search` control-policy flag (on by default for Viewer/
  Standalone/Hosted, off for Preview), a toolbar button plus the standard
  Mod-F shortcut, and public `openSearch()`/`closeSearch()` API. Works in
  read-only (Viewer) documents, and auto-switches out of preview-only
  layout so the panel has somewhere to render.

## [1.3.14] - 2026-07-06

### Fixed
- Orphan asset analysis now recognizes raw HTML `<img src>` references, not
  just Markdown `![]()` syntax, so images embedded via raw HTML are no
  longer misreported as orphaned. (#24)
- The muted `<br>` marker styling now applies to raw HTML tags generally,
  so authors can visually distinguish raw HTML from Markdown prose. (#25)
- Markdown table alignment (`:---`, `:---:`, `---:`) is now honored in the
  preview; a plain `text-align: left` rule previously always won regardless
  of column alignment. Tables no longer force horizontal scroll just
  because of one long prose cell. (#26)
- Mermaid diagrams that fail to parse no longer leave stray error SVG/DOM
  behind on the host page. (#27)
- Raw HTML `<img>` `height`/`width`/`align` attributes are now honored in
  the preview, including for images that skip archive hydration
  (external/data/fragment sources). (#28)

## [1.3.13] - 2026-07-02

### Added
- Right-click context menu in the editor pane, mirroring the toolbar's
  capabilities: clipboard actions (Cut, Copy, Paste, Paste as Plain Text),
  inline and block formatting (including a Heading submenu and a new
  Highlight command that wraps the selection in `<mark>`), a Code Block
  submenu for inserting a fenced block with a chosen language, Clear
  Formatting, and Select All. The Code Block language list is customizable via
  the new `codeBlockLanguages` option (`MdzipWorkspaceViewOptions`), with a
  curated default set.
- New `Mod-b` / `Mod-i` / `Mod-k` editor keybindings for Bold, Italic, and
  Link, matching the toolbar and context-menu commands.

### Changed
- The nav-pane file menu and the new editor selection menu now share one
  overlay-menu implementation (icons, keyboard-shortcut hints, and flyout
  submenus), keeping their look and interaction consistent.

## [1.3.12] - 2026-06-19

### Added
- `MdzipWorkspaceComponent.setColorScheme(scheme)` forwards to the live editor
  view so Angular hosts can retheme without recreating the workspace (issue
  #15).
- `MdzipWorkspaceView` now accepts
  `imageHydrationAnimation: 'auto' | 'initial' | 'off'` and exposes
  `setImageHydrationAnimation()`, with matching Angular, React, and Vue
  inputs/props. Live-editing hosts can keep the first-load progressive image
  reveal while snapping images open on same-document edits (issue #19).
- `MdzipWorkspaceView.setControls()` updates the live control policy without
  rebuilding the workspace view. Line-number gutter changes are reconfigured in
  the existing CodeMirror editor, preserving document text and selection; the
  Angular, React, and Vue wrappers now route `controls` changes through this
  in-place path (issue #23).
- Image insertion can now be customized with `imageInsertHandler`, allowing
  hosts to return Markdown, sized/aligned HTML, or `null` to cancel. The
  built-in fallback also supports `imageInsertMode: 'markdown' | 'ask' |
  'html'`, and the browser demo exposes the modes for testing (issue #21).
- Added an `insert-line-break` editor command and toolbar control for inserting
  explicit `<br>` hard breaks when authors want visible blank space in rendered
  Markdown.
- Added `toolbarDensity` and `contentDensity` options, matching wrapper
  inputs/props, and stable `--mdzip-toolbar-*`, `--mdzip-format-*`,
  `--mdzip-editor-content-padding`, and `--mdzip-preview-content-padding` CSS
  variables so hosts can compact the embedded UI without private class
  overrides (issue #20).

### Fixed
- The Link toolbar command now selects only the inserted `url` placeholder, so
  users can paste a URL immediately after creating a Markdown link (issue #22).
- The package navigation tree pins the active entry point and `manifest.json`
  ahead of other root files, including archives whose asset names sort before
  `index.md` (issue #18).
- Navigation tree guide lines are now drawn as per-row indent guides (one cell
  per ancestor depth) instead of container-spanning rails. This fixes rails
  overshooting past an expanded last subfolder, padding-induced gaps between
  rows, and connector overlap with the disclosure triangle; rails also align
  under the parent folder icon at every depth (issue #16).
- The browser demo now keeps the first-load preview image hydration animation
  but snaps images open during same-document live edits, and includes a Line
  numbers toggle that updates JS, Angular, React, and Vue tabs without reopening
  the document.

## [1.3.11] - 2026-06-15

### Fixed
- Mermaid diagrams now initialize with `htmlLabels: false` (and
  `flowchart.htmlLabels: false`), so labels render as SVG `<text>` instead of
  HTML inside `<foreignObject>`. The bundled SVG sanitize policy strips
  foreignObject HTML, so html labels would otherwise vanish from the rendered
  diagram. This keeps the emitted SVG self-consistent with the sanitizer for
  every consumer without re-allowing HTML in labels.

## [1.3.10] - 2026-06-15

### Added
- Mermaid diagram support via a new optional extension at the
  `@mdzip/editor/mermaid` entrypoint (`mdzipMermaidExtension`). Renders fenced
  ` ```mermaid ` blocks to inline SVG in the preview, with theme following the
  color scheme (`'auto'` by default), mermaid `strict` security level, per-SVG
  re-sanitization, and inline error blocks for invalid diagrams. Mermaid is an
  optional peer dependency, dynamically imported only when a document contains a
  mermaid block, so the ~1MB library stays out of the core bundle (issue #14).
- `MdzipSanitizeContribution`: render extensions can declare narrow, opt-in
  relaxations to the pipeline's DOMPurify pass (e.g. `allowSvg`) via a new
  `sanitize` field, so `transformHtml` output such as inline SVG survives
  sanitization. Exposed `sanitizeMdzipHtml(html, contributions)`.

### Changed
- The default markdown renderer now preserves the requested language as a
  `language-*` class on fenced code blocks even when the language is not
  highlightable (e.g. `mermaid`), so extensions and client-side highlighters
  can find them.
- Archive image load failures are no longer silent (issue #11). When a `blob:`
  object URL fails to load (typically a host CSP whose `img-src` omits `blob:`),
  the view retries once with a `data:` URL and, if that also fails, reports it
  via `onFailed` instead of leaving a blank box. Documented the `blob:`/`data:`
  CSP requirement for restricted hosts in the README. Added
  `MdzipAssetSession.resolveDataUrl()`.

## [1.3.9] - 2026-06-15

### Fixed
- Out-of-order async parses no longer leave the editor on stale content when
  `[bytes]` changes twice in quick succession (issue #10). `openArchive` and
  `openWorkspace` now carry a generation token and discard any parse that a
  newer open has superseded, so the most recent input always wins regardless
  of resolution order. Covers the Angular `MdzipWorkspaceComponent`, which
  routes `[bytes]`/`[workspace]` changes through these methods.
- Orphaned-asset indicators in the nav pane no longer disappear from the
  remaining orphans after removing one orphaned asset (issue #12). Reloads that
  preserve the current text now re-run orphaned-asset analysis when it was
  already active, so remaining orphans stay flagged without reopening the nav
  pane. Applies to every mutation that reloads (remove/rename/etc.).

## [1.3.8] - 2026-06-14

### Changed
- Progressive preview images now **animate** their slot open instead of
  snapping to the reserved height (issue #9 follow-up, Option B). Each archive
  image mounts inside a collapsed slot so the text stays compact and
  immediately readable; when the image resolves, the slot eases open
  (`0fr -> 1fr`) to the height reserved from its sniffed dimensions in a
  single deterministic slide, and the pixels drop into the exact box with no
  further reflow. Honors `prefers-reduced-motion` (snaps open instead).

## [1.3.7] - 2026-06-14

### Added
- Progressive preview image hydration (completes #9). The read-only preview
  now mounts its text immediately and swaps each archive image in as its bytes
  resolve, reserving correctly-proportioned layout space ahead of the visual
  load from dimensions sniffed out of the image header (PNG, JPEG, GIF, WebP,
  BMP, SVG). This avoids the text-blocked-on-images delay and the layout shift
  of late-arriving images. Exposed `MdzipAssetSession.resolveImage()` (URL +
  intrinsic size) and the `sniffImageSize()` helper.

### Changed
- `onAssetsHydrated` / `whenRendered()` now resolve once every referenced
  preview image has resolved and had its final `src` assigned, rather than
  waiting on individual `<img>` load events.

## [1.3.6] - 2026-06-14

### Added
- `MdzipDiffView` change-navigation: built-in Previous/Next change toolbar
  buttons and `openPreviousChange()` / `openNextChange()` methods that walk
  the non-unchanged entries (disabled at the ends). Exposed on the Angular,
  React, and Vue diff wrappers.
- `MdzipDiffView` `controls` option (`navigation`, `changeTraversal`,
  `showUnchanged`; all default on) to opt individual built-in toolbar
  controls out. Also surfaced on the diff wrappers.
- Preview lifecycle signals on `MdzipWorkspaceView`: `onPreviewRendered` and
  `onAssetsHydrated` callbacks plus a `whenRendered()` promise that resolves
  once the current preview (including its images) is mounted and hydrated.
  Hosts can reveal or animate preview content without observing private DOM.
  Exposed on all three workspace wrappers (Angular/Vue as
  `previewRendered`/`assetsHydrated` outputs/events; `whenRendered()` on each
  imperative handle).

### Changed
- The diff navigation pane now collapses with the same animated transition as
  the workspace navigation pane (class-based width/opacity) instead of an
  instant `hidden` toggle, and the diff toolbar buttons share the editor
  nav-toggle sizing and link-colored active state.
- "Show unchanged" moved from a nav-pane checkbox to a pressed toolbar toggle
  to avoid duplicate controls; `setShowUnchanged()` is unchanged.

## [1.3.5] - 2026-06-14

### Added
- Lazy, session-scoped image resolution that reads only images referenced by
  the active document or explicitly selected by the user.
- Optional content-addressed asset caching through `MdzipAssetCache`, including
  the bounded `MdzipIndexedDbAssetCache` browser adapter and stable
  `assetSourceId` support for pre-parsed workspaces.
- A built-in diff toolbar with navigation visibility control and typed,
  asynchronous host actions. Angular, React, and Vue wrappers expose the same
  action API without reopening the compared archives.

### Performance
- Opening a workspace no longer decodes every image. Resolved URLs are reused
  within the session and released when the workspace is replaced or destroyed.
- Persistent cache failures fall back to lazy archive reads without breaking
  rendering.

## [1.3.4] - 2026-06-13

### Added
- Completed `MdzipDiffView` with hierarchical union navigation, keyboard
  support, explicit missing-side states, image dimensions and metadata,
  binary MIME metadata, and corrupt-side isolation.
- Added React and Vue diff-view entry points, an Angular diff component, and
  a browser demo comparison tab.
- Expanded diff coverage for one-sided text, images, binaries, object URL
  cleanup, stale async selection, invalid archives, keyboard navigation, and
  large entry sets.

### Performance
- Immediate duplicate `open()` calls are deduplicated.
- Diff dependencies remain outside normal editor wrapper bundles. React and
  Vue use dedicated `/diff-view` exports; Angular loads the core diff view
  dynamically when its diff component mounts.

## [1.3.3] - 2026-06-13

### Added
- `MdzipConversionContext` for host-resolved plain-Markdown image workflows.
  Hosts can insert Markdown at the captured selection or continue with the
  built-in MDZ conversion without depending on CodeMirror internals.
- `@mdzip/editor/diff-view`, an optional read-only archive comparison view
  with hierarchical union navigation, entry status filtering, side-by-side
  text diffs, explicit missing-side states, image comparison, binary metadata,
  corrupt-side isolation, stale-load protection, and cleanup.
- Native `MdzipDiff` wrappers for React and Vue, an Angular
  `MdzipDiffComponent`, and a browser demo comparison tab.
- `@mdzip/editor/preview`, a preview-focused entry point that excludes the
  CodeMirror-backed workspace view from its module graph.
- The Document Information dialog now includes the editor and major runtime
  libraries with their generated installed versions. Angular, React, and Vue
  wrappers automatically identify their active framework package there.
  Library names link to their repositories and include short descriptions.

### Changed
- `MdzipWorkspaceView` initializes CodeMirror only when source editing,
  split layout, or an imperative editor command first requires it.
- Angular, React, and Vue conversion hooks now receive the additive
  selection-aware conversion context.

### Performance
- Preview-only views no longer construct a CodeMirror editor.
- Diff entry content and image object URLs are created only for the selected
  archive path; text diff work uses bounded scan and timeout settings.

## [1.3.2] - 2026-06-12

### Added
- Rendering extensibility (full implementation of the accepted design in
  `design/editor-renderer-extensibility-request.md`):
  - `markdownRenderer` view option (and wrapper input/prop) replaces the
    markdown renderer. Renderers receive a documented
    `MdzipMarkdownRenderContext` (path, source format, color scheme, mode,
    manifest, asset resolver, `AbortSignal`) and may render asynchronously;
    stale results are dropped when the selection or content moves on.
  - `markdownExtensions`: composable pipeline hooks
    (`transformMarkdown` → renderer → `transformHtml` → sanitize → `mount`).
    Transform output always passes through DOMPurify; `mount()` handles are
    destroyed before the preview re-renders and on view destruction.
  - `entryRenderers`: claim the full pane stack for selected archive
    entries (first match by descending priority; built-in rendering is the
    fallback). The entry context exposes `readBytes()` and
    `updateManifest()` instead of view internals. Includes
    `mdzipPathMatcher`/`mdzipExtensionMatcher` predicate helpers and
    `setRenderingOptions()` for in-place reconfiguration.
  - Native framework entry rendering with identical matching, priority,
    fallback, and lifecycle semantics: Angular
    `<ng-template mdzipEntryRenderer="…">` / `[mdzipEntryRendererMatch]`
    directives, React `renderEntry` render prop (content stays live with
    parent state), and the Vue `#entry` scoped slot (empty render
    delegates). Explicit `entryRenderers` win over the native catch-all at
    equal priority.
- `MdzipWorkspaceService.updateManifest()`: replaces the manifest wholesale
  (canonicalized), routes through the `'manifest'` edit event so
  `onManifestChanged` host-delegated persistence keeps working.

### Changed
- Preview rendering is memoized on (path, content, color scheme, images):
  unrelated snapshot renders (dialogs, navigation, layout toggles) no longer
  re-run marked/DOMPurify or reset preview DOM. With no extensions
  registered the render path is fully synchronous, as before.
- Wrapper rendering props apply in place via `setRenderingOptions()` —
  never by recreating the workspace view. Extension/renderer arrays are
  diffed by stable `name`/`id`, so inline array literals are safe.

### Internal
- New vitest + jsdom test suites for the React, Vue, and Angular wrappers
  (adapter lifecycle, identity-safe updates, delegation), plus core
  contract tests for the rendering pipeline and entry renderer lifecycle.
- ESLint flat config across all packages; `npm run verify` now runs
  build + lint + test.

## [1.3.1] - 2026-06-12

### Fixed
- React wrapper: the workspace view is no longer destroyed and recreated when
  callback props (e.g. inline `onSaved` handlers) change identity between
  renders — previously this blanked the editor on any re-render that did not
  also change `bytes`/`mode`/`fileName`. When a config prop (`controls`,
  layouts, navigation) does legitimately rebuild the view, the current
  document is now reopened automatically.
- Demo: the Vue tab now loads documents in production builds. The tab relied
  on Vue's dev-only `app._instance` internal to force re-renders; it now uses
  a `shallowRef` and normal reactivity.

### Documentation
- Replaced deprecated package names (`mdzip-core-js` → `@mdzip/core-js`,
  `mdzip-editor` → `@mdzip/editor`) across the READMEs and guides, and fixed
  broken GitHub doc links in the `@mdzip/editor` README.
- Root README now lists the React and Vue wrapper packages.
- Angular imperative-API examples now use template reference variables
  instead of `@ViewChild`.

## [1.3.0] - 2026-06-11

### Added
- Navigation-pane context menu for file management: New .md File, New Folder,
  Rename/Move (edit the full archive path), Duplicate, Replace…, Download,
  Copy Markdown Link / Copy Image Embed, Set as Entry Point, Set/Remove Cover
  Image, and Delete (confirmation prompt; orphaned assets delete immediately,
  matching the previous orphan menu). The entry point and `manifest.json` are
  protected from deletion; the manifest offers Download only.
- Drag and drop: move files between folders in the nav tree, drop OS files
  onto the pane to add them as assets (duplicate names auto-suffixed), drag
  tree files onto the editor to insert a markdown link or image embed at the
  pointer position, and drop OS image files onto the editor to embed them
  like a paste.
- The entry-point document is shown bold in the nav tree; folders created via
  New Folder render dimmed until they contain a file.
- New workspace/view APIs: `removeFile()` (deletes assets *and* non-entry
  markdown documents — previously `removeAsset` could not delete documents),
  `renameFile()` (rewrites markdown references across documents, including
  re-basing a moved document's own relative links), `setEntryPoint()`, and
  `setCoverImage()`. Exported path helpers `normalizeArchivePath` and
  `relativeArchivePath`.
- New `fileActions` control-policy flag gating the mutating file operations
  (enabled in the `standalone-editor` and `hosted-editor` presets). Copy and
  Download remain available in read-only/viewer contexts.
- `onConversionRequested` host hook on the view options (and all framework
  wrappers): return/resolve `true` to take over the markdown→MDZ conversion
  flow and suppress the built-in dialog. `MdzipConversionAction` is exported.
- Angular, React, and Vue wrappers expose the new file-management methods and
  the conversion hook.

### Changed
- The orphan-asset context menu was generalized into the nav context menu;
  orphan delete semantics are unchanged.

## [1.2.0] - 2026-06-07

### Added
- Comprehensive developer guide with API documentation for all frameworks
- Detailed theming guide with CSS variable reference and custom theme examples
- New theme test suite (`theme.test.mjs`)
- Theme system with built-in light and dark color schemes
- Exported theme constants: `MDZIP_VARIABLES_CSS`, `MDZIP_LIGHT_THEME_CSS`, `MDZIP_DARK_THEME_CSS`

### Changed
- Refactored workspace view architecture for better separation of concerns
- Redesigned rendering pipeline with improved Markdown-to-HTML conversion
- Updated all framework wrappers (Angular, React, Vue) with new API surface
- Migrated syntax highlighting to highlight.js with reliable language fallbacks
- Enhanced theme integration across all component layers

### Fixed
- Language fallback for unsupported code block languages
- Proper timing for dynamic language loading
- Archive utility functions for better MDZ handling

### Dependencies
- Updated to `mdzip-core-js` 1.2.0
