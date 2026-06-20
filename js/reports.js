/**
 * SATRIA Reports & Export Module
 */
const SatriaReports = {
  async generateReport(filters = {}) {
    return satriaDB.getAttendanceFiltered(filters);
  },

  exportCSV(data, filename = 'laporan-kehadiran') {
    if (!data.length) {
      SatriaUtils.showToast('Tiada data untuk dieksport.', 'warning');
      return;
    }

    const headers = ['Tarikh', 'Masa', 'Nama', 'No KP', 'Jawatan', 'Jenis Punch', 'Status', 'Lokasi', 'Jarak (m)'];
    const rows = data.map(r => [
      r.tarikh, r.masa,
      r.users?.nama || '', r.users?.no_kp || '', r.users?.jawatan || '',
      SatriaUtils.punchTypeLabel(r.punch_type),
      SatriaUtils.statusLabel(r.status),
      r.lokasi || '', r.distance || ''
    ]);

    const csv = [headers, ...rows].map(row =>
      row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ).join('\n');

    const bom = '\uFEFF';
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
    this.downloadBlob(blob, `${filename}.csv`);
    SatriaUtils.showToast('Laporan CSV berjaya dimuat turun.', 'success');
  },

  exportExcel(data, filename = 'laporan-kehadiran') {
    if (!data.length) {
      SatriaUtils.showToast('Tiada data untuk dieksport.', 'warning');
      return;
    }

    let html = '<table border="1"><thead><tr>';
    const headers = ['Tarikh', 'Masa', 'Nama', 'No KP', 'Jawatan', 'Jenis Punch', 'Status', 'Lokasi', 'Jarak (m)'];
    headers.forEach(h => html += `<th>${h}</th>`);
    html += '</tr></thead><tbody>';

    data.forEach(r => {
      html += '<tr>';
      [r.tarikh, r.masa, r.users?.nama, r.users?.no_kp, r.users?.jawatan,
       SatriaUtils.punchTypeLabel(r.punch_type), SatriaUtils.statusLabel(r.status),
       r.lokasi, r.distance
      ].forEach(cell => html += `<td>${cell || ''}</td>`);
      html += '</tr>';
    });
    html += '</tbody></table>';

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    this.downloadBlob(blob, `${filename}.xls`);
    SatriaUtils.showToast('Laporan Excel berjaya dimuat turun.', 'success');
  },

  exportPDF(data, title = 'Laporan Kehadiran SATRIA', filename = 'laporan-kehadiran') {
    if (!data.length) {
      SatriaUtils.showToast('Tiada data untuk dieksport.', 'warning');
      return;
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html><head>
        <title>${title}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h1 { color: #184D47; font-size: 18px; }
          .meta { color: #666; font-size: 12px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th { background: #184D47; color: white; padding: 8px; text-align: left; }
          td { padding: 6px 8px; border-bottom: 1px solid #eee; }
          tr:nth-child(even) { background: #f9f9f9; }
          @media print { body { padding: 0; } }
        </style>
      </head><body>
        <h1>${title}</h1>
        <div class="meta">Dijana pada: ${new Date().toLocaleString('ms-MY')}</div>
        <table>
          <thead><tr>
            <th>Tarikh</th><th>Masa</th><th>Nama</th><th>No KP</th>
            <th>Jenis</th><th>Status</th><th>Lokasi</th>
          </tr></thead>
          <tbody>
            ${data.map(r => `<tr>
              <td>${r.tarikh}</td><td>${r.masa}</td>
              <td>${r.users?.nama || ''}</td><td>${r.users?.no_kp || ''}</td>
              <td>${SatriaUtils.punchTypeLabel(r.punch_type)}</td>
              <td>${SatriaUtils.statusLabel(r.status)}</td>
              <td>${r.lokasi || ''}</td>
            </tr>`).join('')}
          </tbody>
        </table>
        <script>window.onload = () => { window.print(); }</script>
      </body></html>
    `);
    printWindow.document.close();
  },

  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  renderChart(canvasId, type, labels, datasets) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;

    if (canvas._chart) canvas._chart.destroy();

    canvas._chart = new Chart(canvas, {
      type,
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { font: { family: 'Inter' } } }
        },
        scales: type !== 'pie' && type !== 'doughnut' ? {
          y: { beginAtZero: true, ticks: { stepSize: 1 } }
        } : undefined
      }
    });
  },

  async buildDailyChart(canvasId) {
    const today = SatriaUtils.getToday();
    const data = await satriaDB.getAttendanceByDate(today);
    const stats = { hadir: 0, lewat: 0, luar_radius: 0, tidak_hadir: 0 };

    const { totalGuru, hadir, lewat, luar, tidakHadir } = await satriaDB.getTodayStats();
    stats.hadir = hadir;
    stats.lewat = lewat;
    stats.luar_radius = luar;
    stats.tidak_hadir = tidakHadir;

    this.renderChart(canvasId, 'doughnut',
      ['Hadir', 'Lewat', 'Luar Radius', 'Tidak Hadir'],
      [{
        data: [stats.hadir, stats.lewat, stats.luar_radius, stats.tidak_hadir],
        backgroundColor: ['#2D6A4F', '#F4A261', '#E76F51', '#D8D8D8']
      }]
    );
  },

  async buildMonthlyChart(canvasId) {
    const now = new Date();
    const labels = [];
    const values = [];

    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const offset = d.getTimezoneOffset() * 60000;  // Offset dalam ms
      const localDate = new Date(d.getTime() - offset);
      const dateStr = localDate.toISOString().split('T')[0];
      labels.push(d.getDate().toString());
      const data = await satriaDB.getAttendanceByDate(dateStr);
      values.push(data.filter(a => a.punch_type === 'masuk_sekolah').length);
    }

    this.renderChart(canvasId, 'bar', labels, [{
      label: 'Kehadiran',
      data: values,
      backgroundColor: '#40916C',
      borderRadius: 4
    }]);
  }
};

window.SatriaReports = SatriaReports;
