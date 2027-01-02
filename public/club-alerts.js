// Shows the daily Club reminder, and alerts from friends in a crew. The alert itself is empty: the phone asks for the words, so nothing personal passes through Google or Apple.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let title = "Gym today?", body = "Open the Club and tap when you're there.";
  try { const r = await fetch("/api/club/reminder", { method: "POST", cache: "no-store", body: (await self.registration.pushManager.getSubscription())?.endpoint ?? "" }); if (r.ok) ({ title, body } = await r.json()); } catch {}
  await self.registration.showNotification(title, { body, icon: "/icon.svg", tag: "club " + title, renotify: true });
})()));
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil((async () => { const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).pathname === "/club"); if (open) { await open.focus(); return open.navigate("/club").catch(() => {}); } return self.clients.openWindow("/club"); })()); });
