# 04 谜题 SDK、生成与验证

## 1. 核心契约（TypeScript 设计草案）

```ts
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Difficulty = 'D0'|'D1'|'D2'|'D3'|'D4'|'D5'|'D6'|'D7';
export type Profile = readonly [number,number,number,number,number,number,number,number];
export type Localized = { zh: string; en: string };
export type Answer = { kind:'text'; value:string } | { kind:'state'; value:Json };
export type SolveStatus = 'UNSAT'|'UNIQUE'|'MULTIPLE'|'SAT'|'UNKNOWN'|'TIMEOUT';
export interface SolveResult<A> { status:SolveStatus; witnesses:A[]; complete:boolean; explored:number; reason?:string }
export interface Budget { maxNodes:number; deadlineMs:number; signal:AbortSignal }
export interface ValidationResult { ok:boolean; code:string; feedbackKey:string; args?:Record<string,Json> }
export interface Context { seed:number; tick:number; rng:()=>number }
export interface PuzzleMeta {
  id:string; type:string; title:Localized; difficulty:Difficulty; profile:Profile;
  required:boolean; knowledgeIds:string[]; ruleArchiveIds:string[]; solutionPolicy:'unique'|'multiple'|'any';
}
export interface PuzzleModule<S extends Json, A extends Json, P extends Json> {
  meta:PuzzleMeta;
  parseParams(raw:unknown):P;
  initialize(params:P,ctx:Context):S;
  parseAction(raw:unknown):A;
  reduce(state:Readonly<S>,action:A,ctx:Context):{state:S; cost:Record<string,number>};
  validate(initial:Readonly<S>,state:Readonly<S>,answer:Answer):ValidationResult;
  solve(initial:Readonly<S>,budget:Budget):Promise<SolveResult<Answer>>;
  generate?(params:P,ctx:Context,budget:Budget):Promise<S>;
  getHint(initial:Readonly<S>,state:Readonly<S>,level:1|2|3|4|5|6):Localized;
  canonicalize(answer:Answer):string;
  parseState(raw:unknown):S;
}
export interface PuzzleRegistry {
  register(module: PuzzleModule<any,any,any>):void; // 边界处擦除泛型，模块内部仍严格类型
  get(id:string):PuzzleModule<any,any,any>;
  list():PuzzleMeta[];
}
```

SDK 负责规则而非 UI；适配器负责 React/Phaser 渲染、交互。实际实现应避免在业务逻辑中传播 any，可使用异构包装与运行时 schema。每个模块通过 Zod 或同等机制解析参数、动作、答案和存档。id 稳定不可复用；规则指纹用于旧存档安全重置，不保留旧关卡版本运行器。

## 2. 实例与流程

`PuzzleDefinition`（配置）含 id、type、区域、目标、ruleArchiveIds、params、难度、前置任务、奖励、解锁、预算、种子策略、提示。`PuzzleInstance` 含 instanceId、definitionId、definitionHash、seed、initialState、state、tick、attempts、hintLevel、status、replayCursor。内容加载时先检查配置与依赖，再注册类型；实例创建后保存 seed 与初始状态，重置不重新随机。

| 函数 | 输入 | 输出/副作用 |
|---|---|---|
| createInstance | id, seed, params | 校验/生成/求解/独立验证后实例；失败不入场 |
| dispatchAction | instanceId, action | reducer、资源事务、追加日志、自动存档；非法不改变状态 |
| submitAnswer | instanceId, answer | 标准化→验证→错误计数/反馈或原子结算 |
| requestHint | instanceId, level | 解锁相邻等级、扣 CU、记录最高级；已解锁可免费重读 |
| resetInstance | instanceId | 还原初始状态与 seed，挑战计分不因回退清除 |
| seekReplay | instanceId, cursor | 从快照重演到指定动作；不重复发奖 |
| regenerate | definitionId, newSeed | 新 instanceId；所有生成门禁重新执行 |
| settleReward | instanceId, objectiveId | 事务式幂等，以奖励 ledger 去重 |

状态：CREATING → READY → ACTIVE → SOLVED / ASSISTED / SKIPPED；非法操作留在 ACTIVE；回退改变可编辑状态而非已发放的全局奖励。已完成题重玩建立新实例；剧情一次性奖励以 definitionId 去重，挑战奖励独立有限策略。

## 3. 随机生成门禁

确定性 PRNG（如固定实现的 xorshift32，非安全用途），禁止 Math.random 或当前时间参与同 seed 的谜题；规范 seed 为非零 uint32。生成器用可达状态反推谜面优先，求解器与验证器不得共用全部核心判断逻辑，防止同源错误。允许非可逆约束时必须补充信息或接受全部合法解。

1. 校验参数与运行预算；产生候选（最大尝试次数暂定 20）。
2. solver 在 Worker 中求解；每个 witness 必须由 validator 独立复验。解的定义按 canonicalize（同义格式不算不同解）；若为路径问题需指定端点、长度或等价类，避免无限循环产生无限解。
3. UNIQUE 必须证明穷尽或阻断第一解后二次 UNSAT；MULTIPLE 至少两份不同合法见证；SAT 只有存在性；UNSAT 需要完成证明。UNKNOWN/TIMEOUT 不得当作无解或唯一。
4. 自动入场：预期 unique 只接受 UNIQUE；预期 multiple 只接受 MULTIPLE；预期 any 可接受已验证的 UNIQUE/MULTIPLE，若仅 SAT 则不满足本项目对随机关卡解数量分类的要求，拒绝自动发布。所有生成实例要求确定唯一/多解。
5. 超时、取消、无解、分类未知、参数不符时换 seed 或选择经过验证的固定备用实例，明确提示。不得默默生成未经验证的题。

`SolverRegistry` 注册 BFS/DFS/回溯/约束传播/GF(2)/拓扑排序/图搜索等；适配各模块专用 solver；通用框架仅统一预算、取消、结果和测试接口。Worker 请求带 requestId、type、payload、deadline；返回 progress/result/error；取消时协作取消或 terminate 并重新建立 Worker。旧响应不能覆盖新关卡。

## 4. 设计规范

目标明确、规则完整、知识不直接暴露（简单题或中后级提示例外）；自然关联；允许多解并验全部；至少存在一个合法结果；尽可能可逆；不可逆步骤不靠猜测；提供有推理价值的错误码但避免直接泄露全部答案；少量冗余和公平误导；固定题和随机题均需正反例；手工可解优先；外部工具合法；无真实漏洞利用、无未授权操作。关卡规模灵活；串行/并行/网状支持，但依赖图默认 DAG，循环仅限有退出条件的状态机。文本提交为主，动态机关可自动验证最终状态。编程挑战可按答案、测试用例、效率不同类型验证，V1 不运行不可信任意代码；效率题用受限 DSL、工作台或操作成本计数。

## 5. 难度与反馈

八维 0–10：知识深度、广度、逻辑、信息、算法、规则关联、操作、跨关卡。初始权重 .12/.08/.22/.15/.12/.15/.06/.10；D=min(7,floor(weightedScore*0.8))。初始档位由设计者校准；极端单维可以人工调整并记录理由。所有题入场前显示等级与八维图，不显示预计时间。部分题提供难度变体，玩家自选。错误码例：FORMAT、OUT_OF_RANGE、RULE_VIOLATION、CHECKSUM、INCOMPLETE、RESOURCE_LIMIT、OK；返回适量参数和本地化文案。普通题提交次数不限；挑战错误计数不能通过回滚清零。
