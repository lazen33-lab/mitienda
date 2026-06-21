async function renderProducts() {
  const [productos, compras] = await Promise.all([
    dbAll('productos'),
    dbAll('compras')
  ]);
  const el = document.getElementById('main-content');

  const stockPorProducto = {};
  compras.forEach(c => {
    stockPorProducto[c.producto_id] = (stockPorProducto[c.producto_id] || 0) + c.unidades_restantes;
  });

  if (productos.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📦</div>
        <h3>Sin productos</h3>
        <p>Todavía no has agregado ningún producto.</p>
      </div>
    `;
  } else {
    el.innerHTML = productos.map(p => {
      const stock = stockPorProducto[p.id] || 0;
      let badgeClass = 'badge-stock';
      let badgeText = stock;
      if (stock <= 0) { badgeClass = 'badge-out-stock'; badgeText = 'Sin stock'; }
      else if (stock <= 5) { badgeClass = 'badge-low-stock'; }

      const imgHtml = p.imagen
        ? `<img src="${p.imagen}" class="product-thumb">`
        : `<div class="product-thumb product-thumb-placeholder">📷</div>`;

      return `
        <div class="card product-card">
          <div class="product-card-body">
            ${imgHtml}
            <div class="product-card-info">
              <div class="card-title">${escapeHtml(p.nombre)}</div>
              <div class="card-subtitle">
                Venta: <span class="price">${formatCurrency(p.precio_venta)}</span>
              </div>
            </div>
            <span class="badge ${badgeClass}">${badgeText}</span>
          </div>
          <div class="card-actions" style="margin-top:8px">
            <button class="btn btn-sm btn-success" onclick="showAddPurchase(${p.id})">+ Comprar</button>
            <button class="btn btn-sm btn-outline" onclick="showProductDetail(${p.id})">Detalle</button>
            <button class="btn btn-sm btn-danger" onclick="deleteProduct(${p.id})">Eliminar</button>
          </div>
        </div>
      `;
    }).join('');
  }

  el.innerHTML += `<button class="fab" onclick="showAddProduct()">+</button>`;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function comprimirImagen(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        const maxW = 400;
        if (w > maxW) {
          h = h * maxW / w;
          w = maxW;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function showAddProduct() {
  showModal(`
    <div class="modal-header">
      <h2>Nuevo Producto</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <form id="product-form" onsubmit="saveProduct(event)">
      <div class="form-group">
        <label>Nombre del producto</label>
        <input type="text" id="p-nombre" required autocomplete="off" placeholder="Ej: Arroz">
      </div>
      <div class="form-group">
        <label>Precio de venta ($)</label>
        <input type="number" id="p-venta" min="0" step="0.01" required placeholder="0.00">
      </div>
      <div class="form-group">
        <label>Foto</label>
        <input type="file" id="p-imagen" accept="image/*" capture="environment">
        <div id="p-imagen-preview" style="display:none;margin-top:8px"></div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar</button>
    </form>
  `);
  document.getElementById('p-imagen').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const prev = document.getElementById('p-imagen-preview');
    prev.style.display = 'block';
    const reader = new FileReader();
    reader.onload = ev => {
      prev.innerHTML = `<img src="${ev.target.result}" style="max-width:100%;max-height:150px;border-radius:8px">`;
    };
    reader.readAsDataURL(file);
  });
  setTimeout(() => document.getElementById('p-nombre').focus(), 300);
}

async function saveProduct(e) {
  e.preventDefault();
  const data = {
    nombre: document.getElementById('p-nombre').value.trim(),
    precio_venta: parseFloat(document.getElementById('p-venta').value),
    fecha_creacion: new Date().toISOString()
  };
  if (!data.nombre) return;

  const fileInput = document.getElementById('p-imagen');
  if (fileInput.files && fileInput.files[0]) {
    data.imagen = await comprimirImagen(fileInput.files[0]);
  }

  await dbAdd('productos', data);
  closeModal();
  renderProducts();
  showToast('Producto agregado');
}

async function showProductDetail(id) {
  const [producto, compras] = await Promise.all([
    dbGet('productos', id),
    dbAllByIndex('compras', 'producto_id', id)
  ]);
  if (!producto) return;

  compras.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  const stock = compras.reduce((s, c) => s + c.unidades_restantes, 0);

  const imagenHtml = producto.imagen
    ? `<div style="text-align:center;margin-bottom:12px">
        <img src="${producto.imagen}" style="max-width:100%;max-height:250px;border-radius:8px;box-shadow:var(--shadow)">
       </div>`
    : '';

  showModal(`
    <div class="modal-header">
      <h2>${escapeHtml(producto.nombre)}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    ${imagenHtml}
    <div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;font-size:14px">
        <span>Precio venta: <strong>${formatCurrency(producto.precio_venta)}</strong></span>
        <span>Stock total: <strong>${stock}</strong></span>
      </div>
    </div>
    <h3 style="font-size:15px;font-weight:600;margin-bottom:8px">Historial de compras</h3>
    ${compras.length === 0 ? '<p style="color:var(--text-secondary);font-size:14px">Sin compras registradas.</p>' : `
      <div style="background:var(--bg);border-radius:8px;overflow:hidden;margin-bottom:12px">
        ${compras.map(c => {
          const disp = c.cantidad - c.unidades_restantes;
          return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid var(--border);font-size:14px">
            <div style="flex:1">
              <div style="font-weight:600">${formatDateTime(c.fecha)}</div>
              <div style="color:var(--text-secondary);font-size:13px">${c.cantidad}uds × ${formatCurrency(c.precio_unitario)}</div>
            </div>
            <div style="text-align:right;margin-right:8px">
              <div style="font-weight:600">Quedan: ${c.unidades_restantes}</div>
              <div style="color:var(--text-secondary);font-size:13px">Total: ${formatCurrency(c.cantidad * c.precio_unitario)}</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:4px">
              <button class="btn btn-sm btn-outline" onclick="editarCompra(${c.id})" style="font-size:12px;padding:2px 8px">Editar</button>
              ${disp === 0 ? `<button class="btn btn-sm btn-danger" onclick="eliminarCompra(${c.id})" style="font-size:12px;padding:2px 8px">Eliminar</button>` : `<span style="font-size:11px;color:var(--text-secondary)">${disp} vend.</span>`}
            </div>
          </div>`;
        }).join('')}
      </div>
    `}
    <div style="display:flex;gap:8px">
      <button class="btn btn-success" onclick="showAddPurchase(${id});closeModal()" style="flex:1">+ Nueva Compra</button>
      <button class="btn btn-outline" onclick="editProduct(${id});closeModal()">Editar</button>
    </div>
  `);
}

