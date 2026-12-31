# Launch checklist

Do these in order. Nothing here touches the other sites on the server.

## 1. DNS (Cloudflare → grahampilkington.com → DNS)
Add two records, both set to **DNS only** (grey cloud), like your other sites:

| Type | Name | Content |
|---|---|---|
| A | `@` | your VPS IPv4 |
| A | `www` | your VPS IPv4 |

## 2. Install on the server
```bash
git clone https://github.com/GrahamPilk/eport.git /tmp/eport
less /tmp/eport/deploy/install.sh        # read it first
sudo bash /tmp/eport/deploy/install.sh
```
It asks for the email settings from step 3; press Enter to skip them for now. It prints the status of your other sites before and after. If one changes, it puts the old Caddy config back.

Open https://grahampilkington.com. The certificate can take a minute the first time.

## 3. Email
**Receive mail at graham@grahampilkington.com** (free): Cloudflare → Email → Email Routing → turn it on, add your Gmail as a destination, click the link in the verification email, then add a rule `graham@` → your Gmail.

**Get the form in your inbox** (free, because it only emails the address you just verified):
1. Cloudflare → Email → Email Sending → Onboard Domain → pick the domain and type `form` as the **subdomain**. Don't turn it on for the main domain: Cloudflare adds a `p=reject` DMARC record there, and mail you send as `graham@` through Gmail would be rejected.
2. Cloudflare → My Profile → API Tokens → Create Token → Custom. Permission: Account, **Email Sending: Edit**. Only this account.
3. Run the install script again. It asks for your account ID (the long code in the dashboard's address bar), the token, and the Gmail you verified.

To change them later, edit `/etc/site-publisher.env` and run `sudo systemctl restart site-publisher`.

Send yourself a test from https://grahampilkington.com/start. If it doesn't arrive: `journalctl -u site-publisher -n 20`. The request is saved either way and retried every 5 minutes.

## 4. Call booking (optional, free)
On a computer: Google Calendar → Create → Appointment schedule → set your hours → copy the booking page link. Put it in `booking` in `src/site.config.mjs`. The thank-you page then offers a call. Leave it empty to skip this.

## 5. NFC card
In NFC Tools: Write → Add a record → URL → `https://grahampilkington.com/?c=01`. Tap it with a couple of phones. **Locking is permanent, so lock it only after a tap opens the live site.**

## 6. Editor (optional)
`cd /home/site/site && sudo -u site /home/site/node/bin/node publisher/setup.mjs`, paste the lines into `/etc/site-publisher.env` (replacing the empty ones), restart the service, and open `/admin`.

## Undo
**Go back to the previous version of the site** (the last few builds are kept):
```bash
ls /srv/site                                        # pick the number before the current one
sudo -u site ln -sfn /srv/site/<number> /srv/site/current
```

**Take the site off the server.** The other sites keep running:
```bash
sudo sed -i '\#import /etc/caddy/sites/grahampilkington.caddy#d' /etc/caddy/Caddyfile
sudo -u caddy caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
sudo systemctl disable --now site-publisher
```
Project requests stay in `/var/lib/site-publisher/intake` until you delete them.
