# 独立参考样例

运行 `python verify_reference.py`，将穷举/计算 P01、P02、P04 的合法结果并输出 JSON。P01 的 8×8 矩阵重新由正确七位 ASCII 和偶校验构造，避免早期对话示例矩阵不一致；只验证字符恢复，虚拟 Vim 操作须在实际 TS 实现中另测。P02 采用四个尾部零补位、帧首 F 哨兵与五次移动、两位校验；通过穷举行列和候选验证唯一性。P04 验证两种合法布尔输入。JSON 含解答，仅供开发测试，不直接显示给玩家。

其余 37 题在关卡目录提供最小正反测试向量，尚未实现完整 fixture/solver，不应宣称已通过全部关卡验证。正式实现必须按 11-TEST-ACCEPTANCE 补齐。

## P0 试玩

P03 新增固定灯阵和正反测试素材。试玩的 P01、P02、P03 TypeScript 规则测试在项目目录的 prototype/tests/，可在 prototype/ 中运行 pnpm run test。上文记载的是原开发文档包内 Python 参考样例的范围。
