// 메일 비서 서비스 워커: 푸시 알림을 받아 표시하고, 알림을 누르면 그 메일을 연다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const appWindows = async () =>
  (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
    .filter(c => c.url.startsWith(self.registration.scope));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json(); } catch (e) {}
  const ids = Array.isArray(data.mail_ids) ? data.mail_ids : [];
  const canRead = ids.length > 0 && !!data.read_token;
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "새 메일", {
      body: data.body || "",
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: data.tag,
      data: { mail_ids: ids, read_token: data.read_token || null },
      // 버튼은 안드로이드와 PC 에서만 보인다 (아이폰은 알림 버튼을 지원하지 않는다)
      actions: canRead ? [{ action: "read", title: ids.length > 1 ? "모두 읽음" : "읽음" }] : [],
    });
    // 앱이 열려 있으면 목록을 바로 새로 고치게 한다
    for (const client of await appWindows()) client.postMessage({ type: "new-mail" });
  })());
});

self.addEventListener("notificationclick", (event) => {
  const info = event.notification.data || {};
  const ids = info.mail_ids || [];
  event.notification.close();

  // 「읽음」 버튼: 앱을 열지 않고 읽음 처리만 한다
  if (event.action === "read") {
    event.waitUntil((async () => {
      try {
        await fetch(self.registration.scope + "push/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mail_ids: ids, read_token: info.read_token }),
        });
      } catch (e) {}
      for (const client of await appWindows()) client.postMessage({ type: "new-mail" });
    })());
    return;
  }

  // 알림 본체: 앱을 열고, 메일 한 통짜리 알림이면 그 메일을 바로 연다
  const mailId = ids.length === 1 ? ids[0] : null;
  event.waitUntil((async () => {
    for (const client of await appWindows()) {
      if ("focus" in client) {
        if (mailId) client.postMessage({ type: "open-mail", id: mailId });
        return client.focus();
      }
    }
    return self.clients.openWindow(self.registration.scope + (mailId ? "#mail=" + mailId : ""));
  })());
});
