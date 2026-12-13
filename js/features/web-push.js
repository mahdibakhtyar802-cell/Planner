import { SY } from '../core/sync.js';

/**
 * Client-side Web Push subscription manager for real background mobile notifications
 * via Supabase `push_subscriptions` and `scheduled_reminders` tables.
 */

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function getVapidKey() {
  return (window.PLANNER_SYNC && window.PLANNER_SYNC.vapidPublicKey) || '';
}

export function isWebPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function getWebPushSubscription() {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeWebPush(toast) {
  if (!isWebPushSupported()) {
    toast('مرورگر از اعلان پس‌زمینه (Web Push) پشتیبانی نمی‌کند');
    return false;
  }
  if (!SY.user || !SY.sb) {
    toast('ابتدا در تب همگام‌سازی وارد حساب Supabase شو');
    return false;
  }
  const vapid = getVapidKey();
  if (!vapid) {
    toast('کلید vapidPublicKey در config.js تنظیم نشده (راهنما را ببین)');
    return false;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      toast('اجازه اعلان داده نشد');
      return false;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid)
      });
    }
    const json = sub.toJSON();
    const { error } = await SY.sb.from('push_subscriptions').upsert(
      {
        user_id: SY.user.id,
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh || '',
        auth: json.keys?.auth || ''
      },
      { onConflict: 'endpoint' }
    );
    if (error) throw error;
    toast('اعلان پس‌زمینه موبایل با موفقیت فعال شد');
    return true;
  } catch (e) {
    toast('خطا در فعال‌سازی اعلان پس‌زمینه: ' + (e.message || 'نامشخص'));
    return false;
  }
}

export async function unsubscribeWebPush(toast) {
  try {
    const sub = await getWebPushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      if (SY.user && SY.sb) {
        await SY.sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
      }
    }
    toast('اعلان پس‌زمینه غیرفعال شد');
    return true;
  } catch {
    toast('خطا در غیرفعال‌سازی');
    return false;
  }
}

export async function scheduleServerReminder({ title, fireAt }) {
  if (!SY.user || !SY.sb || !getVapidKey()) return false;
  try {
    await SY.sb.from('scheduled_reminders').insert({
      user_id: SY.user.id,
      title,
      fire_at: new Date(fireAt).toISOString(),
      sent: false
    });
    return true;
  } catch {
    return false;
  }
}
