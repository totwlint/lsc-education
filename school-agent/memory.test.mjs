import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, copyFileSync, mkdtempSync, mkdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { runMemory } from './memory.mjs'

// All writes stay in a fresh directory. Cleanup only removes known test files.
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'school-memory-test-'))
  const directory = join(root, '.family-local')
  const scriptDir = join(root, 'school-agent')
  const script = join(scriptDir, 'memory.mjs')
  t.after(() => {
    for (const path of [script, join(directory, 'study.sqlite')]) {
      if (existsSync(path)) unlinkSync(path)
    }
    for (const path of [directory, scriptDir, root]) {
      if (existsSync(path)) rmdirSync(path)
    }
  })
  const epochs = new Map()
  const run = (cmd, today = '2027-01-02') => {
    const args = cmd.split(' ')
    const [action,alias] = args
    const epoch = action === 'enable' ? undefined : epochs.get(alias)
    const response = runMemory(args, { directory, today, epoch })
    if (response.epoch) epochs.set(alias,response.epoch)
    if (response.cleared) epochs.delete(alias)
    return response
  }
  const expect = (cmd, today) => {
    const value = run(cmd, today)
    assert.equal(value.ok, true, JSON.stringify(value))
    return value
  }
  const reject = (cmd, code) => {
    const value = run(cmd)
    assert.equal(value.ok, false, cmd)
    assert.equal(value.error.code, code, cmd)
  }
  return { run, expect, reject, directory, script, scriptDir }
}

test('未授权不创建目录，拒绝姓名、额外字段、任意主题、非法日期和未知命令', t => {
  const { run, expect, reject, directory } = setup(t)
  assert.equal(expect('status A').enabled, false)
  reject('enable A', 'CONSENT_REQUIRED')
  reject('enable A --confirm', 'CONSENT_REQUIRED')
  reject('enable 测试姓名 --guardian-consent', 'BAD_ALIAS')
  reject('enable ../A --guardian-consent', 'BAD_ALIAS')
  reject('record A 20270101-01 math.fractions guided', 'DISABLED')
  reject('history A', 'DISABLED')
  reject('summary A', 'DISABLED')
  reject('export A --confirm', 'DISABLED')
  reject('record A 20270102-01 __proto__ guided', 'BAD_TOPIC')
  reject('record A 20270102-01 math.fractions constructor', 'BAD_RESULT')
  reject('record A 20270102-01 math.fractions guided --kind xyz', 'BAD_KIND')
  reject('record A 20270102-01 math.fractions guided --kind review --kind review', 'BAD_ARGUMENTS')
  reject('record A 20270102-01 math.fractions guided --note 图片', 'BAD_ARGUMENTS')
  reject('purge A', 'BAD_ARGUMENTS')
  for (const id of ['20270102-00','20270102-1','20270102-001','20270102-1000','20270103-01','20260229-01','20271301-01']) {
    reject('record A ' + id + ' math.fractions guided', 'BAD_ID')
  }
  assert.equal(JSON.stringify(run('record A 20270102-01 测试学校 independent')).includes('测试学校'), false)
  assert.equal(expect('delete A --confirm').cleared, false)
  assert.equal(existsSync(directory), false)
})

test('同编号幂等去重，冲突、中断及订正不覆盖原记录，禁止跨代号或跨知识点关联', t => {
  const { expect, reject } = setup(t)
  assert.equal(expect('enable A --guardian-consent').nextKey, '20270102-01')
  assert.equal(expect('status B').enabled, false)
  reject('record B 20270102-01 math.fractions guided', 'DISABLED')
  expect('enable B --guardian-consent')
  const cmd = 'record A 20270102-01 math.fractions guided'
  assert.equal(expect(cmd).duplicate, false)
  assert.equal(expect(cmd).duplicate, true)
  reject('record A 20270102-01 math.fractions retry', 'KEY_CONFLICT')
  reject('record A 20270101-02 math.fractions retry', 'STALE_KEY')
  reject('record A 20270102-02 math.fractions retry --kind correction', 'RELATED_REQUIRED')
  reject('record B 20270102-02 math.fractions retry --kind correction --related 20270102-01', 'BAD_RELATED')
  reject('record A 20270102-02 math.geometry retry --kind correction --related 20270102-01', 'BAD_RELATED')
  reject('record A 20270102-02 math.fractions retry --kind correction --related 20270102-02', 'BAD_RELATED')
  reject('record A 20270102-02 math.fractions retry --related 20270102-01', 'BAD_RELATED')
  assert.equal(expect('status A').nextKey, '20270102-02')
  expect('record B 20270102-01 math.geometry independent')
  expect('record A 20270102-02 math.fractions independent --kind correction --related 20270102-01')
  assert.equal(expect('enable A --guardian-consent', '2027-01-03').consentDay, '2027-01-02')
  assert.equal(expect('summary B').total, 1)
  const info = expect('summary A')
  assert.deepEqual(info.totals, { independent: 1, guided: 1, retry: 0, skipped: 0 })
  assert.equal(info.progress[0].corrections, 1)
  assert.equal(info.progress[0].nextReview, '2027-01-03')
  assert.deepEqual(expect('history A').events.map(e => e.id), ['20270102-02', '20270102-01'])
})

