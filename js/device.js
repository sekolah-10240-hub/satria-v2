/**
 * SATRIA Device Management Module
 */
const SatriaDevice = {
  getDeviceId() {
    return SatriaUtils.generateDeviceId();
  },

  async checkRegistration(userId) {
    const deviceId = this.getDeviceId();
    return satriaDB.isDeviceRegistered(userId, deviceId);
  },

  async getDeviceInfo() {
    return {
      device_id: this.getDeviceId(),
      device_name: SatriaUtils.getDeviceName(),
      browser: SatriaUtils.getBrowserInfo(),
      user_agent: navigator.userAgent,
      platform: navigator.platform,
      screen: `${screen.width}x${screen.height}`,
      online: navigator.onLine
    };
  },

  renderDeviceList(devices, containerId, isAdmin = false) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!devices.length) {
      container.innerHTML = '<div class="empty-state"><p>Tiada peranti berdaftar</p></div>';
      return;
    }

    container.innerHTML = `
      <div class="table-wrapper">
        <table class="table">
          <thead>
            <tr>
              <th>Peranti</th>
              <th>Pelayar</th>
              ${isAdmin ? '<th>Pengguna</th>' : ''}
              <th>Status</th>
              <th>Didaftar</th>
              ${isAdmin ? '<th>Tindakan</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${devices.map(d => `
              <tr>
                <td>${SatriaUtils.escapeHtml(d.device_name || 'Unknown')}</td>
                <td>${SatriaUtils.escapeHtml(d.browser || '-')}</td>
                ${isAdmin ? `<td>${SatriaUtils.escapeHtml(d.users?.nama || '-')}</td>` : ''}
                <td>${SatriaUtils.statusBadge(d.status)}</td>
                <td>${SatriaUtils.formatDateShort(d.created_at)}</td>
                ${isAdmin ? `
                  <td>
                    ${d.status === 'aktif' ? `
                      <button class="btn btn-sm btn-danger" onclick="SatriaDevice.deactivate('${d.id}')">Nyahaktif</button>
                    ` : '<span class="text-muted">-</span>'}
                  </td>
                ` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  },

  async deactivate(deviceId) {
    const confirmed = await SatriaUtils.showModal(
      'Nyahaktifkan Peranti',
      '<p>Adakah anda pasti ingin menyahaktifkan peranti ini?</p>',
      [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Nyahaktifkan', class: 'btn-danger' }]
    );
    if (confirmed !== 1) return;

    await satriaDB.deactivateDevice(deviceId);
    SatriaUtils.showToast('Peranti berjaya dinyahaktifkan.', 'success');
    window.location.reload();
  }
};

window.SatriaDevice = SatriaDevice;
