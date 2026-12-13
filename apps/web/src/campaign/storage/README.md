# R01 本地单槽存档

- `loadSave()` 返回当前物理版本号和已解码内容，无档返回 `null`。当最新版损坏且上一份有效时，读回旧内容并标记 `recovered: true`，但仍返回物理版本号；这样后续写入不会误触发版本冲突。
- `saveGame(payload, expectedRevision)` 以 IndexedDB 写事务原子完成比较与写入。无档期望版本为 0；成功返回新版本，同版本多标签仅一个能写入，另一个收到 `Error('CONFLICT')`。不自动覆盖，不写入账号、网络或其他介质。
- `encodeSave` / `decodeSave` 使用 R01 JSON 包格式第 1 版，包大小上限 1 MiB（UTF-8）。CRC32 仅检测意外损坏，不是防篡改。导入者先对 `unknown` 进行战役数据校验，再预览；只有玩家确认后才替换运行中的游戏状态。
- 不可写、数据库被占用、版本/数据损坏等情况由调用者明确告知玩家，并允许内存游玩或 JSON 导出。不要因写入错误重载整个游戏。

项目根执行 `node --test apps/web/src/campaign/storage/codec.test.mjs` 运行编解码测试。若环境提供 Playwright、Chrome 和已构建的独立试玩 HTML，可运行 `node apps/web/src/campaign/storage/chrome-check.cjs` 在隔离的本地离线上下文复测持久化和跨标签并发，不接触个人 Chrome 浏览数据。
