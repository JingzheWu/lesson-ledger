const { billingRuleNotes, BILLING_MODES } = require('../../runtime')
Component({
  options: { multipleSlots: true },
  properties: { explainBoth: Boolean, table: Array, rules: Object, title: { type: String, value: '本次计费表' } },
  data: { ruleNotes: [], billingModes: BILLING_MODES },
  observers: { rules(rules) { this.setData({ ruleNotes: billingRuleNotes(rules) }) } },
})
