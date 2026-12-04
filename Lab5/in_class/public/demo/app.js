'use strict';

/* Exercise 2 - client side: connect with the JWT, join the products room,
   listen for live updates, show connection health. */

const API_BASE = `${window.location.origin}/api/v1`;
const API_ORIGIN = window.location.origin;

const state = {
  token: localStorage.getItem('token'),
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  socket: null,
  products: [],
  page: 'products'
};

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- helpers
async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (body) headers['Content-Type'] = 'application/json';

  const response = await fetch(API_BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error((data && data.message) || response.statusText);
  return data;
}

function log(message) {
  const line = document.createElement('div');
  const time = document.createElement('span');
  time.className = 't';
  time.textContent = new Date().toLocaleTimeString();
  line.append(time, document.createTextNode(message));
  $('log').prepend(line);
}

function toast(message, type = 'info', title = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  if (title) {
    const strong = document.createElement('strong');
    strong.textContent = title;
    el.appendChild(strong);
  }
  el.appendChild(document.createTextNode(message));
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

const formatPrice = (n) => Number(n).toLocaleString('en-US');

// ---------------------------------------------------------------- rendering
function renderWho() {
  $('who').textContent = state.user ? `${state.user.fullName} (${state.user.type})` : 'Not logged in';
}

function renderProducts() {
  const tbody = $('productRows');
  tbody.innerHTML = '';

  state.products.forEach((product) => {
    const tr = document.createElement('tr');
    tr.id = `product-${product.id}`;

    const name = document.createElement('td');
    name.textContent = product.name;

    const category = document.createElement('td');
    category.textContent =
      product.categoryId && typeof product.categoryId === 'object'
        ? product.categoryId.name
        : String(product.categoryId).slice(-6);

    const quantity = document.createElement('td');
    quantity.className = 'num';
    quantity.textContent = product.quantity;

    const price = document.createElement('td');
    price.className = 'num';
    price.textContent = formatPrice(product.price);

    const status = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = `status-pill ${product.status === 'archived' ? 'archived' : ''}`;
    pill.textContent = product.status || 'active';
    status.appendChild(pill);

    const actions = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Rename';
    btn.addEventListener('click', () => renameProduct(product));
    actions.appendChild(btn);

    tr.append(name, category, quantity, price, status, actions);
    tbody.appendChild(tr);
  });
}

function flash(id) {
  const row = document.getElementById(`product-${id}`);
  if (!row) return;
  row.classList.add('row-flash');
  setTimeout(() => row.classList.remove('row-flash'), 2000);
}

// Apply a product pushed by the server without reloading the page
function applyProductUpdate(product) {
  const index = state.products.findIndex((p) => String(p.id) === String(product.id));
  if (index === -1) state.products.unshift(product);
  else state.products[index] = product;
  renderProducts();
  flash(product.id);
}

async function loadProducts() {
  const body = await api('/products');
  state.products = body.data || [];
  renderProducts();
}

async function renameProduct(product) {
  const name = prompt('New product name:', product.name);
  if (!name || name === product.name) return;
  try {
    await api(`/products/${product.id}`, { method: 'PUT', body: { name } });
  } catch (error) {
    toast(error.message, 'error', 'Update failed');
  }
}

// ---------------------------------------------------------------- socket
const STATUS_TEXT = { live: 'Live', reconnecting: 'Reconnecting…', offline: 'Offline' };

function setSocketStatus(status) {
  $('socketStatus').textContent = STATUS_TEXT[status];
  $('socketStatus').className = `socket-status ${status}`;
}

function connectSocket() {
  if (state.socket || typeof io === 'undefined') return;

  // The JWT from login is checked by the server's io.use() middleware
  const socket = io(API_ORIGIN, { auth: { token: state.token } });
  state.socket = socket;

  socket.on('connect', () => {
    log(`Connected (socket ${socket.id})`);
    setSocketStatus('live');
    // Rooms are lost when the connection drops, so re-join after every (re)connect
    if (state.page === 'products') socket.emit('products:join');
  });

  socket.on('productUpdated', ({ product, updatedBy }) => {
    log(`productUpdated: "${product.name}" (by ${updatedBy})`);
    applyProductUpdate(product);
    if (String(updatedBy) !== String(state.user && state.user.id)) {
      toast(`"${product.name}" was just updated by an admin.`, 'info', 'Live update');
    }
  });

  socket.on('productDeleted', ({ id }) => {
    log(`productDeleted: ${id}`);
    state.products = state.products.filter((p) => String(p.id) !== String(id));
    renderProducts();
  });

  socket.on('newUserRegistered', (user) => {
    log(`newUserRegistered: ${user.email} (${user.type})`);
    toast(`${user.fullName} (${user.email}) just signed up as ${user.type}.`, 'info', 'New user');
  });

  socket.on('disconnect', (reason) => {
    log(`Disconnected: ${reason}`);
    setSocketStatus('offline');
  });

  socket.on('connect_error', (error) => {
    log(`Connection failed: ${error.message}`);
    setSocketStatus('offline');
  });

  // Reconnection events live on the Manager (socket.io), not on the socket itself
  socket.io.on('reconnect_attempt', (attempt) => {
    log(`Reconnecting... (attempt ${attempt})`);
    setSocketStatus('reconnecting');
  });

  socket.io.on('reconnect', async () => {
    log('Reconnected - reloading lists to catch missed updates');
    try {
      await loadProducts();
    } catch (error) {
      log(`Reload failed: ${error.message}`);
    }
  });
}

function disconnectSocket() {
  if (!state.socket) return;
  state.socket.disconnect();
  state.socket = null;
  state.page = null;
  setSocketStatus('offline');
}

// ---------------------------------------------------------------- auth flow
async function showApp() {
  $('loginView').hidden = true;
  $('appView').hidden = false;
  renderWho();
  connectSocket();
  await loadProducts();
}

async function login(email, password) {
  const body = await api('/auth/login', { method: 'POST', body: { email, password } });
  state.token = body.data.token;
  state.user = body.data.user;
  localStorage.setItem('token', state.token);
  localStorage.setItem('user', JSON.stringify(state.user));
  await showApp();
}

function logout() {
  disconnectSocket();
  state.token = null;
  state.user = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  $('appView').hidden = true;
  $('loginView').hidden = false;
  renderWho();
}

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await login(form.email.value, form.password.value);
  } catch (error) {
    toast(error.message, 'error', 'Login failed');
  } finally {
    button.disabled = false;
  }
});

$('logoutBtn').addEventListener('click', logout);

// ---------------------------------------------------------------- start
(async function init() {
  renderWho();
  if (!state.token) {
    $('loginView').hidden = false;
    return;
  }
  try {
    await showApp();
  } catch {
    logout();
  }
})();
