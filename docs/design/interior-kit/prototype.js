(() => {

  // 独立交互稿。每部手机有自己的内存数据，不接入客户端或远端服务。
  const assets = '../../../public/'
  const portrait = '../standard-themes/art/pero-sketch.webp'
  const avatars = [portrait, assets + 'avatars/pero.jpg', assets + 'avatars/nana.jpg']
  const logos = ['doubao', 'deepseek', 'qwen', 'gemini', 'claude']
  const choices = {
    modelId: [
      'doubao-seed-2-1-pro-260915', 'doubao-seed-2-1-lite', 'doubao-seed-2-0-mini',
      'deepseek-v4-flash', 'deepseek-v4-pro', 'qwen3-max', 'qwen3.5-plus',
      'gemini-3-pro', 'claude-sonnet-4-6'
    ],
    chatModel: ['豆包', 'DeepSeek V4 Flash', 'Qwen3 Max', 'Gemini 3 Pro', 'Claude Sonnet'],
    mode: ['单聊', '极简', '聊天', '工作'],
    reasoning: ['默认', '关闭', '低', '中', '高'],
    thinking: ['默认', '关闭', '低', '中', '高'],
    provider: ['秋月 API', '火山方舟', '个人连接'],
    protocol: ['OpenAI 兼容', 'Anthropic', 'Gemini'],
    execute: ['每次询问', '仅敏感操作询问', '禁止执行'],
    context: ['32k', '64k', '128k', '256k'],
    memory: ['最近 16 条', '最近 32 条', '最近 64 条', '自动'],
    voice: ['清澈', '元气', '轻柔'],
    part: ['基础', '调参', '连接'],
    example: ['常用', '全部', '收藏']
  }
  const modes = [
    ['chat', 'blue', '只对话，不使用扩展工具'],
    ['thought', 'iris', '保留基础能力，暂停技能'],
    ['bow', 'pink', '日常对话，可用工具与技能'],
    ['tasks', 'mint', '使用工具完成多步任务']
  ]
  const tools = [
    ['search', 'blue', '网页搜索', '查找公开资料'],
    ['file', 'iris', '读取文件', '读取工作区中的文件'],
    ['image', 'pink', '查看图片', '分析图片内容'],
    ['clock', 'honey', '设置提醒', '按指定时间提醒你'],
    ['notebook', 'mint', '记忆检索', '查找已保存的记忆'],
    ['library', 'blue', '整理资料', '整理工作区文档']
  ]
  const skills = [
    ['notebook', 'iris', '写作助手', '续写、润色和校对'],
    ['theme', 'pink', '配色灵感', '为插画搭配颜色'],
    ['library', 'blue', '资料整理', '把长文整理成提纲'],
    ['tasks', 'mint', '每日计划', '按优先级安排待办']
  ]
  const initial = {
    name: '豆包', modelId: choices.modelId[0], provider: '秋月 API', protocol: 'OpenAI 兼容',
    shared: true, endpoint: 'https://api.example.com/v1', token: 'example', context: '128k',
    defaultModel: true, reasoning: '默认', temperature: .7, topP: .9, output: '8192',
    stream: true, vision: true, audio: false, chatModel: '豆包', thinking: '高',
    mode: '聊天', execute: '每次询问', memory: '自动', mind: true,
    role: '佩诺拉', nickname: '主人', avatar: 0, voice: '元气', autoVoice: false,
    persona: '活泼好奇的猫耳少女，喜欢画画和收集蝴蝶结。说话轻快，偶尔会在句尾带上「喵」。',
    greeting: '回来啦！今天想和我聊点什么呀？',
    tools: [true, true, true, false, true, false], skills: [true, false, true, false],
    demoName: '佩诺拉', demoId: '', demoNote: '想看今天的晚霞。', demoSearch: '', demoOn: true,
    demoOff: false, example: '常用'
  }
  const titles = {
    model: '编辑模型', session: '会话设置', role: '编辑角色', provider: '编辑连接',
    tools: '工具管理', skills: '技能管理', inputs: '表单控件', actions: '按钮与状态', rows: '列表与弹层'
  }
  const boards = {
    pages: [['model'], ['session'], ['role']],
    sheets: [['model', 'modelId'], ['session', 'mode'], ['role', 'unsaved']],
    kit: [['inputs'], ['actions'], ['rows']]
  }
  const symbols = {
    search: '<circle cx="10.6" cy="10.6" r="7.1"/><path d="m16 16 5 5"/>',
    refresh: '<path d="M20 9a8.3 8.3 0 1 0-.6 8M20 3v6h-6"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon: '<path d="M20.5 14.8A9 9 0 0 1 9.3 3.5a9 9 0 1 0 11.2 11.3Z"/><path d="M17 3v6m-3-3h6"/>',
    expand: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
    shrink: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
    stream: '<path d="M2 12h4l3-8 5 16 3-8h5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3" class="glyph-face"/><path d="m4.5 18 4-4 2.5 2 4.7-5 5 5"/><circle cx="8.5" cy="9.5" r="1.3"/>',
    mic: '<rect x="9" y="2.5" width="6" height="12" rx="3" class="glyph-face"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/>',
    sparkle: '<path class="glyph-face" d="m10 4 2.4 6.5L19 13l-6.6 2.5L10 22l-2.4-6.5L1 13l6.6-2.5Z"/><path d="M19 2v6m-3-3h6"/>',
    star: '<path class="glyph-face" d="m12 2 3.1 6.6 7 1-5.1 5 .9 7-5.9-3.4-6 3.4 1-7-5-5 7-1Z"/>',
    shield: '<path class="glyph-face" d="m12 2 8 3.3v6.2q0 6.5-8 10.5-8-4-8-10.5V5.3Z"/><path d="m8.5 12 2.4 2.4 4.7-5"/>',
    camera: '<path class="glyph-face" d="M4 7h3l1.8-3h6.4L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.6"/>',
    alert: '<circle cx="12" cy="12" r="9" class="glyph-face"/><path d="M12 7v6m0 3v.3"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10v7m4-7v7"/>',
    eye: '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>'
  }
  function icon(name, tone = '') {
    const svg = symbols[name]
      ? `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg>`
      : studyIcon(name)
    return previewGlyph(name, svg, tone)
  }
  const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const providerLogo = name => `<img class="logo" alt="" src="${assets}model-brands/${name}-color.svg">`
  const logoFor = id => logos.find(name => id.toLowerCase().includes(name))
  const modelLogo = id => logoFor(id) ? providerLogo(logoFor(id)) : icon('model', 'blue')
  const button = (action, text, css = '', label = '') => `<button class="${css}" ${action ? `data-action="${action}"` : 'disabled'}${label ? ` aria-label="${label}" title="${label}"` : ''}>${text}</button>`
  const tag = (symbol, tone, text) => `<span class="tag ${tone}">${icon(symbol)}${text}</span>`
  const block = (title, content, hint = '') => `<section class="group"><div class="section-title"><h2>${title}</h2>${hint ? `<small>${hint}</small>` : ''}</div>${content}</section>`
  const item = (symbol, tone, text, value, action) => button(action, `${icon(symbol, tone)}<span class="row-title">${text}</span><span class="row-value">${value}</span>${icon('next')}`, 'row')
  const mini = (action, label, symbol) => button(action, `${symbol ? icon(symbol) : ''}${label}`, 'link')
  const tabs = (key, names, selected, icons = []) => `<div class="tabs">${names.map((name, index) => `<button data-action="tab:${key}:${index}" aria-pressed="${name === selected}">${icons[index] ? icon(icons[index]) : ''}${name}</button>`).join('')}</div>`
  const toggle = (key, on, text, symbol, tone, sub = '', disabled = false) =>
    `<label class="row">${icon(symbol, tone)}<span class="row-title">${text}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" role="switch" data-switch="${key}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}></label>`
  const search = (placeholder, query = '') =>
    `<label class="control search">${icon('search')}<input type="search" value="${escape(query)}" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off" data-search></label>`
  const count = values => values.filter(Boolean).length
  const limited = mode => ['单聊', '极简'].includes(mode)
  const chipBar = state => `<div class="tags">
    ${tag('thought', 'iris', `思考 · ${state.reasoning}`)}
    ${state.stream ? tag('stream', 'mint', '流式回复') : ''}
    ${state.vision ? tag('image', 'blue', '图片理解') : ''}
    ${state.audio ? tag('mic', 'pink', '音频输入') : ''}
  </div>`
  function field(data, key, label, options = {}) {
    const { suffix = '', prefix = '', side = '', placeholder = '', type = 'text', rows, max, invalid = '' } = options
    const common = `data-field="${key}" aria-label="${label}" placeholder="${placeholder}" ${max ? `maxlength="${max}"` : ''} ${invalid ? 'aria-invalid="true"' : ''}`
    const value = escape(data[key])
    return `<div class="field">
      <div class="label-line"><span>${label}</span>${side}</div>
      <div class="control ${invalid ? 'error' : ''}">${prefix}
        ${rows ? `<textarea ${common} rows="${rows}">${value}</textarea>` : `<input ${common} type="${type}" value="${value}" autocomplete="off" spellcheck="false">`}
        ${suffix}
      </div>
      ${invalid ? `<small class="error-note">${icon('alert')}${invalid}</small>` : ''}
    </div>`
  }
  const slider = (s, key, label, max) => `<label class="slider">
    <span class="label-line">${label}<output>${Number(s[key]).toFixed(2)}</output></span>
    <input type="range" data-field="${key}" min="0" max="${max}" step=".05" value="${s[key]}" style="--progress:${s[key] / max * 100}%">
  </label>`

  function modelPage(view) {
    const s = view.data
    const source = s.shared ? s.provider : '独立连接'
    const segment = tabs('part', choices.part, view.part, ['model', 'tuning', 'connection'])
    let body
    if (view.part === '基础') {
      body = `<div class="fields">
        ${field(s, 'name', '显示名称', { prefix: `<span class="model-mark">${modelLogo(s.modelId)}</span>`, placeholder: '填写名称' })}
        ${field(s, 'modelId', '模型 ID', {
          placeholder: '输入或从列表中选择',
          side: mini('fetch', '获取列表', 'refresh'),
          suffix: button('pick:modelId', icon('down'), 'suffix', '选择模型')
        })}
      </div>
      <div class="inline-source">${item('connection', 'blue', s.shared ? '共享连接' : '连接方式', escape(source), 'source')}</div>
      ${block('模型能力', chipBar(s) + item('notebook', 'blue', '上下文长度', s.context, 'pick:context'), mini('tune', '调参', 'tuning'))}
      ${block('偏好', toggle('defaultModel', s.defaultModel, '设为默认模型', 'star', 'honey', '新建会话时优先使用'))}`
    } else if (view.part === '调参') {
      body = block('生成参数', `<div class="fields">
          ${slider(s, 'temperature', '温度', 2)}
          ${slider(s, 'topP', 'Top P', 1)}
          ${field(s, 'output', '最大输出', { type: 'number', suffix: '<small>Tokens</small>' })}
        </div>`, mini('defaults', '恢复默认', 'refresh')) +
        block('模型能力', item('thought', 'iris', '思考强度', s.reasoning, 'pick:reasoning') +
          toggle('stream', s.stream, '流式回复', 'stream', 'mint') +
          toggle('vision', s.vision, '图片理解', 'image', 'blue') +
          toggle('audio', s.audio, '音频输入', 'mic', 'pink'))
    } else {
      body = toggle('shared', s.shared, '使用共享连接', 'connection', 'blue') +
        (s.shared ? block('连接来源',
          item('library', 'iris', '当前连接', escape(source), 'pick:provider') +
          item('tuning', 'mint', '编辑连接', s.protocol, 'go:provider')) : connectionFields(s))
    }
    return segment + `<div class="panel">${body}</div>`
  }
  function connectionFields(s) {
    return `<div class="fields">
      <div class="field"><div class="label-line">接口协议</div>${button('pick:protocol', `${s.protocol}${icon('down')}`, 'control select')}</div>
      ${field(s, 'endpoint', '服务地址', { placeholder: 'https://', type: 'url' })}
      ${field(s, 'token', '示例密钥', { type: 'password', suffix: button('reveal', icon('eye'), 'suffix', '显示或隐藏示例密钥') })}
    </div><p class="hint">仅供预览，请勿填写真实密钥。</p>`
  }
  function providerPage(s) {
    return `<div class="fields">${field(s, 'provider', '连接名称', { prefix: icon('connection', 'blue') })}</div>
      ${connectionFields(s)}`
  }
  function sessionPage(s) {
    const badge = s.avatar === 0 ? 'illustration' : 'portrait'
    const mode = modes[choices.mode.indexOf(s.mode)]
    return `<button class="persona" data-action="go:role" aria-label="编辑角色">
      <span class="profile-copy"><strong>${escape(s.role)}${icon('bow', 'pink')}</strong><small>仅作用于当前会话</small></span>
      <img class="${badge}" src="${avatars[s.avatar]}" alt="">
      ${icon('sparkle', 'honey')}${icon('star', 'iris')}${icon('next')}
    </button>
    ${block('对话偏好',
      item('model', 'blue', '对话模型', `${providerLogo(logos[choices.chatModel.indexOf(s.chatModel)])}${s.chatModel}`, 'pick:chatModel') +
      item('thought', 'iris', '思考强度', s.thinking, 'pick:thinking') +
      item(mode[0], mode[1], '对话模式', s.mode, 'pick:mode'))}
    ${block('工具与技能',
      item('tool', 'mint', '工具管理', s.mode === '单聊' ? '已暂停' : `已启用 ${count(s.tools)} 项`, 'go:tools') +
      item('skill', 'iris', '技能管理', limited(s.mode) ? '已暂停' : `已启用 ${count(s.skills)} 项`, 'go:skills') +
      item('shield', 'honey', '执行权限', s.execute, 'pick:execute'))}
    ${block('记忆与上下文', toggle('mind', s.mind, '心流', 'mind', 'pink') +
      item('notebook', 'blue', '上下文范围', s.memory, 'pick:memory'))}`
  }
  function rolePage(s) {
    return `<div class="avatar-stage">
      <button class="avatar" data-action="pick:avatar" aria-label="更换头像">
        <img src="${avatars[s.avatar]}" alt="">
        <span class="camera">${icon('camera')}</span>
      </button>${icon('sparkle', 'honey')}${icon('bow', 'pink')}
    </div>
    <div class="fields">
      <div class="twins">${field(s, 'role', '角色名称')}${field(s, 'nickname', '对我的称呼')}</div>
      ${field(s, 'persona', '角色设定', { rows: 4, max: 600, side: `<small data-length="persona">${s.persona.length} / 600</small>` })}
      ${field(s, 'greeting', '开场白', { rows: 2, placeholder: '写一句问候' })}
    </div>
    ${block('语音', item('mic', 'iris', '音色', s.voice, 'pick:voice') + toggle('autoVoice', s.autoVoice, '自动朗读', 'stream', 'mint'))}`
  }
  function extensionPage(view) {
    const key = view.page
    const s = view.data
    const isTools = key === 'tools'
    const list = isTools ? tools : skills
    const paused = isTools ? s.mode === '单聊' : limited(s.mode)
    const name = isTools ? '工具' : '技能'
    const rows = list.map(([symbol, tone, text, desc], i) =>
      toggle(`${key}:${i}`, s[key][i], text, symbol, tone, desc, paused)).join('')
    return `${search(`搜索${name}`, view.query)}
      ${paused ? `<div class="notice">${icon('thought', 'iris')}${s.mode}模式已暂停${name}，保留原有选择。${mini('pick:mode', '切换模式')}</div>` : ''}
      ${block(`可选${name}`, `<div class="filterable">${rows}</div>${emptyState()}`, `<span data-total>已选 ${count(s[key])} / ${list.length}</span>`)}
      ${isTools ? block('系统工具', toggle('finish', true, '完成任务', 'shield', 'iris', '由系统管理', true)) : ''}`
  }
  function kitPage(view) {
    const s = view.data
    switch (view.page) {
      case 'inputs':
        return block('搜索', search('查找模型', s.demoSearch) + '<div class="suggestions" hidden></div>', '36 px') +
          block('单行输入与选择', `<div class="fields">
            ${field(s, 'demoName', '显示名称', { side: mini('clear', '清空') })}
            <div class="field"><div class="label-line">对话模式</div>${button('pick:mode', `${s.mode}${icon('down')}`, 'control select')}</div>
            ${field(s, 'demoId', '模型 ID', { placeholder: '输入模型 ID', invalid: s.demoId.trim() ? '' : '请填写模型 ID' })}
          </div>`, '40 px') +
          block('多行输入', field(s, 'demoNote', '备注', { rows: 3, max: 120, side: `<small data-length="demoNote">${s.demoNote.length} / 120</small>` }), '行高 22 px')
      case 'actions':
        return block('主操作', `<div class="samples">${button('submit', '保存设置', 'primary')}${button('', '保存设置', 'primary')}</div>`, '44 px') +
          block('次操作', `<div class="samples">${button('fetch', `${icon('refresh')}获取列表`, 'secondary')}${mini('pick:mode', '切换模式')}${mini('delete', '删除', 'trash')}</div>`, '36 px') +
          block('分段选择', tabs('example', choices.example, s.example), '36 px') +
          block('状态标签', chipBar(s), '24 px') +
          block('开关', toggle('demoOn', s.demoOn, '流式回复', 'stream', 'mint') +
            toggle('demoOff', s.demoOff, '自动朗读', 'mic', 'iris') + toggle('demoLock', false, '暂不可用', 'shield', 'honey', '', true))
      case 'rows':
        return block('单行列表', item('connection', 'blue', '共享连接', escape(s.provider), 'pick:provider') +
          item('thought', 'iris', '思考强度', s.thinking, 'pick:thinking'), '48 px') +
          block('带说明的列表', toggle('demoOn', s.demoOn, '新消息提醒', 'bell', 'pink', '仅当前会话生效'), '64 px') +
          block('底部抽屉', item('model', 'blue', '搜索与选择', '模型列表', 'pick:modelId') +
            item('chat', 'mint', '带说明的单选', '对话模式', 'pick:mode') +
            item('tuning', 'iris', '操作菜单', '会话操作', 'pick:menu')) +
          block('反馈', item('alert', 'honey', '离开确认', '', 'pick:unsaved') +
            item('trash', 'red', '删除确认', '', 'delete') + item('check', 'mint', '保存提示', '', 'submit'))
    }
  }

  function emptyState() {
    return `<div hidden class="no-results">${icon('search')}没有匹配项</div>`
  }

  const sheetTitles = {
    modelId: '选择模型', chatModel: '对话模型', thinking: '思考强度', reasoning: '思考强度',
    mode: '对话模式', context: '上下文长度', protocol: '接口协议', execute: '执行权限',
    memory: '上下文范围', voice: '选择音色', provider: '共享连接', avatar: '更换头像',
    menu: '会话操作', unsaved: '保存更改？', delete: '删除此项？', directory: '切换页面'
  }
  const providers = s => Array.from(new Set([s.provider, ...choices.provider]))
  function sheetContent(view, key) {
    const s = view.data
    switch (key) {
      case 'directory':
        return Object.entries(titles).map(([page, name]) => button(`goto:${page}`, `${name}${icon(view.page === page ? 'check' : 'next')}`, 'choice')).join('')
      case 'avatar':
        return `<div class="avatars">${avatars.map((src, index) =>
          button(`choose:${index}`, `<img src="${src}" alt="">`, s.avatar === index ? 'selected' : '', `头像 ${index + 1}`)).join('')}</div>`
      case 'unsaved':
        return `<p class="prompt">离开后，未保存的修改将丢失。</p>
          ${button('save-exit', '保存并离开', 'primary wide')}
          ${button('discard', '放弃修改', 'wide danger')}
          ${button('close', '继续编辑', 'wide quiet')}`
      case 'delete':
        return `<p class="prompt">删除后无法恢复。</p><div class="samples">${button('close', '取消', 'secondary')}${button('confirm-delete', '删除', 'primary destructive')}</div>`
      case 'menu':
        return item('settings', 'blue', '会话设置', '', 'go:session') +
          item('profile', 'pink', '编辑角色', '', 'go:role') +
          item('tool', 'mint', '工具管理', '', 'go:tools') +
          item('trash', 'red', '删除会话', '', 'delete')
    }
    const values = key === 'provider' ? providers(s) : choices[key]
    const rows = values.map((name, i) => {
      let mark = ''
      let note = ''
      if (key === 'modelId') mark = modelLogo(name)
      if (key === 'chatModel') mark = providerLogo(logos[i])
      if (key === 'mode') {
        mark = icon(modes[i][0], modes[i][1])
        note = `<small>${modes[i][2]}</small>`
      }
      const selected = s[key] === name
      return `<button class="choice" aria-pressed="${selected}" data-action="choose:${i}">${mark}<span>${escape(name)}${note}</span>${selected ? icon('check') : ''}</button>`
    }).join('')
    return `${key === 'modelId' ? search('搜索模型 ID') : ''}<div class="filterable">${rows}</div>${emptyState()}`
  }
  const copy = x => JSON.parse(JSON.stringify(x))

  class Preview {
    constructor(root, index) {
      this.root = root
      this.index = index
      this.root.innerHTML = `<div class="device-head">
        <label class="device-nav"><small>0${index + 1}</small><span></span>${icon('down')}
          <select aria-label="选择预览页面">${Object.entries(titles).map(([key, name]) => `<option value="${key}">${name}</option>`).join('')}</select>
        </label>
        <div class="pager">${[1, 2, 3].map(n => button(`show:${n - 1}`, n, '', `示例 ${n}`)).join('')}</div>
        ${button('focus', icon('expand'), 'focus', '单页预览')}
      </div>
      <div class="device">
        <div class="status" aria-hidden="true">9:41<span>${icon('signal')}${icon('wifi')}${icon('battery')}</span></div>
        <div class="screen"></div><div class="overlay" hidden></div>
        <div class="toast" role="status"></div>
      </div>`
      this.screen = root.querySelector('.screen')
      this.overlay = root.querySelector('.overlay')
      this.selector = root.querySelector('select')
      this.selector.addEventListener('change', () => this.reset(this.selector.value))
      root.addEventListener('click', event => {
        const hit = event.target.closest('[data-action]')
        if (hit) this.act(hit.dataset.action, hit)
        else if (event.target === this.overlay) this.close()
      })
      root.addEventListener('input', event => this.input(event.target))
      root.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          if (this.sheet) this.close()
          else if (this.history.length) this.back()
          else setFocus(null)
        }
        if (event.key === 'Enter' && event.target.dataset.field === 'modelId') this.open('modelId')
      })
    }
    reset(page, sheet) {
      this.close()
      this.clearToast()
      this.history = []
      this.data = copy(initial)
      if (sheet === 'unsaved') {
        this.enter('session')
        this.go(page)
        this.data.nickname = '小主人'
        this.render()
      } else this.enter(page)
      if (sheet) this.open(sheet, false)
    }
    enter(page) {
      this.original = copy(this.data)
      this.page = page
      this.part = '基础'
      this.query = ''
      this.render()
    }
    go(page) {
      this.history.push({ page: this.page, original: this.original, part: this.part, query: this.query, offset: this.scroll.scrollTop })
      this.enter(page)
    }
    back() {
      if (JSON.stringify(this.data) !== JSON.stringify(this.original)) this.open('unsaved')
      else this.leave()
    }
    leave() {
      if (!this.history.length) return this.open('directory')
      const { offset, ...previous } = this.history.pop()
      Object.assign(this, previous)
      this.render(offset)
    }
    render(offset = 0) {
      const page = this.page
      const s = this.data
      let content, right = button('save', '保存', 'save')
      if (page === 'model') content = modelPage(this)
      else if (page === 'session') content = sessionPage(s)
      else if (page === 'role') content = rolePage(s)
      else if (page === 'provider') content = providerPage(s)
      else if (page === 'tools' || page === 'skills') content = extensionPage(this)
      else {
        content = kitPage(this)
        right = button('redo', '重置', 'save')
      }
      this.selector.value = page
      this.root.querySelector('.device-nav span').textContent = titles[page]
      this.root.setAttribute('aria-label', titles[page])
      this.screen.innerHTML = `<div class="appbar">${button('back', icon('back'), 'back', '返回')}<h1>${titles[page]}</h1>${right}</div>
        <div class="scroll"><div class="content ${page}">${content}</div></div>`
      this.scroll = this.screen.querySelector('.scroll')
      if (this.query) this.filter(this.scroll, this.query)
      this.scroll.scrollTop = offset
    }
    open(key, focus = true) {
      this.clearToast()
      if (!this.sheet) this.trigger = this.root.contains(document.activeElement) ? document.activeElement : null
      this.sheet = key
      this.screen.inert = true
      this.overlay.innerHTML = `<section class="sheet" role="dialog" aria-label="${sheetTitles[key]}">
        <span class="handle"></span>
        <div class="sheet-head"><h2>${sheetTitles[key]}</h2>
        ${key === 'modelId' ? `<span>${choices.modelId.length} 个可用</span>` : ''}
        ${button('close', icon('close'), 'close', '关闭')}</div>
        <div class="sheet-body">${sheetContent(this, key)}</div>
      </section>`
      this.overlay.hidden = false
      if (focus) this.overlay.querySelector('.close').focus({ preventScroll: true })
    }
    close() {
      this.sheet = ''
      this.screen.inert = false
      this.overlay.hidden = true
      this.overlay.replaceChildren()
      this.trigger?.focus({ preventScroll: true })
      this.trigger = null
    }
    filter(region, value) {
      const query = value.trim().toLowerCase()
      const suggestions = region.querySelector('.suggestions')
      if (suggestions) {
        suggestions.hidden = !query
        const items = choices.modelId.flatMap((id, i) => id.includes(query)
          ? [button(`suggest:${i}`, `${modelLogo(id)}<span>${id}</span>`, 'choice')] : [])
        suggestions.innerHTML = items.slice(0, 3).join('') || '<p class="hint">没有匹配项</p>'
        return
      }
      const list = region.querySelector('.filterable')
      if (!list) return
      for (const node of list.children) node.hidden = !node.textContent.toLowerCase().includes(query)
      region.querySelector('.no-results').hidden = Array.from(list.children).some(node => !node.hidden)
    }
    input(node) {
      const s = this.data
      if ('search' in node.dataset) {
        if (!this.sheet) {
          if (this.page === 'inputs') s.demoSearch = node.value
          else this.query = node.value
        }
        this.filter(this.sheet ? this.overlay : this.screen, node.value)
      }
      if (node.dataset.switch) {
        const [key, i] = node.dataset.switch.split(':')
        if (i !== undefined) {
          s[key][i] = node.checked
          this.screen.querySelector('[data-total]').textContent = `已选 ${count(s[key])} / ${s[key].length}`
        } else s[key] = node.checked
        if (key === 'shared') this.render(this.scroll.scrollTop)
      }
      const key = node.dataset.field
      if (!key) return
      s[key] = node.value
      if (key === 'modelId') this.screen.querySelector('.model-mark').innerHTML = modelLogo(node.value)
      const length = this.screen.querySelector(`[data-length="${key}"]`)
      if (length) length.textContent = `${node.value.length} / ${node.maxLength}`
      if (node.type === 'range') {
        node.style.setProperty('--progress', `${node.value / node.max * 100}%`)
        node.parentElement.querySelector('output').value = Number(node.value).toFixed(2)
      }
      const control = node.closest('.control')
      if (control?.classList.contains('error') || key === 'demoId') {
        const error = !node.value.trim() || (key === 'output' && Number(node.value) <= 0)
        node.setAttribute('aria-invalid', String(error))
        control.classList.toggle('error', error)
        const note = node.closest('.field').querySelector('.error-note')
        if (note) note.hidden = !error
      }
    }
    choose(index) {
      const key = this.sheet
      const s = this.data
      if (key === 'avatar') s.avatar = index
      else if (key === 'provider') s.provider = providers(s)[index]
      else s[key] = choices[key][index]
      this.close()
      this.render(this.scroll.scrollTop)
    }
    save(exit) {
      const s = this.data
      const missing = {
        model: !s.name.trim() ? 'name' : !s.modelId.trim() ? 'modelId' : Number(s.output) <= 0 ? 'output' : '',
        role: !s.role.trim() ? 'role' : '',
        provider: !s.provider.trim() ? 'provider' : !s.endpoint.trim() ? 'endpoint' : ''
      }[this.page]
      if (missing) {
        this.part = missing === 'output' ? '调参' : '基础'
        this.render()
        const node = this.screen.querySelector(`[data-field="${missing}"]`)
        node.focus()
        node.parentElement.classList.add('error')
        this.toast(missing === 'output' ? '最大输出需大于 0' : `请填写${node.getAttribute('aria-label')}`, 'alert')
        return
      }
      this.original = copy(s)
      if (exit || this.history.length) this.leave()
      if (!this.sheet) this.toast('已保存')
    }
    clearToast() {
      clearTimeout(this.timer)
      this.root.querySelector('.toast').replaceChildren()
    }
    toast(text, symbol = 'check') {
      this.clearToast()
      this.root.querySelector('.toast').innerHTML = `${icon(symbol)}${escape(text)}`
      this.timer = setTimeout(() => this.clearToast(), 1650)
    }
    act(action, hit) {
      const [type, arg, index] = action.split(':')
      const s = this.data
      switch (type) {
        case 'focus': return setFocus(stage.hasAttribute('data-focus') ? null : this.index)
        case 'show': return show(Number(arg))
        case 'back': return this.back()
        case 'save': return this.save(false)
        case 'redo': return this.reset(this.page)
        case 'save-exit':
          this.close()
          return this.save(true)
        case 'discard':
          this.close()
          this.data = copy(this.original)
          this.render()
          return this.leave()
        case 'close': return this.close()
        case 'pick': return this.open(arg)
        case 'choose': return this.choose(Number(arg))
        case 'suggest':
          s.demoId = choices.modelId[arg]
          s.demoSearch = ''
          return this.render()
        case 'goto':
          this.close()
          return this.enter(arg)
        case 'go':
          this.close()
          return this.go(arg)
        case 'tab':
          if (arg === 'part') this.part = choices.part[index]
          else s.example = choices.example[index]
          return this.render(arg === 'part' ? 0 : this.scroll.scrollTop)
        case 'tune':
          this.part = '调参'
          return this.render()
        case 'source':
          if (s.shared) return this.open('provider')
          this.part = '连接'
          return this.render()
        case 'defaults':
          for (const key of ['temperature', 'topP', 'output']) s[key] = initial[key]
          this.render()
          return this.toast('已恢复默认参数')
        case 'reveal': {
          const node = hit.parentElement.querySelector('input')
          node.type = node.type === 'password' ? 'text' : 'password'
          hit.setAttribute('aria-pressed', String(node.type === 'text'))
          return
        }
        case 'clear': {
          const node = this.screen.querySelector('[data-field="demoName"]')
          node.value = s.demoName = ''
          return node.focus()
        }
        case 'delete': return this.open('delete')
        case 'confirm-delete':
          this.close()
          return this.toast('已删除示例项')
        case 'submit':
        case 'fetch': {
          const fetch = type === 'fetch'
          const original = hit.innerHTML
          hit.disabled = true
          hit.innerHTML = `${icon('refresh', 'spinning')}${fetch ? '获取中' : '保存中'}`
          setTimeout(() => {
            if (!hit.isConnected) return
            hit.innerHTML = original
            hit.disabled = false
            if (this.sheet) return
            if (fetch) this.open('modelId')
            else this.toast('已保存')
          }, 520)
        }
      }
    }
  }

  const stage = document.querySelector('#stage')
  const previews = boards.pages.map((_, index) => {
    const root = document.createElement('article')
    root.className = 'preview'
    stage.append(root)
    return new Preview(root, index)
  })
  let currentBoard = 'pages'
  function show(index) {
    previews.forEach((view, i) => {
      view.root.classList.toggle('active', i === index)
      view.root.querySelectorAll('.pager button').forEach((button, n) => button.setAttribute('aria-pressed', String(n === index)))
    })
  }
  function setFocus(index) {
    stage.toggleAttribute('data-focus', index !== null)
    if (index !== null) show(index)
    for (const view of previews) {
      const focus = view.root.querySelector('.focus')
      focus.innerHTML = icon(index === null ? 'expand' : 'shrink')
      focus.title = index === null ? '单页预览' : '返回三页预览'
      focus.setAttribute('aria-label', focus.title)
    }
  }
  function switchBoard(board) {
    currentBoard = board
    document.querySelectorAll('[data-board]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.board === board)))
    boards[board].forEach((pair, i) => previews[i].reset(...pair))
    show(0)
  }
  for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon)
  for (const tab of document.querySelectorAll('[data-board]')) tab.onclick = () => switchBoard(tab.dataset.board)
  const lights = document.querySelectorAll('[data-theme-choice]')
  for (const light of lights) {
    light.onclick = () => {
      document.documentElement.dataset.theme = light.dataset.themeChoice
      for (const other of lights) other.setAttribute('aria-pressed', String(other === light))
    }
  }
  document.querySelector('#reset').onclick = () => switchBoard(currentBoard)
  switchBoard('pages')

})()
