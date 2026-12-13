# PROJECT : DECODE / 解码协议

四章 40 关的中英双语离线解谜游戏。沿原来的互动地图探索，跟随右侧主线信号推进剧情；12 个主线任务以外的关卡均可跳过。新手版提供开场简报、逐关操作说明和独立示例。

[网页版地图试玩](https://decoder.submergepsc.asia/) · 友情链接：[LINUX DO](https://linux.do/)

## 快速开始

开发环境：Node.js 24.19.0、pnpm 11.25.0。先安装根工作区并构建共享包：

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @decode/web run build:local-debug
```

用桌面 Chrome 直接打开构建产生的单页，不需要服务器。

地图试玩版：另运行 `pnpm --filter @decode/web run build:map-playtest`，打开 `apps/web/offline/playtest.html`。可以沿原地图推进主线，也可从地图上的「试玩跳关」直接进入任意一关。跳关不计入主线，刷新后试玩进度清空。

| 入口 | 用途 |
| --- | --- |
| `apps/web/offline/guided.html` | 新手版。保留地图、分章存档和免费讲解。 |
| `apps/web/offline/zero.html` | 四章剧情版，可切换章节。 |
| `apps/web/offline/debug.html` | 独立试玩。可直接选 P01–P40，支持编号搜索，不读取剧情存档，刷新清空本页测试状态。 |
| `apps/web/offline/challenge.html` | 可复现种子的三类随机挑战。 |
| `apps/web/offline/workbench.html` | 离线数据流工作台。 |
| `apps/web/offline/evidence.html` | 证据室，可导入玩家主动导出的章节备份。 |

`pnpm dev` 和 `pnpm preview` 提供本机开发与生产预览。调试版需使用上面的独立构建命令，不在正式导航与生产站点中。剧情和新手存档分开，换设备前可按章节导出备份。不要提交用户存档、密钥或生成文件。

## 测试与源码

- `apps/web/src`：章节、设备及交互。正式规则和判定与地图表现分开。
- `packages/core`、`packages/puzzle-sdk`：确定性状态及设备注册。
- `prototype/src` 与 `fixtures`：早期试玩和共用关卡素材。正式工程会引用部分原型源码，勿删。独立运行原型前需在 `prototype` 中单独安装依赖。
- `pnpm --filter @decode/web run test:seeds`：3 个模板各 103 个种子复验。
- `tests/guided`：浏览器回归，须另备可由 Node 解析的 Playwright 和桌面 Chrome。Windows 可在上述构建后执行 `node tests/guided/debug.cjs` 验证 40 关入口，`node tests/guided/route.cjs` 验证四章主线和双语引导。
- [故事与区域](docs/01-WORLD-STORY.md)、[SDK 设计](docs/04-PUZZLE-SDK.md)、[验收方案](docs/11-TEST-ACCEPTANCE.md) 是规划材料，未实现项目不代表当前功能。

仓库只收录构建需要的源码、依赖锁、测试及相关文档，不包含本地浏览器数据、依赖目录或可再生构建产物。
