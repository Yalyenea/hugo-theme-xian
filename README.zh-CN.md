# Xian · 弦

[English](README.md) · [示例站](exampleSite/) · [MIT 许可](LICENSE.md)

弦是一个面向双语博客和周刊的 Hugo 主题。读者可以切换摘要和紧凑列表，按 `/` 搜索文章与外链，或通过球面地图、词云、列表和时光视图浏览历期周刊。按 `?` 查看快捷键。

在窄屏上，将鼠标移到文章右侧的短线上，或轻触短线，即可展开目录。线条长短表示标题层级，颜色较深的线条标记当前章节。

![Xian 示例首页](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/screenshot.png)

| 深色模式 | 移动端 |
| --- | --- |
| ![深色周刊列表](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/dark.png) | ![移动端首页](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/mobile.png) |

## 本地预览

准备 Hugo Extended 0.171.2 或更新版本、Node.js 24、npm、[uv](https://docs.astral.sh/uv/) 和 [just](https://just.systems/)。

```sh
git clone https://github.com/Yalyenea/hugo-theme-xian.git
cd hugo-theme-xian
just dev
```

打开 [本地首页](http://127.0.0.1:1313/)。修改后重新运行 `just dev`，可用 `just dev 1315` 切换端口。

鼠标靠近首页曲线时，线条会跟着轻轻移动。点一下可以拨弦，左右拖动改变方向，上下拖动改变振幅，松手后回弹。点击站名末尾的句点，换一个随机图案。

上下拖动页眉上的波形后松手，站名和导航会随弦一起回弹。点击最右侧的太阳或月亮切换明暗，点击它上方的圆点展开配色选择器。用方向键浏览，按 Enter 确认或 Esc 取消。

## 创建站点

在空目录中添加主题子模块，复制示例内容和配置。

```sh
git init
git submodule add https://github.com/Yalyenea/hugo-theme-xian.git themes/xian
cp -R themes/xian/exampleSite/content themes/xian/exampleSite/data .
cp themes/xian/exampleSite/hugo.toml .
```

在 `hugo.toml` 中修改 `baseURL`、`title`、作者和简介。替换示例文章和项目后，在站点根目录构建。

```sh
uv run themes/xian/scripts/build_weekly_index.py
hugo --cleanDestinationDir --minify
npx -y pagefind@1.5.2 --site public
uv run python -m http.server 1313 --bind 127.0.0.1 --directory public
```

如需自定义搜索索引目录，将 `params.pagefindDir` 设为与 Pagefind 的 `--output-subdir` 相同的值。默认目录为 `pagefind`。

部署 `public/` 中的文件。CI 需要检出子模块，重新克隆站点后运行 `git submodule update --init`。

## 写作与配置

在 `hugo.toml` 中设置 `params.homeFooter = ["river", "ink", "strings", "snow", "stars", "wheat"]` 即可启用首页画廊。如需环境声，为每个启用的场景准备 `assets/ambience/<场景名>.mp3`，并在 `data/ambience.toml` 中逐项填写名称，例如 `river = { cn = "江月小舟", en = "A Boat in the Moonlight" }`。全站顶栏都能控制播放，读者主动点击后才加载声音。

示例站的中文首页在 `/`，英文首页在 `/en/`。下表路径相对于 `content/cn/` 或 `content/en/`。

| 源文件 | 写法 |
| --- | --- |
| `posts/*.md` | 填写标题、日期和一句话摘要。 |
| `weekly/1.md` | 中英文使用相同的数字文件名和 `translationKey`，按小标题整理 Markdown 链接。同一列表项中的相关链接会在发现页一起显示。 |
| `weekly/explore/_index.md` | 发现页索引至少需要一条已发布的外链。只写博客时，可移除两种语言的 `weekly/` 目录并跳过 Python 索引步骤。 |
| `search.md` | 每种语言保留一个搜索页。Pagefind 在 Hugo 构建后索引 HTML。 |

- **项目**维护在 [data/projects.toml](exampleSite/data/projects.toml)，填写名称和双语简介（支持行内 Markdown 链接）。可用 `url` 添加网址，用 `icon`、`cover` 配图，用 Hugo 内容路径关联文章，如 `article = "/posts/rhythm"`。技术标签支持纯文本和链接，如 `tags = ["Go", { name = "Hugo", url = "https://gohugo.io/" }]`。
- **RSS** 按语言为首页、博客和周刊提供全文订阅。
- **阅读设置**适用于 `params.mainSections` 中的文章。点击日期旁的 **Aa**，在原处调整字号、正文宽度和行距。浏览器会记住偏好，点击回转箭头可恢复默认值。
- **PDF 预览**需要设置 `params.publishPDF = true`。在站点根目录运行 Hugo 后，用 `uv run themes/xian/scripts/build_pdfs.py` 为 `public/` 下的文章生成带分级书签和页码的 PDF。本地构建使用 Ardia CLI，GitHub Actions 构建时需通过 `uv run --with playwright` 运行脚本，并预装 Chromium 和中文字体。点击日期旁的打印机图标打开 PDF，按 ⌘P 或 Ctrl+P 可自定义打印。
- **阅读交互**支持点击插图放大、悬停或轻触脚注编号预览，以及点击公式复制 LaTeX。Weekly 会淡化浏览器已标记为访问过的链接。
- **段落排版**随字体和栏宽调整。Good Rag 会在滚动时提前排好附近的段落，选中的段落等取消选择后再重新排版。复制时保留原文空格，打印时按纸张宽度换行。
- **字标** 在 `hugo.toml` 中将 `params.wordmarkIcon` 设为正方形图片路径 (如 `"/favicon.svg"`)，即可替换页眉和首页大标题末尾的句点。点击大标题旁的图标可变换弦的形状。
- **邮件反馈**在 `hugo.toml` 中设置 `params.feedbackEmail` 后显示在博客文章末尾。Weekly 不显示该入口。
- **公式**排版通过 `math = true` 启用，从 jsDelivr 加载 KaTeX。`pseudo` 代码块会自动启用算法和公式排版。主题先解析全文编号和交叉引用，再按阅读位置渲染公式。打印时渲染全文。开启 `math = true` 后，标题中的行内公式也会用于生成锚点。需要自定义 ID 时可写成 `## Why Divide by $n-1$? {#sample-variance}`。
- **Obsidian 语法**支持行尾与独立 `^block-id` 锚点、双链（`[[文章]]`、`[[#标题]]`、`[[文章#^block-id|别名]]`）、标准 Markdown `#^block-id` 链接、块与章节嵌入（`![[...]]`）、`==高亮==` 和 `%%注释%%`。点击块链接会平滑滚动、自动展开外层折叠提示块并短暂淡色高亮目标块。
- **Markdown** 源文件默认不公开。开启 `params.publishMarkdown` 后，文章源码和完整文件头都会公开。

### 正文图片

如需为 `static/images/` 中的图片生成响应式版本，在站点的 `hugo.toml` 添加挂载配置。

```toml
[[module.mounts]]
source = "static/images"
target = "assets/images"
```

Markdown 中仍写 `![说明](/images/example.png)`。宽度超过 720 像素的 PNG 和 JPEG 会生成 720 像素和至多 1440 像素宽的 WebP，原图地址保留。直接写在 HTML 中的 `<img>` 不经过这个渲染钩子。

## 自定义主题

在站点内用相同的相对路径覆盖主题文件。深色模式选择器为 `:root[data-xian-theme="dark"]`。颜色和字体见 [tokens.css](assets/css/tokens.css)。[generate_signal.py](scripts/generate_signal.py) 生成静态曲线，[signal-play.js](assets/js/signal-play.js) 处理首页交互，修改曲线参数时需保持两处一致。

弦源自 [Yinyang yfff](https://github.com/Yalyenea/hugo-theme-yinyang-yfff)，[MIT 许可](LICENSE.md) 保留了 [YinYang](https://github.com/joway/hugo-theme-yinyang) 的原始声明。
