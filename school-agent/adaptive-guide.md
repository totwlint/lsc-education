# 自适应学习计划和练习模块

普通家庭请直接用[广州初三全科学伴](../grade9/README.md)。以下模块供开发者接入本地应用，使用 Node.js 24，无需额外依赖或账号。它们不读取聊天、照片或研究数据库，也不保存学习档案。输入由教师或上层助手从当前作答中归纳。请勿传入身份信息、原卷或学生的原话。

## 示例

在仓库根目录以 ES 模块运行。下列数据为虚构示例。孩子今天有 10 分钟，数学有一步已知结论但漏写依据，英语曾漏看限定条件。

```js
import {recommend, practiceFor, compareMarks} from './school-agent/adaptive.mjs'

const goals = [
  {subject:'数学', aim:'考试迁移', loss:2,
   evidence:[{item:1, form:'原题', result:'依据'}]},
  {subject:'英语', loss:1,
   evidence:[{item:2, form:'原题', result:'审题'}]}
]
const first = recommend({minutes:10, goals})
console.log(first.steps, first.actions)

// 订正后按实际剩余时间重新安排。沿用原题序号。
goals[0].evidence.push({item:1, form:'订正', result:'提示完成'})
const second = recommend({minutes:8, goals})
console.log(second.steps, practiceFor(second))

// 只在分值、难度、范围和评分口径可比时计算实测差值。
console.log(compareMarks({before:94, after:98, outOf:120, target:100, comparable:true}))
```

每个目标只对应一个具体技能。返回的 id 按输入顺序从 1 开始。actions 给出下一步，steps 给出本轮时间安排，unfinished 是放不下的部分。收到新回答后重算。未给可用时间时只安排一个动作。暂停可传 paused 为 true。

- aim 可用理解、独立运用、考试迁移、保持。intent 可用学习、只核对、讲解、再练、暂停、倾诉、探索。隔次复查时才开启 revisit。
- evidence 按时间排列，item 是临时题序。form 可用原题、订正、新题、迁移、隔次新题。result 可用待辨、跳过、听懂、提示完成、自行订正、独立完成，或已证实的失分原因，如前提、概念、审题、建模、运算、依据、时间。结果不明确时不要猜测。
- 首先考虑真实截止 urgent、必要条件 required、前置关系 prerequisite 及多题重复失误。在所有待办均有同口径扣分依据时，同等条件下用历史扣分 loss 除以本步预计分钟数辅助排序。没有可比依据时省略 loss。任务分钟数可由调用方设置。此规则仅供试用，不代表预计涨分。实际提分效果需要可比测验验证。
- practiceFor 只处理排在首位的验证任务。缺少题型匹配时，返回供上层选题的要求。要生成封闭题，须先确认年级、题型、难度符合目标，再传入第二个参数，例如 `{grade:9,topic:'quadratic',difficulty:1,seed:2,seen:[1]}`。该配置只验证顶点式对称轴。换数字无法证明已能独立建模。详见[练习与核验](practice-guide.md)。

## 验证

在仓库根目录运行以下命令。测试均使用虚构数据。

```sh
node --test school-agent/adaptive.test.mjs school-agent/plan.test.mjs school-agent/practice.test.mjs
```

公开代码包含核验逻辑，勿用于保密考试。文字附件不自动执行这些模块。
