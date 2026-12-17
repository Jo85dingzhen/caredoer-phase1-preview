'use strict';

const categories = {
  all: '全部岗位', child: '儿童与托育', senior: '老人照护', home: '家庭安全', pet: '宠物照护',
};
const get = (id) => document.getElementById(id);
const dialog = get('dialog');
const dialogBody = get('dialog-body');
const storageKey = 'caredoer-jojo-preview-v1';
const recordMaxAge = 24 * 60 * 60 * 1000;
const recordLimit = 50;
let activeCategory = 'all';
let activeRole = '23';

function drawRoles() {
  const list = roles.filter((role) => activeCategory === 'all' || role.category === activeCategory);
  get('role-count').textContent = list.length + ' 个岗位';
  get('role-filters').innerHTML = Object.entries(categories).map(([id, label]) =>
    `<button class="filter" type="button" data-filter="${id}" aria-pressed="${id === activeCategory}">${label}</button>`
  ).join('');
  get('role-list').innerHTML = list.map((role) => `
    <button class="role-button" type="button" data-role="${role.id}" aria-pressed="${role.id === activeRole}" aria-controls="role-detail">
      <span>${role.id}</span><span><b>${role.title}</b><small lang="en">${role.english}</small></span>
    </button>`
  ).join('');
  drawDetail();
}

function drawDetail() {
  const role = roles.find(({ id }) => id === activeRole);
  const scenario = priorityScenarios[role.id];
  const training = role.courses.map((id) => `
    <button type="button" data-course="${id}" data-for-role="${role.id}">${courses[id].title} · ${courses[id].status}</button>`
  ).join('');
  get('role-detail').innerHTML = `
    <p class="meta">岗位 ${role.id} · ${role.scene}</p>
    <h3 id="role-title" tabindex="-1">${role.title}</h3>
    <p class="role-summary"><span lang="en">${role.english}</span> · ${role.summary}</p>
    <div class="step"><b>相关培训</b><p>${role.training}</p><div class="role-courses">${training}</div></div>
    <div class="step"><b>凭证与资格</b><p>${role.credential}</p></div>
    <div class="step"><b>上岗或开办</b><p>${role.nextStep}</p></div>
    ${scenario ? `<div class="step"><b>首批入行路线</b><ol>${scenario.route.map(step => `<li>${step}</li>`).join('')}</ol><p>费用 · ${scenario.cost}</p><p>时间 · ${scenario.duration}</p><p>适用资格仍须 Andy 按实际业务核对；当前不进行在线审核、签约或派单。</p></div>` : ''}
    <button class="button button-outline" type="button" data-role-interest="${role.id}">登记这个岗位的意向</button>`;
}

function showDialog(title, content) {
  get('dialog-title').textContent = title;
  dialogBody.innerHTML = content;
  if (!dialog.open) dialog.showModal();
}

