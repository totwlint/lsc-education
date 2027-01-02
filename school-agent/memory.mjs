// Local, guardian-operated pilot. Chat authorization is a workflow, not OS authentication.
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, lstatSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const DEFAULT_DIR = fileURLToPath(new URL('../.family-local/', import.meta.url))
const TOPICS = Object.freeze({
  'math.arithmetic': '数与运算', 'math.comparison': '数量比较', 'math.groups': '等量分组',
  'math.geometry': '图形与几何', 'math.decimals': '小数', 'math.fractions': '分数',
  'math.percent': '百分数', 'math.equations': '方程', 'math.signed': '正负数',
  'math.word': '数学应用题', 'math.algebra': '代数', 'math.statistics': '统计与概率',
  'math.quadratic': '二次函数',
  'chinese.characters': '汉字与词语', 'chinese.reading': '语文阅读',
  'chinese.writing': '作文与表达', 'chinese.recitation': '背诵默写',
  'english.vocabulary': '英语词汇', 'english.be': '英语 be 动词', 'english.verbs': '英语动词',
  'english.grammar': '英语语法', 'english.reading': '英语阅读', 'english.writing': '英语写作',
  'science.general': '科学探究', 'science.physics': '物理', 'science.chemistry': '化学',
  'science.biology': '生物学', 'physics.ohm': '欧姆定律', 'chemistry.atoms': '原子计数',
  'history.general': '历史', 'history.timeline': '历史时序',
  'civics.general': '道德与法治', 'civics.participation': '公共参与',
  'pe.general': '体育与健康学科知识', 'pe.fairness': '体育规则与公平',
  'geography.general': '地理', 'geography.scale': '比例尺', 'biology.ecology': '生态食物链',
  'it.general': '信息科技', 'it.algorithm': '算法与变量',
  'art.general': '艺术', 'art.composition': '构图与视觉',
  'study.method': '学习方法', 'other.general': '其他学科'
})
const RESULTS = { independent: '独立完成', guided: '提示后完成', retry: '已尝试，仍需再试', skipped: '未尝试' }
const KINDS = { attempt: '尝试新题', correction: '订正原题', review: '复习验证' }
// A brief observation about the task, never free text or a diagnosis.
const CAUSES = Object.freeze({
  前提: '先核一个必要的前置关系。', 概念: '先辨别一对容易混淆的条件。',
  审题: '先圈出可能漏掉的限定。', 建模: '先独立画图或标出数量关系。',
  运算: '用代回或估算检查关键运算。', 依据: '独立补出题目要求的依据。',
  时间: '只比较实际用时，找到卡住的一步。'
})
const COMMANDS = [
  'help', 'topics', 'status A', 'enable A --guardian-consent',
  'record A YYYYMMDD-01 math.fractions guided',
  'record A YYYYMMDD-01 english.reading retry --cause 审题',
  'record A YYYYMMDD-02 math.fractions independent --kind correction --related YYYYMMDD-01',
  'record A YYYYMMDD-03 math.fractions independent --kind review',
  'due A', 'summary A', 'history A', 'amend A YYYYMMDD-01 guided --confirm',
  'undo A YYYYMMDD-01 --confirm', 'export A --confirm', 'revoke A --confirm', 'delete A --confirm'
]
const DAY = 86400000
const dayInChina = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
const dayOf = id => id.slice(0, 4) + '-' + id.slice(4, 6) + '-' + id.slice(6, 8)
const seq = id => Number(id.slice(9))
const precedes = (a, b) => dayOf(a) < dayOf(b) || (dayOf(a) === dayOf(b) && seq(a) < seq(b))
const later = (day, days) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10)
const freshCounts = () => ({ independent: 0, guided: 0, retry: 0, skipped: 0 })
class InputError extends Error {
  constructor(code, message) { super(message); this.code = code }
}
function requireThat(condition, code, message) {
  if (!condition) throw new InputError(code, message)
}
function validKey(id, today) {
  const day = dayOf(id || '')
  requireThat(/^20\d{6}-(?:0[1-9]|[1-9]\d{1,2})$/.test(id) &&
    Number.isFinite(Date.parse(day)) && later(day, 0) === day && day <= today,
  'BAD_ID', '请用实际学习日和当天序号，例如 YYYYMMDD-01。不能记录未来日期。')
}
function parse(args, today) {
  const [action = 'help', alias, ...rest] = args
  const usage = () => { throw new InputError('BAD_ARGUMENTS', '参数不符合要求，使用 help 查看允许的命令。') }
  const req = { action, alias }
  if (!Array.isArray(args) || !args.every(x => typeof x === 'string')) usage()
  if (action === 'help' || action === 'topics') {
    if (args.length > 1) usage()
    return req
  }
  requireThat(typeof alias === 'string' && /^[A-Z]$/.test(alias), 'BAD_ALIAS', '仅使用一个大写英文字母作为代号，不填姓名。')
  if (['status', 'summary', 'due', 'history'].includes(action)) {
    if (rest.length) usage()
    return req
  }
  if (action === 'enable') {
    requireThat(rest.length === 1 && rest[0] === '--guardian-consent', 'CONSENT_REQUIRED', '请先获得监护人明确同意，未同意时只在当前对话中学习。')
    return req
  }
  if (['amend', 'undo', 'export', 'revoke', 'delete'].includes(action)) {
    requireThat(rest.pop() === '--confirm', 'CONFIRM_REQUIRED', '需监护人明确确认具体操作及对应代号。')
    if (action === 'undo' || action === 'amend') {
      req.id = rest.shift()
      validKey(req.id, today)
    }
    if (action === 'amend') {
      req.result = rest.shift()
      if (rest[0] === '--cause' && rest.length === 2) {
        rest.shift()
        req.cause = rest.shift()
      }
    }
    if (rest.length) usage()
  } else if (action === 'record') {
    req.id = rest.shift()
    validKey(req.id, today)
    req.topic = rest.shift()
    requireThat(Object.hasOwn(TOPICS, req.topic), 'BAD_TOPIC', '主题不在固定清单内，不保存本次记录。可用 topics 查看清单。')
    req.result = rest.shift()
    const flags = new Map()
    while (rest.length) {
      const flag = rest.shift()
      if (!['--kind', '--related', '--cause'].includes(flag) || flags.has(flag) || !rest.length) usage()
      flags.set(flag, rest.shift())
    }
    req.kind = flags.get('--kind') ?? 'attempt'
    req.related = flags.get('--related') ?? null
    req.cause = flags.get('--cause')
    requireThat(Object.hasOwn(KINDS, req.kind), 'BAD_KIND', '类型须为 attempt、correction 或 review。')
    if (req.kind === 'correction') requireThat(req.related, 'RELATED_REQUIRED', '订正需要关联原事件编号。')
    if (req.related !== null) {
      validKey(req.related, today)
      requireThat(req.kind !== 'attempt' && precedes(req.related, req.id),
      'BAD_RELATED', '订正或复习只能关联更早的学习事件。')
    }
  } else usage()
  if (action === 'amend' || action === 'record') {
    requireThat(Object.hasOwn(RESULTS, req.result), 'BAD_RESULT', '请使用 independent、guided、retry 或 skipped。')
    if (req.cause !== undefined) {
      requireThat(['retry','guided'].includes(req.result) && Object.hasOwn(CAUSES,req.cause),
        'BAD_CAUSE', '只可为有证据的提示后完成或仍需再试记录一个固定原因，也可省略。')
    }
  }
  return req
}

