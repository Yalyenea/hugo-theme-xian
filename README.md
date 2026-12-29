# Xian · 弦

[中文说明](README.zh-CN.md) · [Example site](exampleSite/) · [MIT](LICENSE.md)

Xian is a Hugo theme for bilingual blogs and weekly reading. Switch between summaries and compact lists, search posts and links with `/`, or explore past issues through a globe, word cloud, list or timeline. Press `?` for keyboard shortcuts.

On narrow screens, hover over or tap the short lines on the right to open the article outline. Longer lines mark parent sections. The darker line tracks the current section.

![Xian home page with signal curves, blog posts and weekly issues](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/screenshot.png)

| Dark mode | Mobile |
| --- | --- |
| ![Weekly archive in dark mode](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/dark.png) | ![Mobile home page](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/mobile.png) |

## Try the example

Use Hugo Extended 0.171.2 or later, Node.js 24 with npm, [uv](https://docs.astral.sh/uv/) and [just](https://just.systems/).

```sh
git clone https://github.com/Yalyenea/hugo-theme-xian.git
cd hugo-theme-xian
just dev
```

Open [the home page](http://127.0.0.1:1313/). Rerun `just dev` after edits, or use `just dev 1315` for another port.

Xian (弦) means “string.” Hover over the curves to pull them gently, or tap to pluck them. Drag horizontally to steer the curves and vertically to change their amplitude. Release to let them spring back. Click the period after the site title for a new pattern.

Drag the waveform in the header and release it to pluck the string. The sun or moon switches light and dark modes. Click the bead above it to open the palette picker. Use the arrow keys to browse, Enter to confirm or Escape to cancel.

## Start a site

In an empty directory, add the theme as a submodule and copy the example.

```sh
git init
git submodule add https://github.com/Yalyenea/hugo-theme-xian.git themes/xian
cp -R themes/xian/exampleSite/content themes/xian/exampleSite/data .
cp themes/xian/exampleSite/hugo.toml .
```

Edit `baseURL`, `title`, author and descriptions in `hugo.toml`. Replace the example content and projects, then build from your site root.

```sh
uv run themes/xian/scripts/build_weekly_index.py
hugo --cleanDestinationDir --minify
npx -y pagefind@1.5.2 --site public
uv run python -m http.server 1313 --bind 127.0.0.1 --directory public
```

For a custom search bundle directory, set `params.pagefindDir` to the same value you pass to Pagefind with `--output-subdir`. The default is `pagefind`.

Deploy the contents of `public/`. Enable submodule checkout in CI and run `git submodule update --init` after cloning the site.

## Content and settings

Set `params.homeFooter = ["river", "ink", "strings", "snow", "stars", "wheat"]` in `hugo.toml` to enable the homepage gallery. For optional sound, provide an MP3 at `assets/ambience/<scene>.mp3` for each enabled scene and add matching entries such as `river = { cn = "江月小舟", en = "A Boat in the Moonlight" }` to `data/ambience.toml`. The sound control appears site-wide. Audio loads only on request.

The example serves Chinese at `/` and English at `/en/`. Paths below are relative to `content/cn/` or `content/en/`.

| Source | What to include |
| --- | --- |
| `posts/*.md` | A title, date and short summary. |
| `weekly/1.md` | Matching issue numbers and `translationKey` values across languages. Group links under headings. Keep related links in the same list item so Explore shows them together. |
| `weekly/explore/_index.md` | The Python indexer needs at least one published external link. For a blog without Weekly, omit both `weekly/` directories and skip the indexer. |
| `search.md` | Keep one search page per language. Pagefind indexes the HTML after Hugo builds it. |

- **Projects** live in [data/projects.toml](exampleSite/data/projects.toml). Give each item a name and localized descriptions (inline Markdown links are supported). Add `url`, `icon`, `cover` or a Hugo page reference such as `article = "/posts/rhythm"` as needed. Tags accept text and links, as in `tags = ["Go", { name = "Hugo", url = "https://gohugo.io/" }]`.
- **RSS** includes full feeds for Home, Blog and Weekly in each language.
- **Reading settings** are available on articles in `params.mainSections`. Select **Aa** beside the date to adjust font size, text width and line height in place. The browser remembers these preferences. The reset arrow restores the defaults.
- **PDF preview** requires `params.publishPDF = true`. After building with Hugo, run `uv run themes/xian/scripts/build_pdfs.py` from the site root to generate PDFs with nested bookmarks and page numbers in `public/`. Local builds use the Ardia CLI. On GitHub Actions, install Chromium and CJK fonts and run the script with `uv run --with playwright`. Select the printer icon beside the date to open the PDF. Use ⌘P or Ctrl+P on the article page for custom print settings.
- **Reading tools** let you enlarge illustrations, preview footnotes on hover or tap, and click an equation to copy LaTeX. Weekly dims links the browser marks as visited.
- **Paragraph layout** adapts to the font and column width. Good Rag prepares nearby paragraphs as you scroll and waits until you clear a text selection before reflowing that passage. Copied text keeps its original spaces, and printed text wraps to the paper width.
- **Wordmark** — Set `params.wordmarkIcon` to a square image path such as `"/favicon.svg"` to replace the period in the header and homepage title. Click the icon in the title to shuffle the signal.
- **Feedback** appears below blog posts when you set `params.feedbackEmail` in `hugo.toml`. Weekly issues omit the link.
- **Math** uses KaTeX from jsDelivr when `math = true`. A fenced `pseudo` block enables algorithm and math rendering automatically. Xian resolves equation references across the article, renders formulas near the viewport and renders the full article for printing. On pages with `math = true`, heading IDs include inline math. For a custom ID, write `## Why Divide by $n-1$? {#sample-variance}`.
- **Obsidian syntax** supports `^block-id` anchors (inline or after a blank line), wikilinks (`[[Page]]`, `[[#Heading]]`, `[[Page#^block-id|Alias]]`), standard Markdown `#^block-id` links, block and section embeds (`![[...]]`), `==highlights==` and `%%comments%%`. Clicking a block link scrolls smoothly, opens enclosing collapsed callouts and flashes a subtle highlight.
- **Markdown** publication is off by default. Enabling `params.publishMarkdown` exposes the complete source of articles, including front matter.

### Article images

To generate responsive images from `static/images/`, add this mount to the site's `hugo.toml`.

```toml
[[module.mounts]]
source = "static/images"
target = "assets/images"
```

Keep using Markdown such as `![Description](/images/example.png)`. For PNG and JPEG images wider than 720 pixels, Hugo generates WebP variants at 720 pixels and up to 1440 pixels wide. Original URLs stay available. Raw HTML `<img>` tags bypass the Markdown hook.

## Customization

Override theme files at the same relative paths in your site. [tokens.css](assets/css/tokens.css) defines colors and fonts. Use `:root[data-xian-theme="dark"]` for dark mode. [generate_signal.py](scripts/generate_signal.py) draws the static curves and [signal-play.js](assets/js/signal-play.js) animates them on the home page. Keep their curve parameters in sync.

Xian grew out of [Yinyang yfff](https://github.com/Yalyenea/hugo-theme-yinyang-yfff), a fork of [YinYang](https://github.com/joway/hugo-theme-yinyang). The [MIT license](LICENSE.md) retains the original notice.
