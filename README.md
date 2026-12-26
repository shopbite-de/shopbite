<div align="center">

# 🍕 ShopBite

**Open source online ordering for restaurants, running on your machine in one command.**

Shopware 6 · ShopBite plugin · Nuxt storefront · demo menu included

<img src="./docs/storefront.png" alt="ShopBite storefront with the demo menu" width="820">

</div>

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose (Docker Desktop on macOS and Windows) and about 4 GB of free RAM.

```bash
git clone https://github.com/shopbite-de/shopbite.git
cd shopbite
docker compose up -d
```

The first start downloads the images and installs Shopware, which takes a few minutes. Then open:

| What                  | URL                          | Login               |
| --------------------- | ---------------------------- | ------------------- |
| 🛒 Storefront         | http://localhost:3000        |                     |
| ⚙️ Shopware Admin     | http://localhost:8000/admin  | `admin` / `shopbite` |
| 🧑‍🍳 Backoffice        | http://localhost:3010        | `chef` or `theke` / `shopbite` |
| ✉️ Mails (Mailpit)    | http://localhost:8025        |                     |

That's it. You get a restaurant shop with 71 dishes in 9 menu sections, pizza sizes, extras, side dishes, vegetarian and vegan badges, opening hours and a working checkout. Order a pizza and the confirmation mail shows up in Mailpit.

Follow the first start with `docker compose logs -f setup`. When it prints `storefront config written`, the shop is ready.

## Things to try

- **Order something.** Pick a pizza, add extras, check out as a guest. The order appears in the Admin under *Bestellungen*.
- **Send a message.** The contact form on http://localhost:3000/kontakt delivers to the shop address, which Mailpit catches as well.
- **Change the menu.** Edit a price or a dish in the Admin (*Kataloge > Produkte*). The storefront shows the change after a minute or two.
- **Set your opening hours.** *ShopBite > Öffnungszeiten* in the Admin menu (the demo is open around the clock). Add a holiday under *Feiertage* and the storefront shows the shop as closed.
- **Work like the restaurant staff.** The [backoffice](https://github.com/shopbite-de/backoffice) on http://localhost:3010 is the simple admin for a restaurant: `chef` (Management) edits dishes, prices, sections, extras and opening hours, `theke` (Personal) sees today's orders, pauses online ordering and sets the delivery time. On a phone or tablet it installs as an app (other devices reach port 3010 only with `BIND_ADDRESS` set, see [Going live](#going-live) first), and *Mein Zugang* sets up login with fingerprint or Face ID.
- **Start with an empty menu.** `SEED_DEMO_MENU=0 docker compose up -d` on a fresh install creates the sales channel without the demo dishes.

## Make it your shop

The folder [`storefront/`](storefront/) is your storefront: start page texts, legal pages, colours and logo live there as plain files.

```bash
cd storefront
pnpm install
pnpm dev                                   # http://localhost:3001, changes show up live
docker compose up -d --build storefront    # later: put your version on :3000
```

The setup service writes `storefront/.env` with the access key, so `pnpm dev` talks to the Shopware of this stack without any configuration. Details in [storefront/README.md](storefront/README.md).

## What's inside

```
docker compose up
 ├─ shopware    Shopware 6.7 with the ShopBite plugin     :8000
 │   ├─ init       installs Shopware / runs updates on every start
 │   ├─ worker     message queue (mails, indexing, thumbnails)
 │   └─ scheduler  scheduled tasks
 ├─ setup       sales channel, opening hours, demo menu (setup/menu.json), mail texts (setup/mails/)
 ├─ storefront  your storefront from ./storefront           :3000
 ├─ backoffice  simple admin for the restaurant staff        :3010
 ├─ database    MariaDB 11.8
 ├─ valkey      cache, carts, sessions
 └─ mailpit     catches all outgoing mails                 :8025
```

| Repository | What it is |
| --- | --- |
| [storefront](https://github.com/shopbite-de/storefront) | Nuxt 4 storefront, also a Nuxt layer for your own shop |
| [shopware-plugin](https://github.com/shopbite-de/shopware-plugin) | Shopware plugin: opening hours, holidays, extras, checkout rules |
| [shopware](https://github.com/shopbite-de/shopware) | Shopware project and production Docker setup |
| [order-printer](https://github.com/shopbite-de/order-printer) | Prints new orders on a thermal receipt printer |

## Everyday commands

```bash
docker compose ps              # status of all services
docker compose logs -f setup   # watch the first start
docker compose pull            # get the newest images
docker compose up -d           # start or update
docker compose down            # stop (data stays)
docker compose down -v         # stop and delete all data, next start is a fresh install
```

## Configuration

Everything works without configuration. To change the admin password or other values, copy `.env.example` to `.env` and edit it before the first start.

Ports 3000, 3010, 8000 and 8025 must be free. They are fixed on purpose: the storefront shares the network of the Shopware container, so `http://localhost:8000` points to Shopware for your browser and for the server-side rendering alike.

### Build the images yourself

The images are built by [a GitHub workflow](.github/workflows/images.yaml): Shopware from [shopbite-de/shopware](https://github.com/shopbite-de/shopware), the storefront from the `storefront/` folder. To build the Shopware image locally as well (10 to 20 minutes):

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## Going live

This stack is made for trying ShopBite locally. It uses fixed secrets and plain HTTP. For a real shop, follow the [documentation](https://shopbite.de/docs/intro): the production setup in [shopbite-de/shopware](https://github.com/shopbite-de/shopware) adds TLS, S3 storage and backups, and the storefront runs as your own Nuxt project on top of the ShopBite layer. The ports listen on `127.0.0.1` only; `BIND_ADDRESS=0.0.0.0` in `.env` opens 3000 (storefront), 8000 (Shopware) and 3010 (backoffice) to your network. Mailpit (8025) always stays on `127.0.0.1`: it has no login and receives password recovery mails. To read it from another device, use an SSH tunnel (`ssh -L 8025:localhost:8025 <host>`). The default logins and secrets are public, so change them before you open the ports:

- Set your own `ADMIN_PASSWORD`, `APP_SECRET`, `INSTANCE_ID` and `STOREFRONT_SESSION_PASSWORD` in `.env` before the first start.
- The backoffice sample accounts `chef` and `theke` always start with the password `shopbite`; no setting in `.env` changes it. Start the stack without `BIND_ADDRESS`, change both passwords in the Admin under *Einstellungen > Benutzer & Rechte*, then set `BIND_ADDRESS` and run `docker compose up -d` again. The new passwords survive restarts and updates. A deleted account comes back with the password `shopbite` on the next start, and so do both after `docker compose down -v`.

## Troubleshooting

- **The storefront shows an error right after `up`:** the first installation is still running. Wait for `docker compose logs setup` to finish.
- **`port is already allocated`:** another program uses port 3000, 3010, 8000 or 8025. Stop it and run `docker compose up -d` again.
- **Something is broken after experimenting:** `docker compose down -v && docker compose up -d` starts from scratch.

## License

[MIT](LICENSE)