function showCourse(id, roleId) {
  const course = courses[id];
  const facts = courseFacts[id];
  const links = (course.links || []).map(({ label, url }) =>
    `<a class="button ${url.startsWith('https://allcpr.enrollware.com/') ? 'button-primary' : 'button-secondary'}" href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
  ).join('');
  const paymentNote = id === 'pediatric'
    ? '<p class="demo-note">报名和付款只通过 ALLCPR 官方 Enrollware 页面完成；本网站不收集、不保存银行卡号或任何付款信息。<a href="#payment-safety">报名与付款 / 安全保障</a></p>'
    : id === 'phs' ? '<p class="demo-note">PHS 目前仅开放意向登记，本站不设任何付款按钮或付款入口。<a href="#payment-safety">报名与付款 / 安全保障</a></p>' : '';
  showDialog(course.title, `
    <p class="status">${course.status}</p>
    <p class="dialog-copy">${course.description}</p>
    ${course.enrollmentDetails ? `<p class="dialog-copy">上课地址 · ${course.enrollmentDetails}</p>` : ''}
    <dl class="course-facts">${[
      ['对应岗位', facts.roleIds.join('、') + (id === 'adult' ? '（02、03 为可选配）' : '')],
      ['学时', facts.hours], ['费用', facts.price], ['交付主体', facts.provider],
      ['发证范围', facts.credential], ['取消与退款', facts.refund], ['下一班', facts.next],
    ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <p class="demo-note">${facts.verified}</p>
    <div class="actions">${links}${course.mode ? `<button class="button button-outline" type="button" data-notice="${id}" data-for-role="${roleId || ''}">登记开班通知（测试）</button>` : ''}${id === 'phs' ? '<button class="button button-outline" type="button" data-anonymous-interest>只表达兴趣，不留联系方式</button>' : ''}</div>
    ${paymentNote}
    ${id === 'pediatric' || id === 'adult' ? `<div class="step"><b>有从业意向？</b><p>课程报名与职业意向分开。不登记职业意向，也可以直接前往 ALLCPR 报名。</p><button type="button" class="button button-outline" data-career-course="${id}" data-for-role="${roleId || ''}">自愿登记 CareDoer 意向（测试）</button></div>` : ''}`);
}

function showIntake(kind, courseId = '', roleId = '') {
  const career = kind === 'career';
  const course = courses[courseId];
  const allowedRoles = course ? courseFacts[courseId].roleIds : roles.map(role => role.id);
  const options = roles.filter(role => allowedRoles.includes(role.id));
  const key = crypto.randomUUID();
  let submitting = false;
  showDialog(career ? 'CareDoer 自愿职业意向' : `${course.title} · 开班通知`, `
    <p class="dialog-copy">${career ? '用于后续职业方向沟通，不构成录用、上岗或接单许可。' : '用于接收该课程的开班消息。当前没有该课程的付费入口。'}</p>
    <p class="demo-note">${window.CareIntake.enabled() ? '本机联调：仅使用示例资料，记录会保存在本机测试数据库。Eddie 尚未收到，系统不会发邮件。' : '静态评审：仅使用示例资料，信息不会发送或保存。正式接收渠道待确认。'}</p>
    <form id="intake-form">
      <label class="field">称呼（最少信息）<input name="name" required maxlength="80" autocomplete="off" placeholder="Test Learner"></label>
      <label class="field">通知邮箱（最少信息）<input name="email" type="email" required maxlength="160" autocomplete="off" placeholder="learner@example.com"></label>
      <label class="field">意向岗位${career ? '' : '（选填）'}<select name="roleId" ${career ? 'required' : ''}><option value="">请选择</option>${options.map(role => `<option value="${role.id}" ${role.id === roleId ? 'selected' : ''}>${role.id} · ${role.title}</option>`).join('')}</select></label>
      <label class="check"><input name="careerOptIn" type="checkbox" ${career ? 'required' : ''}><span>自愿登记为 CareDoer，并接受后续资格核验。${career ? '' : '不勾选也可登记课程开班通知。'}</span></label>
      <label class="check"><input name="contactConsent" type="checkbox" required><span>我了解这是测试，并同意按所选目的处理示例联系方式；我已阅读<a href="#privacy">隐私说明</a>。</span></label>
      <p class="form-message" role="status"></p>
      <p class="form-note">提交即会收集称呼、邮箱、意向岗位及同意状态，仅用于课程通知或职业意向演示。<a href="#privacy">隐私说明</a>。不收集密码、银行卡或任何付款信息，请勿填写敏感信息。</p>
      <button type="submit" class="button button-primary">${window.CareIntake.enabled() ? '保存到本机测试库' : '预览提交结果'}</button>
    </form>`);
  const intakeForm = get('intake-form');
  intakeForm.addEventListener('change', () => {
    intakeForm.elements.roleId.required = career || intakeForm.elements.careerOptIn.checked;
  });
  get('intake-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (submitting || !form.reportValidity()) return;
    const fields = new FormData(form);
    const role = fields.get('roleId');
    const payload = { kind, name: fields.get('name').trim(), email: fields.get('email').trim(),
      courseId, roleIds: role ? [role] : [], careerOptIn: fields.get('careerOptIn') === 'on',
      contactConsent: fields.get('contactConsent') === 'on' };
    const button = form.querySelector('[type="submit"]');
    submitting = true; button.disabled = true;
    try {
      const result = await window.CareIntake.submit(payload, key);
      showDialog(result.mode === 'local' ? '已写入本机测试库' : '提交结果预览', `<p class="dialog-copy">${result.mode === 'local' ? '测试记录已保存，可由本机接收台按开班通知和职业意向分别导出。Eddie 尚未收到，未发送邮件。' : '字段校验完成。信息未发送、未保存；正式接收与通知渠道尚未配置。'}</p><p>不创建课程订单、付款、资格审核或服务安排。</p>`);
    } catch (error) {
      form.querySelector('.form-message').textContent = error.message;
    } finally {
      submitting = false; button.disabled = false;
    }
  });
}

function showGuide() {
  showDialog('凭证与资格说明', '<div class="step"><b>课程结业凭证</b><p>由具体课程的交付或授权体系签发。ALLCPR 儿科急救结业证书及 EMSA 课程贴纸按 Andy 最终样张核对，不表述为政府签发的职业执照。</p></div><div class="step"><b>内部能力证明</b><p>例如 EC-L1，反映内部培训与考核结果。具体标准、交付条件及版本待 Andy 核验。</p></div><div class="step"><b>政府登记或许可</b><p>例如适用的 HCA、TrustLine 登记和 CDSS 托育许可。适用性、办理材料、官方入口与有效期仍需业务核验；课程结业不自动取得这些资格。</p></div><p class="dialog-copy">职业意向用于后续沟通。第一阶段不在线审核资格、不签约、不派单。</p>');
}

function showForm(mode, courseId = '', roleId = '') {
  const course = courses[courseId];
  const role = roles.find(({ id }) => id === roleId);
  const registration = mode === 'registration';
  const roleInterest = mode === 'role';
  const interestOnly = course?.interestOnly;
  const button = registration ? '保存测试报名' : interestOnly ? '我有兴趣（演示）' : '保存测试意向';
  const sessionOptions = registration ? course.sessions.map((date) => `<option value="${date}">${date}</option>`).join('') : '';
  showDialog(course?.title || role.title, `
    <p class="dialog-copy">${registration ? '请选择示例班次，体验报名、取消和退款。此为模拟流程，不产生真实报名或付款；正式报名和付款只在 ALLCPR 官方 Enrollware 页面完成。' : course?.description || role.nextStep}</p>
    ${course?.credential && !registration ? `<p class="dialog-copy">${course.credential}</p>` : ''}
    ${role && course ? `<p class="dialog-copy">对应岗位 · ${role.title}</p>` : ''}
    <form id="preview-form">
      <p class="demo-note">${interestOnly ? '本次意向仅保存在当前浏览器，不会发送给 ALLCPR。' : '请使用示例姓名和邮箱。测试记录仅保存在当前浏览器。'}</p>
      ${interestOnly ? '' : `<label class="field">测试姓名（最少信息）<input name="name" required maxlength="100" autocomplete="off" placeholder="例如 Test Learner"></label>
      <label class="field">测试邮箱（最少信息）<input name="email" type="email" required maxlength="160" autocomplete="off" placeholder="例如 learner@example.com"></label>`}
      ${registration ? `<label class="field">演示班次<select name="session" required><option value="">选择示例班次</option>${sessionOptions}</select></label>` : ''}
      ${registration || roleInterest ? '<label class="check"><input name="caredoer" type="checkbox" value="yes">我愿意登记为 CareDoer，并接受后续资格核验。</label>' : ''}
      <label class="check"><input name="privacyConsent" type="checkbox" required><span>我已阅读<a href="#privacy">隐私说明</a>，并同意本次测试按说明处理示例数据。</span></label>
      <p class="form-message" role="status"></p>
      <p class="form-note">${interestOnly ? '提交即会记录兴趣、课程及同意状态；不收集姓名、邮箱、密码或付款信息。' : '提交即会收集示例姓名、邮箱、课程/班次、岗位意向及同意状态，只保存在当前浏览器；不收集密码、银行卡或任何付款信息。'} <a href="#privacy">隐私说明</a></p>
      <div class="actions"><button class="button button-primary" type="submit">${button}</button></div>
    </form>`);
  get('preview-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const message = event.currentTarget.querySelector('.form-message');
    const name = fields.get('name')?.trim() || '';
    if (!interestOnly && !name) {
      message.textContent = '请输入测试姓名。';
      return;
    }
    try {
      const records = readRecords();
      records.push({
        id: String(Date.now()) + '-' + Math.random().toString(36).slice(2),
        name,
        email: fields.get('email')?.trim() || '',
        courseId, roleId, mode,
        session: fields.get('session') || '',
        caredoer: fields.get('caredoer') === 'yes',
        status: registration ? 'registered' : 'interest',
        savedAt: new Date().toISOString(),
      });
      writeRecords(records);
    } catch {
      message.textContent = '浏览器无法保存测试记录。请使用允许本地存储的浏览器重试。';
      return;
    }
    showDialog('测试记录已保存', '<p class="dialog-copy">可以在测试记录中查看或导出。此次操作仅记录在当前浏览器。</p><button class="button button-secondary" type="button" data-records>查看测试记录</button>');
    dialogBody.querySelector('button').focus();
  });
}

function readRecords() {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const cutoff = Date.now() - recordMaxAge;
  const records = Array.isArray(stored) ? stored.filter((record) => {
    const savedAt = Date.parse(record?.savedAt);
    return Number.isFinite(savedAt) && savedAt >= cutoff;
  }).slice(-recordLimit) : [];
  if (!Array.isArray(stored) || records.length !== stored.length) localStorage.setItem(storageKey, JSON.stringify(records));
  return records;
}

function writeRecords(records) {
  localStorage.setItem(storageKey, JSON.stringify(records.slice(-recordLimit)));
}

function clearRecords() {
  localStorage.removeItem(storageKey);
  const message = get('record-message');
  if (message) {
    showRecords();
    const updated = get('record-message');
    if (updated) updated.textContent = '本机记录已清除。';
    return;
  }
  else showDialog('本机记录已清除', '<p class="dialog-copy">当前浏览器内的测试记录已清除。</p>');
}

const statusLabels = { registered: '已报名', interest: '意向登记', cancelled: '已取消', refunded: '已退款' };

function showRecords() {
  let records;
  try {
    records = readRecords();
  } catch {
    showDialog('测试记录', '<p>浏览器无法读取本地测试记录。</p>');
    return;
  }
  showDialog('测试记录', `
    <div class="actions"><button class="button button-outline" type="button" data-demo-registration>模拟儿科急救报名</button></div>
    <p class="form-note">记录只保存在当前浏览器，最多保留 24 小时。<button class="text-button" type="button" data-clear-records>清除本机记录 / Clear saved data</button></p>
    ${records.length ? `
    <p class="dialog-copy">按课汇总使用班次和报名状态。CareDoer 意向名单只包含勾选意向的记录。所有状态均为模拟，不对应真实订单或付款。</p>
    <div class="actions"><button class="button button-secondary" data-export="summary" type="button">导出按课报名</button><button class="button button-outline" data-export="interest" type="button">导出 CareDoer 意向</button><button class="button button-outline" data-export="all" type="button">导出全部记录</button></div>
    <p id="record-message" class="form-message" role="status"></p><ul class="record-list" id="record-list"></ul>` :
    '<p>还没有测试记录。可从课程或岗位详情提交一条测试数据。</p><p id="record-message" class="form-message" role="status"></p>'}`);
  if (!records.length) return;
  for (const record of records.slice().reverse()) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const details = document.createElement('p');
    const role = roles.find(({ id }) => id === record.roleId);
    title.textContent = courses[record.courseId]?.title || role?.title || '岗位意向';
    details.textContent = [record.name, record.session, statusLabels[record.status]].filter(Boolean).join(' · ');
    item.append(title, details);
    const nextStatus = { registered: 'cancelled', cancelled: 'refunded' }[record.status];
    if (nextStatus) {
      const actions = document.createElement('div');
      const button = document.createElement('button');
      actions.className = 'actions';
      button.className = 'button button-outline';
      button.type = 'button';
      button.dataset.recordId = record.id;
      button.textContent = nextStatus === 'cancelled' ? '模拟取消' : '模拟退款';
      actions.append(button);
      item.append(actions);
    }
    get('record-list').append(item);
  }
}

function advanceRecord(id) {
  try {
    const records = readRecords();
    const record = records.find((entry) => entry.id === id);
    const nextStatus = { registered: 'cancelled', cancelled: 'refunded' }[record?.status];
    if (!nextStatus) return;
    record.status = nextStatus;
    writeRecords(records);
    showRecords();
    dialogBody.querySelector('button').focus();
    get('record-message').textContent = '测试记录已更新为' + statusLabels[nextStatus] + '（模拟，不涉及真实付款或退款）。';
  } catch {
    get('record-message').textContent = '无法更新本地测试记录。';
  }
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function summaryRows(records) {
  const totals = new Map();
  for (const record of records) {
    if (record.mode !== 'registration') continue;
    const key = record.courseId + ':' + record.session;
    if (!totals.has(key)) totals.set(key, {
      title: courses[record.courseId].title, session: record.session, registered: 0, cancelled: 0, refunded: 0,
    });
    totals.get(key)[record.status] += 1;
  }
  return [
    ['课程', '演示班次', '已确认报名', '已取消', '已退款'],
    ...Array.from(totals.values(), ({ title, session, registered, cancelled, refunded }) => [title, session, registered, cancelled, refunded]),
  ];
}

function downloadCsv(kind) {
  let records = readRecords();
  if (kind === 'interest') records = records.filter((record) => record.caredoer);
  const rows = kind === 'summary' ? summaryRows(records) : [
    ['姓名', '邮箱', '课程', '演示班次', '岗位编号', 'caredoer_interest', '状态', '保存时间（UTC）'],
    ...records.map((record) => [
      record.name, record.email, courses[record.courseId]?.title, record.session,
      record.roleId, record.caredoer ? 'yes' : 'no', statusLabels[record.status], record.savedAt,
    ]),
  ];
  const contents = '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'caredoer-preview-' + kind + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

get('course-grid').innerHTML = Object.entries(courses).map(([id, course]) => `
  <article class="course-row">
    <div>
      <h3>${course.title}</h3>
      <p>${course.description}</p>
    </div>
    <span class="status">${course.status}</span>
    <button type="button" class="button button-outline" data-course="${id}">${course.action}</button>
  </article>`
).join('');

drawRoles();
get('open-records').addEventListener('click', showRecords);
get('open-guide').addEventListener('click', showGuide);
if (window.CareIntake.enabled()) {
  get('connection-status').textContent = '本机联调 · 表单写入本机测试库；Eddie 和运营尚未接收，不发送邮件。';
  get('preview-mode-note').textContent = '本机联调：开班通知和职业意向写入本机测试库，不发送邮件；「只表达兴趣」和「测试记录」演示仅保存在当前浏览器。';
}
get('close-dialog').addEventListener('click', () => dialog.close());
document.addEventListener('click', (event) => {
  if (event.target.closest('#dialog a[href^="#"]')) dialog.close();
  const button = event.target.closest('button');
  if (!button) return;
  const { filter, role, course, forRole, roleInterest, notice, careerCourse, anonymousInterest, demoRegistration, records, recordId, export: exportKind } = button.dataset;
  if (filter) {
    activeCategory = filter;
    if (filter !== 'all' && !roles.some((item) => item.id === activeRole && item.category === filter)) {
      activeRole = roles.find((item) => item.category === filter).id;
    }
    drawRoles();
    get('role-filters').querySelector(`[data-filter="${filter}"]`).focus();
  }
  if (role) {
    activeRole = role;
    for (const option of get('role-list').querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(option.dataset.role === role));
    }
    drawDetail();
    get('role-title').focus();
  }
  if (course) showCourse(course, forRole);
  if (roleInterest) showIntake('career', '', roleInterest);
  if (notice) showIntake('notice', notice, forRole);
  if (careerCourse) showIntake('career', careerCourse, forRole);
  if (anonymousInterest !== undefined) showForm('interest', 'phs');
  if (demoRegistration !== undefined) showForm('registration', 'pediatric');
  if (records !== undefined) showRecords();
  if (recordId) advanceRecord(recordId);
  if (exportKind) downloadCsv(exportKind);
  if (button.dataset.clearRecords !== undefined) clearRecords();
});

try { readRecords(); } catch { /* storage unavailable: nothing to purge */ }