function showAddPurchase(productId) {
  dbGet('productos', productId).then(p => {
    showModal(`
      <div class="modal-header">
        <h2>Nueva Compra</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <p style="margin-bottom:12px;font-weight:600">${escapeHtml(p.nombre)}</p>
      <form id="purchase-form" onsubmit="savePurchase(event, ${productId})">
        <div class="form-group">
          <label>Cantidad</label>
          <input type="number" id="pur-qty" min="1" step="1" required placeholder="0">
        </div>
        <div class="form-group">
          <label>Precio unitario ($)</label>
          <input type="number" id="pur-price" min="0" step="0.01" required placeholder="0.00">
        </div>
        <div class="form-group">
          <label>Fecha</label>
          <input type="date" id="pur-date" value="${todayStr()}" required>
        </div>
        <button type="submit" class="btn btn-success btn-block">Registrar Compra</button>
      </form>
    `);
    setTimeout(() => document.getElementById('pur-qty').focus(), 300);
  });
}

async function savePurchase(e, productId) {
  e.preventDefault();
  const qty = parseInt(document.getElementById('pur-qty').value);
  const price = parseFloat(document.getElementById('pur-price').value);
  const fecha = document.getElementById('pur-date').value;

  if (!qty || !price || !fecha) return;

  const compra = {
    producto_id: productId,
    cantidad: qty,
    precio_unitario: price,
    unidades_restantes: qty,
    fecha: fecha
  };

  await dbAdd('compras', compra);
  closeModal();
  renderProducts();
  showToast('Compra registrada');
}

let eliminarImagenAlEditar = false;

function editProduct(id) {
  eliminarImagenAlEditar = false;
  dbGet('productos', id).then(p => {
    const imagenHtml = p.imagen
      ? `<div id="edit-imagen-actual" style="margin-bottom:8px">
           <img src="${p.imagen}" style="max-width:100%;max-height:150px;border-radius:8px">
           <button type="button" class="btn btn-sm btn-outline" onclick="marcarEliminarImagen()" style="margin-top:4px;color:var(--danger);border-color:var(--danger)">Quitar foto</button>
         </div>`
      : '';

    showModal(`
      <div class="modal-header">
        <h2>Editar Producto</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <form id="product-form" onsubmit="updateProduct(event, ${id})">
        <div class="form-group">
          <label>Nombre del producto</label>
          <input type="text" id="p-nombre" value="${escapeHtml(p.nombre)}" required autocomplete="off">
        </div>
        <div class="form-group">
          <label>Precio de venta ($)</label>
          <input type="number" id="p-venta" value="${p.precio_venta}" min="0" step="0.01" required>
        </div>
        <div class="form-group">
          <label>Foto</label>
          ${imagenHtml}
          <input type="file" id="p-imagen" accept="image/*" capture="environment">
          <div id="p-imagen-preview" style="display:none;margin-top:8px"></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Guardar cambios</button>
      </form>
    `);
    document.getElementById('p-imagen').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      document.getElementById('edit-imagen-actual')?.remove();
      eliminarImagenAlEditar = false;
      const prev = document.getElementById('p-imagen-preview');
      prev.style.display = 'block';
      const reader = new FileReader();
      reader.onload = ev => {
        prev.innerHTML = `<img src="${ev.target.result}" style="max-width:100%;max-height:150px;border-radius:8px">`;
      };
      reader.readAsDataURL(file);
    });
    setTimeout(() => document.getElementById('p-nombre').focus(), 300);
  });
}