test('按上海日期复习。当天反复练、跳过及订正不增加独立验证天数', t => {
  const { expect } = setup(t)
  expect('enable A --guardian-consent')
  expect('record A 20270102-01 math.quadratic retry')
  expect('record A 20270102-02 math.quadratic independent')
  expect('record A 20270102-03 chinese.writing skipped')
  assert.equal(expect('due A').nextReview, '2027-01-03')
  assert.equal(expect('due A', '2027-01-03').due.length, 1)
  assert.equal(expect('summary A').progress[1].nextReview, null)
  assert.equal(expect('status A', '2027-01-03').nextKey, '20270103-01')
  expect('record A 20270103-01 math.quadratic independent --kind review --related 20270102-01', '2027-01-03')
  expect('record A 20270103-02 math.quadratic independent --kind review', '2027-01-03')
  assert.equal(expect('due A', '2027-01-03').nextReview, '2027-01-05')
  expect('record A 20270105-01 math.quadratic independent --kind review', '2027-01-05')
  assert.equal(expect('due A', '2027-01-05').nextReview, '2027-01-09')
  expect('record A 20270109-01 math.quadratic independent --kind review', '2027-01-09')
  assert.equal(expect('due A', '2027-01-09').nextReview, '2027-01-16')
  expect('record A 20270116-01 math.quadratic skipped --kind review', '2027-01-16')
  assert.equal(expect('due A', '2027-01-17').due[0].nextReview, '2027-01-16')
  expect('record A 20270117-01 math.quadratic guided --kind review', '2027-01-17')
  assert.equal(expect('due A', '2027-01-17').nextReview, '2027-01-18')
})

test('确认后才能更正、撤销及导出，保留后续成果，撤销的编号不能再写入', t => {
  const { expect, reject } = setup(t)
  expect('enable A --guardian-consent')
  expect('record A 20270102-01 physics.ohm independent')
  for (const cmd of ['amend A 20270102-01 retry', 'undo A 20270102-01', 'export A', 'delete A', 'revoke A']) {
    reject(cmd, 'CONFIRM_REQUIRED')
  }
  assert.equal(expect('due A').nextReview, '2027-01-04')
  expect('amend A 20270102-01 guided --confirm')
  assert.equal(expect('due A').nextReview, '2027-01-03')
  expect('record A 20270102-02 physics.ohm independent --kind correction --related 20270102-01')
  assert.equal(expect('undo A 20270102-01 --confirm').unlinked, 1)
  reject('record A 20270102-01 physics.ohm independent', 'STALE_KEY')
  const exported = expect('export A --confirm')
  assert.equal(exported.events.length, 1)
  assert.deepEqual({ ...exported.events[0] }, {
    id:'20270102-02', topic:'physics.ohm', result:'independent', kind:'correction', related:null
  })
  expect('undo A 20270102-02 --confirm')
  assert.equal(expect('status A').nextKey, '20270102-03')
  reject('undo A 20270102-02 --confirm', 'NOT_FOUND')
  assert.equal(expect('summary A').total, 0)
})

