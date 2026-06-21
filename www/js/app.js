const views = {
  products: { title: 'Productos', render: renderProducts },
  sell: { title: 'Vender', render: renderSell },
  reports: { title: 'Ventas del Día', render: renderReports }
};

let currentView = '';

function toggleDarkMode() {
  const html = document.documentElement;
  html.classList.toggle('dark');
  localStorage.setItem('darkMode', html.classList.contains('dark'));
  const btn = document.getElementById('dark-toggle');
  if (btn) btn.textContent = html.classList.contains('dark') ? '☀️' : '🌙';
}

document.addEventListener('DOMContentLoaded', async () => {
  const saved = localStorage.getItem('darkMode');
  if (saved === 'true') {
    document.documentElement.classList.add('dark');
  }
  const toggleBtn = document.getElementById('dark-toggle');
  if (toggleBtn) toggleBtn.textContent = saved === 'true' ? '☀️' : '🌙';

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });

  await navigate('products');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js');
  }

  if (window.Capacitor) {
    window.Capacitor.Plugins.App.addListener('backButton', () => {
      if (!document.getElementById('modal-overlay').classList.contains('hidden')) {
        closeModal();
      } else if (currentView !== 'products') {
        navigate('products');
      } else {
        window.Capacitor.Plugins.App.exitApp();
      }
    });
  }
});

async function navigate(view) {
  if (view === currentView) return;
  currentView = view;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add('active');
  document.getElementById('header-title').textContent = views[view].title;
  await views[view].render();
}

function showModal(html) {
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-overlay').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

function showToast(msg) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; setTimeout(() => el.remove(), 300); }, 2500);
}
