# Deploying Tiffin Logic (Oracle Cloud Always Free)

What runs where:

| Piece | Where |
| --- | --- |
| Database + auth | Supabase (already hosted, nothing to deploy) |
| API (NestJS) | Oracle VM, systemd service `tiffin-api` on 127.0.0.1:3001 |
| Web app | Oracle VM, static files served by Caddy |
| HTTPS | Caddy, automatic Let's Encrypt certificate |
| Android APK | EAS Build, with `EXPO_PUBLIC_API_URL=https://<domain>` baked in |

One domain serves both: `https://<domain>/` is the web app and `/plans`, `/auth`,
`/ai`, ... are proxied to the API. The APK calls the same domain.

## 1. Create the VM (Oracle console)

1. Compute > Instances > Create instance.
2. Image: **Canonical Ubuntu 24.04** (or 22.04).
3. Shape: **VM.Standard.A1.Flex** (Arm, e.g. 1 OCPU / 6 GB) if it is available
   in your region; otherwise **VM.Standard.E2.1.Micro** (1 GB, fine with the swap
   the setup script adds).
4. Add your SSH public key (`~/.ssh/id_ed25519.pub`). Keep "assign public IPv4" on.
5. After it starts, open its subnet's **Security List** and add two Ingress rules:
   source `0.0.0.0/0`, TCP, destination port `80`, and the same for `443`.

Check: `ssh ubuntu@<public-ip>` works.

## 2. Get a domain name

HTTPS needs a hostname (Android release builds refuse plain `http://`). Free options:

- **DuckDNS**: sign in at duckdns.org, create `yourname.duckdns.org`, set it to the VM's IP.
- **sslip.io**: no sign-up. `1-2-3-4.sslip.io` already points to `1.2.3.4`.
- A domain you own: add an `A` record to the VM's IP.

Check: `ping <domain>` shows the VM's IP.

## 3. Set up the server (once)

From `tiffin-logic/` (this repo folder) on your Mac:

```bash
export DEPLOY_HOST=ubuntu@<public-ip>
export DEPLOY_DOMAIN=<domain>
./deploy/deploy.sh setup
```

This installs Node 20, Caddy and swap, opens ports 80/443 in the VM firewall,
installs the `tiffin-api` service and writes an env template. Then fill in the
secrets (copy the values from your local `apps/api/.env`):

```bash
ssh $DEPLOY_HOST
sudo nano /etc/tiffin-logic/api.env
```

## 4. Deploy

```bash
./deploy/deploy.sh
```

This builds the web app on your Mac, uploads it and the API source, builds the
API on the server, restarts it and checks `https://<domain>/health`. Run the
same command for every later deploy.

## 5. Build the APK

1. Replace `REPLACE-WITH-YOUR-DOMAIN` in `apps/mobile/eas.json` with your domain.
2. Build (free Expo account needed):

   ```bash
   cd apps/mobile
   npx eas-cli login
   npx eas-cli build -p android --profile preview
   ```

3. Install the `.apk` from the link EAS gives you. It talks to the live API, so
   your Mac does not need to be running.

Rebuild the APK only when app code or the domain changes. API and web changes
need just `./deploy/deploy.sh`.

## Day to day

```bash
sudo systemctl status tiffin-api          # is the API running?
sudo journalctl -u tiffin-api -f          # API logs
sudo journalctl -u caddy -n 50            # HTTPS / proxy problems
sudo systemctl restart tiffin-api         # after editing /etc/tiffin-logic/api.env
```

## Notes

- **Idle reclaim:** Oracle may stop Always Free instances that stay nearly idle
  for 7 days. Upgrading the account to Pay As You Go (you are still not charged
  for Always Free resources) avoids this.
- **Test payments:** `BILLING_TEST_PAYMENTS` is off in production, so the Plus
  checkout will refuse. Set it to `true` in `api.env` only while testing.
- **Sign-ups:** `AUTH_ALLOW_UNVERIFIED_SIGNUP=true` lets anyone create an
  account without email confirmation. Fine for testing with friends; set up SMTP
  before a public launch.
- **New API route prefix?** Add it to `deploy/Caddyfile` and to `API_PREFIXES`
  in `apps/mobile/server.mjs`.
