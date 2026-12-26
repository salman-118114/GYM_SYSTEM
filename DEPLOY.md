# Putting it on Dokploy

One app and one database serve every gym. Make two copies of steps 1 to 4: a **test** copy (for example `test.yourdomain.com`) and the **live** one, each with its own database.

1. **Database.** Create a PostgreSQL 17 database in the project. Don't give it an external port.
2. **App.** Create an Application from the GitHub repository, with build type **Dockerfile**. Live follows `main`; test follows `product`.
3. **Environment.** Fill these in:
   - `DATABASE_URL`: the internal connection URL Dokploy shows for the database
   - `SITE_URL`: `https://yourdomain.com`, without a slash at the end
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`: your login for `/admin`, with a long password used nowhere else
   - `SUPPORT_WHATSAPP`: your number with 91 in front, or leave it empty
4. **Domain.** Point the domain at the server, add it to the app on port **3000**, and turn on HTTPS. The gate camera only works over HTTPS.

The database is set up by itself when the app starts.

## Before the first gym

- [ ] **Backups.** Add storage outside this server as an S3 destination in Dokploy, then schedule a daily backup of the live database and keep at least 14.
- [ ] **Restore test.** Recent Dokploy versions refuse to restore a backup into a different database service. So restore the newest backup inside the live database service, but type a **new** database name, such as `restore_test`. Never type the live name here. Point the test app's `DATABASE_URL` at `restore_test`, restart it and check a gym opens. Then point it back. Repeat every month.
- [ ] **Keep the backup key.** If you turn on encryption for the S3 destination, save its key somewhere outside Dokploy. Without it the backups can't be opened.
- [ ] **Update Dokploy** to its newest version first; older ones had a serious security problem in backups.
- [ ] **Alerts.** Have an uptime service watch `https://yourdomain.com/api/health`, and turn on Dokploy's messages for failed builds and backups.
- [ ] **Undo.** Set up rollbacks for the app in Dokploy, so you can return to the last version. Database changes must only add things, so the last version still works.
- [ ] **Health check.** The image has one built in. In Dokploy's Swarm settings, choose start-first updates, so a new version takes over only once it's healthy.
- [ ] Register a gym yourself, add a member and scan the pass at the gate from a real phone.

## Updating

Work on `product`, look at the test copy, then merge to `main`. GitHub runs every test on each push.

## If something goes wrong

- **New version is broken:** roll back in Dokploy.
- **Records are damaged:** pause the app, restore the last good backup, start the app. The app puts its own database permissions back when it starts.
- **An owner forgot their password:** open `/admin`, make a new password link and send it after checking it's them.
