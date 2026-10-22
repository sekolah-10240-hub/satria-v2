const { test } = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');

test('production reminder route skips an existing daily claim and sends a new claim once', async (t) => {
  process.env.REMINDER_CRON_SECRET = 'test-secret';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.VAPID_PUBLIC_KEY = 'test-public';
  process.env.VAPID_PRIVATE_KEY = 'test-private';
  process.env.VAPID_SUBJECT = 'mailto:test@example.com';
  const handler = require('../api/push');
  t.mock.method(webpush, 'setVapidDetails', () => {});
  let pushes = 0;
  let notifications = 0;
  const claims = new Set(['existing']);
  t.mock.method(webpush, 'sendNotification', async () => { pushes++; });
  t.mock.method(global, 'fetch', async (url, options) => {
    const path = new URL(url).pathname.split('/').pop();
    let data;
    if (path === 'notification_settings') data = [{id:'setting-1', reminder_time:'00:00', recipient_mode:'semua', message:'Reminder'}];
    else if (path === 'notification_weekly_schedule') data = [{enabled:true}];
    else if (path === 'school_calendar' || path === 'attendance') data = [];
    else if (path === 'users') data = [{id:'existing'}, {id:'new'}];
    else if (path === 'push_subscriptions') data = ['existing','new'].map(id => ({user_id:id, endpoint:'https://example.com/push', p256dh:'key', auth:'auth'}));
    else if (path === 'reminder_deliveries') {
      const body = JSON.parse(options.body);
      assert.equal(body.notification_type, 'scheduled_reminder:setting-1');
      if (claims.has(body.user_id) && new URL(url).searchParams.get('on_conflict') !== 'user_id,reminder_date,notification_type') {
        return new Response(JSON.stringify({message:'duplicate key value violates unique constraint'}), {status:409});
      }
      assert.equal(options.headers.Prefer, 'resolution=ignore-duplicates,return=representation');
      data = claims.has(body.user_id) ? [] : [body];
      claims.add(body.user_id);
    } else if (path === 'notifications') { notifications++; data = null; }
    else throw new Error(`Unexpected request ${path}`);
    return new Response(JSON.stringify(data), {status:200});
  });
  async function run(query = {}) {
    const res = {setHeader(){}, status(code){this.code=code; return this;}, json(body){this.body=body;}};
    await handler({method:'GET', headers:{authorization:'Bearer test-secret'}, query:{push_route:'reminders', ...query}}, res);
    assert.equal(res.code, 200);
    return res.body;
  }
  assert.equal((await run({dry_run:'1'})).dry_run, true);
  assert.equal(pushes, 0);
  assert.equal(claims.size, 1);
  assert.equal((await run()).sent, 1);
  assert.equal((await run()).sent, 0);
  assert.equal(pushes, 1);
  assert.equal(notifications, 1);
});
