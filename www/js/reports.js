async function renderReports() {
  const ventas = await dbAll('ventas');
  const el = document.getElementById('main-content');

  if (ventas.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <h3>Sin ventas</h3>
        <p>Todavía no se ha registrado ninguna venta.</p>
      </div>
      <div style="text-align:center;padding:16px 0">
        <button class="btn btn-sm btn-outline" onclick="mostrarLimpiarDatos()" style="color:var(--danger);border-color:var(--danger)">
          Borrar todos los datos
        </button>
      </div>
    `;
    return;
  }

  ventas.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const grouped = {};
  ventas.forEach(v => {
    const day = v.fecha.slice(0, 10);
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(v);
  });

  let html = '';
  let granTotal = 0;
  let granCosto = 0;
  let granGanancia = 0;

  const sortedDays = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  sortedDays.forEach(day => {
    const dayVentas = grouped[day];
    const dayTotal = dayVentas.reduce((sum, v) => sum + v.total, 0);
    const dayCosto = dayVentas.reduce((sum, v) => sum + (v.costo_total || 0), 0);
    const dayGanancia = dayVentas.reduce((sum, v) => sum + (v.ganancia || 0), 0);
    const dayMargen = dayTotal > 0 ? (dayGanancia / dayTotal * 100) : 0;
    granTotal += dayTotal;
    granCosto += dayCosto;
    granGanancia += dayGanancia;

    html += `
      <div class="date-group card">
        <div class="date-header">
          <span class="date-label">${formatDate(day)}</span>
          <div style="text-align:right">
            <div class="date-total">${formatCurrency(dayTotal)}</div>
            <div style="font-size:12px;color:var(--text-secondary)">
              Costo: ${formatCurrency(dayCosto)} &middot;
              Gan: <span style="color:${dayGanancia >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600">${formatCurrency(dayGanancia)}</span>
              (${dayMargen.toFixed(1)}%)
            </div>
          </div>
        </div>
        ${dayVentas.map(v => {
          const margen = v.total > 0 ? ((v.ganancia || 0) / v.total * 100) : 0;
          return `
            <div class="sale-item">
              <div class="sale-header">
                <span class="sale-product">${escapeHtml(v.producto_nombre)}</span>
                <div style="display:flex;align-items:center;gap:8px">
                  <span class="sale-total">${formatCurrency(v.total)}</span>
                  <button class="btn btn-sm btn-outline" onclick="eliminarVenta(${v.id})" style="font-size:12px;padding:2px 8px;color:var(--danger);border-color:var(--danger)">✕</button>
                </div>
              </div>
              <div class="sale-details">
                ${v.cantidad} x ${formatCurrency(v.precio_unitario)}
                &middot; ${new Date(v.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-top:4px;padding-top:4px;border-top:1px solid var(--border)">
                <span style="color:var(--text-secondary)">Costo: ${formatCurrency(v.costo_total || 0)}</span>
                <span style="font-weight:600;color:${(v.ganancia || 0) >= 0 ? 'var(--success)' : 'var(--danger)'}">
                  Gan: ${formatCurrency(v.ganancia || 0)} (${margen.toFixed(1)}%)
                </span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  });

  const margenTotal = granTotal > 0 ? (granGanancia / granTotal * 100) : 0;

  html += `
    <div class="total-grand" style="border-top:none;margin-top:0">
      <div style="display:flex;justify-content:space-between">
        <span>Total ventas:</span>
        <span>${formatCurrency(granTotal)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;color:var(--text-secondary);font-size:14px">
        <span>Total costo:</span>
        <span>${formatCurrency(granCosto)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:18px;padding-top:8px;margin-top:8px;border-top:2px solid var(--primary)">
        <span>Ganancia total:</span>
        <span style="color:${granGanancia >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatCurrency(granGanancia)} (${margenTotal.toFixed(1)}%)</span>
      </div>
    </div>
  `;

  html += `
    <div style="text-align:center;padding:16px 0">
      <button class="btn btn-sm btn-outline" onclick="mostrarLimpiarDatos()" style="color:var(--danger);border-color:var(--danger)">
        Borrar todos los datos
      </button>
    </div>
  `;

  el.innerHTML = html;
}

function mostrarLimpiarDatos() {
  showModal(`
    <div class="modal-header">
      <h2>Borrar todos los datos</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <p style="margin-bottom:16px">Se eliminarán todos los <strong>productos, compras y ventas</strong>. Esta acción no se puede deshacer.</p>
    <div class="confirm-buttons">
      <button class="btn btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-danger" onclick="confirmarLimpiarDatos()">Borrar todo</button>
    </div>
  `);
}

function eliminarVenta(id) {
  dbGet('ventas', id).then(v => {
    showModal(`
      <div class="modal-header">
        <h2>Eliminar Venta</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <p style="margin-bottom:16px">¿Eliminar venta de <strong>${escapeHtml(v.producto_nombre)}</strong> (${v.cantidad}uds × ${formatCurrency(v.precio_unitario)})? Se repondrá el stock de los lotes.</p>
      <div class="confirm-buttons">
        <button class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button class="btn btn-danger" onclick="confirmarEliminarVenta(${id})">Eliminar</button>
      </div>
    `);
  });
}

async function confirmarEliminarVenta(id) {
  const venta = await dbGet('ventas', id);
  if (!venta) return;

  if (venta.lotes_usados) {
    for (const uso of venta.lotes_usados) {
      const batch = await dbGet('compras', uso.batchId);
      if (batch) {
        batch.unidades_restantes += uso.unidades;
        await dbPut('compras', batch);
      }
    }
  }

  await dbDelete('ventas', id);
  closeModal();
  renderReports();
  showToast('Venta eliminada y stock repuesto');
}

async function confirmarLimpiarDatos() {
  const [productos, compras, ventas] = await Promise.all([
    dbAll('productos'),
    dbAll('compras'),
    dbAll('ventas')
  ]);
  for (const p of productos) await dbDelete('productos', p.id);
  for (const c of compras) await dbDelete('compras', c.id);
  for (const v of ventas) await dbDelete('ventas', v.id);
  closeModal();
  await navigate('products');
  showToast('Todos los datos fueron borrados');
}
