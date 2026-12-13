// Supabase Edge Function: send-reminders
// Deploy with: supabase functions deploy send-reminders
// Set secrets:
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
// Schedule every minute via Supabase Cron (pg_cron + pg_net).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')!;
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')!;
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:planner@example.com';

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  const sb = createClient(supabaseUrl, serviceKey);

  const nowIso = new Date().toISOString();
  const { data: due, error } = await sb
    .from('scheduled_reminders')
    .select('id, user_id, title, fire_at')
    .eq('sent', false)
    .lte('fire_at', nowIso)
    .limit(50);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  if (!due || !due.length) {
    return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
  }

  let sentCount = 0;
  for (const rem of due) {
    const { data: subs } = await sb
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', rem.user_id);

    const payload = JSON.stringify({
      title: 'یادآور برنامه‌ریز',
      body: rem.title,
      url: './'
    });

    for (const sub of subs || []) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        sentCount++;
      } catch (err: unknown) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          await sb.from('push_subscriptions').delete().eq('id', sub.id);
        }
      }
    }

    await sb.from('scheduled_reminders').update({ sent: true }).eq('id', rem.id);
  }

  return new Response(JSON.stringify({ processed: due.length, sent: sentCount }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
