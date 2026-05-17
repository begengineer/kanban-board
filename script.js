// ============================================================
// Kanban Board - vanilla JS, LocalStorage persistence
// ============================================================

const STORAGE_KEY = 'kanban.board.v1';
const COLUMN_PALETTE = ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#f87171', '#a78bfa', '#60a5fa'];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function defaultBoard() {
  return {
    columns: [
      {
        id: uid(), title: 'バックログ', color: '#7c5cff',
        cards: [
          { id: uid(), title: 'プロジェクトの目標を整理', desc: '今四半期のゴールを書き出す', priority: 'medium', due: '', tags: ['planning'] },
          { id: uid(), title: 'デザインの方向性を決める', desc: 'ダーク × ミニマル', priority: 'low', due: '', tags: ['design'] },
        ]
      },
      {
        id: uid(), title: '進行中', color: '#22d3ee',
        cards: [
          { id: uid(), title: 'かんばんUIの実装', desc: 'ドラッグ&ドロップ対応', priority: 'high', due: '', tags: ['frontend'] },
        ]
      },
      {
        id: uid(), title: 'レビュー', color: '#fbbf24', cards: []
      },
      {
        id: uid(), title: '完了', color: '#34d399',
        cards: [
          { id: uid(), title: 'リポジトリの初期化', desc: '', priority: 'low', due: '', tags: [] },
        ]
      },
    ]
  };
}

let board = loadBoard();
let editing = { columnId: null, cardId: null };
let dragData = null;

function loadBoard() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultBoard();
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.columns)) return defaultBoard();
    return data;
  } catch { return defaultBoard(); }
}
function saveBoard() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
}

const boardEl = document.getElementById('board');
const modalEl = document.getElementById('cardModal');
const modalTitle = document.getElementById('modalTitle');
const inpTitle = document.getElementById('cardTitle');
const inpDesc = document.getElementById('cardDesc');
const inpPriority = document.getElementById('cardPriority');
const inpDue = document.getElementById('cardDue');
const inpTags = document.getElementById('cardTags');
const btnSave = document.getElementById('saveCardBtn');
const btnDelete = document.getElementById('deleteCardBtn');
const btnAddColumn = document.getElementById('addColumnBtn');
const btnExport = document.getElementById('exportBtn');
const btnImport = document.getElementById('importBtn');
const fileImport = document.getElementById('importFile');
const searchInput = document.getElementById('searchInput');
const toastEl = document.getElementById('toast');

function render() {
  boardEl.innerHTML = '';
  board.columns.forEach(col => boardEl.appendChild(renderColumn(col)));
  applySearch(searchInput.value);
}