test('删除及撤回同意均清空本代号全部关联事件，其他代号不变', t => {
  const { expect, reject } = setup(t)
  for (const alias of ['A','B']) {
    expect('enable ' + alias + ' --guardian-consent')
    expect('record ' + alias + ' 20270102-01 chemistry.atoms retry')
    expect('record ' + alias + ' 20270102-02 chemistry.atoms guided --kind correction --related 20270102-01')
  }
  assert.equal(expect('revoke A --confirm').cleared, true)
  assert.equal(expect('status A').enabled, false)
  reject('record A 20270102-03 chemistry.atoms independent', 'DISABLED')
  reject('export A --confirm', 'DISABLED')
  assert.equal(expect('summary B').total, 2)
  assert.equal(expect('enable A --guardian-consent').nextKey, '20270102-01')
  assert.equal(expect('history A').total, 0)
  assert.equal(expect('delete B --confirm').cleared, true)
  assert.equal(expect('status B').enabled, false)
  assert.equal(expect('status A').enabled, true)
})

test('最近 20 条历史，按日内序号排序，导出保留全部', t => {
  const { expect } = setup(t)
  expect('enable A --guardian-consent')
  for (let i = 80; i <= 101; i++) expect('record A 20270102-' + i + ' geography.scale guided')
  const history = expect('history A')
  assert.equal(history.total, 22)
  assert.equal(history.events.length, 20)
  assert.equal(history.events[0].id, '20270102-101')
  assert.equal(history.events[2].id, '20270102-99')
  assert.equal(expect('export A --confirm').events.length, 22)
  assert.equal(expect('status A').nextKey, '20270102-102')
})

test('存储异常不回显机器路径或内部错误，原文件不覆盖', t => {
  const { reject, directory } = setup(t)
  mkdirSync(directory)
  writeFileSync(join(directory, 'study.sqlite'), 'invalid synthetic database')
  reject('status A', 'STORAGE_ERROR')
  reject('enable A --guardian-consent', 'STORAGE_ERROR')
})

test('隔离运行 CLI，使用项目相对路径，输出单个 JSON，失败返回非零', t => {
  const { script, scriptDir, directory } = setup(t)
  mkdirSync(scriptDir)
  copyFileSync(new URL('./memory.mjs', import.meta.url), script)
  let epoch
  function cli(...args) {
    if (epoch) args.push('--epoch-stdin')
    const run = spawnSync(process.execPath, [script, ...args], {encoding:'utf8',input:epoch ?? ''})
    assert(!epoch || !run.stdout.includes(epoch))
    const value = JSON.parse(run.stdout)
    assert.equal(run.status, value.ok ? 0 : 1)
    return value
  }
  assert.equal(cli('status','A').enabled, false)
  assert.equal(cli('enable','A').ok, false)
  assert.equal(existsSync(directory), false)
  const key = cli('enable','A','--guardian-consent').nextKey
  assert.match(key, /^20\d{6}-01$/)
  assert.equal(existsSync(join(directory,'study.sqlite')), true)
  assert.equal(cli('record','A',key,'it.algorithm','guided').error.code, 'EPOCH_REQUIRED')
  const response = spawnSync(process.execPath, [script, 'status','A','--epoch-pipe'], {encoding:'utf8'})
  assert(response.status===0 && response.stdout.length===36)
  epoch = response.stdout
  assert.equal(cli('record','A',key,'it.algorithm','guided').duplicate, false)
  assert.equal(cli('summary','A').totals.guided, 1)
  assert.equal(cli('revoke','A','--confirm').enabled, false)
})

test('所有事件读写在同一授权期内完成。同日撤回并重新开启后，旧代次与无代次请求均拒绝', t => {
  const {directory}=setup(t)
  const call=(cmd,epoch)=>runMemory(cmd.split(' '),{directory,today:'2027-01-02',epoch})
  const first=call('enable A --guardian-consent')
  assert(first.epoch && !JSON.stringify(first).includes(first.epoch))
  assert(first.epoch===call('status A').epoch)
  assert(first.epoch===call('enable A --guardian-consent').epoch)
  const record='record A 20270102-01 math.geometry guided --cause 依据'
  assert(call(record,first.epoch).ok)
  assert(call('revoke A --confirm',first.epoch).cleared)
  assert.equal(call('enable A --guardian-consent',first.epoch).error.code,'DISABLED')
  assert.equal(call('status A').enabled,false)
  const again=call('enable A --guardian-consent')
  assert(again.epoch && first.epoch!==again.epoch)
  assert.equal(call(record,first.epoch).error.code,'STALE_EPOCH')
  assert.equal(call(record,again.epoch).duplicate,false)
  for(const cmd of [record,'export A --confirm','summary A','history A','due A','undo A 20270102-01 --confirm',
    'amend A 20270102-01 retry --confirm','delete A --confirm','revoke A --confirm']){
    assert.equal(call(cmd).error.code,'EPOCH_REQUIRED')
    const r=call(cmd,first.epoch)
    assert.equal(r.error.code,'STALE_EPOCH')
    assert(!JSON.stringify(r).includes(first.epoch) && !JSON.stringify(r).includes(again.epoch))
  }
  assert.equal(call('history A',again.epoch).events.length,1)
  assert.equal(call('status A',first.epoch).error.code,'STALE_EPOCH')
})

