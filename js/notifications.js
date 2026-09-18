/**
 * SATRIA Notifications Module
 */
const SatriaNotifications = {
  async load(containerId) {
    const user = SatriaAuth.getUser();
    if (!user) return;

    const notifications = await satriaDB.getNotifications(user.id);
    const container = document.getElementById(containerId);
    if (!container) return;

    const unread = notifications.filter(n => !n.read).length;
    const badge = document.querySelector('.notification-badge');
    if (badge) {
      badge.textContent = unread;
      badge.style.display = unread > 0 ? 'flex' : 'none';
    }

    if (!notifications.length) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🔔</div><p>Tiada notifikasi</p></div>';
      return;
    }

    container.innerHTML = notifications.map(n => `
      <div class="card" style="margin-bottom:0.5rem;${!n.read ? 'border-left:3px solid var(--color-primary)' : ''}" data-id="${n.id}">
        <div style="display:flex;justify-content:space-between;align-items:start">
          <div>
            <strong style="font-size:0.875rem">${SatriaUtils.escapeHtml(n.title)}</strong>
            <p style="font-size:0.8rem;color:var(--color-text-muted);margin-top:0.25rem">${SatriaUtils.escapeHtml(n.message)}</p>
          </div>
          <span style="font-size:0.7rem;color:var(--color-text-muted);white-space:nowrap">${this.timeAgo(n.created_at)}</span>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-id]').forEach(el => {
      el.addEventListener('click', async () => {
        await satriaDB.markNotificationRead(el.dataset.id);
        el.style.borderLeft = 'none';
      });
    });
  },

  timeAgo(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Baru sahaja';
    if (mins < 60) return `${mins} minit lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    return `${days} hari lalu`;
  },

  async requestPermission() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') return false;

    try {
      const configResponse = await fetch('/api/push-config');
      if (!configResponse.ok) return false;
      const { publicKey } = await configResponse.json();
      const registration = await navigator.serviceWorker.register('/sw.js');
      const ready = await navigator.serviceWorker.ready;
      let subscription = await ready.pushManager.getSubscription();
      if (!subscription) {
        const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
        const raw = atob((publicKey + padding).replace(/-/g, '+').replace(/_/g, '/'));
        const applicationServerKey = Uint8Array.from(raw, (char) => char.charCodeAt(0));
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      }
      const session = SatriaAuth.getSession();
      if (!session?.token) return false;
      const response = await fetch('/api/push-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-satria-session': session.token },
        body: JSON.stringify(subscription.toJSON()),
      });
      return response.ok;
    } catch (error) {
      console.warn('Pendaftaran push gagal:', error);
      return false;
    }
  },

  showBrowserNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/assets/icons/icon-192.png' });
    }
  }
};

window.SatriaNotifications = SatriaNotifications;
