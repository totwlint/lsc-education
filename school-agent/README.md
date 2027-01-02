# 初中全科学伴 · 广州试用版

当前首选 [6.1 双项目包](https://github.com/totwlint/lsc-education/releases/download/v6.1.0/guangzhou-study-6.1.0-windows.zip)。同一份 Windows 压缩包解压一次，在 Codex 中分别打开“孩子学习”和“家长复盘”。支持七至九年级。家庭档案仍需单独授权。整包限非商业分享，保留项目内开放许可目录及逐条署名。

6.1 通过 focus 操作接入 70 个专项学习目标及 210 道分层题，另附 10 道补充题。维护机用 `python -B -X utf8 school-agent/family/pack.py --v61` 重建。参见[发布说明](https://github.com/totwlint/lsc-education/releases/tag/v6.1.0)。以下 output 链接指维护机本地历史文件。

新增可检索的第三方题面、教材节选和英文单元测验。维护者在本机使用已核对的资料与运行库，按[原文范围及复建说明](evidence/README.md)重建。用 `python -B -X utf8 school-agent/audit/long5/replay.py` 可对已存档的两个原始版本重放 [300 个虚构学生的使用模拟](../output/家庭学伴-5.1.0/300人模拟/模拟反馈与下版优先级.md)。该命令核对两份已验收包的摘要，复用相同的合成情境，不接触真实档案。

## 历史交付与兼容

[5.0 双项目包](../output/家庭学伴-5.0.0/广州学伴-Codex双项目-5.0.0.zip)及其[验收说明](../output/家庭学伴-5.0.0/验收说明.md)保留作历史对照。

**需要复现旧版本时使用 [广州学伴 3.0 双项目包](../output/家庭学伴-3.0.0/广州学伴-Codex双项目-3.0.0.zip)。** 完整解压，分别将“孩子学习”和“家长复盘”作为本地 Codex 项目的主文件夹。先用对话和本地检索，档案按家庭意愿另行启用。见 [使用说明](family/guide-v3.txt)、[当前架构](architecture-v3.md) 和 [验收记录](../output/家庭学伴-3.0.0/验收说明.md)。维护者在具备本地资料和已校验运行库时用 `python -B -X utf8 school-agent/family/pack.py --v3` 重建。下文独立程序及旧纯文本交付用于兼容。

**当前家庭入口为 [2.0.0 单机整合包](../output/家庭学伴-2.0.0/广州家庭学伴-2.0.0.zip)。** 在家庭电脑解压后打开“启动学伴.cmd”。使用说明见 [家庭指南](family/guide.txt)，决策及范围见 [架构记录](architecture-v2.md)。Node.js 24 可在项目根目录运行 `node school-agent/family/cli.mjs`。默认不联网，公开知识点的可选模型只用于教学讲解。请先运行下方测试，将 nodejs.org 的 v24.24.0 官方 node-v24.24.0-win-x64.zip 放入项目 tmp 目录，在本机具备完整资料库及已核验 1.0 听力材料时用 `python -B -X utf8 school-agent/family/pack.py` 构建。只发布列入清单的公共索引和程序，不含个人数据。对话、档案、备份都不应进 Git。

## 保留的 1.0 兼容入口

核心目标是在可用时间内提高实际考试得分。按孩子的失分证据调整计划，以可比测验复核。对话交付，无网页、无远端服务。见项目根目录 AGENTS.md。首次试用可选一个入口。

- **另一台设备**　在平台、账号和年龄条件允许的情况下，只传 [1.0.0 学生单文件](../output/初三全科学伴-1.0.0/学生版-只传这份.txt)，配一句“按附件陪我学，我想看看这道题为什么丢分。先看我的做法”。也可以复制全文。短消息替代方案用 [03](../output/初三全科学伴-1.0.0/03-一条消息启动.txt)，后续由模型自行出题。
- **家长带练**　[02](../output/初三全科学伴-1.0.0/02-家长带练与试用说明.txt) 包含全科题、分步提示和参考答案，家长单独保留，无网络也能用。OpenAI 支持地区、年龄和家长许可要求见文件开头。仅用脱敏材料。
- **本项目内**　直接说“开始亲子试用”或发具体材料。执行方式见 [本地助手操作说明](operations.md)。本地工具与跨设备对话都不要求填写学习档案。

- **家长自选的本机档案**　[本机档案工具](../output/初三全科学伴-1.0.0/本机档案工具-1.0.0.zip) 按监护人授权建立。用 [使用说明](profile/README.md) 中的演示可先查看虚构记录。可用本机练习命令 study 衔接日常答题，或由可信本机助手按授权记录校内表现。不上传工具包或档案，也不默认开启旧版记录。

## 学生怎么接着学

第一句直接说今天的问题。说“就看这一行”“然后呢”“先停”“明天接着来”即可。只在需要跨次继续时留一行进度，不写答案或易错提醒。先有独立表现，隔天在未见题上再次独立做到，才有保持证据。提分还要用可比的真实测验核实。

学生文件已经包含分件版 01、04 的内容与 12 科 16 个目标的 48 道开放材料练习。默认从学生的问题开始，固定材料只作候选。没有匹配或已经做过的题，按当前要求另选。可选的 [英语听力](listening/README.md) 由本机合成，音频和题纸可脱网使用。学生包与家庭包均带独立题纸和四段录音，核对稿只交给家长。

## 本地资料

在本机按需调用 [本地资料库](evidence/README.md)。另一台设备可把 [04 随身资料](../output/初三全科/04-广州初三随身资料.txt) 与 01 一起使用。04 含分科要求、政策摘要和可选的 50 道练习，仅为静态资料。

## 版本边界

学生版从当前目标和原答入手，按证据补缺、独立验证或停止。广州初三是资料重点。只有明确选择“全科体验”才轮换学科。01 和 03 不含固定题组。04 收录校园节 12 组 24 个学习任务与 26 道分科练习，按需选用。政策、计分规则和命题评析按年份使用。普通聊天依据文字指引执行，无法直接调用本机程序。

本机用 [journey.mjs](journey.mjs) 联动证据、独立验证与匿名续学，用 [adaptive.mjs](adaptive.mjs) 按证据和剩余时间重排任务。调用及限制见 [操作说明](operations.md)。项目端另有 [练习引擎](practice-guide.md)、[政策工具](policy-guide.md)、[长期家庭档案](profile/README.md) 和 plan.mjs。session.mjs 是可选离线文字练习，可选学科、答题、提示、换题、调难度、复盘。它只核对数值或选项，题目不同于对话里的校园节题。直接运行 session.mjs 退出不保存。加密档案工具需主动授权并在本机解锁，支持手动传递加密备份。没有远端账号、自动跨设备同步、学校接口或正式考试评分能力。

## 维护与验证

在项目根目录使用 Node.js 24 和 Python 3 标准库。构建只读本目录与广州政策索引，不运行修改旧试用页的构建流程。

    node school-agent/build.mjs
    node --test --test-reporter=spec "school-agent/*.test.mjs" "school-agent/audit/*.test.mjs"
    python -B -X utf8 school-agent/audit/v1-replay.py
    node school-agent/audit/long-year.mjs
    python school-agent/release.py
    node school-agent/session.mjs --demo

大版本重放需要原始冻结样本、证据索引和 0.3.0 的历史结果，输出到 output/大版本验收。保留原始判据，并列出复核差异。授权测试使用临时目录与合成数据。不要用旧版 verify-trial.py 或 wide-baseline.py 覆盖原始结果。打包前先按 listening/README.md 准备配套录音，使用 release.py 分别核验学生包、家庭包和本机档案工具。

重建所需源文件为 transfer.mjs、transfer.jsonl、coach.md、rounds.jsonl、short.txt、parent.txt、evidence 下的 portable.mjs、subjects.jsonl、exercises.jsonl、sources.jsonl 及 ../guangzhou-policy 的 index.jsonl 与 rules.jsonl。政策工具另需 events.jsonl 和 panyu-diff.json。题库一行一组，id 稳定。更新先改源，再构建，测试，最后重新打包。发布脚本分别按清单生成 [1.0.0 学生包](../output/初三全科学伴-1.0.0/学生试用包-1.0.0.zip) 和家庭包，另保留分件版兼容入口。逐字比对学生文件和源码，隔离答案与家长材料。含 02 的包不交给学生。听力按 listening/README.md 单独重建。

测试含原始题目与家长版隔离、题型核验、跨科恢复、计划预算、政策届别、隐私边界、命令行以及临时目录中的授权、去重、复习和撤回。自动化无法验证所有真实聊天行为。旧版校园节情境的人工模拟记录见 [试用验收](rehearsal.md)。