function marcarEliminarImagen() {
  eliminarImagenAlEditar = true;
  const div = document.getElementById('edit-imagen-actual');
  if (div) div.style.display = 'none';
  document.getElementById('p-imagen-preview').innerHTML = '<span style="font-size:13px;color:var(--danger)">Foto eliminada</span>';
  document.getElementById('p-imagen-preview').style.display = 'block';
}

async function updateProduct(e, id) {
  e.preventDefault();
  const existing = await dbGet('productos', id);
  existing.nombre = document.getElementById('p-nombre').value.trim();
  existing.precio_venta = parseFloat(document.getElementById('p-venta').value);
  if (!existing.nombre) return;

  const fileInput = document.getElementById('p-imagen');
  if (eliminarImagenAlEditar) {
    existing.imagen = null;
  } else if (fileInput.files && fileInput.files[0]) {
    existing.imagen = await comprimirImagen(fileInput.files[0]);
  }

  eliminarImagenAlEditar = false;
  await dbPut('productos', existing);
  closeModal();
  renderProducts();
  showToast('Producto actualizado');
}

function editarCompra(id) {
  closeModal();
  dbGet('compras', id).then(c => {
    showModal(`
      <div class="modal-header">
        <h2>Editar Compra</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <form id="purchase-form" onsubmit="guardarEditarCompra(event, ${id})">
        <div class="form-group">
          <label>Cantidad</label>
          <input type="number" id="pur-qty" value="${c.cantidad}" min="1" step="1" required>
        </div>
        <div class="form-group">
          <label>Precio unitario ($)</label>
          <input type="number" id="pur-price" value="${c.precio_unitario}" min="0" step="0.01" required>
        </div>
        <div class="form-group">
          <label>Fecha</label>
          <input type="date" id="pur-date" value="${c.fecha.slice(0, 10)}" required>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Guardar cambios</button>
      </form>
    `);
    setTimeout(() => document.getElementById('pur-qty').focus(), 300);
  });
}

async function guardarEditarCompra(e, id) {
  e.preventDefault();
  const qty = parseInt(document.getElementById('pur-qty').value);
  const price = parseFloat(document.getElementById('pur-price').value);
  const fecha = document.getElementById('pur-date').value;
  if (!qty || !price || !fecha) return;

  const compra = await dbGet('compras', id);
  const diff = qty - compra.cantidad;
  compra.cantidad = qty;
  compra.precio_unitario = price;
  compra.unidades_restantes += diff;
  if (compra.unidades_restantes < 0) compra.unidades_restantes = 0;
  compra.fecha = fecha;
  await dbPut('compras', compra);
  closeModal();
  renderProducts();
  showToast('Compra actualizada');
}

function eliminarCompra(id) {
  closeModal();
  dbGet('compras', id).then(c => {
    showModal(`
      <div class="modal-header">
        <h2>Eliminar Compra</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <p style="margin-bottom:16px">¿Eliminar esta compra de ${c.cantidad}uds × ${formatCurrency(c.precio_unitario)}?</p>
      <div class="confirm-buttons">
        <button class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button class="btn btn-danger" onclick="confirmarEliminarCompra(${id})">Eliminar</button>
      </div>
    `);
  });
}

async function confirmarEliminarCompra(id) {
  await dbDelete('compras', id);
  closeModal();
  renderProducts();
  showToast('Compra eliminada');
}

function deleteProduct(id) {
  dbGet('productos', id).then(p => {
    showModal(`
      <div class="modal-header">
        <h2>Eliminar Producto</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <p style="margin-bottom:16px">¿Eliminar <strong>${escapeHtml(p.nombre)}</strong> y todas sus compras? Esta acción no se puede deshacer.</p>
      <div class="confirm-buttons">
        <button class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button class="btn btn-danger" onclick="confirmDelete(${id})">Eliminar</button>
      </div>
    `);
  });
}

async function confirmDelete(id) {
  const compras = await dbAllByIndex('compras', 'producto_id', id);
  for (const c of compras) {
    await dbDelete('compras', c.id);
  }
  await dbDelete('productos', id);
  closeModal();
  renderProducts();
  showToast('Producto eliminado');
}
