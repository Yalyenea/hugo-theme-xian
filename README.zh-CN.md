# Xian · 弦

[English](https://github.com/Yalyenea/hugo-theme-xian/blob/main/README.md) · [示例站](https://github.com/Yalyenea/hugo-theme-xian/tree/main/exampleSite) · [MIT 许可](https://github.com/Yalyenea/hugo-theme-xian/blob/main/LICENSE.md)

弦 · 漫游于文字与思想之间。

Xian 是一个面向双语博客和周刊的极简 Hugo 主题。读者可以在摘要和紧凑列表之间切换，搜索文章与外链，也可以通过地图、词云和列表浏览历期周刊。

![Xian 示例首页](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/screenshot.png)

## 阅读界面

| 深色模式 | 移动端 |
| --- | --- |
| ![深色周刊列表](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/dark.png) | ![移动端首页](https://raw.githubusercontent.com/Yalyenea/hugo-theme-xian/main/images/mobile.png) |

## 本地预览

准备 Hugo Extended 0.171.2 或更新版本、Node.js 24、npm、[uv](https://docs.astral.sh/uv/) 和 [just](https://just.systems/)。首次构建会下载索引和搜索依赖。

```sh
git clone https://github.com/Yalyenea/hugo-theme-xian.git
cd hugo-theme-xian
just dev
```

打开 [本地预览](http://127.0.0.1:1313/)，按 `/` 搜索，按 `?` 查看快捷键。可以用 `just dev 1315` 指定端口。修改内容后重新运行命令。

## 创建自己的站点

在空目录执行以下命令。

```sh
git init
git submodule add https://github.com/Yalyenea/hugo-theme-xian.git themes/xian
git -C themes/xian checkout v1.1.0
git add themes/xian
cp -R themes/xian/exampleSite/content themes/xian/exampleSite/data .
cp themes/xian/exampleSite/hugo.toml .
```

在 `hugo.toml` 修改域名、站名、作者和简介。替换示例文章与项目后，在站点根目录构建。

```sh
uv run themes/xian/scripts/build_weekly_index.py
hugo --cleanDestinationDir --minify
npx -y pagefind@1.5.2 --site public
uv run python -m http.server 1313 --bind 127.0.0.1 --directory public
```

部署 `public/` 里的文件。CI 需要检出子模块，重新克隆站点时运行 `git submodule update --init`。

## 写作与配置

- 博客文章放进 `content/cn/posts/` 和 `content/en/posts/`。设置标题、日期和一句话简介。
- 周刊使用 `content/{cn,en}/weekly/1.md` 这样的数字文件名，两种语言的期号和 `translationKey` 保持一致。
- 发现页按小标题整理周刊里的 Markdown 链接。启用时至少需要一条已发布的外链。只写博客时可移除两个语言目录下的 `weekly/` 并跳过 Python 索引步骤。
- 项目在 `data/projects.toml` 里手动维护。可用 `icon` 和 `cover` 配图，用 `article = "/posts/rhythm"` 关联文章。
- 各语言保留 `search.md`，在 Hugo 构建后运行 Pagefind。首页、博客和周刊分别提供全文 RSS。
- 文章设置 `math = true` 时从 jsDelivr 加载 KaTeX。`pseudo` 代码块自动启用算法和公式排版。
- 默认关闭 Markdown 源文件发布。开启 `params.publishMarkdown = true` 会公开页面源文件及完整的文件头，请先检查元数据。

颜色和字体在 [tokens.css](https://github.com/Yalyenea/hugo-theme-xian/blob/main/assets/css/tokens.css) 中定义。自定义时可以在站点内用相同相对路径覆盖主题文件。首页曲线由 [generate_signal.py](https://github.com/Yalyenea/hugo-theme-xian/blob/main/scripts/generate_signal.py) 生成。

Xian 从 [Yinyang yfff](https://github.com/Yalyenea/hugo-theme-yinyang-yfff) 演化而来，保留了 [YinYang](https://github.com/joway/hugo-theme-yinyang) 的原始许可声明。