function renderColumn(col) {
  const el = document.createElement('section');
  el.className = 'column';
  el.dataset.columnId = col.id;
  el.draggable = false;

  const head = document.createElement('header');
  head.className = 'col-head';
  head.draggable = true;
  head.addEventListener('dragstart', (e) => {
    dragData = { type: 'column', id: col.id };
    el.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  head.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    dragData = null;
  });

  const dot = document.createElement('span');
  dot.className = 'col-color';
  dot.style.background = col.color;
  dot.style.color = col.color;
  dot.title = 'クリックで色を変更';
  dot.style.cursor = 'pointer';
  dot.addEventListener('click', () => cycleColor(col.id));
  head.appendChild(dot);

  const title = document.createElement('input');
  title.className = 'col-title';
  title.value = col.title;
  title.spellcheck = false;
  title.addEventListener('change', () => { col.title = title.value.trim() || '無題'; saveBoard(); });
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') title.blur(); });
  head.appendChild(title);

  const count = document.createElement('span');
  count.className = 'col-count';
  count.textContent = col.cards.length;
  head.appendChild(count);

  const actions = document.createElement('div');
  actions.className = 'col-actions';
  actions.appendChild(makeIconBtn('add', '追加', () => openCardModal(col.id, null)));
  actions.appendChild(makeIconBtn('delete', '列を削除', () => deleteColumn(col.id)));
  head.appendChild(actions);

  el.appendChild(head);

  const body = document.createElement('div');
  body.className = 'col-body';
  body.dataset.columnId = col.id;
  body.addEventListener('dragover', onDragOverBody);
  body.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  body.addEventListener('drop', onDropBody);

  if (col.cards.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'col-empty';
    empty.textContent = 'カードがありません';
    body.appendChild(empty);
  } else {
    col.cards.forEach(card => body.appendChild(renderCard(col.id, card)));
  }
  el.appendChild(body);

  const foot = document.createElement('div');
  foot.className = 'col-foot';
  const addBtn = document.createElement('button');
  addBtn.className = 'add-card-btn';
  addBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"></line>
      <line x1="5" y1="12" x2="19" y2="12"></line>
    </svg>
    カードを追加
  `;
  addBtn.addEventListener('click', () => openCardModal(col.id, null));
  foot.appendChild(addBtn);
  el.appendChild(foot);

  el.addEventListener('dragover', (e) => {
    if (dragData && dragData.type === 'column' && dragData.id !== col.id) {
      e.preventDefault();
    }
  });
  el.addEventListener('drop', (e) => {
    if (!dragData || dragData.type !== 'column') return;
    e.preventDefault();
    moveColumn(dragData.id, col.id);
  });

  return el;
}

function renderCard(columnId, card) {
  const el = document.createElement('article');
  el.className = 'card';
  el.dataset.cardId = card.id;
  el.draggable = true;

  const t = document.createElement('h3');
  t.className = 'card-title';
  t.textContent = card.title || '(無題)';
  el.appendChild(t);

  if (card.desc) {
    const d = document.createElement('p');
    d.className = 'card-desc';
    d.textContent = card.desc;
    el.appendChild(d);
  }

  const hasPriority = card.priority && card.priority !== 'low';
  if ((card.tags && card.tags.length) || card.due || hasPriority) {
    const meta = document.createElement('div');
    meta.className = 'card-meta';

    if (hasPriority) {
      const dot = document.createElement('span');
      dot.className = 'priority-dot priority-' + card.priority;
      dot.title = '優先度: ' + card.priority;
      meta.appendChild(dot);
    }

    if (card.due) {
      const due = document.createElement('span');
      due.className = 'due ' + dueClass(card.due);
      due.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>
        ${formatDate(card.due)}
      `;
      meta.appendChild(due);
    }
    (card.tags || []).forEach(tag => {
      const t = document.createElement('span');
      t.className = 'tag';
      t.textContent = tag;
      meta.appendChild(t);
    });
    el.appendChild(meta);
  }

  el.addEventListener('click', () => openCardModal(columnId, card.id));

  el.addEventListener('dragstart', (e) => {
    dragData = { type: 'card', id: card.id, fromColumnId: columnId };
    el.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', card.id); } catch {}
  });
  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    document.querySelectorAll('.column.drag-over').forEach(c => c.classList.remove('drag-over'));
    document.querySelectorAll('.placeholder').forEach(p => p.remove());
    dragData = null;
  });

  return el;
}

function makeIconBtn(kind, title, onClick) {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.title = title;
  const icons = {
    add: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
    delete: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path>',
  };
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icons[kind]}</svg>`;
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
}

function dueClass(iso) {
  if (!iso) return '';
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(iso); d.setHours(0,0,0,0);
  const diff = (d - today) / 86400000;
  if (diff < 0) return 'overdue';
  if (diff <= 2) return 'soon';
  return '';
}
function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth()+1}/${d.getDate()}`;
}

function onDragOverBody(e) {
  if (!dragData || dragData.type !== 'card') return;
  e.preventDefault();
  const body = e.currentTarget;
  body.parentElement.classList.add('drag-over');

  document.querySelectorAll('.placeholder').forEach(p => p.remove());

  const placeholder = document.createElement('div');
  placeholder.className = 'placeholder';
  placeholder.style.height = '60px';

  const afterEl = getDragAfterElement(body, e.clientY);
  const empty = body.querySelector('.col-empty');
  if (empty) empty.remove();
  if (afterEl == null) body.appendChild(placeholder);
  else body.insertBefore(placeholder, afterEl);
}

function getDragAfterElement(container, y) {
  const cards = [...container.querySelectorAll('.card:not(.dragging)')];
  return cards.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: -Infinity, element: null }).element;
}

function onDropBody(e) {
  if (!dragData || dragData.type !== 'card') return;
  e.preventDefault();
  const body = e.currentTarget;
  const toColumnId = body.dataset.columnId;
  const placeholder = body.querySelector('.placeholder');
  const insertIndex = placeholder ? [...body.children].filter(c => c.classList.contains('card') || c === placeholder).indexOf(placeholder) : -1;

  moveCard(dragData.id, dragData.fromColumnId, toColumnId, insertIndex);
  if (placeholder) placeholder.remove();
  body.parentElement.classList.remove('drag-over');
}

function moveCard(cardId, fromColId, toColId, toIndex) {
  const fromCol = board.columns.find(c => c.id === fromColId);
  const toCol = board.columns.find(c => c.id === toColId);
  if (!fromCol || !toCol) return;
  const idx = fromCol.cards.findIndex(c => c.id === cardId);
  if (idx < 0) return;
  const [card] = fromCol.cards.splice(idx, 1);
  if (toIndex < 0 || toIndex > toCol.cards.length) toCol.cards.push(card);
  else toCol.cards.splice(toIndex, 0, card);
  saveBoard();
  render();
}

