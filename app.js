(function () {
  'use strict';

  var STORAGE_KEY = 'device-daily-cost:v1';

  var SEED = {
    v: 1,
    devices: []
  };

  var CATEGORIES = ['手机', '电脑', '平板', '耳机', '手表', '相机', '游戏机', '投影仪', '电视', '其他'];

  function $(id) { return document.getElementById(id); }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function normalize(d) {
    var purchase = /^\d{4}-\d{2}-\d{2}$/.test(d.purchaseDate || '') ? d.purchaseDate : todayISO();
    var retire = /^\d{4}-\d{2}-\d{2}$/.test(d.retireDate || '') ? d.retireDate : '';
    return {
      id: d.id || 'dev-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      name: String(d.name || '未命名设备'),
      category: CATEGORIES.indexOf(d.category) >= 0 ? d.category : '其他',
      emoji: d.emoji || '',
      image: d.image || null,
      price: Number(d.price) || 0,
      resale: Number(d.resale) || 0,
      purchaseDate: purchase,
      retireDate: retire,
      note: String(d.note || '')
    };
  }

  function loadDevices() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.devices)) {
          return parsed.devices.map(normalize);
        }
      }
    } catch (e) {
      console.warn('读取本地数据失败，改用初始数据', e);
    }
    return SEED.devices.map(normalize);
  }

  var devices = loadDevices();

  function saveDevices() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, devices: devices }));
    } catch (e) {
      alert('本地存储写入失败，请导出备份保存数据。');
    }
  }

  function parseDate(iso) {
    var parts = String(iso).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function heldDays(d) {
    var end = d.retireDate ? parseDate(d.retireDate) : parseDate(todayISO());
    var diff = Math.round((end - parseDate(d.purchaseDate)) / 86400000);
    return Math.max(1, diff);
  }

  function dailyCost(d) {
    return Math.max(0, d.price - d.resale) / heldDays(d);
  }

  function money(n) {
    return '¥' + Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function escapeHtml(value) {
    var map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value).replace(/[&<>"']/g, function (ch) { return map[ch]; });
  }

  function getVisibleDevices() {
    var q = ($('searchInput').value || '').trim().toLowerCase();
    var cat = $('categoryFilter').value;
    var sort = $('sortSelect').value;
    var list = devices.filter(function (d) {
      var matchQ = !q || d.name.toLowerCase().indexOf(q) >= 0 || d.note.toLowerCase().indexOf(q) >= 0;
      var matchCat = !cat || d.category === cat;
      return matchQ && matchCat;
    });
    list.sort(function (a, b) {
      if (sort === 'daily-asc') return dailyCost(a) - dailyCost(b);
      if (sort === 'date-desc') return parseDate(b.purchaseDate) - parseDate(a.purchaseDate);
      if (sort === 'date-asc') return parseDate(a.purchaseDate) - parseDate(b.purchaseDate);
      if (sort === 'price-desc') return b.price - a.price;
      return dailyCost(b) - dailyCost(a);
    });
    return list;
  }

  function renderStats() {
    var totalInvest = devices.reduce(function (sum, d) { return sum + d.price; }, 0);
    var totalDaily = devices.reduce(function (sum, d) { return sum + dailyCost(d); }, 0);
    var longest = devices.reduce(function (max, d) { return Math.max(max, heldDays(d)); }, 0);
    $('totalInvest').textContent = money(totalInvest);
    $('totalDaily').textContent = money(totalDaily);
    $('deviceCount').textContent = String(devices.length);
    $('longestHeld').textContent = longest + ' 天';
  }

  function renderChart() {
    var groups = {};
    devices.forEach(function (d) {
      groups[d.category] = (groups[d.category] || 0) + dailyCost(d);
    });
    var rows = Object.keys(groups).map(function (cat) {
      return { cat: cat, value: groups[cat] };
    }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    var max = rows.reduce(function (m, r) { return Math.max(m, r.value); }, 0);
    if (!rows.length) {
      $('categoryChart').innerHTML = '<div class="chart-empty">暂无数据</div>';
      return;
    }
    $('categoryChart').innerHTML = rows.map(function (r) {
      var width = max > 0 ? (r.value / max * 100).toFixed(1) : 0;
      return '<div class="chart-row">' +
        '<span class="chart-name">' + escapeHtml(r.cat) + '</span>' +
        '<div class="chart-track"><div class="chart-bar" style="width:' + width + '%"></div></div>' +
        '<span class="chart-value">' + money(r.value) + ' /天</span>' +
        '</div>';
    }).join('');
  }

  function renderTable() {
    var list = getVisibleDevices();
    $('deviceTableBody').innerHTML = list.map(function (d) {
      return '<tr>' +
        '<td><span class="device-name">' + escapeHtml(d.name) + '</span>' +
          (d.note ? '<div class="note-cell" title="' + escapeHtml(d.note) + '">' + escapeHtml(d.note) + '</div>' : '') +
        '</td>' +
        '<td><span class="category-tag">' + escapeHtml(d.category) + '</span></td>' +
        '<td>' + escapeHtml(d.purchaseDate) + '</td>' +
        '<td>' + heldDays(d) + ' 天</td>' +
        '<td>' + money(d.price) + '</td>' +
        '<td>' + money(d.resale) + '</td>' +
        '<td class="daily-cell">' + money(dailyCost(d)) + '</td>' +
        '<td><div class="row-actions">' +
          '<button class="btn btn-ghost" type="button" data-action="edit" data-id="' + escapeHtml(d.id) + '">编辑</button>' +
          '<button class="btn btn-danger" type="button" data-action="delete" data-id="' + escapeHtml(d.id) + '">删除</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
    $('emptyState').hidden = list.length > 0;
  }

  function render() {
    renderStats();
    renderChart();
    renderTable();
  }

  function openModal(device) {
    var form = $('deviceForm');
    form.reset();
    editingId = device ? device.id : null;
    $('modalTitle').textContent = device ? '编辑设备' : '添加设备';
    $('deleteBtn').hidden = !device;
    if (device) {
      form.elements.name.value = device.name;
      form.elements.category.value = device.category;
      form.elements.price.value = device.price;
      form.elements.resale.value = device.resale;
      form.elements.purchaseDate.value = device.purchaseDate;
      form.elements.retireDate.value = device.retireDate;
      form.elements.note.value = device.note;
    } else {
      form.elements.purchaseDate.value = todayISO();
      form.elements.resale.value = 0;
    }
    $('modal').hidden = false;
    form.elements.name.focus();
  }

  function closeModal() {
    $('modal').hidden = true;
    editingId = null;
  }

  function exportData() {
    var payload = JSON.stringify({ v: 1, devices: devices }, null, 2);
    var blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '设备日均费用备份_' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleImport(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.devices)) throw new Error('文件格式不正确');
        if (!window.confirm('导入将覆盖当前浏览器中的数据，确定继续吗？')) return;
        devices = parsed.devices.map(normalize);
        saveDevices();
        render();
        alert('已导入 ' + devices.length + ' 台设备。');
      } catch (e) {
        alert('导入失败：' + e.message);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  var editingId = null;

  document.addEventListener('DOMContentLoaded', function () {
    $('addBtn').addEventListener('click', function () { openModal(null); });
    $('exportBtn').addEventListener('click', exportData);
    $('importBtn').addEventListener('click', function () { $('importFile').click(); });
    $('importFile').addEventListener('change', function (e) {
      handleImport(e.target.files[0]);
      e.target.value = '';
    });
    $('resetBtn').addEventListener('click', function () {
      if (!window.confirm('清空数据会删除当前浏览器中的所有设备，确定吗？')) return;
      devices = SEED.devices.map(normalize);
      saveDevices();
      render();
    });
    $('searchInput').addEventListener('input', renderTable);
    $('categoryFilter').addEventListener('change', renderTable);
    $('sortSelect').addEventListener('change', renderTable);

    $('deviceTableBody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-action]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var device = devices.find(function (d) { return d.id === id; });
      if (!device) return;
      if (btn.getAttribute('data-action') === 'edit') {
        openModal(device);
      } else if (window.confirm('确定删除「' + device.name + '」吗？')) {
        devices = devices.filter(function (d) { return d.id !== id; });
        saveDevices();
        render();
      }
    });

    document.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('modal').hidden) closeModal();
    });

    $('deviceForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var form = e.target;
      var data = {
        name: form.elements.name.value.trim(),
        category: form.elements.category.value,
        price: Number(form.elements.price.value),
        resale: Number(form.elements.resale.value),
        purchaseDate: form.elements.purchaseDate.value,
        retireDate: form.elements.retireDate.value,
        note: form.elements.note.value.trim()
      };
      if (!data.name || !isFinite(data.price) || data.price < 0 || !data.purchaseDate) {
        alert('请填写设备名称、购入价和购入日期。');
        return;
      }
      if (editingId) {
        var idx = devices.findIndex(function (d) { return d.id === editingId; });
        if (idx >= 0) devices[idx] = normalize(Object.assign({}, devices[idx], data));
      } else {
        devices.push(normalize(Object.assign({ id: 'dev-' + Date.now() }, data)));
      }
      saveDevices();
      render();
      closeModal();
    });

    $('deleteBtn').addEventListener('click', function () {
      if (!editingId) return;
      var device = devices.find(function (d) { return d.id === editingId; });
      if (!device || !window.confirm('确定删除「' + device.name + '」吗？')) return;
      devices = devices.filter(function (d) { return d.id !== editingId; });
      saveDevices();
      render();
      closeModal();
    });

    render();
  });
})();
