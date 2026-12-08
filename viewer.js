(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const state = {
    data: null,
    tab: 'modules',
    q: '',
    manufacturer: '',
    environment: '',
    encrypted: null,
  };

  const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function norm(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function fmtDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!match || Number(match[1]) < 1900) return '—';
    return `${match[3]}.${match[2]}.${match[1]}`;
  }

  function envLabel(value) {
    if (value === 'indoor') return 'Indoor';
    if (value === 'outdoor') return 'Outdoor';
    return '';
  }

  function plural(count, one, few, many) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return many;
    if (n1 === 1) return one;
    if (n1 >= 2 && n1 <= 4) return few;
    return many;
  }

  function photoFor(code) {
    const module = state.data.modules.find((item) => item.code === code);
    return module && module.photo ? module.photo : '';
  }

  function buildUsage() {
    const map = new Map();
    for (const installation of state.data.installations) {
      for (const module of installation.modules) {
        const list = map.get(module.code) || [];
        list.push({ installation, qty: Number(module.qty) || 1 });
        map.set(module.code, list);
      }
    }
    state.usage = map;
  }

  function moduleHaystack(module) {
    return norm([
      module.code, module.full_name, module.pixel_pitch, module.manufacturer,
      module.chip, module.environment, module.notes,
      module.pixel_pitch ? 'p' + module.pixel_pitch : '',
    ].join(' '));
  }

  function installHaystack(installation) {
    const parts = [
      installation.object_name, installation.address, installation.install_date,
      installation.screen_size, installation.maps, installation.manager, installation.note,
    ];
    for (const module of installation.modules) {
      parts.push(module.code, module.full_name, module.pixel_pitch,
        module.manufacturer, module.chip, module.environment);
    }
    return norm(parts.join(' '));
  }

  function moduleCard(module) {
    const used = (state.usage.get(module.code) || []).length;
    const env = envLabel(module.environment);
    return `<article class="module-card" data-code="${esc(module.code)}" tabindex="0" role="button">
      <div class="thumb">
        ${module.photo
          ? `<img loading="lazy" src="${module.photo}" alt="${esc(module.full_name)}">`
          : `<div class="placeholder"><svg><use href="#i-image"></use></svg></div>`}
        ${module.pixel_pitch ? `<span class="pitch">${esc(module.pixel_pitch)}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-top">
          <span class="code">${esc(module.code)}</span>
          ${env ? `<span class="env ${module.environment}">${env}</span>` : ''}
        </div>
        <h3>${esc(module.full_name || 'Без названия')}</h3>
        <div class="card-meta">${esc(module.manufacturer || '—')}</div>
        <div class="card-usage"><svg><use href="#i-link"></use></svg>${used
          ? `${used} ${plural(used, 'монтаж', 'монтажа', 'монтажей')}`
          : 'не монтировался'}</div>
      </div>
    </article>`;
  }

  function installTable(items) {
    if (!items.length) return '';
    const rows = items.map((installation, index) => {
      const chips = installation.modules.slice(0, 4).map((module) =>
        `<span class="chip"><b>${esc(module.code)}</b>${module.qty > 1 ? ` ×${module.qty}` : ''}</span>`).join('');
      const more = installation.modules.length > 4
        ? `<span class="chip muted">+${installation.modules.length - 4}</span>` : '';
      const chipsCell = installation.modules.length
        ? `<div class="chips">${chips}${more}</div>`
        : '<span class="muted">—</span>';
      return `<tr data-install="${index}">
        <td class="date-cell">${fmtDate(installation.install_date)}</td>
        <td><div class="obj">${esc(installation.object_name || 'Без объекта')}</div>
          <div class="addr">${esc(installation.address || '')}</div></td>
        <td class="hide-sm muted">${esc(installation.screen_size || '—')}</td>
        <td>${chipsCell}</td>
      </tr>`;
    }).join('');
    return `<table class="install-table">
      <thead><tr><th>Дата</th><th>Объект / адрес</th><th class="hide-sm">Экран</th><th>Модули</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  function filtered() {
    const query = norm(state.q);
    const manufacturer = state.manufacturer;
    const environment = state.environment;

    const modules = state.data.modules.filter((module) => {
      if (manufacturer && module.manufacturer !== manufacturer) return false;
      if (environment && module.environment !== environment) return false;
      if (query && !moduleHaystack(module).includes(query)) return false;
      return true;
    }).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name), 'ru'));

    const installations = state.data.installations.filter((installation) => {
      if (manufacturer && !installation.modules.some((module) => module.manufacturer === manufacturer)) return false;
      if (environment && !installation.modules.some((module) => module.environment === environment)) return false;
      if (query && !installHaystack(installation).includes(query)) return false;
      return true;
    }).sort((a, b) => String(b.install_date).localeCompare(String(a.install_date)));

    return { modules, installations };
  }

  function render() {
    const { modules, installations } = filtered();
    const query = norm(state.q);
    const content = $('#content');
    const info = $('#result-info');

    if (query) {
      info.textContent = `Найдено: ${modules.length} ${plural(modules.length, 'модуль', 'модуля', 'модулей')} · ${installations.length} ${plural(installations.length, 'монтаж', 'монтажа', 'монтажей')}`;
      content.innerHTML = `
        <div class="section-title"><h2>Модули</h2><span>${modules.length}</span></div>
        ${modules.length ? `<div class="grid">${modules.map(moduleCard).join('')}</div>` : '<div class="empty">Модули не найдены</div>'}
        <div class="section-title" style="margin-top:26px"><h2>Монтажи</h2><span>${installations.length}</span></div>
        ${installations.length ? installTable(installations) : '<div class="empty">Монтажи не найдены</div>'}`;
    } else if (state.tab === 'installs') {
      info.textContent = `${installations.length} ${plural(installations.length, 'монтаж', 'монтажа', 'монтажей')}`;
      content.innerHTML = installations.length
        ? installTable(installations)
        : '<div class="empty">Монтажей пока нет</div>';
    } else {
      info.textContent = `${modules.length} ${plural(modules.length, 'модуль', 'модуля', 'модулей')}`;
      content.innerHTML = modules.length
        ? `<div class="grid">${modules.map(moduleCard).join('')}</div>`
        : '<div class="empty">Модули не найдены</div>';
    }

    // строки таблицы получают доступ к отфильтрованному массиву
    content.querySelectorAll('tr[data-install]').forEach((row) => {
      row.addEventListener('click', () => {
        openInstallation(installations[Number(row.dataset.install)]);
      });
    });
    content.querySelectorAll('.module-card').forEach((card) => {
      card.addEventListener('click', () => openModule(card.dataset.code));
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openModule(card.dataset.code);
        }
      });
    });
  }

  function showModal(title, subtitle, body) {
    $('#modal-title').textContent = title;
    $('#modal-sub').textContent = subtitle || '';
    $('#modal-body').innerHTML = body;
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    $('#modal').hidden = true;
    document.body.style.overflow = '';
  }

  function openModule(code) {
    const module = state.data.modules.find((item) => item.code === code);
    if (!module) return;
    const usage = state.usage.get(code) || [];
    const fields = [
      ['Код', module.code],
      ['Шаг пикселя', module.pixel_pitch],
      ['Производитель', module.manufacturer],
      ['Чип / декодер', module.chip],
      ['Тип', envLabel(module.environment)],
    ].filter(([, value]) => value).map(([key, value]) =>
      `<div class="field"><div class="k">${key}</div><div class="v">${esc(value)}</div></div>`).join('');

    const usageHtml = usage.length
      ? `<div class="usage-list">${usage.map(({ installation, qty }) =>
          `<div class="usage-item"><b>${esc(installation.object_name || 'Без объекта')}</b>
            <span>${fmtDate(installation.install_date)}${qty > 1 ? ` · ${qty} шт.` : ''}</span></div>`).join('')}</div>`
      : '<div class="note">Этот модуль ещё не использовался в монтажах.</div>';

    showModal(module.full_name || module.code, module.code,
      `${module.photo ? `<img class="detail-photo" src="${module.photo}" alt="${esc(module.full_name)}">` : ''}
       <div class="fields">${fields}</div>
       ${module.notes ? `<div class="note">${esc(module.notes)}</div>` : ''}
       <div class="section-title" style="margin-top:18px"><h2>Используется в монтажах</h2></div>
       ${usageHtml}`);
  }

  function openInstallation(installation) {
    if (!installation) return;
    const fields = [
      ['Дата', fmtDate(installation.install_date)],
      ['Объект', installation.object_name],
      ['Адрес', installation.address],
      ['Размер экрана', installation.screen_size],
      ['Менеджер', installation.manager],
    ].filter(([, value]) => value).map(([key, value]) =>
      `<div class="field"><div class="k">${key}</div><div class="v">${esc(value)}</div></div>`).join('');

    const maps = installation.maps
      ? (/^https?:\/\//i.test(installation.maps)
        ? `<div class="field wide"><div class="k">Карты</div><div class="v"><a href="${esc(installation.maps)}" target="_blank" rel="noopener noreferrer">${esc(installation.maps)}</a></div></div>`
        : `<div class="field wide"><div class="k">Карты</div><div class="v">${esc(installation.maps)}</div></div>`)
      : '';

    const modules = installation.modules.map((module) =>
      `<div class="module-line" data-code="${esc(module.code)}">
        <div><div class="code">${esc(module.code)}</div><div>${esc(module.full_name)}</div></div>
        <span class="qty">${module.qty > 1 ? `×${module.qty}` : ''}</span>
      </div>`).join('');

    showModal(installation.object_name || 'Монтаж', fmtDate(installation.install_date),
      `<div class="fields">${fields}${maps}</div>
       ${installation.note ? `<div class="note">${esc(installation.note)}</div>` : ''}
       <div class="section-title" style="margin-top:18px"><h2>Модули</h2><span>${installation.modules.length}</span></div>
       <div class="module-lines">${modules || '<div class="muted">Модули не указаны</div>'}</div>`);
  }

  function fillFilters() {
    const select = $('#filter-manufacturer');
    const manufacturers = [...new Set(state.data.modules.map((module) => module.manufacturer).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'ru'));
    select.innerHTML = '<option value="">Все производители</option>' +
      manufacturers.map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
  }

  async function loadEncrypted() {
    if (state.encrypted) return state.encrypted;
    const response = await fetch('data.bin', { cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось загрузить файл данных');
    state.encrypted = await response.arrayBuffer();
    return state.encrypted;
  }

  async function decrypt(password, buffer) {
    if (!(window.crypto && window.crypto.subtle)) {
      throw new Error('Браузер не поддерживает расшифровку (нужен HTTPS)');
    }
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 33 || String.fromCharCode(...bytes.slice(0, 4)) !== 'MKV1') {
      throw new Error('Неизвестный формат файла данных');
    }
    const salt = bytes.slice(4, 20);
    const iv = bytes.slice(20, 32);
    const ciphertext = bytes.slice(32);
    const baseKey = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
      baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function showLockError(message) {
    const box = $('#lock-error');
    box.textContent = message;
    box.hidden = false;
  }

  async function unlock(event) {
    event.preventDefault();
    const password = $('#password').value;
    if (!password) return;
    const button = $('#unlock-btn');
    button.disabled = true;
    button.textContent = 'Расшифровка…';
    $('#lock-error').hidden = true;
    try {
      const buffer = await loadEncrypted();
      const data = await decrypt(password, buffer);
      if (!data || !Array.isArray(data.modules) || !Array.isArray(data.installations)) {
        throw new Error('Файл данных повреждён');
      }
      state.data = data;
      buildUsage();
      $('#count-modules').textContent = data.modules.length;
      $('#count-installs').textContent = data.installations.length;
      fillFilters();
      $('#lock').hidden = true;
      $('#app').hidden = false;
      render();
      $('#q').focus();
    } catch (error) {
      const message = /operation failed|decrypt/i.test(String(error && error.message))
        ? 'Неверный пароль' : (error.message || 'Не удалось открыть данные');
      showLockError(message);
      button.disabled = false;
      button.textContent = 'Открыть';
      $('#password').select();
    }
  }

  function bind() {
    $('#unlock-form').addEventListener('submit', unlock);

    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.tab = tab.dataset.tab;
        document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab));
        render();
      });
    });

    $('#q').addEventListener('input', (event) => {
      state.q = event.target.value;
      render();
    });

    $('#filter-manufacturer').addEventListener('change', (event) => {
      state.manufacturer = event.target.value;
      render();
    });

    $('#filter-environment').addEventListener('change', (event) => {
      state.environment = event.target.value;
      render();
    });

    $('#modal-close').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (event) => {
      if (event.target === $('#modal')) closeModal();
      const line = event.target.closest('.module-line');
      if (line) {
        closeModal();
        openModule(line.dataset.code);
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !$('#modal').hidden) closeModal();
    });

    loadEncrypted().catch(() => {
      showLockError('Не удалось загрузить data.bin. Проверьте, что файл загружен на сайт.');
    });
  }

  bind();
})();
