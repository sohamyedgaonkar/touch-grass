/* Service Worker for Touch Grass web push & click-to-open notifications. */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "Touch Grass";
  const body = typeof data.body === "string" && data.body ? data.body : "You have a new message";
  const chatId = typeof data.chatId === "string" && data.chatId ? data.chatId : null;
  const tag = typeof data.tag === "string" && data.tag ? data.tag : chatId ? `chat-${chatId}` : "tg-msg";
  const url = chatId ? `/#/chats/${chatId}` : "/#/chats";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag,
      renotify: true,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/#/chats";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          try {
            const hash = targetUrl.includes("#") ? targetUrl.slice(targetUrl.indexOf("#")) : "#/chats";
            client.postMessage({ type: "tg-open-chat", hash });
          } catch {
            // Ignore postMessage issues.
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    }),
  );
});
