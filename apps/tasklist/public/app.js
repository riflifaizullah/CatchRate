(function () {
  const STORAGE_KEY = 'pantrycart_v1';
  const CATEGORIES = ['Produce', 'Dairy', 'Bakery', 'Household'];
  const SEED_STATE = {
    nextId: 5,
    items: [
      { id: 1, name: 'Whole Milk', category: 'Dairy', qty: 2, bought: false },
      { id: 2, name: 'Sourdough Bread', category: 'Bakery', qty: 1, bought: false },
      { id: 3, name: 'Bananas', category: 'Produce', qty: 6, bought: true },
      { id: 4, name: 'Dish Soap', category: 'Household', qty: 1, bought: false },
    ],
  };

  function loadState() {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = JSON.parse(JSON.stringify(SEED_STATE));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) return parsed;
    } catch {
      // fall through to seed
    }
    const fallback = JSON.parse(JSON.stringify(SEED_STATE));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }

  function saveState(state) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatCounter(items) {
    const remaining = items.filter((item) => !item.bought);
    if (remaining.length === 0) return 'All items bought';
    const remCount = remaining.length;
    const remUnits = remaining.reduce((sum, item) => sum + item.qty, 0);
    const itemWord = remCount === 1 ? 'item' : 'items';
    const unitWord = remUnits === 1 ? 'unit' : 'units';
    return `${remCount} ${itemWord} remaining (${remUnits} ${unitWord})`;
  }

  function renderSummaryPage() {
    const state = loadState();
    const counterEl = document.getElementById('remaining-counter');
    if (counterEl) counterEl.textContent = formatCounter(state.items);

    const tbody = document.getElementById('summary-body');
    if (!tbody) return;
    tbody.textContent = '';

    for (const category of CATEGORIES) {
      const catItems = state.items.filter((i) => i.category === category);
      const toBuy = catItems.filter((i) => !i.bought);
      const bought = catItems.filter((i) => i.bought);
      const remUnits = toBuy.reduce((sum, i) => sum + i.qty, 0);

      const tr = document.createElement('tr');
      const cells = [category, String(toBuy.length), String(bought.length), String(remUnits)];
      for (const text of cells) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  }

  function renderListPage() {
    let state = loadState();
    let statusFilter = 'all';
    let categoryFilter = 'All categories';
    let searchQuery = '';
    let sortBy = 'added';
    let pendingConfirm = null;

    const counterEl = document.getElementById('remaining-counter');
    const addForm = document.getElementById('add-form');
    const nameInput = document.getElementById('item-name');
    const catSelect = document.getElementById('item-category');
    const qtyInput = document.getElementById('item-qty');
    const errorEl = document.getElementById('form-error');
    const statusButtons = Array.from(document.querySelectorAll('[data-status-filter]'));
    const filterCatSelect = document.getElementById('filter-category');
    const searchInput = document.getElementById('search-items');
    const sortSelect = document.getElementById('sort-by');
    const resetFiltersBtn = document.getElementById('reset-filters');
    const clearBoughtBtn = document.getElementById('clear-bought');
    const emptyStateEl = document.getElementById('empty-state');
    const itemsTable = document.getElementById('items-table');
    const itemsBody = document.getElementById('items-body');
    const backdrop = document.getElementById('confirm-backdrop');
    const dialogTitle = document.getElementById('dialog-title');
    const dialogMessage = document.getElementById('dialog-message');
    const dialogCancel = document.getElementById('dialog-cancel');
    const dialogConfirm = document.getElementById('dialog-confirm');

    function setError(message) {
      if (!message) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      } else {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
    }

    function openConfirm(title, message, onConfirm) {
      dialogTitle.textContent = title;
      dialogMessage.textContent = message;
      pendingConfirm = onConfirm;
      backdrop.hidden = false;
    }

    function closeConfirm() {
      pendingConfirm = null;
      backdrop.hidden = true;
    }

    function getVisibleItems() {
      const needle = searchQuery.trim().toLowerCase();
      const filtered = state.items.filter((item) => {
        if (statusFilter === 'active' && item.bought) return false;
        if (statusFilter === 'bought' && !item.bought) return false;
        if (categoryFilter !== 'All categories' && item.category !== categoryFilter) return false;
        if (needle && !item.name.toLowerCase().includes(needle)) return false;
        return true;
      });

      const sorted = filtered.slice();
      if (sortBy === 'name') {
        sorted.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      } else if (sortBy === 'qty') {
        sorted.sort((a, b) => {
          if (b.qty !== a.qty) return b.qty - a.qty;
          return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
        });
      } else {
        sorted.sort((a, b) => a.id - b.id);
      }
      return sorted;
    }

    function render() {
      counterEl.textContent = formatCounter(state.items);

      for (const btn of statusButtons) {
        const active = btn.getAttribute('data-status-filter') === statusFilter;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }

      const isDefaultFilters =
        statusFilter === 'all' &&
        categoryFilter === 'All categories' &&
        searchQuery === '' &&
        sortBy === 'added';
      resetFiltersBtn.disabled = isDefaultFilters;

      const boughtCount = state.items.filter((i) => i.bought).length;
      clearBoughtBtn.disabled = boughtCount === 0;

      const visible = getVisibleItems();
      itemsBody.textContent = '';

      if (visible.length === 0) {
        emptyStateEl.hidden = false;
        itemsTable.hidden = true;
        return;
      }

      emptyStateEl.hidden = true;
      itemsTable.hidden = false;

      for (const item of visible) {
        const tr = document.createElement('tr');
        if (item.bought) tr.className = 'is-bought';

        const tdCheck = document.createElement('td');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = item.bought;
        cb.setAttribute('aria-label', `Mark ${item.name} as bought`);
        cb.addEventListener('change', () => {
          item.bought = cb.checked;
          saveState(state);
          render();
        });
        tdCheck.appendChild(cb);
        tr.appendChild(tdCheck);

        const tdName = document.createElement('td');
        tdName.textContent = item.name;
        tr.appendChild(tdName);

        const tdCat = document.createElement('td');
        tdCat.textContent = item.category;
        tr.appendChild(tdCat);

        const tdQty = document.createElement('td');
        const decBtn = document.createElement('button');
        decBtn.type = 'button';
        decBtn.textContent = '-';
        decBtn.setAttribute('aria-label', `Decrease quantity for ${item.name}`);
        decBtn.disabled = item.qty <= 1;
        decBtn.addEventListener('click', () => {
          if (item.qty > 1) {
            item.qty -= 1;
            saveState(state);
            render();
          }
        });

        const qtyVal = document.createElement('span');
        qtyVal.className = 'qty-value';
        qtyVal.textContent = String(item.qty);

        const incBtn = document.createElement('button');
        incBtn.type = 'button';
        incBtn.textContent = '+';
        incBtn.setAttribute('aria-label', `Increase quantity for ${item.name}`);
        incBtn.disabled = item.qty >= 99;
        incBtn.addEventListener('click', () => {
          if (item.qty < 99) {
            item.qty += 1;
            saveState(state);
            render();
          }
        });

        tdQty.append(decBtn, qtyVal, incBtn);
        tr.appendChild(tdQty);

        const tdActions = document.createElement('td');
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.className = 'danger';
        delBtn.addEventListener('click', () => {
          openConfirm(
            'Confirm delete',
            `Remove "${item.name}" from your shopping list?`,
            () => {
              state.items = state.items.filter((x) => x.id !== item.id);
              saveState(state);
              render();
            },
          );
        });
        tdActions.appendChild(delBtn);
        tr.appendChild(tdActions);

        itemsBody.appendChild(tr);
      }
    }

    addForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const name = nameInput.value.trim();
      const category = catSelect.value;
      const rawQty = qtyInput.value.trim();

      if (!name) {
        setError('Item name is required');
        return;
      }
      if (name.length > 40) {
        setError('Item name must be 40 characters or fewer');
        return;
      }
      if (!/^\d+$/.test(rawQty)) {
        setError('Quantity must be between 1 and 99');
        return;
      }
      const qty = Number(rawQty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
        setError('Quantity must be between 1 and 99');
        return;
      }
      const duplicate = state.items.some((i) => i.name.trim().toLowerCase() === name.toLowerCase());
      if (duplicate) {
        setError('Item already exists');
        return;
      }

      setError('');
      state.items.push({
        id: state.nextId++,
        name,
        category,
        qty,
        bought: false,
      });
      saveState(state);
      nameInput.value = '';
      qtyInput.value = '1';
      render();
    });

    for (const btn of statusButtons) {
      btn.addEventListener('click', () => {
        statusFilter = btn.getAttribute('data-status-filter') || 'all';
        render();
      });
    }

    filterCatSelect.addEventListener('change', () => {
      categoryFilter = filterCatSelect.value;
      render();
    });

    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      render();
    });

    sortSelect.addEventListener('change', () => {
      sortBy = sortSelect.value;
      render();
    });

    resetFiltersBtn.addEventListener('click', () => {
      statusFilter = 'all';
      categoryFilter = 'All categories';
      searchQuery = '';
      sortBy = 'added';
      filterCatSelect.value = 'All categories';
      searchInput.value = '';
      sortSelect.value = 'added';
      render();
    });

    clearBoughtBtn.addEventListener('click', () => {
      openConfirm('Confirm clear bought', 'Remove all bought items?', () => {
        state.items = state.items.filter((i) => !i.bought);
        saveState(state);
        render();
      });
    });

    dialogCancel.addEventListener('click', () => {
      closeConfirm();
    });

    dialogConfirm.addEventListener('click', () => {
      const fn = pendingConfirm;
      closeConfirm();
      if (fn) fn();
    });

    render();
  }

  if (document.getElementById('items-body')) {
    renderListPage();
  } else if (document.getElementById('summary-body')) {
    renderSummaryPage();
  }
})();
