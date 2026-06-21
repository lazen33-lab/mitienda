let selectedProductId = null;

async function getStock(productId) {
  const compras = await dbAllByIndex('compras', 'producto_id', productId);
  return compras.reduce((s, c) => s + c.unidades_restantes, 0);
}

async function renderSell() {
  const [productos, compras] = await Promise.all([
    dbAll('productos'),
    dbAll('compras')
  ]);
  const el = document.getElementById('main-content');

  if (productos.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📦</div>
        <h3>No hay productos</h3>
        <p>Agrega productos primero para poder vender.</p>
      </div>
    `;
    return;
  }

  const stockPorProducto = {};
  compras.forEach(c => {
    stockPorProducto[c.producto_id] = (stockPorProducto[c.producto_id] || 0) + c.unidades_restantes;
  });

  const disponibles = productos.filter(p => (stockPorProducto[p.id] || 0) > 0);

  if (disponibles.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📦</div>
        <h3>Sin stock</h3>
        <p>Todos los productos están agotados. Compra más stock.</p>
      </div>
    `;
    return;
  }

  el.innerHTML = `
    <div style="margin-bottom:12px">
      <h2 style="font-size:16px;font-weight:600;margin-bottom:12px">Seleccionar producto</h2>
      <div id="product-select-list" style="background:var(--surface);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden">
        ${disponibles.map(p => `
          <div class="sell-product-item" onclick="selectForSale(${p.id})" id="sel-${p.id}">
            <div>
              <div class="sell-product-name">${escapeHtml(p.nombre)}</div>
              <div style="font-size:12px;color:var(--text-secondary)">Stock: ${stockPorProducto[p.id] || 0}</div>
            </div>
            <div class="sell-product-price">${formatCurrency(p.precio_venta)}</div>
          </div>
        `).join('')}
      </div>
    </div>
    <div id="sale-form-container"></div>
  `;
}

async function calcularCostoFIFO(productId, qty) {
  const compras = await dbAllByIndex('compras', 'producto_id', productId);
  const batches = compras
    .filter(c => c.unidades_restantes > 0)
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

  let porTomar = qty;
  let costoTotal = 0;
  const usos = [];

  for (const batch of batches) {
    if (porTomar <= 0) break;
    const tomar = Math.min(porTomar, batch.unidades_restantes);
    costoTotal += tomar * batch.precio_unitario;
    usos.push({ batchId: batch.id, unidades: tomar });
    porTomar -= tomar;
  }

  if (porTomar > 0) return null;

  return { costoTotal, usos };
}

function selectForSale(id) {
  selectedProductId = id;
  document.querySelectorAll('.sell-product-item').forEach(el => {
    el.style.background = el.id === `sel-${id}` ? '#e3f2fd' : '';
  });
  dbGet('productos', id).then(async p => {
    const stock = await getStock(id);
    const cont = document.getElementById('sale-form-container');
    cont.innerHTML = `
      <div class="card">
        <div style="margin-bottom:12px">
          <div style="font-weight:600;font-size:16px">${escapeHtml(p.nombre)}</div>
          <div style="font-size:13px;color:var(--text-secondary)">
            Precio venta: ${formatCurrency(p.precio_venta)} &middot; Stock: ${stock}
          </div>
        </div>
        <form id="sale-form" onsubmit="confirmSale(event)">
          <div class="form-group">
            <label>Cantidad</label>
            <input type="number" id="sale-qty" min="1" max="${stock}" step="1" value="1" required oninput="updateSaleTotal(${p.precio_venta})">
          </div>
          <div id="sale-cost-info" style="font-size:13px;color:var(--text-secondary);margin-bottom:8px"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;font-size:18px">
            <span>Total venta:</span>
            <span id="sale-total" style="font-weight:700;color:var(--primary)">${formatCurrency(p.precio_venta)}</span>
          </div>
          <div id="sale-profit-info" style="font-size:14px;margin-bottom:8px"></div>
          <button type="submit" class="btn btn-success btn-block">Confirmar Venta</button>
        </form>
      </div>
    `;
    updateSaleTotal(p.precio_venta);
  });
}

