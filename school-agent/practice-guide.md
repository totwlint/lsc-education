# 本地练习与核验

供本机上的对话助手调用。使用 Node.js 24.24，在项目根目录执行即可，无需联网、账号或安装依赖。孩子可以直接在对话里说“初三数学，想试试二次函数”，由助手出题、给提示、核验并换一道同类题。另一台设备上的纯对话材料可以单独使用，不会自动调用本机判分器。

## 带练顺序

1. 一次只读出一题的 `prompt`。选择题保留全部选项。允许孩子先讲思路、要提示或跳过。
2. 需要帮助时先给第一个提示，等孩子再试。仍有困难时再给第二个提示。反馈不要提前透露标准答案。
3. 只把最终数值或所选选项交给判分器。`invalid` 表示格式未识别，先帮孩子确认表达，不记错。`incorrect` 时针对反馈再问一句。孩子主动结束就停止。
4. `correct` 说明本次答案匹配。可以请孩子说出依据，再询问是否要独立试一道变式。`next` 会换题，下一次核验要用新题的参数。
5. 本模块不保存学习记录，不接收姓名、学校、班级或联系方式。只有在监护人同意并启用记忆后，才由上层按 `memoryTopic` 记录最少必要信息。无提示做对记 `independent`，有引导后完成记 `guided`，尝试后仍需再试记 `retry`，未尝试记 `skipped`。不要根据一道练习给孩子贴标签。

## 初三可试的十二科

| 学科 | 默认知识点 | 练习内容 |
| --- | --- | --- |
| 数学 | `quadratic` | 二次函数对称轴、区间最值、配方求最值 |
| 语文 | `reading` | 短文细节、表达作用、证据范围 |
| 英语 | `en-passive` | 结合时间线索选择被动语态 |
| 物理 | `ohm` | 欧姆定律纸面计算 |
| 化学 | `atoms` | 读化学式，数单类原子或全部原子 |
| 历史 | `timeline` | 排列史事、区分先后与因果 |
| 道德与法治 | `participation` | 议事、调查样本与公共参与 |
| 体育与健康 | `fairness` | 竞赛争议中的证据与公平 |
| 地理 | `scale` | 地图比例尺复习 |
| 生物学 | `ecology` | 食物链与食物网复习 |
| 信息科技 | `algorithm` | 循环、顺序和条件分支复习 |
| 艺术 | `composition` | 美术构图与视觉重点复习 |

还提供一至九年级的语文、数学、英语小题。年级是试用入口，难度是题内分层，未按学生所在学校的教材和进度校准。题库有限，连续多次换题可能重复。这里只核验封闭题的最终答案，不能自动判作文、推理过程、实验操作、体育动作或任意外部作业。体育与理化均采用纸面情境。

## 命令行验证

```powershell
node school-agent/practice.mjs topics --grade 9
node school-agent/practice.mjs ask --grade 9 --subject 数学
node school-agent/practice.mjs hint --grade 9 --topic quadratic --level 1
node school-agent/practice.mjs check --grade 9 --topic quadratic --answer "m=2"
node school-agent/practice.mjs next --grade 9 --topic quadratic
node school-agent/practice.mjs ask --grade 5 --topic fraction-whole --difficulty 1 --seed 1
node school-agent/practice.mjs check --grade 5 --topic fraction-whole --seed 1 --answer "16 米"
node --test school-agent/practice.test.mjs
```

每条命令只返回一行 JSON。无效配置退出码为 2。学科和知识点可以只填一个，同时填写时须与年级匹配。未指定知识点时按年级、学科选默认题，未指定两者时使用数学。`grade` 范围 1 至 9，`difficulty` 范围 1 至 3，`seed` 范围 0 至 2147483647，后两项默认 1。固定本版代码及这组参数可以复现题目。

CLI 样例只供本机开发验证。实际接入首选函数调用，避免把孩子的原话拼入 shell 命令或命令历史。

## 对话程序接入

```js
import { listTopics, createQuestion, getHint, checkAnswer, nextQuestion } from './school-agent/practice.mjs'

const choices = listTopics({ grade: 9, subject: '数学' })
const q = createQuestion({ grade: 9, topic: 'quadratic', difficulty: 1, seed: 1 })
const readToChild = q.prompt
const onHint = level => getHint(q, level)
const onAnswer = text => checkAnswer(q, text)
const onMore = () => nextQuestion(q)
```

保留完整题目对象再调用核验。`listTopics` 返回 `id`、`name`、`subject`、`grades`、`memoryTopic`。出题结果中 `topic` 对应这个 `id`，出题结果自己的 `id` 是具体题目标识。`getHint` 一次返回一条提示，级别为 1 或 2。`checkAnswer` 返回 `status`、`correct` 和 `feedback`。`nextQuestion` 返回新的公开题目对象。

数值支持整数、有限小数、分数和正带分数，如 `1又1/7`。允许等值分数，不接受近似值代替精确值。单位可省略，写出时须与题意一致。选择题接受 A、B、C 或选项原文。单次输入最多 128 个字符，每段数值最多 12 位。仅解析数值字面量，不解释算式，不执行输入内容。

`bank/` 和测试文件含本地核验所需的答案规则。不要把它们当作孩子端材料发送。公开对象、提示和普通反馈不附参考答案。可读取源码的人仍能看到判分逻辑，反复尝试也可猜出答案，不适合用于保密测评。
