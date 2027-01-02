# 广州政策查询和初三试用说明

资料核至 **2027 年 1 月 1 日**。以下资料来自本地留存的政府文件。未联网核对之后的修订。任何报名、资格、录取和办理日期，都请家长在办理前核对当年公告、补充通知及学校安排。不要发送姓名、证件、联系方式、准考证、住址或成绩单。

## 初三学生可以问什么

例如“2027 年广州中考，英语听说的 30 分还要另加吗？”可以答“英语总共 140 分，已经包括听说 30 分和笔试 110 分。你想先练听说里的复述，还是笔试里的阅读？”给出[广州市录取计分科目方案](https://gzzk.gz.gov.cn/zwgk/zcfg/zcwj/content/post_10582290.html)附件 1、2 供核对。只在学生愿意时进入练习。

以下只适用于广州 **2027 至 2029 届中考**。未说明届别时先确认年份，不能凭初三年级推断。按[广州市中考制度改革实施意见](https://gzzk.gz.gov.cn/zwgk/zcfg/zcwj/content/post_10315329.html)的计分表，八科合计 **810 分**。各科结构取自[计分科目实施方案](https://gzzk.gz.gov.cn/zwgk/zcfg/zcwj/content/post_10582290.html)第二部分和附件 1、2，体育另见[体育与健康科目实施意见](https://jyj.gz.gov.cn/gkmlpt/content/10/10297/post_10297287.html)。

|科目|满分|笔试时长|分项核对|
|---|---:|---:|---|
|语文|140|120 分钟|积累与运用 28，阅读与鉴赏 52，写作与表达 60。整本书阅读附加题 8 分计入总分，全卷最高 140 分|
|数学|150|120 分钟|单选 10 题 40，填空 6 题 24，解答 9 题 86|
|英语|140|100 分钟|笔试 110，听说约 20 分钟共 30。听说中模仿朗读 8，信息获取 13，角色扮演 9|
|道德与法治|70|60 分钟|单选 17 题 34，材料题 3 题 36|
|历史|70|60 分钟|单选 20 题 40，材料题 3 题 30|
|物理|100|60 分钟|笔试 90，实验操作 10 分钟共 10|
|化学|70|60 分钟|笔试 60，实验操作 10 分钟共 10|
|体育与健康|70|无|常规统考 50，体育素质综合评价 20。特殊情形另查|

方案列明第一天考语文、物理和化学，第二天考数学、道德与法治和历史，第三天考英语。英语听说和物理、化学实验操作安排在 5 月，体育统考在 4 月、缓考在 5 月。未收录具体笔试日，不能据此生成倒计时。具体笔试日期以省教育厅当年通知为准，其他日程查市招考办和准考证。

地理、生物学含实验操作、信息科技、艺术为[录取参考科目](https://gzzk.gz.gov.cn/gkmlpt/content/10/10582/mpost_10582281.html)，以等级呈现，不重复计入 810 分。同一份规则只对普高自主招生和名额分配规定了特定门槛，示范性普高四科都须 C 及以上，非示范性普高都须 D 及以上。其他录取方式另查。涉及转入成绩时核对[成绩管理通知](https://gzzk.gz.gov.cn/zkzz/zkxx/wjtz/content/post_11127285.html)。

家长问报名日时，现有[2027 年中考报名准备通知](https://gzzk.gz.gov.cn/zkzz/zkxx/wjtz/content/post_11062930.html)只支持特定资格节点。4 月 30 日涉及特定非穗籍应届生报名额分配的入户或政策性照顾申报、相关居住证件有效性，不能当作所有考生的报名截止日。不判断个人能否录取，不查询学籍、成绩，不代报名。

## 对话助手如何调用

使用 Node.js 24，运行时无需联网或安装依赖。对话助手可在项目根目录调用，也可从 `policy.mjs` 同步导入 `askPolicy(question, options)`。只传入已去除身份信息的简短公开政策问题。命令行参数可能被系统或终端历史保存。实际程序建议直接调用函数，避免把原始对话拼入命令。

```powershell
node school-agent/policy.mjs "广州2027年中考数学题型" --role child
node school-agent/policy.mjs "2027年中考非示范性普高名额分配等级门槛" --role parent
node school-agent/policy.mjs "春季转学" --area 南沙区 --year 2027 --stage 小学 --on 2027-01-02
node school-agent/policy.mjs "2027年从化初中秋季转学"
node school-agent/policy.mjs "天河区租房上公办初中备案时间" --year 2027
node school-agent/policy.mjs "番禺区2026年积分学位调整"
node school-agent/policy.mjs "来源Z02" --year 2027
node --test school-agent/policy.test.mjs
```

可选参数为 `area`、`year`、`stage`、`role`、`on`。默认家长模式，学生对话必须显式传 `role: 'child'`，不能根据问题内容提升权限。角色由宿主传入，工具不提供身份认证。查询日期默认采用广州当地日期。指定 `on` 只模拟公告时段比较及“今年”等相对年份，不会更新资料或重建当日已知政策。

|status|如何回复|
|---|---|
|answer|按适用地区、届别、事项说明 `answer`，保留关键 `limits`、资料日期、原文链接及定位。若 `historical` 为真，开头说明年份和历史用途|
|clarify|只问 `followUp`，将新的信息合并原问题再查。工具本身不记录上轮对话|
|unavailable|说明证据缺口。若返回原文入口，只可用于核验，不补猜结论|
|restricted|停止处理个案，建议家长联系学校或主管部门。不要复述检出的身份资料|

`events` 里 PAST 和 UPCOMING 表示公告区间已过或尚未开始，RANGE_ONLY 只确认日期落在区间，仍须核工作日和受理安排。POINT 表示单日节点，DEADLINE 表示仅有末日或核验日，具体动作以 `action` 和 `notes` 为准。

## 离线边界

同级目录 `guangzhou-policy` 必须含 `index.jsonl`、`rules.jsonl`、`events.jsonl` 和 `panyu-diff.json`。快照有 249 项来源索引、50 条规则及 15 项日期记录。来源可按编号查找，失链、停用或被替代的材料不作依据。未标独立发布日期的附件提供上级文件日期。识别文本须回原页核对。规则按常见中文关键词匹配，不能保证理解任意口语或多事项问题，建议每次只问一件事。对话端无法运行 Node.js 时，只使用上面列出且明确适用的资料，不能声称已执行工具或实时查询。

地区核验举例可看[南沙春季转学通知](https://www.gzns.gov.cn/zfxxgkml/gzsnsqjyj/qt/content/post_11144514.html)、[从化两学期转学通知](https://www.conghua.gov.cn/ztzlzzyyzqgggs/content/post_11154402.html)、[天河含 2027 跨年条款的细则](https://www.thnet.gov.cn/gzjg/qzf/qjyj/zsks/content/post_10791180.html)及[番禺 2026 积分计划调整](https://www.panyu.gov.cn/zwgk/zdlyxxgkml/jy/lsrysqznrx/content/post_10854277.html)。不可跨区、跨届或跨学期套用。
