# Changelog

## 2026-12-21

- The homepage flower travels to the reading corner using translation and scale. Its three colours respond to page changes, the theme switch and the header string. Reduced motion disables these effects.
- KaTeX renders nearby equations and releases distant ones. Equation references resolve across the article. Printing renders every equation.
- English paragraph balancing runs near the viewport and pauses during scrolling. Paragraphs with live equations use the browser's line wrapping.
- Weekly Explore computes related links on demand, indexes nearby points for pointer input and reuses word cloud layouts. Search prepares its indexes when readers approach the search control.
- The Markdown image hook generates responsive WebP files for large PNG and JPEG images when the site mounts its image directory. See the [image setup](README.md#article-images).
- Dark mode now uses `data-xian-theme` on the document root. The reading position button and its local storage writes have been removed.