// Review is an optional suggestion. Repeating an original or a same-day exercise
// cannot move a child through multiple spaced checkpoints.
function summarize(rows, today) {
  const totals = freshCounts(), topics = new Map()
  for (const ev of rows) {
    const { topic, result, kind, id } = ev
    totals[result]++
    if (!topics.has(topic)) topics.set(topic, {
      topic, label: TOPICS[topic], counts: freshCounts(), corrections: 0, reviews: 0,
      lastEvidence: null, nextReview: null, independentDays: 0
    })
    const item = topics.get(topic)
    item.counts[result]++
    if (kind === 'correction') item.corrections++
    if (kind === 'review') item.reviews++
    if (result === 'skipped') continue
    const day = dayOf(id)
    if (result === 'independent' && kind !== 'correction') {
      if (item.lastEvidence?.day !== day) item.independentDays++
    } else item.independentDays = 0
    const gap = [1, 2, 4, 7][Math.min(item.independentDays, 3)]
    item.lastEvidence = { id, day, kind, result, ...(ev.cause ? {cause:ev.cause} : {}) }
    item.nextReview = later(day, gap)
  }
  const progress = [...topics.values()].map(v => {
    const nextAction = !v.nextReview ? null :
      (CAUSES[v.lastEvidence.cause] ?? '') +
      (v.independentDays ? '换个情境独立验证，再决定是否继续。' : '换一道未做过的题，先不提示。')
    return {...v, nextAction, due: !!v.nextReview && v.nextReview <= today}
  })
  const planned = progress.filter(v => v.nextReview).sort((a, b) => a.nextReview.localeCompare(b.nextReview))
  return {
    total: rows.length, totals, progress, due: planned.filter(v => v.due),
    nextReview: planned.find(v => !v.due)?.nextReview ?? null
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profile(
  alias TEXT PRIMARY KEY, consentDay TEXT NOT NULL, highKey TEXT, epoch TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS event(
  alias TEXT NOT NULL REFERENCES profile(alias) ON DELETE CASCADE,
  id TEXT NOT NULL, topic TEXT NOT NULL, result TEXT NOT NULL,
  kind TEXT NOT NULL, related TEXT, cause TEXT, PRIMARY KEY(alias,id),
  FOREIGN KEY(alias,related) REFERENCES event(alias,id)
) STRICT;
`
function ensureSchema(db, action) {
  // Older profiles remain inaccessible until a guardian explicitly re-enables that alias.
  if (action === 'enable') db.exec(SCHEMA)
  for (const [table, field] of [['profile','epoch'], ['event','cause']]) {
    if (db.prepare('PRAGMA table_info('+table+')').all().some(c => c.name === field)) continue
    requireThat(action === 'enable', 'MIGRATION_REQUIRED', '旧版记录未启用新格式。请监护人核对后重新授权，再读取该代号。')
    db.exec('ALTER TABLE '+table+' ADD COLUMN '+field+' TEXT')
  }
}
function operate(db, req, today, epoch) {
  const { action, alias, id, topic, result, kind, related, cause = null } = req
  const selectProfile = () => db.prepare('SELECT consentDay, highKey, epoch FROM profile WHERE alias=?').get(alias)
  const selectEvent = key => db.prepare('SELECT id,topic,result,kind,related,cause FROM event WHERE alias=? AND id=?').get(alias, key)
  const stale = () => { throw new InputError('STALE_EPOCH', '本次授权已变化。丢弃原操作，不要更换批次重发。') }
  // Only a fresh, explicitly confirmed enable can establish a new consent period.
  if (action === 'enable' && epoch === undefined) {
    db.prepare(`INSERT INTO profile(alias,consentDay,epoch) VALUES(?,?,?)
      ON CONFLICT(alias) DO UPDATE SET epoch=excluded.epoch WHERE profile.epoch IS NULL`)
      .run(alias, today, randomUUID())
  }
  const profile = selectProfile()
  if (!profile && action === 'status') return { enabled: false }
  if (!profile && ['revoke','delete'].includes(action)) return { enabled:false, cleared:false }
  requireThat(profile, 'DISABLED', '此代号未开启本地学习记录，当前对话仍可继续。')
  requireThat(profile.epoch,'MIGRATION_REQUIRED','请监护人确认后为这个旧版代号重新授权。')
  // Validate in the same transaction as the operation, before even checking for duplicates.
  if (!['status','enable'].includes(action)) {
    requireThat(epoch !== undefined, 'EPOCH_REQUIRED', '缺少本次授权批次。停止旧操作，勿自动换用新批次。')
  }
  if (epoch !== undefined && epoch !== profile.epoch) stale()
  if (action === 'revoke' || action === 'delete') {
    db.prepare('DELETE FROM profile WHERE alias=?').run(alias)
    return { enabled: false, cleared: true }
  }
  function status() {
    const { consentDay, highKey } = selectProfile()
    const n = highKey && dayOf(highKey) === today ? seq(highKey) + 1 : 1
    return { enabled: true, consentDay, nextKey: n > 999 ? null : today.replaceAll('-', '') + '-' + String(n).padStart(2, '0') }
  }
  if (action === 'status' || action === 'enable') return {...status(), epoch:profile.epoch}
  if (action === 'record') {
    const old = selectEvent(id)
    if (old) {
      requireThat(old.topic === topic && old.kind === kind && old.result === result && old.related === related && old.cause === cause,
        'KEY_CONFLICT', '编号已用于不同记录。请先核实是否为同一次作答，修改结果用 amend。')
      return { ...status(), id, duplicate: true }
    }
    requireThat(dayOf(id) >= profile.consentDay && (!profile.highKey || precedes(profile.highKey, id)),
      'STALE_KEY', '不可补记授权前的事件或复用已撤销的旧编号。新作答请查 status 获取编号。')
    if (related !== null) requireThat(selectEvent(related)?.topic === topic, 'BAD_RELATED', '当前代号下未找到相同主题的原事件。')
    db.prepare('INSERT INTO event(alias,id,topic,result,kind,related,cause) VALUES(?,?,?,?,?,?,?)').run(alias,id,topic,result,kind,related,cause)
    db.prepare('UPDATE profile SET highKey=? WHERE alias=?').run(id, alias)
    return { ...status(), id, duplicate: false }
  }
  if (action === 'amend' || action === 'undo') {
    requireThat(selectEvent(id), 'NOT_FOUND', '当前代号下未找到这条学习记录。')
    if (action === 'amend') {
      db.prepare('UPDATE event SET result=?, cause=? WHERE alias=? AND id=?').run(result, cause, alias, id)
      return { id, result }
    }
    // Preserve later work, but remove any pointers to the deleted observation.
    const unlinked = db.prepare('UPDATE event SET related=NULL WHERE alias=? AND related=?').run(alias,id).changes
    db.prepare('DELETE FROM event WHERE alias=? AND id=?').run(alias,id)
    return { id, removed: true, unlinked }
  }
  const rows = db.prepare('SELECT id,topic,result,kind,related,cause FROM event WHERE alias=? ORDER BY substr(id,1,8),cast(substr(id,10) as integer)').all(alias)
  for (const row of rows) if (row.cause === null) delete row.cause
  if (action === 'export') return { schema: rows.some(r=>r.cause) ? 2 : 1, consentDay: profile.consentDay, events: rows }
  if (action === 'history') return { total: rows.length, events: rows.slice(-20).reverse() }
  const info = summarize(rows, today)
  if (action === 'due') return { due: info.due, nextReview: info.nextReview }
  return { total: info.total, totals: info.totals, progress: info.progress, dueCount: info.due.length }
}

function store(req, dir, today, epoch) {
  const { action } = req
  const file = join(dir, 'study.sqlite')
  if ((action !== 'enable' || epoch !== undefined) && !existsSync(file)) {
    if (action === 'status') return { enabled: false }
    if (action === 'revoke' || action === 'delete') return { enabled: false, cleared: false }
    throw new InputError('DISABLED', '当前未开启本地记录，学习可以继续。')
  }
  if (action === 'enable') mkdirSync(dir, { recursive: true, mode: 0o700 })
  requireThat(!lstatSync(dir).isSymbolicLink() && (!existsSync(file) || lstatSync(file).isFile()), 'STORAGE_PATH', '本地存储位置无效，未执行操作。')
  const readOnly = ['status', 'due', 'history', 'summary', 'export'].includes(action)
  const db = new DatabaseSync(file, { readOnly, timeout: 3000 })
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;')
    if (!readOnly) db.exec('PRAGMA secure_delete=ON;')
    db.exec(readOnly ? 'BEGIN' : 'BEGIN IMMEDIATE')
    ensureSchema(db, action)
    const value = operate(db, req, today, epoch)
    db.exec('COMMIT')
    return value
  } finally {
    // Closing a failed transaction rolls it back.
    db.close()
  }
}

// Inject directory and date in tests only. Neither is accepted as a CLI parameter.
export function runMemory(args, { directory = DEFAULT_DIR, today = dayInChina(), epoch } = {}) {
  try {
    const req = parse(args, today)
    if (req.action === 'help') return { ok:true, commands: COMMANDS, note:'监护人单机试用，默认不保存，不验证操作者身份。授权批次通过宿主内存或受控标准输入传入，见 memory-guide.md。' }
    if (req.action === 'topics') return { ok:true, topics:TOPICS, results:RESULTS, kinds:KINDS, causes:CAUSES }
    const {epoch:current, ...result} = store(req, directory, today, epoch)
    const response = { ok:true, action:req.action, alias:req.alias, today, ...result }
    // Do not serialize generation identifiers through JSON, logs or exports.
    if (current) Object.defineProperty(response, 'epoch', {value:current, enumerable:false})
    return response
  } catch (error) {
    const safe = error instanceof InputError ? error : new InputError('STORAGE_ERROR', '本地记录暂不可用，请勿假设已保存。可以继续当前学习。')
    return { ok:false, error:{ code:safe.code, message:safe.message } }
  }
}
if (import.meta.main) {
  const args = process.argv.slice(2)
  const pipeOut = args.at(-1) === '--epoch-pipe'
  const pipeIn = args.at(-1) === '--epoch-stdin'
  if (pipeOut || pipeIn) args.pop()
  let output
  try {
    if ((pipeOut && (process.stdout.isTTY || !['enable','status'].includes(args[0]))) ||
        (pipeIn && process.stdin.isTTY)) throw Error()
    const epoch = pipeIn ? readFileSync(0,'utf8').trim() : undefined
    if (pipeIn && !epoch) throw Error()
    output = runMemory(args, {epoch})
  } catch {
    output = {ok:false,error:{code:'BAD_PIPE',message:'批次仅供本机宿主通过受控管道传递。'}}
  }
  if (pipeOut && output.epoch) process.stdout.write(output.epoch)
  else console.log(JSON.stringify(output))
  if (!output.ok) process.exitCode = 1
}
