import { canonical, rulesSnapshot } from '../core/contracts'
import { RULE_VERSION, WEIGHTED_RULE_VERSION } from '../core/domain'
import type { Rules } from '../core/contracts'

export const BILLING_MODES = {
  weighted: '新版：先按班型系数折算工时，再填阶梯；按基础单价计费。',
  actual: '旧版：按实际工时填阶梯；计费时基础单价乘班型系数。',
  selection: '每次新试算默认用新版；可在计算旁切换，不改变已保存记录。',
} as const

export const BILLING_EXPLANATION = {
  order: '从第一档开始，按年级从低到高（小学一年级至高中三年级），依次将工时计入计费阶梯。同一年级先计入一对一，再计入一对二，最后计入一对三。填写课时的先后顺序不影响分配结果。',
  accumulation: '每个月，所有年级和班型的计费工时一起累计，不分别从第一档重新计算。前五档每档容纳 30 小时，满一档后，剩余时长接着计入下一档；超过 150 小时的部分都按第六档计费。',
  example: '例如，一年级和二年级各有 20 小时：第一档计入一年级的 20 小时和二年级的 10 小时，二年级剩余的 10 小时计入第二档。',
} as const

// Improve display copy without changing the rule snapshots used to validate
// existing cloud configurations, saved records and shared calculations.
export function billingRuleNotes(rules?: Rules | null) {
  if (!rules) return []
  if (rules.version === WEIGHTED_RULE_VERSION && canonical(rules) === canonical(rulesSnapshot(WEIGHTED_RULE_VERSION))) {
    return [
      { id: 'mode', title: '本次计费方式', text: BILLING_MODES.weighted },
      { id: 'order', title: '课时计入顺序', text: BILLING_EXPLANATION.order },
      { id: 'accumulation', title: '全月计费工时一起累计', text: BILLING_EXPLANATION.accumulation },
    ]
  }
  if (canonical(rules) !== canonical(rulesSnapshot(RULE_VERSION))) {
    return [{ id: 'order', title: '课时计入顺序', text: rules.sorting }]
  }
  return [
    { id: 'mode', title: '本次计费方式', text: BILLING_MODES.actual },
    { id: 'order', title: '课时按什么顺序计入阶梯', text: BILLING_EXPLANATION.order },
    { id: 'accumulation', title: '全月课时一起累计', text: BILLING_EXPLANATION.accumulation },
    { id: 'example', title: '跨阶梯示例', text: BILLING_EXPLANATION.example },
  ]
}
