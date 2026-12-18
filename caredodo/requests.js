/* Account inbox. Each mounted list owns its filters and fetch lifecycle. */
(function () {
  'use strict';
  window.mountRequests = function (view, { staff, t, esc, label, date, services, accountId, addReference }) {
    const api = window.CareBackend;
    const statuses = {
      new: staff ? t('New', '待处理') : t('Submitted', '已提交'),
      reviewing: t('Reviewing', '审核中'),
      contacted: t('Contacted', '已联系'),
      closed: t('Closed', '已关闭')
    };
    const guidance = {
      new: t('Received. A visit has not been booked.', '已收到需求，尚未安排上门。'),
      reviewing: t('The team is checking your request and local availability.', '工作人员正在核对需求与当地服务范围。'),
      contacted: t('The team marked this request as contacted. Please check your messages and calls.', '工作人员已标记为已联系，请留意邮件或来电。'),
      closed: t('This request is closed. You can start a new request at any time.', '本次跟进已结束。如有新的需要，可以再次提交。')
    };
    const state = { staff, size: 8, page: 0, status: '', service: '', zip: '', reference: '', oldest: false };
    const options = (values, selected) => Object.entries(values).map(([key, value]) =>
      `<option value="${esc(key)}" ${selected === key ? 'selected' : ''}>${esc(value)}</option>`).join('');
    const filters = Object.entries({ '': t('All', '全部'), ...statuses }).map(([key, text]) =>
      `<button type="button" data-status="${key}" aria-pressed="${!key}"><span>${text}</span> <b class="state-count"></b></button>`).join('');
    const referenceField = `<label>${t('Request ID', '需求编号')}<input name="reference" type="text" pattern="#?[A-Fa-f0-9]{8}" placeholder="#A12BC345" title="${t('8 letters A–F or digits, with or without #', '输入 8 位数字或 A–F 字母，可带 #')}" autocomplete="off" spellcheck="false"></label>`;
    view.innerHTML = `<div class="inbox-heading">
        <h2>${staff ? t('Request follow-up', '需求跟进') : t('My requests', '我的需求')}</h2>
        <button type="button" class="refresh-requests text-link">↻ ${t('Refresh', '刷新进度')}</button>
      </div>
      ${staff ? `<div class="inbox-states" role="group" aria-label="${t('Status', '处理状态')}">${filters}</div>
        <form class="inbox-filters">
          <label>${t('Service', '服务项目')}<select name="service"><option value="">${t('All services', '全部服务')}</option>${options(services)}</select></label>
          <label>${t('ZIP code', '服务邮编')}<input name="zip" type="text" maxlength="5" inputmode="numeric" pattern="[0-9]{5}" placeholder="${t('Five digits', '5 位邮编')}" autocomplete="off"></label>
          ${referenceField}
          <label>${t('Sort by', '提交顺序')}<select name="order"><option value="desc">${t('Newest first', '最新提交优先')}</option><option value="asc">${t('Oldest first', '最早提交优先')}</option></select></label>
          <button type="submit" class="button button-primary">${t('Apply', '筛选')}</button>
          <button type="reset" class="text-link">${t('Clear', '重置')}</button>
        </form>` : `<form class="inbox-filters family-filters" hidden>
          ${referenceField}
          <label>${t('Progress', '处理进度')}<select name="progress"><option value="">${t('All statuses', '全部进度')}</option>${options(statuses)}</select></label>
          <button type="submit" class="button button-primary">${t('Find', '查询')}</button>
          <button type="reset" class="text-link">${t('Clear', '重置')}</button>
        </form>`}
      <div class="inbox-report" role="status"></div>
      <ul class="request-list"></ul>
      <div class="inbox-pages" hidden>
        <button type="button" class="button button-outline" data-step="-1">${t('Previous', '上一页')}</button>
        <span></span>
        <button type="button" class="button button-outline" data-step="1">${t('Next', '下一页')}</button>
      </div>`;
    const report = view.querySelector('.inbox-report');
    const list = view.querySelector('.request-list');
    const pager = view.querySelector('.inbox-pages');
    const form = view.querySelector('.inbox-filters');
    const refresh = view.querySelector('.refresh-requests');
    // Drafts live only in this mounted staff queue, never in browser storage.
    const drafts = new Map();
    let version = 0;
    const badge = status => `<strong class="request-status" data-state="${esc(status)}">${esc(statuses[status])}</strong>`;

    function contactLinks(target, info) {
      const email = info.contact_email?.trim();
      const phone = info.contact_phone?.trim();
      const digits = phone?.replace(/[\s().-]/g, '');
      const add = (text, href) => {
        if (href) {
          const a = document.createElement('a');
          a.textContent = text;
          a.href = href;
          target.append(a);
        } else target.append(text);
      };
      if (email) add(email, /^[^\s@]+@[a-z0-9.-]+$/i.test(email) && 'mailto:' + encodeURIComponent(email).replace('%40', '@'));
      if (email && phone) target.append(' · ');
      if (phone) add(phone, /^\+?[0-9]{7,15}$/.test(digits) && 'tel:' + digits);
      if (!email && !phone) target.textContent = t('No email or phone provided.', '未留邮箱或电话，无法直接联系。');
    }

    function timeline(row) {
      const history = [...(row.status_history || [])];
      if (row.status !== 'new' && history.at(-1)?.status !== row.status) {
        history.push({ status: row.status, at: row.updated_at });
      }
      history.unshift({ status: 'new', at: row.created_at });
      return `<div class="progress-log">
        <h3>${t('Request history', '进度记录')}</h3>
        <div role="list">${history.reverse().map(({ status, at }, index) => `
          <div role="listitem" class="progress-event">
            <span>${esc(statuses[status])}${index ? '' : `<small>${t('Current', '当前')}</small>`}</span>
            <time datetime="${esc(at)}">${esc(date(at))}</time>
          </div>`).join('')}</div>
      </div>`;
    }

    function bindNotes(container, id) {
      const heading = t('Internal notes', '内部跟进备注');
      container.innerHTML = `<div class="notes-heading"><h3>${heading}</h3>
        <span>${t('Staff only', '仅运营人员可见')}</span></div>
        <div class="notes-list"></div>
        <form class="note-editor">
          <label>${t('Add a note', '新增备注')}
            <textarea name="body" maxlength="500" rows="2" required
              placeholder="${t('e.g. Call again Friday afternoon', '例如，周五下午再次电话确认时间')}"></textarea>
          </label>
          <div class="note-controls"><span>${t('Omit medical details, addresses and payment information.', '请勿填写医疗、住址或付款信息。')}</span>
          <button class="button button-outline" disabled>${t('Save note', '保存备注')}</button></div>
        </form><div class="note-feedback" aria-live="polite"></div>`;
      const editor = container.querySelector('form');
      const field = editor.elements.namedItem('body');
      const button = editor.querySelector('button');
      const feedback = container.querySelector('.note-feedback');
      const notes = container.querySelector('.notes-list');
      let busy = false;
      let revision = 0;
      const validate = () => { button.disabled = busy || !field.value.trim(); };
      field.value = drafts.get(id)?.text || '';
      validate();
      field.addEventListener('input', () => {
        if (field.value.trim()) drafts.set(id, { text: field.value, key: crypto.randomUUID() });
        else drafts.delete(id);
        feedback.textContent = '';
        validate();
      });
      async function refreshNotes() {
        const current = ++revision;
        notes.textContent = t('Loading notes…', '正在读取备注…');
        try {
          const entries = await api.staffNotes(id);
          if (!container.isConnected || current !== revision) return;
          notes.innerHTML = entries.slice(0,20).map(entry => `<div class="staff-entry">
            <span>${entry.author_id === accountId ? t('You', '我') : t('Team member', '同事')} · ${esc(date(entry.created_at))}</span>
            <div>${esc(entry.body)}</div></div>`).join('');
          if (entries.length > 20) notes.append(t('Showing the latest 20 notes.', '仅显示最近 20 条备注。'));
        } catch (_) {
          if (current !== revision) return;
          notes.textContent = t('Notes unavailable. Reopen to retry.', '暂时无法读取备注，请重新展开重试。');
        }
      }
      editor.addEventListener('submit', async e => {
        e.preventDefault();
        const draft = drafts.get(id);
        if (!draft || busy || !draft.text.trim()) return;
        busy = field.disabled = true;
        validate();
        feedback.textContent = t('Saving…', '正在保存…');
        try {
          await api.addStaffNote(id, draft.key, draft.text.trim());
          if (drafts.get(id) === draft) drafts.delete(id);
          field.value = '';
          feedback.textContent = t('Note saved. Status unchanged.', '备注已保存，处理状态未变。');
          await refreshNotes();
        } catch (_) {
          feedback.textContent = t('Save not confirmed. Your text is here. Retry to check.', '未确认保存成功，已保留输入，可以重试。');
        } finally {
          busy = field.disabled = false;
          validate();
        }
      });
      refreshNotes();
    }

    function renderRow(row) {
      const li = document.createElement('li');
      li.className = 'inbox-item';
      li.innerHTML = `<details>
        <summary><span class="request-key"><span>${esc(label(row))} · ${badge(row.status)}</span>
          <span class="request-meta">${t('Submitted', '提交于')} ${esc(date(row.created_at))} · #${esc(row.id.slice(0, 8).toUpperCase())}</span>
          ${staff ? '' : `<span class="request-guidance">${esc(guidance[row.status])}</span>`}
        </span><span class="disclosure">${t('Details', '详情')}</span></summary>
        <div class="request-detail"></div></details>`;
      const details = li.querySelector('details');
      const panel = li.querySelector('.request-detail');
      let generation = 0;
      details.addEventListener('toggle', loadDetails);
      async function loadDetails() {
        const current = ++generation;
        if (!details.open) {
          panel.replaceChildren();
          return;
        }
        for (const other of list.querySelectorAll('details[open]')) {
          if (other !== details) other.open = false;
        }
        panel.textContent = t('Loading…', '正在读取…');
        try {
          const info = await api.requestDetails(row.id);
          if (!details.open || !li.isConnected || current !== generation) return;
          if (staff && row.status !== info.status) updateCounts();
          Object.assign(row, { status: info.status, updated_at: info.updated_at, status_history: info.status_history || [] });
          li.querySelector('.request-status').outerHTML = badge(row.status);
          if (!staff) li.querySelector('.request-guidance').textContent = guidance[row.status];
          const fields = [
            [t('Contact', '联系方式'), ''],
            [t('Language', '偏好语言'), info.preferred_language || t('Not specified', '未填写')],
            [t('Request', '需求说明'), info.message || t('No additional details', '无补充说明')]
          ];
          panel.innerHTML = `<div class="receipt-reference"></div><div class="followup-grid"><dl>${fields.map(([term, val]) => `<div><dt>${term}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>${timeline(row)}</div>
            ${staff ? `<form class="admin-request">
              <label>${t('Status', '处理状态')}<select name="status">${options(statuses, row.status)}</select></label>
              <button class="button button-primary" disabled>${t('Save status', '保存状态')}</button>
              <span class="small">${t('Updates progress only. No email or text is sent.', '仅更新进度，不会发送邮件或短信。')}</span>
            </form>` : ''}
            ${staff ? '<div role="status" class="small save-feedback"></div><div class="private-notes"></div>' : ''}`;
          addReference(panel.querySelector('.receipt-reference'), row.id.slice(0, 8).toUpperCase());
          contactLinks(panel.querySelector('dd'), info);
          if (staff) {
            bindEditor(panel, li, row, loadDetails);
            bindNotes(panel.querySelector('.private-notes'), row.id);
          }
        } catch (_) {
          if (details.open && current === generation) panel.textContent = t('Could not load details. Reopen to retry.', '读取失败，请重新展开重试。');
        }
      }
      return li;
    }

    function bindEditor(panel, li, row, loadDetails) {
      const editor = panel.querySelector('.admin-request');
      const select = editor.elements.namedItem('status');
      const save = editor.querySelector('button');
      const feedback = panel.querySelector('[role=status]');
      select.addEventListener('change', () => { save.disabled = select.value === row.status; });
      editor.addEventListener('submit', async event => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = select.disabled = true;
        feedback.textContent = t('Saving…', '正在保存…');
        try {
          const saved = await api.updateRequestStatus(row.id, select.value, row.updated_at);
          if (!li.isConnected) return;
          if (!editor.isConnected || (state.status && saved.status !== state.status)) {
            await load(t('Saved', '已保存') + ' · ' + statuses[saved.status]);
            return;
          }
          if (!row.status_history.length && row.status !== 'new') {
            row.status_history.push({ status: row.status, at: row.updated_at });
          }
          row.status_history.push({ status: saved.status, at: saved.updated_at });
          Object.assign(row, saved);
          updateCounts();
          panel.querySelector('.progress-log').outerHTML = timeline(row);
          li.querySelector('.request-status').outerHTML = badge(row.status);
          select.disabled = false;
          feedback.textContent = `${t('Saved', '已保存')} · ${statuses[row.status]} · ${date(row.updated_at)}`;
        } catch (_) {
          select.value = row.status;
          feedback.textContent = t('Update not confirmed. ', '未确认更新成功。');
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'text-link';
          retry.textContent = t('Reload latest status', '查看最新状态');
          retry.addEventListener('click', () => {
            li.querySelector('summary').focus({ preventScroll: true });
            loadDetails();
          });
          feedback.append(retry);
        }
      });
    }

    // Counts cover the entire filtered queue, including other pages and statuses.
    // A complete, unfiltered page already has all the data we need.
    let countVersion = 0;
    const counters = [...view.querySelectorAll('.state-count')];
    async function updateCounts(rows, total) {
      const current = ++countVersion;
      const complete = !state.status && rows && rows.length === total;
      const criteria = { ...state, countOnly: true };
      try {
        const values = await Promise.all(Object.keys(statuses).map(async status => {
          if (complete) return rows.filter(row => row.status === status).length;
          if (criteria.status === status && total != null) return total;
          return (await api.requestPage({ ...criteria, status })).count;
        }));
        if (current !== countVersion || !view.isConnected) return;
        const counts = [values.reduce((a,b) => a+b, 0), ...values];
        counters.forEach((el, i) => { el.textContent = counts[i]; });
      } catch {
        // Count failures must not block access to the list.
        if (current === countVersion) counters.forEach(el => { el.textContent = '—'; });
      }
    }

    async function load(notice = '') {
      ++countVersion;
      counters.forEach(el => { el.textContent = '…'; });
      const current = ++version;
      refresh.disabled = true;
      pager.hidden = true;
      list.replaceChildren();
      report.textContent = t('Loading requests…', '正在读取需求…');
      try {
        const { rows, count } = await api.requestPage({ ...state });
        if (!view.isConnected || current !== version) return;
        if (!rows.length && state.page) {
          state.page = 0;
          return load(notice);
        }
        if (staff) updateCounts(rows, count);
        else form.hidden = !count && !state.reference && !state.status;
        const first = state.page * state.size;
        const range = t(`${first + 1}–${first + rows.length} of ${count}`, `第 ${first + 1}–${first + rows.length} 条，共 ${count} 条`);
        const empty = !staff && !state.reference && !state.status ? t('No submitted requests yet.', '尚无已提交的需求。') :
          t('No matching requests. Try clearing the filters.', '暂无匹配结果，可重置筛选条件。');
        report.textContent = [notice, rows.length ? range : empty].filter(Boolean).join(' · ');
        list.replaceChildren(...rows.map(renderRow));
        pager.hidden = count <= state.size;
        pager.querySelector('span').textContent = `${state.page + 1} / ${Math.ceil(count / state.size)}`;
        pager.firstElementChild.disabled = !state.page;
        pager.lastElementChild.disabled = first + rows.length >= count;
      } catch (_) {
        if (current === version) report.textContent = t('Could not load requests. Refresh to retry.', '无法读取需求，请点击刷新重试。');
      } finally {
        if (current === version) refresh.disabled = false;
      }
    }

    pager.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
      state.page += Number(btn.dataset.step);
      load();
      view.scrollIntoView({ block: 'start' });
      refresh.focus({ preventScroll: true });
    }));
    refresh.addEventListener('click', () => filter(state.status, true));
    function filter(status, refreshPage = false) {
      const ref = form.elements.reference;
      ref.value = ref.value.trim();
      if (!form.reportValidity()) return;
      const criteria = { status: staff ? status : form.elements.progress.value, zip: form.elements.zip?.value || '',
        reference: ref.value.replace(/^#/, '').toLowerCase(),
        service: form.elements.service?.value || '', oldest: form.elements.order?.value === 'asc' };
      if (!refreshPage || Object.keys(criteria).some(key => criteria[key] !== state[key])) state.page = 0;
      Object.assign(state, criteria);
      view.querySelectorAll('[data-status]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.status === status));
      });
      load();
    }
    view.querySelectorAll('[data-status]').forEach(btn => btn.addEventListener('click', () => filter(btn.dataset.status)));
    form.elements.reference.addEventListener('input', e => { e.target.value = e.target.value.trim(); });
    form.addEventListener('submit', e => { e.preventDefault(); filter(state.status); });
    form.addEventListener('reset', () => setTimeout(() => filter(''), 0));
    load();
  };
})();