async function updateSaleTotal(precioVenta) {
  const qty = parseInt(document.getElementById('sale-qty').value) || 0;
  const total = precioVenta * qty;
  document.getElementById('sale-total').textContent = formatCurrency(total);

  const costContainer = document.getElementById('sale-cost-info');
  const profitContainer = document.getElementById('sale-profit-info');

  if (qty === 0) {
    costContainer.innerHTML = '';
    profitContainer.innerHTML = '';
    return;
  }

  const fifo = await calcularCostoFIFO(selectedProductId, qty);
  if (!fifo) {
    costContainer.innerHTML = '<span style="color:var(--danger)">No hay suficiente stock en lotes</span>';
    profitContainer.innerHTML = '';
    return;
  }

  const ganancia = total - fifo.costoTotal;
  const margen = total > 0 ? (ganancia / total * 100) : 0;

  costContainer.innerHTML = `
    Costo FIFO: <strong>${formatCurrency(fifo.costoTotal)}</strong>
  `;

  const profitColor = ganancia >= 0 ? 'var(--success)' : 'var(--danger)';
  profitContainer.innerHTML = `
    <div style="display:flex;justify-content:space-between">
      <span>Ganancia:</span>
      <span style="font-weight:700;color:${profitColor}">${formatCurrency(ganancia)} (${margen.toFixed(1)}%)</span>
    </div>
  `;
}

async function confirmSale(e) {
  e.preventDefault();
  const producto = await dbGet('productos', selectedProductId);
  if (!producto) return;

  const qty = parseInt(document.getElementById('sale-qty').value);
  const fifo = await calcularCostoFIFO(selectedProductId, qty);
  if (!fifo) {
    showToast('No hay suficiente stock');
    return;
  }

  for (const uso of fifo.usos) {
    const batch = await dbGet('compras', uso.batchId);
    if (batch) {
      batch.unidades_restantes -= uso.unidades;
      await dbPut('compras', batch);
    }
  }

  const total = qty * producto.precio_venta;
  const ganancia = total - fifo.costoTotal;

  const venta = {
    producto_id: producto.id,
    producto_nombre: producto.nombre,
    cantidad: qty,
    precio_unitario: producto.precio_venta,
    total: total,
    costo_total: fifo.costoTotal,
    ganancia: ganancia,
    lotes_usados: fifo.usos,
    fecha: new Date().toISOString()
  };
  const ventaId = await dbAdd('ventas', venta);

  selectedProductId = null;
  mostrarComprobante(venta, ventaId);
  renderSell();
}

function mostrarComprobante(venta, ventaId) {
  const margen = venta.total > 0 ? ((venta.ganancia || 0) / venta.total * 100) : 0;
  showModal(`
    <div class="modal-header">
      <h2>Comprobante</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="comprobante">
      <div style="text-align:center;margin-bottom:12px">
        <h3 style="font-size:16px">Venta #${ventaId}</h3>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:4px">${formatDateTime(venta.fecha)}</div>
      </div>
      <div class="comprobante-line">
        <span>Producto</span>
        <span style="font-weight:600">${escapeHtml(venta.producto_nombre)}</span>
      </div>
      <div class="comprobante-line">
        <span>Cantidad</span>
        <span>${venta.cantidad} uds</span>
      </div>
      <div class="comprobante-line">
        <span>Precio unitario</span>
        <span>${formatCurrency(venta.precio_unitario)}</span>
      </div>
      <div class="comprobante-line" style="border-top:2px solid var(--primary);padding-top:8px;margin-top:8px">
        <span style="font-weight:700">Total</span>
        <span style="font-weight:700;color:var(--primary)">${formatCurrency(venta.total)}</span>
      </div>
      <div class="comprobante-line">
        <span style="color:var(--text-secondary)">Costo</span>
        <span style="color:var(--text-secondary)">${formatCurrency(venta.costo_total || 0)}</span>
      </div>
      <div class="comprobante-line">
        <span style="font-weight:600">Ganancia</span>
        <span style="font-weight:600;color:${(venta.ganancia || 0) >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatCurrency(venta.ganancia || 0)} (${margen.toFixed(1)}%)</span>
      </div>
    </div>
    <button class="btn btn-primary btn-block" onclick="closeModal()" style="margin-top:12px">Cerrar</button>
  `);
}
