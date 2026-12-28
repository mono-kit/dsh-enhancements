/* DSH 选区注解 · 三方向共用交互原型（纯前端，模型/发送/语音均为示意）
   方向：a 贴选区编辑 · b 输入区停靠编辑 · c 行内注脚编辑 */
(() => {
  'use strict'

  const DIRECTION = document.body.dataset.direction || 'a'

  // 示意数据：沿用对话里已经核对过的说法，不接入真实会话
  const PARAS = [
    '对，9 个参考的总计算量确实从 8.8 份降到了理论上的 2.68 份。',
    '我之前切换了比较基准，容易造成误解。',
    '假设原来单参考需要 100 个计算单位，按同一口径：',
    '原来 8.8 份、现在 2.68 份——变的不是参考数量，是每份的权重。',
  ]
  const QUOTES = {
    first: { para: 0, text: '9 个参考的总计算量确实从 8.8 份降到了理论上的 2.68 份', comment: '这个 2.68 份是只算乘法吗？把加法也计进去，再给一列拆解。' },
    second: { para: 1, text: '我之前切换了比较基准，容易造成误解。', comment: '那就统一回原来的比较基准，再下结论。' },
    third: { para: 2, text: '假设原来单参考需要 100 个计算单位', comment: '' },
  }
  const DRAFT = '按这个口径重算并逐项列出。'

  // ---------- 小工具 ----------
  const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
  const excerpt = (text, max) => text.length > max ? text.slice(0, max).trimEnd() + '…' : text

  const ICON_PATHS = {
    plusCircle: '<circle cx="8" cy="8" r="5.6"/><path d="M8 5.4v5.2M5.4 8h5.2"/>',
    plus: '<path d="M8 3.2v9.6M3.2 8h9.6"/>',
    layers: '<path d="M8 2.5 13 5 8 7.5 3 5z"/><path d="m3.5 8 4.5 2.3L12.5 8M3.5 10.7 8 13l4.5-2.3"/>',
    clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 4.8v3.4l2.2 1.3"/>',
    grid: '<rect x="2.6" y="2.6" width="4.4" height="4.4" rx="1.1"/><rect x="9" y="2.6" width="4.4" height="4.4" rx="1.1"/><rect x="2.6" y="9" width="4.4" height="4.4" rx="1.1"/><rect x="9" y="9" width="4.4" height="4.4" rx="1.1"/>',
    folder: '<path d="M2.4 4.6c0-.7.5-1.2 1.2-1.2h2.7l1.4 1.5h4.7c.7 0 1.2.5 1.2 1.2v5.1c0 .7-.5 1.2-1.2 1.2H3.6c-.7 0-1.2-.5-1.2-1.2z"/>',
    sliders: '<path d="M2.8 4.6h6.4M12.2 4.6h1M2.8 11.4h1M6.8 11.4h6.4"/><circle cx="10.7" cy="4.6" r="1.6"/><circle cx="5.3" cy="11.4" r="1.6"/>',
    gear: '<circle cx="8" cy="8" r="2.1"/><path d="M8 2.4v1.4M8 12.2v1.4M2.4 8h1.4M12.2 8h1.4M4 4l1 1M11 11l1 1M12 4l-1 1M5 11l-1 1"/>',
    chevronDown: '<path d="m4.4 6.2 3.6 3.6 3.6-3.6"/>',
    chevronRight: '<path d="m6.2 4.2 3.8 3.8-3.8 3.8"/>',
    dots: '<circle cx="3.2" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="12.8" cy="8" r="1" fill="currentColor" stroke="none"/>',
    more: '<circle cx="3.2" cy="8" r="1.05" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.05" fill="currentColor" stroke="none"/><circle cx="12.8" cy="8" r="1.05" fill="currentColor" stroke="none"/>',
    panel: '<rect x="2.4" y="3" width="11.2" height="10" rx="2"/><path d="M9.8 3v10"/>',
    copy: '<rect x="5.4" y="5.4" width="7.6" height="7.6" rx="1.6"/><path d="M10.4 5.4V4.2c0-.7-.5-1.2-1.2-1.2H4.2c-.7 0-1.2.5-1.2 1.2v5c0 .7.5 1.2 1.2 1.2h1"/>',
    thumbUp: '<path d="M5.3 7.2 7.7 3c.8-.1 1.4.4 1.4 1.2v2.1h2.7c.7 0 1.2.6 1.1 1.3l-.6 3.4c-.1.6-.7 1.1-1.3 1.1H5.3"/><path d="M5.3 7.2v5H2.8V7.2z"/>',
    thumbDown: '<g transform="translate(0 16) scale(1 -1)"><path d="M5.3 7.2 7.7 3c.8-.1 1.4.4 1.4 1.2v2.1h2.7c.7 0 1.2.6 1.1 1.3l-.6 3.4c-.1.6-.7 1.1-1.3 1.1H5.3"/><path d="M5.3 7.2v5H2.8V7.2z"/></g>',
    bubble: '<path d="M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z"/><path d="M5 6h6M5 8.4h3.8"/>',
    trash: '<path d="M2.8 4.4h10.4M6.2 4.4V2.9h3.6v1.5M4.1 4.4l.6 8.3c.1.4.4.6.8.6h5c.4 0 .7-.2.8-.6l.6-8.3M6.7 6.9v3.9M9.3 6.9v3.9"/>',
    mic: '<rect x="6.1" y="2.2" width="3.8" height="6.9" rx="1.9"/><path d="M3.8 7.6a4.2 4.2 0 0 0 8.4 0M8 11.8v2.1"/>',
    arrowUp: '<path d="M8 13V3.3M4 7.3 8 3.3l4 4"/>',
    shield: '<path d="M8 2.2 12.8 4v3.8c0 2.8-1.9 4.9-4.8 6-2.9-1.1-4.8-3.2-4.8-6V4z"/><path d="m5.9 8 1.5 1.5 2.8-2.9"/>',
  }
  const icon = (name, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`

  // ---------- 应用外壳（DSH 布局与真实界面同构，内容为示意） ----------
  const app = document.getElementById('app')
  app.innerHTML = `
    <aside class="sidebar" aria-label="侧栏示意">
      <div class="brand">
        <span class="brand__mark" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="brand__name">DeepSeek Harness</span>
        <span class="brand__tag">LOCAL</span>
      </div>
      <div class="side-new"><span aria-hidden="true">${icon('plusCircle', 17)}</span>新会话</div>
      <div class="side-nav">
        <div class="side-item">${icon('layers')}插件</div>
        <div class="side-item">${icon('clock')}自动化任务</div>
        <div class="side-item">${icon('grid')}更多</div>
      </div>
      <div class="side-label">工作区</div>
      <div class="side-workspace">${icon('folder', 16)}<span>dsh-enhancements</span><span class="side-dots" aria-hidden="true">···</span></div>
      <div class="side-sessions">
        <div class="session-row is-active"><span>核对 9 个参考的计算量</span><em>刚刚</em></div>
        <div class="session-row"><span>整理对比口径</span><em>昨天</em></div>
        <div class="session-row"><span>窗口清单一致性复查</span><em>周一</em></div>
      </div>
      <div class="side-spacer"></div>
      <div class="side-settings"><div class="side-item">${icon('gear')}设置</div></div>
    </aside>
    <main class="main">
      <header class="topbar">
        <span class="topbar__title">核对 9 个参考的计算量</span>
        <span class="topbar__meta">已保存</span>
        <span class="topbar__actions" aria-hidden="true">
          <span class="icon-btn">${icon('panel')}</span>
          <span class="icon-btn">${icon('more')}</span>
        </span>
      </header>
      <nav class="tabs" aria-label="会话视图">
        <span class="tab is-active">对话</span>
        <span class="tab">轨迹</span>
        <span class="tab" aria-hidden="true">···</span>
      </nav>
      <section class="chat" id="chatScroll" aria-label="对话示意">
        <div class="chat__inner" id="chatInner">
          <div class="turn turn--user"><div class="bubble">9 个参考现在一共要多少计算量？之前不是 8.8 份吗？</div></div>
          <div class="turn turn--assistant" id="assistantTurn"></div>
          <div id="sentBlock"></div>
          <div class="float-layer" id="floatLayer"></div>
        </div>
      </section>
      <footer class="composer-wrap">
        <form class="composer no-rail" id="composer" autocomplete="off">
          <div class="composer__rail" id="rail"></div>
          <div class="composer__input" id="draftInput" contenteditable="true" role="textbox" aria-multiline="true" aria-label="消息" spellcheck="false"></div>
          <div class="composer__bar">
            <span class="icon-btn attach-btn" aria-hidden="true">${icon('plusCircle', 18)}</span>
            <span class="chip" aria-hidden="true">${icon('shield', 15)}工作区写入${icon('chevronDown', 12)}</span>
            <span class="composer__spacer"></span>
            <span class="chip chip--model" aria-hidden="true">DeepSeek${icon('chevronDown', 12)}</span>
            <button class="send-circle is-idle" id="draftSend" type="button" aria-label="发送草稿（原型占位）" title="普通消息发送不在这个原型里">${icon('arrowUp', 16)}</button>
          </div>
        </form>
        <div class="composer-foot"><span class="prototype-note">原型 · 注解与草稿数据均为示意</span><span>模型：示意</span></div>
      </footer>
    </main>`

  const els = {
    app,
    chat: document.getElementById('chatScroll'),
    chatInner: document.getElementById('chatInner'),
    assistant: document.getElementById('assistantTurn'),
    sent: document.getElementById('sentBlock'),
    floatLayer: document.getElementById('floatLayer'),
    rail: document.getElementById('rail'),
    composer: document.getElementById('composer'),
    draftInput: document.getElementById('draftInput'),
    draftSend: document.getElementById('draftSend'),
    demoBar: document.querySelector('.demo-bar'),
    toast: document.getElementById('toast'),
  }

  // ---------- 状态 ----------
  let seq = 0
  let toastTimer = 0
  let pointerDownHadPending = false
  const state = {
    stateName: 'draft',
    annotations: [],
    editingId: null,
    pendingSelection: null,
    draftText: '',
    sent: [],
  }

  function nextId() { seq += 1; return `ann-${seq}` }
  function nextNum() { return state.annotations.reduce((max, a) => Math.max(max, a.num), 0) + 1 }
  function rangeOf(quote) {
    const start = PARAS[quote.para].indexOf(quote.text)
    return { para: quote.para, start, end: start + quote.text.length }
  }
  function makeAnn(quote, status, num) {
    const range = rangeOf(quote)
    return { id: nextId(), num, para: range.para, start: range.start, end: range.end, quote: quote.text, comment: quote.comment || '', status }
  }
  function editingAnn() { return state.annotations.find((a) => a.id === state.editingId) || null }
  function resetState() {
    state.annotations = []
    state.editingId = null
    state.pendingSelection = null
    state.draftText = ''
    state.sent = []
    seq = 0
  }

  /** 四个预设演示状态；在页面里继续点按钮会进入自定义状态。 */
  function setState(name) {
    resetState()
    state.stateName = name
    if (name === 'new') {
      // 新建：选中第 3 段的一截文字，选区末尾出现「+」，点 + 才打开评论编辑器
      const range = rangeOf(QUOTES.third)
      state.pendingSelection = { ...range, quote: QUOTES.third.text }
    } else if (name === 'draft') {
      state.annotations = [makeAnn(QUOTES.first, 'saved', 1)]
      state.draftText = DRAFT
    } else if (name === 'edit') {
      const first = makeAnn(QUOTES.first, 'saved', 1)
      const second = makeAnn(QUOTES.second, 'saved', 2)
      state.annotations = [first, second]
      state.editingId = second.id
      state.draftText = DRAFT
    } else if (name === 'sent') {
      state.sent = [{ quote: QUOTES.second.text, comment: QUOTES.second.comment }]
    }
    render({ scroll: 'top' })
  }

  // ---------- HTML 片段 ----------
  function editorHtml(ann, variant) {
    const isNew = ann.status === 'new'
    const value = ann.draft ?? ann.comment
    const head = variant === 'pop' ? '' : `
      <div class="annot-editor__head">
        <span class="annot-card__num">${ann.num}</span>
        <span class="annot-editor__quote">“${esc(excerpt(ann.quote, 58))}”</span>
      </div>`
    const actions = isNew
      ? `<button class="btn btn--ghost btn--sm" type="button" data-editor-action="cancel">取消</button>
         <button class="btn btn--ghost btn--sm" type="button" data-editor-action="add" title="添加到输入区（Enter）">添加<kbd>↵</kbd></button>
         <button class="btn btn--primary btn--sm" type="button" data-editor-action="send" title="立即发送（⌘/Ctrl + Enter）">发送<kbd>⌘↵</kbd></button>`
      : `<button class="btn btn--quiet btn--sm" type="button" data-editor-action="cancel">取消</button>
         <button class="btn btn--primary btn--sm" type="button" data-editor-action="save" title="保存修改（Enter）">保存</button>`
    return `<div class="annot-editor annot-editor--${variant}" data-editor-id="${ann.id}" data-editor-mode="${isNew ? 'new' : 'edit'}" role="dialog" aria-label="注解 ${ann.num} 的编辑器">
      ${head}
      <textarea class="annot-editor__input" data-editor-input rows="2" placeholder="加一条评论（可不填）…" aria-label="注解 ${ann.num} 的评论">${esc(value)}</textarea>
      <div class="annot-editor__bar">
        <button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-editor-action="delete" aria-label="删除注解" title="删除注解">${icon('trash', 15)}</button>
        <button class="icon-btn icon-btn--sm" type="button" data-editor-action="voice" aria-label="语音输入（原型占位）" title="语音输入（原型占位）">${icon('mic', 15)}</button>
        <span class="editor-spacer"></span>
        ${actions}
      </div>
    </div>`
  }

  function cardHtml(ann, active) {
    return `<div class="annot-card${active ? ' is-editing' : ''}" role="button" tabindex="0" data-open-annotation="${ann.id}" aria-label="编辑注解 ${ann.num}">
      <span class="annot-card__icon">${icon('bubble', 16)}</span>
      <span class="annot-card__body">
        <span class="annot-card__title">注解 ${ann.num}</span>
        <span class="annot-card__quote">“${esc(excerpt(ann.quote, 26))}”</span>
      </span>
      <button class="annot-card__more is-danger" type="button" data-delete-annotation="${ann.id}" aria-label="移除注解 ${ann.num}" title="移除注解">${icon('dots', 16)}</button>
    </div>`
  }

  function railHtml(editing) {
    let html = ''
    const dockEditor = DIRECTION === 'b' && editing
    if (dockEditor) html += `<div class="rail__editor">${editorHtml(editing, 'dock')}</div>`
    for (const ann of state.annotations) {
      if (ann.status !== 'saved') continue
      if (dockEditor && ann.id === editing.id) continue
      html += cardHtml(ann, ann.id === state.editingId)
    }
    return html
  }

  function paragraphBlock(index, editing) {
    const text = PARAS[index]
    const ranges = []
    for (const ann of state.annotations) {
      if (ann.para === index) ranges.push({ start: ann.start, end: ann.end, ann })
    }
    if (state.pendingSelection && state.pendingSelection.para === index) {
      ranges.push({ start: state.pendingSelection.start, end: state.pendingSelection.end, pending: true })
    }
    ranges.sort((a, b) => a.start - b.start)
    let html = ''
    let cursor = 0
    for (const range of ranges) {
      if (range.start < cursor) continue
      if (range.start > cursor) html += esc(text.slice(cursor, range.start))
      if (range.pending) {
        html += `<mark class="annot-mark annot-mark--pending">${esc(text.slice(range.start, range.end))}</mark>`
      } else {
        html += `<mark class="annot-mark" data-mark-id="${range.ann.id}" data-num="${range.ann.num}">${esc(text.slice(range.start, range.end))}</mark>`
      }
      cursor = range.end
    }
    html += esc(text.slice(cursor))
    const editingThisPara = editing !== null && editing.para === index
    let block = `<div class="para-block"><p class="para" data-para="${index}">${html}</p>`
    if (DIRECTION === 'c' && editingThisPara) block += editorHtml(editing, 'inline')
    block += '</div>'
    return block
  }

  function assistantHtml(editing) {
    let html = `<div class="answer-meta">${icon('chevronRight', 11)}已完成，用时 4 秒</div><div class="answer" id="answer">`
    for (let i = 0; i < PARAS.length; i += 1) html += paragraphBlock(i, editing)
    html += `</div>
      <div class="msg-actions" aria-hidden="true">
        <span class="icon-btn">${icon('copy', 15)}</span>
        <span class="icon-btn">${icon('thumbUp', 15)}</span>
        <span class="icon-btn">${icon('thumbDown', 15)}</span>
        <span class="icon-btn">${icon('more', 15)}</span>
        <span class="msg-time">12:47</span>
      </div>`
    return html
  }

  function sentHtml() {
    return state.sent.map((item) => `<div class="turn turn--user turn--sent">
      <div class="bubble bubble--annot">
        <div class="bubble__quote">${esc(item.quote)}</div>
        ${item.comment ? `<div class="bubble__text">${esc(item.comment)}</div>` : ''}
      </div>
    </div>`).join('')
  }

  function selectPlusHtml() {
    return `<button type="button" class="select-plus" data-select-plus aria-label="给选中的文字添加评论" title="添加评论">${icon('plus', 11)}</button>`
  }

  // 真实 DSH 里这一排由 message-quotes 的 Quote text 和 client-ui-sidechat 的 Side conversation 组成；
  // 原型里只做外观示意，点击不会执行原生动作。SCE 的 + 不再贴在这一排上，而是去选区第一行的左侧槽位。
  function nativeSelectionBarHtml() {
    return `<div class="native-actions" role="group" aria-label="DSH 原有选区动作（原型示意）">
      <button type="button" class="native-action" data-native-action="quote">Quote text</button>
      <button type="button" class="native-action" data-native-action="side">Side conversation</button>
    </div>`
  }

  // ---------- 渲染 ----------
  function render({ focusEditor = true, scroll = 'keep' } = {}) {
    const previousScroll = els.chat.scrollTop
    const editing = editingAnn()

    els.assistant.innerHTML = assistantHtml(editing)
    els.sent.innerHTML = sentHtml()

    // 浮层里是：原生动作条（选中时）、左侧槽位的「+」（选中时）、各注解的编号徽标、A 的贴选区编辑器
    const nativeBar = state.pendingSelection ? `<div class="native-bar" data-native-bar>${nativeSelectionBarHtml()}</div>` : ''
    const plus = state.pendingSelection ? selectPlusHtml() : ''
    const badges = state.annotations
      .map((ann) => `<span class="annot-badge" data-annot-badge="${ann.id}" aria-hidden="true">${ann.num}</span>`)
      .join('')
    const popover = DIRECTION === 'a' && editing ? editorHtml(editing, 'pop') : ''
    els.floatLayer.innerHTML = nativeBar + plus + badges + popover

    // 输入区里的注解摘要卡片（B 的编辑态把编辑器也停靠在输入区）
    els.rail.innerHTML = railHtml(editing)
    const hasRail = els.rail.children.length > 0
    els.composer.classList.toggle('has-rail', hasRail)
    els.composer.classList.toggle('no-rail', !hasRail)

    // 不打断正在输入的普通草稿
    if (document.activeElement !== els.draftInput && els.draftInput.innerText !== state.draftText) {
      els.draftInput.textContent = state.draftText
    }

    document.querySelectorAll('[data-editor-input]').forEach((textarea) => autoGrow(textarea))
    els.draftSend.classList.toggle('is-idle', state.draftText.trim() === '' && !state.annotations.some((a) => a.status === 'saved'))

    updateDemoBar()
    repositionFloats()

    if (focusEditor && editing) {
      const textarea = document.querySelector('[data-editor-input]')
      if (textarea) {
        textarea.focus({ preventScroll: true })
        const end = textarea.value.length
        textarea.setSelectionRange(end, end)
      }
    }
    if (scroll === 'top') els.chat.scrollTop = 0
    else if (scroll === 'bottom') els.chat.scrollTop = els.chat.scrollHeight
    else els.chat.scrollTop = previousScroll
  }

  function updateDemoBar() {
    els.demoBar.querySelectorAll('[data-set-state]').forEach((button) => {
      const active = button.dataset.setState === state.stateName
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    })
  }

  function autoGrow(textarea) {
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 62), 168)}px`
  }

  function repositionFloats() {
    const innerRect = els.chatInner.getBoundingClientRect()
    const answerRect = els.assistant.querySelector('.answer').getBoundingClientRect()
    const answerLeft = answerRect.left - innerRect.left
    const visibleLeft = els.chat.getBoundingClientRect().left - innerRect.left + 8
    const editing = editingAnn()
    const pendingMark = els.assistant.querySelector('.annot-mark--pending')

    // 原生动作条维持 DSH 自己的定位：选区首行上方水平居中，放不下才翻到下方
    const nativeBar = els.floatLayer.querySelector('.native-bar')
    if (nativeBar && pendingMark) {
      const rects = [...pendingMark.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      const anchorRect = rects[0] || pendingMark.getBoundingClientRect()
      const width = nativeBar.offsetWidth
      const height = nativeBar.offsetHeight
      const minLeft = answerRect.left - innerRect.left
      const maxLeft = answerRect.right - innerRect.left - width
      let left = (anchorRect.left + anchorRect.width / 2 - innerRect.left) - width / 2
      left = Math.min(Math.max(left, Math.min(minLeft, maxLeft)), Math.max(minLeft, maxLeft))
      let top = anchorRect.top - innerRect.top - height - 8
      if (top < 4) top = anchorRect.bottom - innerRect.top + 8
      nativeBar.style.left = `${Math.round(left)}px`
      nativeBar.style.top = `${Math.round(top)}px`
    }

    // + 入口：选区第一行的左侧槽位（正文列左缘外的留白），与第一行垂直居中
    const plus = els.floatLayer.querySelector('.select-plus')
    if (plus && pendingMark) {
      const rects = [...pendingMark.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      const firstRect = rects[0] || pendingMark.getBoundingClientRect()
      plus.style.left = `${Math.round(Math.max(answerLeft - plus.offsetWidth - 8, visibleLeft))}px`
      plus.style.top = `${Math.round(firstRect.top - innerRect.top + (firstRect.height - plus.offsetHeight) / 2)}px`
    }

    // 每个注解的编号徽标都挂在各自选区第一行的左侧，与 + 同一个槽位（不再贴在选区右上角）
    els.floatLayer.querySelectorAll('.annot-badge').forEach((badge) => {
      const ann = state.annotations.find((item) => item.id === badge.dataset.annotBadge)
      const mark = ann ? els.assistant.querySelector(`[data-mark-id="${ann.id}"]`) : null
      if (!mark) return
      const rects = [...mark.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      const firstRect = rects[0] || mark.getBoundingClientRect()
      badge.style.left = `${Math.round(Math.max(answerLeft - badge.offsetWidth - 8, visibleLeft))}px`
      badge.style.top = `${Math.round(firstRect.top - innerRect.top + (firstRect.height - badge.offsetHeight) / 2)}px`
    })

    if (DIRECTION === 'a' && editing) {
      const editor = els.floatLayer.querySelector('.annot-editor')
      const mark = els.assistant.querySelector(`[data-mark-id="${editing.id}"]`)
      if (!editor || !mark) return
      const firstRect = mark.getClientRects()[0] || mark.getBoundingClientRect()
      const width = editor.offsetWidth
      const height = editor.offsetHeight
      const center = firstRect.left + firstRect.width / 2 - innerRect.left
      const minLeft = answerRect.left - innerRect.left
      const maxLeft = answerRect.right - innerRect.left - width
      const left = Math.min(Math.max(center - width / 2, minLeft), Math.max(minLeft, maxLeft))
      // 优先贴在选区下方，保证被评论的原文和编号不被编辑器挡住；
      // 下方空间不够时才翻到选区上方（仍然会盖住相邻内容，这是方向 A 的取舍）。
      const visibleBottom = els.chat.getBoundingClientRect().bottom - innerRect.top - 10
      let top = firstRect.bottom - innerRect.top + 10
      if (top + height > visibleBottom) top = Math.max(8, firstRect.top - innerRect.top - height - 10)
      editor.style.left = `${Math.round(left)}px`
      editor.style.top = `${Math.round(top)}px`
    }
  }

  // ---------- 注解操作 ----------
  function closeEditorInState() {
    const ann = editingAnn()
    if (ann && ann.status === 'new') state.annotations = state.annotations.filter((a) => a.id !== ann.id)
    else if (ann) delete ann.draft
    state.editingId = null
  }

  function openAnnotation(id) {
    const target = state.annotations.find((a) => a.id === id)
    if (!target || target.status !== 'saved') return
    closeEditorInState()
    state.pendingSelection = null
    target.draft = target.comment
    state.editingId = id
    state.stateName = 'custom'
    render()
  }

  function removeAnnotation(id) {
    const ann = state.annotations.find((a) => a.id === id)
    if (!ann) return
    if (state.editingId === id) state.editingId = null
    state.annotations = state.annotations.filter((a) => a.id !== id)
    state.stateName = 'custom'
    render()
    showToast(`已移除注解 ${ann.num}`)
  }

  function commitEditor(ann) {
    ann.comment = String(ann.draft ?? ann.comment).trim()
    delete ann.draft
  }

  function handleEditorAction(action, id) {
    const ann = state.annotations.find((a) => a.id === id)
    if (!ann) return
    if (action === 'voice') { showToast('语音输入是原型占位，未接入实际能力'); return }
    if (action === 'delete') { removeAnnotation(id); return }
    if (action === 'cancel') {
      closeEditorInState()
      state.stateName = 'custom'
      render()
      return
    }
    if (action === 'save') {
      commitEditor(ann)
      state.editingId = null
      state.stateName = 'custom'
      render()
      showToast(`已保存注解 ${ann.num}`)
      return
    }
    if (action === 'add') {
      commitEditor(ann)
      ann.status = 'saved'
      state.editingId = null
      state.stateName = 'custom'
      render()
      showToast(`注解 ${ann.num} 已添加到输入区`)
      focusDraftEnd()
      return
    }
    if (action === 'send') {
      commitEditor(ann)
      state.sent.push({ quote: ann.quote, comment: ann.comment })
      state.annotations = state.annotations.filter((a) => a.id !== id)
      state.editingId = null
      state.stateName = 'custom'
      render()
      showToast('注解已发送')
      requestAnimationFrame(() => { els.chat.scrollTop = els.chat.scrollHeight })
    }
  }

  function focusDraftEnd() {
    els.draftInput.focus({ preventScroll: true })
    const range = document.createRange()
    range.selectNodeContents(els.draftInput)
    range.collapse(false)
    const selection = window.getSelection()
    if (selection) { selection.removeAllRanges(); selection.addRange(range) }
  }

  function showToast(text) {
    els.toast.textContent = text
    // 始终浮在输入区上方：B 的输入区展开编辑器后会变高，固定 bottom 会压住编辑器
    const composerTop = els.composer.getBoundingClientRect().top
    els.toast.style.bottom = `${Math.max(24, window.innerHeight - composerTop + 12)}px`
    els.toast.classList.add('is-visible')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => els.toast.classList.remove('is-visible'), 1900)
  }

  // ---------- 段落 hover 出现的「+」入口 ----------
  // 把浏览器选区换算成段落里的字符区间；只有起止点都在同一段内才采用。
  function rangeInParagraph(paraIndex, range) {
    const paraEl = els.assistant.querySelector(`p[data-para="${paraIndex}"]`)
    if (!paraEl) return null
    const inside = (node) => {
      const el = node.nodeType === 1 ? node : node.parentElement
      return !!(el && paraEl.contains(el))
    }
    if (!inside(range.startContainer) || !inside(range.endContainer)) return null
    const before = document.createRange()
    before.setStart(paraEl, 0)
    before.setEnd(range.startContainer, range.startOffset)
    const through = document.createRange()
    through.setStart(paraEl, 0)
    through.setEnd(range.endContainer, range.endOffset)
    let start = before.toString().length
    let end = through.toString().length
    if (end <= start) return null
    const raw = PARAS[paraIndex].slice(start, end)
    const leading = raw.length - raw.trimStart().length
    const trailing = raw.length - raw.trimEnd().length
    start += leading
    end -= trailing
    if (end <= start) return null
    return { para: paraIndex, start, end, quote: PARAS[paraIndex].slice(start, end) }
  }

  function overlapsExistingAnnotation(paraIndex, start, end) {
    return state.annotations.some((a) => a.para === paraIndex && start < a.end && end > a.start)
  }

  /** 读取浏览器当前选区；只有落在同一个助手段落里的非空选区才成立。 */
  function readCurrentSelection() {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
    const range = selection.getRangeAt(0)
    const startParaEl = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest?.('p[data-para]')
    const endParaEl = (range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement)?.closest?.('p[data-para]')
    if (!startParaEl || !endParaEl || startParaEl !== endParaEl) return null
    const paraIndex = Number(startParaEl.dataset.para)
    if (!Number.isInteger(paraIndex) || PARAS[paraIndex] === undefined) return null
    return rangeInParagraph(paraIndex, range)
  }

  /** 把“刚框选好的文字”变成待评论选区：高亮保留，末端出现 +，此时还没有注解对象。 */
  function showPendingFromSelection(info) {
    closeEditorInState()
    window.getSelection()?.removeAllRanges()
    state.pendingSelection = info
    state.editingId = null
    state.stateName = 'custom'
    render({ focusEditor: false })
  }

  function openAnnotationFromSelection() {
    const pending = state.pendingSelection
    if (!pending) return
    if (overlapsExistingAnnotation(pending.para, pending.start, pending.end)) {
      state.pendingSelection = null
      render({ focusEditor: false })
      return
    }
    state.pendingSelection = null
    const ann = { id: nextId(), num: nextNum(), para: pending.para, start: pending.start, end: pending.end, quote: pending.quote, comment: '', status: 'new' }
    state.annotations.push(ann)
    state.editingId = ann.id
    state.stateName = 'custom'
    render()
  }

  // ---------- 事件 ----------
  document.addEventListener('click', (event) => {
    const stateButton = event.target.closest?.('[data-set-state]')
    if (stateButton) { setState(stateButton.dataset.setState); return }
  })

  app.addEventListener('click', (event) => {
    const target = event.target
    const nativeAction = target.closest?.('[data-native-action]')
    if (nativeAction) { showToast(`${nativeAction.textContent.trim()} 是 DSH 原有动作，评论不改动它`); return }
    const plusButton = target.closest?.('[data-select-plus]')
    if (plusButton) { openAnnotationFromSelection(); return }
    const removeButton = target.closest?.('[data-delete-annotation]')
    if (removeButton) { event.stopPropagation(); removeAnnotation(removeButton.dataset.deleteAnnotation); return }
    const editorButton = target.closest?.('[data-editor-action]')
    if (editorButton) {
      const editorEl = editorButton.closest('[data-editor-id]')
      if (editorEl) handleEditorAction(editorButton.dataset.editorAction, editorEl.dataset.editorId)
      return
    }
    const card = target.closest?.('[data-open-annotation]')
    if (card) { openAnnotation(card.dataset.openAnnotation); return }
    if (target.closest?.('#draftSend')) showToast('普通消息发送不在这个原型里，注解用编辑器里的「发送」')
  })

  app.addEventListener('keydown', (event) => {
    const target = event.target
    if (event.key === 'Enter' || event.key === ' ') {
      const card = target.closest?.('[data-open-annotation]')
      if (card && target === card) { event.preventDefault(); openAnnotation(card.dataset.openAnnotation); return }
    }
    if (target.matches?.('[data-editor-input]')) {
      if (event.isComposing || event.keyCode === 229) return
      const editorEl = target.closest('[data-editor-id]')
      if (!editorEl) return
      const ann = state.annotations.find((a) => a.id === editorEl.dataset.editorId)
      if (!ann) return
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        handleEditorAction(ann.status === 'new' ? 'send' : 'save', ann.id)
      } else if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        handleEditorAction(ann.status === 'new' ? 'add' : 'save', ann.id)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        handleEditorAction('cancel', ann.id)
      }
    } else if (target === els.draftInput) {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        showToast('普通消息发送不在这个原型里，注解用编辑器里的「发送」')
      }
    }
  })

  app.addEventListener('input', (event) => {
    const target = event.target
    if (target.matches?.('[data-editor-input]')) {
      const editorEl = target.closest('[data-editor-id]')
      const ann = state.annotations.find((a) => a.id === editorEl?.dataset.editorId)
      if (ann) {
        ann.draft = target.value
        autoGrow(target)
        repositionFloats()
      }
    } else if (target === els.draftInput) {
      state.draftText = target.innerText.replace(/\n+$/u, '')
      els.draftSend.classList.toggle('is-idle', state.draftText.trim() === '' && !state.annotations.some((a) => a.status === 'saved'))
    }
  })

  // 选区 → +：鼠标松开后读取选区并把它变成待评论选区。
  // + 上的 mousedown 需要 preventDefault，否则浏览器先收起选区，document mouseup / selectionchange 会抢在 click 前面清掉待评论状态。
  document.addEventListener('mousedown', (event) => {
    pointerDownHadPending = !!state.pendingSelection
    if (event.target.closest?.('.select-plus')) event.preventDefault()
  }, true)
  document.addEventListener('mouseup', (event) => {
    const target = event.target
    window.setTimeout(() => {
      if (target.closest?.('.demo-bar') || target.closest?.('.select-plus') || target.closest?.('.native-action')) return
      const info = readCurrentSelection()
      if (info && !overlapsExistingAnnotation(info.para, info.start, info.end)) {
        showPendingFromSelection(info)
        return
      }
      if (pointerDownHadPending && state.pendingSelection) {
        state.pendingSelection = null
        state.stateName = 'custom'
        render({ focusEditor: false })
      }
    }, 0)
  }, true)
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (state.editingId) { event.preventDefault(); handleEditorAction('cancel', state.editingId) }
    else if (state.pendingSelection) {
      event.preventDefault()
      state.pendingSelection = null
      state.stateName = 'custom'
      render({ focusEditor: false })
    }
  })
  window.addEventListener('resize', repositionFloats)

  // ---------- 启动 ----------
  const params = new URLSearchParams(window.location.search)
  if (params.get('bare') === '1') document.body.classList.add('is-bare')
  setState(document.body.dataset.initialState || 'edit')
  window.__selectionAnnotationPrototype = { setState, getState: () => state, render }
})()
