# 项目发布

每次修改通过验收后，默认推送到 `submergepsc/project-decode` 的 `main` 分支，并将同一提交的网页试玩部署到 https://decoder.submergepsc.asia/。发布前记录当前线上版本，发布后核对 GitHub 提交和线上试玩。

运行 `pnpm --filter @decode/web run build:map-playtest` 生成 `apps/web/offline/playtest.html`，将这个单页作为网站的 `index.html` 发布。网页试玩保留 40 关自由进入。
