# 1.0.0 家庭本机学习档案

家长保管这份工具。日常答题不需要填写表格。仅想在另一台设备的普通聊天中试用时，使用学生单文件即可。普通聊天读不到这里的数据库。可以主动带走一条不含姓名、分数或答案的续学提示。不要上传工具包、口令、家长稿、档案或备份。工具包含判题依据。

## 第一次使用

在可信电脑安装 Node.js 24，解压后在含有 school-agent 文件夹的目录打开终端。无需下载模型或安装 npm 包。先看看模拟一次提示、两次独立和下次复习的过程，演示不会建档。

    node school-agent/profile/demo.mjs

只有家长同意且孩子愿意时才执行下面的第一行。A 是本家庭的一个代号，可按孩子分用 A 到 Z。家长在本机隐藏输入区设置独立长口令，至少 12 个字符，可以另设学生只读口令。口令请妥善保存，无法代找。以后每次家长解锁并确认本轮可以记录，执行第二行即可。

    node school-agent/profile/host.mjs enroll A
    node school-agent/profile/host.mjs study A

孩子说“练物理”“给个提示”“讲一下”“换科”“进度”“暂停”“继续”“停”。点名某科时，答对后停在这一科，等孩子决定是否继续。明确说“全科体验”会启用轮换。仅核对可以确定的数值和选项。初三十二科小练习每科只覆盖一个选定题型，不能据此推断整科水平。看到到期提示时，“继续”会衔接可匹配的学科。没有匹配时先选择学科。题干去重只比较本机保存过的题目，题型耗尽会提示换科或换难度。

本轮按题目结束写入。跳过与作答分开记录，错误反馈后改对、使用提示后答对均归为有帮助。直接关掉终端可能丢失正在做的这道题。说“停”会正常结束。需要无记录练习时使用下面的命令。

    node school-agent/session.mjs

## 复习、回看与更正

在个人终端使用，注意屏幕可见范围。报告为供本机助手按需调用的 JSON。有人旁观时不要显示完整历史。学生口令只读学科、宽泛题名、表现和复习日期，不可查看完整档案。

    node school-agent/profile/host.mjs student A
    node school-agent/profile/host.mjs plan A
    node school-agent/profile/host.mjs report A

家长还可调用 history 查看记录、review 按技能回看需复核的题、undo 撤销一条、correct 用相同编号更正、revoke 清空该代号的本机档案。需复核的题包含尚未验证、只听懂或借助提示完成的题，rechecked 表示之后该技能曾有新题独立表现。题号来自工具包的可重建题目，外部作业只保留本地书号、页码和题序等索引，需原材料才能读原文。

报告比较最近 7 天与之前 7 天的实际作答，记录独立、提示、订正、迁移、复习和有依据的错因。迁移与隔日独立可能是同一道题。自述和旧版导入不证明掌握。复习间隔依次为 1、2、4、7 天，是可调整的安排，不会主动发提醒。时间只汇总有记录的分钟。某种讲法后答对的次数不能证明因果。

## 备份及换电脑

在家长私有目录用 backup A 创建一个以 .schoolvault 结尾的新文件，已有同名文件不会覆盖。备份不包含明文口令。首次在另一台电脑恢复，用 restore A 建立空代号并重新授权，可设置新的本机口令。还需输入备份时的家长口令。之后只在一端更新，重新备份、私下传递，再在接收端执行 sync A。

    node school-agent/profile/host.mjs backup A
    node school-agent/profile/host.mjs restore A
    node school-agent/profile/host.mjs sync A

sync 需要两边的口令和确认。接收同一档案的后续版本，同步更正和撤销。重复导入相同版本不增加记录。遇到无关档案、旧版本、两端都修改过或相隔超过 4096 次修订，拒绝覆盖。需要分别检查时可另行授权恢复到一个空代号。加密文件传递依靠家长，没有自动云同步。撤回授权只清除当前代号的本机数据，不会抹掉其他设备、备份、聊天记录或旧库，家长应分别处理。

## 供本机助手接入

助手从授权对话中提取最少的已核实分类，先问清确实缺失的信息。不要让孩子填写结构化表格。有关成绩、教材和外部题目的数据只有在可信本地宿主明确记录时才存在。普通聊天上传附件或打开工具都不会自动生成这些数据。

- 通过 host.mjs 的 execute(request,access) 或 store.mjs 的 guardian 接入。密钥由本机宿主管理，在 finally 中 close()。私有管道 --private-pipe 只给可信进程，标准输入一次传入 request、secret 和按需提供的 studentSecret、backupSecret。禁用命令行口令、聊天传密、调试日志和重定向明文。本机终端 record、correct 是维护入口，接收助手准备的单行匿名 JSON。
- 新建需要明确的 guardianConsent 和 studentAgrees。记录编号是日期 YYYYMMDD 加连字符与三至五位序号。相同编号和内容幂等，冲突中止整批。以中国日期记 day，逐条校验。基础资料 basic、课程 course、目标 goal、考试 exam、作答 work 的字段见 model.mjs。catalog 命令列出已支持目标，未覆盖内容留在对话内。不要插入姓名、学校、试卷照片、自由文本或作答原文。
- 只在试卷范围、题型、分值及评分要求可比时用相同的 series 并标记 comparable。校内与全市考试应分开。目标学校只存本机候选序号。plan 接收本次 focus、intent、minutes、急需目标 urgent、获准加练的 practice、手边已有题的 hasTask 和指定的可比批次 series。无批次不使用试卷扣分。只有同科最近一次可比卷面可参与规划，不相加推算提分。按题重排，先看眼前的问题。周报与成绩差都不能预测录取。
- 旧版 memory.mjs 仅用于兼容。迁入需要已授权的监护人主动调用 importPractice 并提供原代号和原授权批次。导入会保留旧库，旧记录只作未核实线索。禁止自动读取、启用或降级到旧版明文存储。

数据库默认位于当前用户主目录下的 .school-agent-local/learning-v1.sqlite。用 Node.js 内置 scrypt 和 AES-256-GCM 分别处理口令与记录。代号、修订序号和记录数量等元数据可见。输入口令只证明持有凭据，不能核验监护人身份。设备已解锁、截屏、终端回看和被复制的备份仍需家长管理。未进行独立安全审计或合规认证。实现参考 [Node.js Crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html)、[OWASP 加密存储指南](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)和[口令存储指南](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)。
