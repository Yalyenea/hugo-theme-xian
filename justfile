default:
    @just --list

build:
    uv run scripts/build_weekly_index.py --source exampleSite
    hugo --source exampleSite --themesDir ../.. --theme "$(basename "$PWD")" --cleanDestinationDir --minify
    npx -y pagefind@1.5.2 --site exampleSite/public

dev port="1313": build
    uv run python -m http.server {{port}} --bind 127.0.0.1 --directory exampleSite/public