test('错因仅用固定类别，跳过不改跨日复习，成功的新题不继续贴旧错因', t=>{
  const {expect,reject}=setup(t)
  expect('enable A --guardian-consent')
  const input='record A 20270102-01 english.reading retry'
  reject(input+' --cause SYNTHETIC_TEXT','BAD_CAUSE')
  reject(input+' --cause 审题 --cause 运算','BAD_ARGUMENTS')
  reject(input.replace('retry','independent')+' --cause 审题','BAD_CAUSE')
  reject(input.replace('retry','skipped')+' --cause 概念','BAD_CAUSE')
  assert.equal(expect(input+' --cause 审题').duplicate,false)
  assert.equal(expect(input+' --cause 审题').duplicate,true)
  reject(input+' --cause 概念','KEY_CONFLICT')
  expect('record A 20270103-01 english.reading skipped --kind review','2027-01-03')
  const [due]=expect('due A','2027-01-03').due
  assert.deepEqual([due.nextReview,due.lastEvidence.cause],['2027-01-03','审题'])
  assert.match(due.nextAction,/限定/)
  const first=expect('export A --confirm','2027-01-03')
  assert.equal(first.schema,2)
  assert.equal(first.events[0].cause,'审题')
  assert(!('epoch' in first))
  expect('amend A 20270102-01 guided --cause 依据 --confirm','2027-01-03')
  assert.match(expect('due A','2027-01-03').due[0].nextAction,/依据/)
  expect('record A 20270103-02 english.reading independent --kind review','2027-01-03')
  const p=expect('summary A','2027-01-03').progress[0]
  assert.equal(p.nextReview,'2027-01-05')
  assert(!p.lastEvidence.cause)
  assert.doesNotMatch(p.nextAction,/依据/)
  expect('amend A 20270102-01 independent --confirm','2027-01-03')
  assert(!('cause' in expect('export A --confirm','2027-01-03').events[0]))
})

test('旧库不静默开启。仅对明确再次授权的代号保留旧事件及编号并升级', t=>{
  const {directory,expect,reject}=setup(t)
  mkdirSync(directory)
  const db=new DatabaseSync(join(directory,'study.sqlite'))
  try{
    db.exec(`
      CREATE TABLE profile(alias TEXT PRIMARY KEY,consentDay TEXT NOT NULL,highKey TEXT) STRICT;
      CREATE TABLE event(alias TEXT NOT NULL REFERENCES profile(alias) ON DELETE CASCADE,
        id TEXT NOT NULL,topic TEXT NOT NULL,result TEXT NOT NULL,kind TEXT NOT NULL,related TEXT,
        PRIMARY KEY(alias,id), FOREIGN KEY(alias,related) REFERENCES event(alias,id)) STRICT;
      INSERT INTO profile VALUES('A','2027-01-01','20270102-01'),('B','2027-01-01',NULL);
      INSERT INTO event VALUES('A','20270102-01','math.algebra','retry','attempt',NULL);
    `)
  }finally{db.close()}
  reject('status A','MIGRATION_REQUIRED')
  reject('export A --confirm','MIGRATION_REQUIRED')
  const first=expect('enable A --guardian-consent')
  assert.equal(first.consentDay,'2027-01-01')
  assert.equal(first.nextKey,'20270102-02')
  assert.equal(expect('history A').events[0].result,'retry')
  reject('status B','MIGRATION_REQUIRED')
  assert.equal(expect('enable B --guardian-consent').enabled,true)
  assert.equal(expect('history B').total,0)
  expect('record A 20270102-02 math.algebra guided --cause 概念')
  expect('revoke A --confirm')
  assert.equal(expect('history B').total,0)
})

