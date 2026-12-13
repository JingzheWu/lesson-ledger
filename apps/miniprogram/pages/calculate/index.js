const { sessionView, RULE_VERSION, WEIGHTED_RULE_VERSION, BILLING_MODES, GRADES, CLASS_NAMES, parseQuantity, hours, lessons } = require('../../runtime')
const { session, run, confirm, leaveGuard } = require('../../ui')
const runtimeError = '计费运行包不是当前版本，已暂停试算。请在项目根目录执行 corepack pnpm build:wechat，再重新编译并扫码预览。'
function billingRuntimeReady(s) {
  return typeof WEIGHTED_RULE_VERSION === 'string' && typeof s.setBillingRule === 'function' &&
    (s.billingRule === RULE_VERSION || s.billingRule === WEIGHTED_RULE_VERSION)
}
Page({
  data: { billingModes: BILLING_MODES, useWeightedRule: true, rows: [], month: '', result: null, sheet: false, sheetHours: '', sheetLessons: '', sheetUnit: 'hours', sheetError: '', sheetDuplicate: false, sheetHeight: 480, keyboardInset: 0, gradeIndex: 0, classIndex: 0, grades: GRADES, classes: [CLASS_NAMES[1], CLASS_NAMES[2], CLASS_NAMES[3]], keyboardOpen: false },
  onLoad() {
    this.unsubscribe = session().subscribe(() => this.render())
    this.keyboard = ({ height }) => { if (!this.focusedInput) return; this.keyboardHeight = height; this.updateSheetLayout() }
    wx.onKeyboardHeightChange(this.keyboard)
    this.render()
  },
  onShow() { this.resetKeyboardLayout(); this.render() },
  onHide() { this.resetKeyboardLayout() },
  onResize() { this.updateSheetLayout() },
  onUnload() { this.unsubscribe?.(); wx.offKeyboardHeightChange(this.keyboard) },
  resetKeyboardLayout() { this.focusedInput = ''; this.keyboardHeight = 0; this.updateSheetLayout() },
  focus(e) {
    this.focusedInput = `${e.currentTarget.dataset.key || 'sheet'}-${e.currentTarget.dataset.unit}`
    this.keyboardHeight = e.detail.height || 0
    this.updateSheetLayout()
  },
  releaseFocus(e) {
    // A late blur from the previous input must not reset a newly focused input.
    if (this.focusedInput === `${e.currentTarget.dataset.key || 'sheet'}-${e.currentTarget.dataset.unit}`) this.resetKeyboardLayout()
  },
  updateSheetLayout() {
    const { windowHeight = 650, screenHeight, screenTop } = wx.getWindowInfo?.() || {}
    const height = this.keyboardHeight || 0
    // Keyboard height is measured from the screen bottom; the page may end above
    // the native tab bar, or its viewport may already have shrunk for the keyboard.
    const bottomInset = Number.isFinite(screenHeight) && Number.isFinite(screenTop) ? Math.max(0, screenHeight - screenTop - windowHeight) : 0
    const keyboardInset = Math.max(0, height - bottomInset)
    this.setData({ keyboardOpen: height > 0, keyboardInset, sheetHeight: Math.max(0, Math.min(480, windowHeight - keyboardInset - 24)) })
  },
  render() {
    const s = session()
    const view = sessionView(s)
    const ready = billingRuntimeReady(s)
    this.setData({ ...view, billingReady: ready, runtimeError: ready ? '' : runtimeError,
      ...(ready ? {} : { useWeightedRule: false, result: null, canCalculate: false, canSave: false }),
      ...(s.identifying ? { sheet: false, sheetHours: '', sheetLessons: '', sheetError: '' } : {}) })
    leaveGuard(s.hasWork && s.resultState !== 'saved')
  },
  changeBillingRule(e) { run(() => {
    const s = session()
    if (!billingRuntimeReady(s)) return this.render()
    s.setBillingRule(e.detail.value ? WEIGHTED_RULE_VERSION : RULE_VERSION)
  }) },
  changeMonth(e) { run(() => session().setMonth(e.detail.value)) },
  openSheet() { if (!session().busy) { wx.hideKeyboard(); this.resetKeyboardLayout(); this.setData({ sheet: true, classIndex: 0, sheetHours: '', sheetLessons: '', sheetError: '', sheetUnit: 'hours' }); this.checkDuplicate() } },
  closeSheet() { run(async () => { if (!this.data.sheetDuplicate && (this.data.sheetHours || this.data.sheetLessons) && !await confirm('放弃面板内尚未添加的课时？')) return; this.setData({ sheet: false }); this.resetKeyboardLayout(); wx.hideKeyboard() }) },
  stop() {},
  chooseGrade(e) { this.setData({ gradeIndex: Number(e.detail.value) }); this.checkDuplicate() },
  chooseClass(e) { this.setData({ classIndex: Number(e.detail.value) }); this.checkDuplicate() },
  checkDuplicate() { this.setData({ sheetDuplicate: session().rows.some(r => r.gradeId === this.data.gradeIndex && r.classSize === this.data.classIndex + 1) }) },
  sheetInput(e) {
    const unit = e.currentTarget.dataset.unit, text = e.detail.value, parsed = parseQuantity(text, unit)
    const values = { sheetUnit: unit, sheetError: parsed.error || '', [unit === 'hours' ? 'sheetHours' : 'sheetLessons']: text }
    if (parsed.error === undefined && !/\.$/.test(text)) values[unit === 'hours' ? 'sheetLessons' : 'sheetHours'] = unit === 'hours' ? lessons(parsed.value) : hours(parsed.value)
    this.setData(values)
  },
  add() {
    run(() => {
      const existing = session().rows.some(r => r.gradeId === this.data.gradeIndex && r.classSize === this.data.classIndex + 1)
      const text = this.data.sheetUnit === 'hours' ? this.data.sheetHours : this.data.sheetLessons
      if (!existing) { const parsed = parseQuantity(text, this.data.sheetUnit); if (parsed.error) { this.setData({ sheetError: parsed.error }); throw new Error(parsed.error) } }
      const key = session().addRow(this.data.gradeIndex, this.data.classIndex + 1)
      if (!existing && text) session().updateRow(key, this.data.sheetUnit, text, true)
      this.setData({ sheet: false })
      this.resetKeyboardLayout()
      wx.hideKeyboard()
      wx.nextTick(() => wx.pageScrollTo({ selector: `#entry-${key}`, duration: 250 }))
    })
  },
  input(e) { run(() => session().updateRow(e.currentTarget.dataset.key, e.currentTarget.dataset.unit, e.detail.value)) },
  blur(e) { this.releaseFocus(e); run(() => session().updateRow(e.currentTarget.dataset.key, e.currentTarget.dataset.unit, e.detail.value, true)) },
  remove(e) {
    run(async () => {
      const key = e.currentTarget.dataset.key, row = session().rows.find(r => r.key === key)
      if (!row) return
      const epoch = session().epoch
      if ((row.hoursText || row.lessonsText) && !await confirm('删除这组已填写的课时？计算结果将需要重算。')) return
      if (epoch === session().epoch) session().removeRow(key)
    })
  },
  clear() { run(async () => { const epoch = session().epoch; if (session().hasWork && !await confirm('清空全部课时和当前试算？未保存内容将丢失。')) return; if (epoch === session().epoch) session().clear() }) },
  calculate() { run(() => {
    const s = session()
    if (!billingRuntimeReady(s)) return this.render()
    if (!sessionView(s).canCalculate) return
    this.resetKeyboardLayout()
    wx.hideKeyboard()
    try { s.calculate() }
    catch (e) { const row = s.rows.find(r => r.error); if (row) wx.pageScrollTo({ selector: `#entry-${row.key}`, duration: 250 }); throw e }
    wx.nextTick(() => wx.pageScrollTo({ selector: '#result', duration: 250 }))
  }) },
  save() { run(() => {
    const s = session()
    return billingRuntimeReady(s) ? s.save() : this.render()
  }) },
  confirmSave() { run(() => session().confirmSave()) },
  detail() { wx.navigateTo({ url: '/pages/detail/index?mode=trial' }) },
  record() { if (session().saved) wx.navigateTo({ url: `/pages/detail/index?id=${session().saved.id}` }) },
  sync() { run(() => session().identityReady ? session().refreshConfig() : session().identify()) },
  applyNew() { run(() => session().applyPending()) },
  keepOld() { session().keepCurrent() },
})