function moveColumn(fromId, toId) {
  if (fromId === toId) return;
  const fromIdx = board.columns.findIndex(c => c.id === fromId);
  const toIdx = board.columns.findIndex(c => c.id === toId);
  if (fromIdx < 0 || toIdx < 0) return;
  const [col] = board.columns.splice(fromIdx, 1);
  board.columns.splice(toIdx, 0, col);
  saveBoard();
  render();
}

function openCardModal(columnId, cardId) {
  editing = { columnId, cardId };
  const card = cardId ? findCard(columnId, cardId) : null;
  modalTitle.textContent = card ? 'タスクを編集' : 'タスクを追加';
  inpTitle.value = card?.title || '';
  inpDesc.value = card?.desc || '';
  inpPriority.value = card?.priority || 'medium';
  inpDue.value = card?.due || '';
  inpTags.value = (card?.tags || []).join(', ');
  btnDelete.hidden = !card;
  modalEl.hidden = false;
  setTimeout(() => inpTitle.focus(), 50);
}

function closeModal() {
  modalEl.hidden = true;
  editing = { columnId: null, cardId: null };
}

function saveCard() {
  const title = inpTitle.value.trim();
  if (!title) { inpTitle.focus(); return; }
  const data = {
    title,
    desc: inpDesc.value.trim(),
    priority: inpPriority.value,
    due: inpDue.value,
    tags: inpTags.value.split(',').map(t => t.trim()).filter(Boolean),
  };
  const col = board.columns.find(c => c.id === editing.columnId);
  if (!col) return;
  if (editing.cardId) {
    const card = col.cards.find(c => c.id === editing.cardId);
    if (card) Object.assign(card, data);
  } else {
    col.cards.push({ id: uid(), ...data });
  }
  saveBoard();
  render();
  closeModal();
  toast(editing.cardId ? '更新しました' : '追加しました');
}

function deleteCard() {
  if (!editing.cardId) return;
  if (!confirm('このカードを削除しますか？')) return;
  const col = board.columns.find(c => c.id === editing.columnId);
  if (!col) return;
  col.cards = col.cards.filter(c => c.id !== editing.cardId);
  saveBoard();
  render();
  closeModal();
  toast('削除しました');
}

function findCard(columnId, cardId) {
  const col = board.columns.find(c => c.id === columnId);
  return col?.cards.find(c => c.id === cardId);
}

function addColumn() {
  const color = COLUMN_PALETTE[board.columns.length % COLUMN_PALETTE.length];
  board.columns.push({ id: uid(), title: '新しい列', color, cards: [] });
  saveBoard();
  render();
  setTimeout(() => {
    const lastTitle = boardEl.querySelector('.column:last-child .col-title');
    if (lastTitle) { lastTitle.focus(); lastTitle.select(); }
    boardEl.scrollLeft = boardEl.scrollWidth;
  }, 30);
}

function deleteColumn(id) {
  const col = board.columns.find(c => c.id === id);
  if (!col) return;
  const msg = col.cards.length
    ? `「${col.title}」と${col.cards.length}件のカードを削除しますか？`
    : `「${col.title}」を削除しますか？`;
  if (!confirm(msg)) return;
  board.columns = board.columns.filter(c => c.id !== id);
  saveBoard();
  render();
  toast('列を削除しました');
}

function cycleColor(colId) {
  const col = board.columns.find(c => c.id === colId);
  if (!col) return;
  const idx = COLUMN_PALETTE.indexOf(col.color);
  col.color = COLUMN_PALETTE[(idx + 1) % COLUMN_PALETTE.length];
  saveBoard();
  render();
}

function exportBoard() {
  const blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const date = new Date().toISOString().slice(0, 10);
  a.download = `kanban-${date}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('エクスポートしました');
}
function importBoard(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.columns)) throw new Error('invalid');
      if (!confirm('現在のボードを上書きしますか？')) return;
      board = data;
      saveBoard();
      render();
      toast('インポートしました');
    } catch {
      alert('JSONファイルの読み込みに失敗しました');
    }
  };
  reader.readAsText(file);
}

function applySearch(q) {
  const query = (q || '').toLowerCase().trim();
  document.querySelectorAll('.card').forEach(el => {
    if (!query) { el.classList.remove('search-hidden'); return; }
    const text = el.textContent.toLowerCase();
    el.classList.toggle('search-hidden', !text.includes(query));
  });
}

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 1800);
}

btnAddColumn.addEventListener('click', addColumn);
btnExport.addEventListener('click', exportBoard);
btnImport.addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', () => {
  const f = fileImport.files?.[0];
  if (f) importBoard(f);
  fileImport.value = '';
});

btnSave.addEventListener('click', saveCard);
btnDelete.addEventListener('click', deleteCard);
modalEl.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeModal));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modalEl.hidden) closeModal();
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !modalEl.hidden) saveCard();
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); searchInput.focus(); }
});

searchInput.addEventListener('input', (e) => applySearch(e.target.value));

render();
