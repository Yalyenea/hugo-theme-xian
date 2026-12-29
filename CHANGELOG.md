# Changelog

## 2026-12-30

- Readers can adjust font size, text width and line height beside the article date. The browser remembers these settings across posts and Weekly issues.
- Enable `params.publishPDF` and run `scripts/build_pdfs.py` after Hugo to publish PDFs with nested bookmarks, a linked contents list and page numbers. The printer icon opens the PDF in a new tab.
- Click an illustration to enlarge it. Hover over a footnote number or tap it to preview the note. Weekly dims visited links.
- Equation copy controls now appear only on click or tap. Moving the pointer over inline or display math leaves the article unchanged.

## 2026-12-28

- The homepage, archives and articles share cached styles and scripts. Blog thumbnails reserve space before loading, and the homepage loads only the configured gallery scenes as readers approach the footer.
- Weekly Explore reuses search results and word cloud layouts across views. Search can fetch article excerpts while the link index loads. Both Weekly indexes now have fingerprinted URLs alongside their original public URLs.
- Set `params.pagefindDir` to match a custom Pagefind output directory. Sites using the default `pagefind/` directory need no configuration.
- Weekly Explore lays links on a rotating globe. Drag to turn it, select a dot to bring it forward, or split the globe into topic groups. The timeline offers another way to browse issues.
- Readers can preview linked articles in the margin, inspect equations above the text, copy LaTeX, follow backlinks and resume reading across translations.
- The header string now hosts a keyboard-accessible palette picker. The sun and moon switch light and dark modes directly.
- Sites can enable a gallery below the homepage and pair scenes with ambient audio. Audio loads only after a reader presses play. The waveform responds to the sound and respects reduced motion.
- Project listings can link to localized project notes when the corresponding page has body text.

## 2026-12-27

- Weekly Explore opens on the link map. Hover to preview a link, select a dot to pin it, or use Shuffle to discover another link. Choosing a topic keeps the map in view.
- Combine topic, issue and keyword filters, then copy the URL to share the results. The list follows the page scroll and loads more entries as you read.
- The Weekly index preserves the order and wording of links in each issue. Related links in one Markdown item share a description in Explore.

## 2026-12-24

- The homepage and the Blog and Weekly archives share bottom-aligned icons without dividers. Labels appear on hover and keyboard focus. The Weekly compass stays visible on narrow screens.
- Set `params.wordmarkIcon` to replace the period in the header and homepage title with a small image. The homepage mark still shuffles the signal. Rotation respects reduced motion preferences.

## 2026-12-23

- Good Rag measures text in the browser and prepares paragraphs above and below the viewport while scrolling. Opening a disclosure, following a section link or switching back to summaries fits the newly visible text immediately.
- Visual line breaks preserve the original spaces when readers copy text. Selected paragraphs wait until the selection clears before reflowing. Printed text wraps to the paper width.
- Good Rag fits visible paragraphs after rendering first-screen formulas, without waiting for the page transition to finish. Offscreen paragraphs and formulas still load on demand. Browsers that support `blocking="render"` wait for the initial fit before painting.
- Local SVG illustrations with explicit integer pixel dimensions reserve space before the image loads.
- Compact blog lists now show one post per row on the homepage and the Blog page. Weekly lists still adapt their column count to the available width.
- Section links now include inline math in heading IDs. Existing links still work, and nearby formulas render before a jump to keep the heading in view.
- Wide display equations scroll horizontally without a vertical scrollbar.
- Set `params.feedbackEmail` to show a localized email link below blog posts.
- Block IDs immediately after display equations now attach to the equation even when Hugo adds a newline. Equation jumps aim for the center of the viewport to leave room for layout changes during lazy rendering.
- Good Rag measures inline equations after KaTeX renders them. Reflow preserves the original nodes so distant equations can still unload and render again on return.
- The Markdown passthrough hook escapes HTML characters in TeX, including comparisons like `i<j`. Links to the site's own blog posts stay on the preview host.
- An example callout containing only a link to a local HTML demo under `/files/` embeds the demo in a sandboxed frame. A static illustration immediately before it appears in print.
- Article SVG diagrams no longer have drop shadows. The table of contents uses the available viewport height and scrolls when needed.
- Articles and RSS now support Obsidian syntax: block IDs (`^block-id` inline or standalone after blocks), same-page and cross-page wikilinks (`[[...]]` with headings, block targets and aliases), standard Markdown `#^block-id` links, block/section embeds (`![[...]]`), `==highlights==` and `%%comments%%`. Jumping to a block expands enclosing collapsed details, renders target math eagerly and flashes a gentle highlight.
- Paragraph balancing now supports Chinese and mixed CJK/Latin text using `Intl.Segmenter` word boundaries, kinsoku punctuation rules, CJK function-word gluing, inline markup break hoisting and last-line widow tightening.

## 2026-12-21

- Blog summaries display the first local illustration beside the text on wide screens and below it on phones. Compact lists stay text-only. The header uses page link titles.
- Blog posts use the first local illustration as their share image. Set `ogImage` to override it and `ogImageAlt` for localized alt text. Run `uv run themes/xian/scripts/build_og_images.py` before Hugo and mount `.tmp/og` at `assets/og` to render SVG covers as 1200 × 630 PNGs.
- Articles and Weekly inherit the reader's standard browser font and default text size. Headings scale with that size. The wordmark, code and equations keep their original typefaces.
- Projects can show technology tags with optional links. A project without a public URL displays its name and icon without a link.
- Declare cross-page transitions before external CSS loads so slow responses do not skip the transition. Local favicons mounted as Hugo assets now get a content fingerprint.
- The flower now turns as one shape on page changes, theme switches and header plucks. The trip between the homepage and the reading corner takes 340 ms. The 14° turn takes 780 ms. Only the flower is captured, so links remain clickable during the transition. Reduced motion disables these effects.
- KaTeX renders nearby equations and releases distant ones. Equation references resolve across the article. Printing renders every equation.
- English paragraph balancing runs near the viewport and pauses during scrolling. Paragraphs with live equations use the browser's line wrapping.
- Weekly Explore computes related links on demand, indexes nearby points for pointer input and reuses word cloud layouts. Search prepares its indexes when readers approach the search control.
- The Markdown image hook generates responsive WebP files for large PNG and JPEG images when the site mounts its image directory. See the [image setup](README.md#article-images).
- Dark mode now uses `data-xian-theme` on the document root. The reading position button and its local storage writes have been removed.
