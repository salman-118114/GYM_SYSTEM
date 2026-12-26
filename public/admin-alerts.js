// Shows an alert for each new request, even when the admin page is closed.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let title = "New request", body = "Open the admin page to see it.";
  try { const r = await fetch("/api/admin/latest", { cache: "no-store" }); if (r.ok) ({ title, body } = await r.json()); } catch {}
  await self.registration.showNotification(title, { body, icon: "/icon.svg", tag: title + body });
})()));
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil((async () => { const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).pathname === "/admin"); if (open) { await open.focus(); return open.navigate("/admin").catch(() => {}); } return self.clients.openWindow("/admin"); })()); });
