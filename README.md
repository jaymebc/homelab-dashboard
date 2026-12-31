# Homelab Dashboard

A start page for the services running at home. Each service is a card with an icon, grouped by
category, with a status dot and a search box. It runs in a single Docker container, needs no
database and is configured from the page itself.

Made by Jayme Castilho, who writes about technology and retrocomputing on the blog
[Chicletes para o Cérebro](https://chicletes.jaymebc.com/) (in Portuguese).
Find me on [X](https://x.com/ChicleCerebro), [Instagram](https://www.instagram.com/chiclecerebro/) and
[GitHub](https://github.com/jaymebc).

> **Language:** the interface is available in English and Brazilian Portuguese. It follows your
> browser language (Portuguese for Portuguese browsers, English for everyone else), and you can
> force one under **Settings → Language**.

![Modern theme](docs/screenshots/moderno.jpg)

**Contents**

- [Features](#features)
- [Themes](#themes)
- [Requirements](#requirements)
- [Installation](#installation)
- [First steps](#first-steps)
- [Editing from the page](#editing-from-the-page)
- [Editing the files by hand](#editing-the-files-by-hand)
- [Appearance](#appearance)
- [Status dots](#status-dots)
- [Rack view](#rack-view)
- [Taking care of your dashboard](#taking-care-of-your-dashboard)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Licenses](#licenses)
- [Find me](#find-me)

## Features

- Create and edit apps and categories from the page
- Drag and resize cards on a computer, iPad or iPhone
- More than 3,500 icons included, plus uploading your own
- Green or red status dot for services on your local network and Tailscale
- App search, clock, date and weather
- Optional [rack view](#rack-view): a drawing of your rack, port by port
- Six themes
- Everything stored in YAML files, which you can also edit by hand

## Themes

Besides the default modern look, five themes are **inspired by** classic systems and the web of
the 1990s. They are visual tributes written from scratch in CSS, not the original systems or
their official themes. This project is not affiliated with or endorsed by Microsoft or Apple.

| Inspired by Windows 3.11 | Inspired by Windows 95 | Inspired by Windows XP |
|---|---|---|
| ![Windows 3.11 inspired theme](docs/screenshots/windows31.jpg) | ![Windows 95 inspired theme](docs/screenshots/windows95.jpg) | ![Windows XP inspired theme](docs/screenshots/xp.jpg) |
| **Inspired by classic Mac OS** | **1990s web page** | |
| ![Classic Mac OS inspired theme](docs/screenshots/macos.jpg) | ![90s web theme](docs/screenshots/anos90.jpg) | |

## Requirements

- A computer that stays on (server, NAS, mini PC or Raspberry Pi) with **Docker**
- A 64-bit processor: `amd64` (Intel/AMD) or `arm64`
- A browser on any device in the same network

## Installation

Create a folder for the dashboard and, inside it, a `docker-compose.yml` file:

```yaml
services:
  dashboard:
    image: ghcr.io/jaymebc/homelab-dashboard:latest
    container_name: dashboard
    ports:
      - 3000:3000 # change the left number if port 3000 is already taken
    volumes:
      - ./data:/app/data # your apps, layout and uploaded icons
    environment:
      TZ: America/Sao_Paulo # time zone used in the container logs
    restart: unless-stopped
```

In the same folder, run:

```bash
docker compose up -d
```

Open `http://SERVER-IP:3000`, replacing `SERVER-IP` with the address of the machine running
Docker (for example, `192.168.1.10`).

[INSTALL.md](INSTALL.md) has detailed steps, including Synology with Portainer and building the
image from source.

## First steps

The dashboard starts empty.

1. Click the **gear** (bottom right corner) to open **Settings**.
2. Under **Categories**, type a name such as `Media` and click **Create**.
3. Click **Add app**.
4. Fill in the form (see the table below).
5. Click **Save**.

| Field | What to type |
| --- | --- |
| **Name** | Text shown under the icon. Two apps cannot have the same name |
| **Description** | A note for yourself. It is not shown on the card |
| **URL** | What opens when you click the card, such as `http://192.168.1.10:8096` |
| **Ping** | Optional. Another address used only for the [status dot](#status-dots) |
| **Category** | Where the card goes |
| **Icon** | Search the catalog (type at least 2 letters) or upload your own |

## Editing from the page

### Apps

- **Computer:** hover over a card and click the pencil.
- **iPad and iPhone:** press and hold a card, then choose **Edit app**.

The same form changes the name, addresses, icon and category. **Delete** removes the
app after a confirmation, and there is no undo.

### Card position and size

- **Computer:** drag a card, or pull its corner to resize it.
- **iPad and iPhone:** press and hold until the cards shake. Drag to move, or tap a card and
  choose **Small**, **Medium** or **Large**. Finish with **Done**.

Card position and size apply to every device. Dragging works inside a category only: to move an
app to another one, change **Category** in the form.

### Categories

In **Settings → Categories**, use `↑` and `↓` to reorder, `✎` to rename and `✕` to delete. Only
an empty category can be deleted.

### Icons

Click **Choose icon** and search by the service name. To use your own image,
click **Upload icon** and pick a PNG, JPG or WebP file up to 10 MB. It is fitted
into a square and saved in `data/icons/`, with a name starting with `meu-`. There is no button
to delete an uploaded icon: remove the file from the folder.

## Editing the files by hand

Everything you create is stored in the `data/` folder, next to your `docker-compose.yml`:

| File | Contents | Edit by hand? |
|---|---|---|
| `config.yaml` | Categories and apps | Yes |
| `layout.yaml` | Card positions and sizes | Usually no, the page writes it |
| `icons/` | Icons you uploaded | You may delete or add files |
| `rack.yaml` | Optional [rack view](#rack-view) | Yes |

Use any plain text editor: `nano` over SSH, or an editor such as VS Code through a network
share. On Linux, files created by the container may require `sudo`. **Make a copy first.** After
saving, just reload the page; there is no need to restart the container.

### A complete example

The repository also has this kind of example as a file, [config.example.yaml](config.example.yaml), with
comments. To start from it, copy it to `data/config.yaml` and change the addresses.

```yaml
categories:
  - id: media
    name: Media
    order: 1
    apps:
      - id: jellyfin
        name: Jellyfin
        description: Movies and shows
        href: http://192.168.1.10:8096
        icon: jellyfin.svg
        ping: null
      - id: photos
        name: Photos
        description: ''
        href: https://photos.example.com
        icon: meu-photos.png
        ping: http://192.168.1.10:2342
  - id: network
    name: Network
    order: 2
    apps:
      - id: router
        name: Router
        href: http://192.168.1.1
        icon: null
        ping: null
```

YAML relies on indentation. Use spaces, never tabs, and keep items of the same level aligned.

### Category fields

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | Internal identifier: lowercase letters, numbers and hyphens. Unique, and do not change it later |
| `name` | Yes | Title shown on the page |
| `order` | Yes | Position: 1 comes first |
| `apps` | Yes | List of apps. Use `[]` for an empty category |

### App fields

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | Same rules as above, unique across **all** categories |
| `name` | Yes | Text under the icon |
| `description` | No | Your own note, not shown on the card |
| `href` | No | Address opened by the card. Include `http://` or `https://` |
| `icon` | No | Icon file name, or `null` for none |
| `ping` | No | Address checked for the status dot, or `null` to use `href` |
| `iconTone` | No | Color adjustment of one-color icons (see below) |
| `iconDark` | No | A second icon file, used when the modern theme is dark |

### The `icon` field

Write only the **file name**, with its extension, and no folder:

- a catalog icon, such as `jellyfin.svg`, `plex.svg` or `proxmox.svg`. Names follow
  [dashboard-icons](https://github.com/homarr-labs/dashboard-icons); the picker on the page shows
  the file name when you hover over an icon;
- an uploaded icon, such as `meu-photos.png`, stored in `data/icons/`.

A wrong name shows a broken image. A black or white icon can disappear against the background:
choosing it on the page sets `iconTone` for you. By hand, use `dark` for a black icon (inverted
in the dark theme), `light` for a white one (inverted in the light theme) or `color` to leave it
as it is.

### The `ping` field

`href` is where **your browser** goes. `ping` is what the **dashboard server** tests to paint the
status dot.

| You want to | Write |
|---|---|
| Check the same address you open | `ping: null` |
| Check the same address, written explicitly | `ping: http://192.168.1.10:8096` |
| Open a domain but check the local address | `href: https://photos.example.com` and `ping: http://192.168.1.10:2342` |

Always include `http://` or `https://`, and the port when the service uses one. Without the
scheme the check fails and the dot stays red. Use a local address: see
[which addresses are checked](#status-dots).

### Adding an app by hand

An app typed into `config.yaml` has no saved position yet, so it may not appear where you expect.
Reload the page and drag it into place.

### If something goes wrong

A syntax error in `config.yaml` makes the apps disappear from the page. The container keeps
running, and `docker compose logs dashboard` shows the line with the problem. Fix it or restore
your copy, then reload.

## Appearance

These choices are stored **in each browser**, so every person or device has its own.

- **Theme**, in Settings:

| Name on screen | Theme |
|---|---|
| Modern (iOS) | Default, widget style, light and dark |
| Windows 3.11 | Inspired by the Program Manager |
| Windows 95 | Inspired by Windows 95, with taskbar and Start menu |
| Windows XP | Inspired by Windows XP, with taskbar and Start menu |
| Classic Mac OS | Inspired by classic Mac OS, with menu bar |
| 90s website | 1990s web page, with five color palettes (**Color palette**) |

- **Language**, in Settings: automatic (follows the browser), Português or English.
- **Light or dark:** the sun/moon button, in the modern theme.
- **Modern theme only:** **Background picture**, **Opacity**,
  **Font** and **Text size**.
- **Reading text over a picture:** with a background picture, the clock, date, weather and
  category names turn white. If the photo still gets in the way, raise **Opacity →
  Header (with picture)** to add a dark panel behind the clock, date and
  weather; it starts at zero, which means no panel. **Categories** does the same
  behind the category names.
- **Category columns** and **Icons per row**, to fit
  your screen.
- **Weather**: type your city under **City** and click **Apply**. The default
  is Belo Horizonte, Brazil.
- **Search:** type in **Search apps…** and press Enter to open the first result. If no app
  matches, you can search the web.

In the classic-inspired themes each category is a window: drag it by the title bar, minimize it
or close it. A closed window becomes a folder icon at the bottom of the page, and nothing is
deleted. **Reopen windows and restore order** resets the
arrangement.

## Status dots

Every minute, the dashboard server tries to reach your services. Any HTTP answer counts as
**green**, even a password prompt; no answer within 5 seconds is **red**. Self-signed
certificates are accepted.

Only these addresses are checked:

- `192.168.x.x`, `10.x.x.x` and `172.16.x.x` to `172.31.x.x`
- the Tailscale range, `100.64.x.x` to `100.127.x.x`
- names ending in `.local` or `.synology.me`

Other addresses, such as public websites, have no dot. Because the check starts inside the
container, a service your computer can reach may still be unreachable for the dashboard. In that
case, set `ping` to an address the server can reach, usually the local network IP.

## Rack view

A second screen that draws your rack: router, switch, patch panel and shelves. Hover or click a
port or a device to see its cable and where it goes, and click a device to open a card with its
address, port, notes and a link.

![Rack view with a made-up rack and the list of Proxmox virtual machines](docs/screenshots/rack.jpg)

It is optional. Copy [rack.example.yaml](rack.example.yaml) to `data/rack.yaml`, edit it with a
text editor and reload the dashboard: a **View the rack** button appears next to the other
buttons. The comments in the example explain each field. Without the file, nothing changes.

- **Port lights:** green is 1 Gbps and amber is 100 Mbps, as written in the file (they are not
  read from the switch).
- **Online badge:** a device with `ping` or `url` is checked every minute, like the
  [status dots](#status-dots).
- **Virtual machines (Proxmox, optional):** the card of one device can list its VMs and
  containers with a green or red dot.

To enable the virtual machine list, run these in the Proxmox shell. They create a user and an API
token that can only read:

```bash
pveum user add dashboard@pve
```

```bash
pveum acl modify / --users dashboard@pve --roles PVEAuditor
```

```bash
pveum user token add dashboard@pve painel --privsep 0
```

The last command shows the secret (`value`) only once. Put it in the `proxmox` block of
`data/rack.yaml`, as in the example. The token stays on the server and is never sent to the
browser, but anyone who can read the `data/` folder can read it.

## Taking care of your dashboard

### Update

In the folder with `docker-compose.yml`:

```bash
docker compose pull
```

```bash
docker compose up -d
```

Then reload the page. Your data stays in `data/` and is not touched.

### Back up

Copy the whole `data/` folder. It is the only thing you need to keep. To restore, put it back and
start the container.

### See what is happening

```bash
docker compose logs -f dashboard
```

### Go back to an earlier version

Each published build is also tagged with its commit code (for example `sha-1a2b3c4`). Replace
`latest` with that tag in `docker-compose.yml` and run `docker compose up -d`.

### Coming from gethomepage/homepage

[INSTALL.md](INSTALL.md#import-from-gethomepagehomepage) explains how to import your
`services.yaml`.

## Security

The dashboard has **no password**: anyone who can reach the address can view, edit and delete.

- Use it only on your local network or through a VPN such as [Tailscale](https://tailscale.com/).
- **Do not expose it to the internet**, by port forwarding or a public tunnel.
- Do not write passwords in names, descriptions or addresses.

## Troubleshooting

| Symptom | What to check |
|---|---|
| The page does not open | Is the container running? (`docker compose ps`) Is the port right? |
| `port is already allocated` | Something else uses port 3000: change it to `3001:3000` |
| `denied` or `unauthorized` when pulling | The image is not public for you: see [INSTALL.md](INSTALL.md) |
| Red dot on a service that works | Set `ping` to the local network IP, with `http://` |
| Edited the file and nothing changed | Check that it is the file in the folder mapped to the volume |
| Apps gone after editing by hand | Syntax error in `config.yaml`: check the logs |
| Broken icon image | `icon` must match the file name exactly |

## Development

Requires Node.js 22.19 or newer. From the project root:

```bash
mkdir -p data
```

```bash
cd backend && npm ci && node server.js
```

The dashboard opens at `http://localhost:3000`.

| Folder | Contents |
|---|---|
| `backend/` | Node.js server (API, status checks, icon upload and importer) |
| `frontend/` | HTML, CSS and JavaScript, no framework |
| `icons/` | Icon catalog shipped inside the image |
| `data/` | Your data (not in Git) |
| `licenses/` | Third-party license texts |

## Licenses

The code is under the [MIT](LICENSE) license. Icons, libraries, background photos and trademarks
have their own terms, described in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Find me

Check out my blog and social media:

- Blog: [Chicletes para o Cérebro](https://chicletes.jaymebc.com/) (in Portuguese)
- [X (Twitter)](https://x.com/ChicleCerebro)
- [Instagram](https://www.instagram.com/chiclecerebro/)
- [GitHub](https://github.com/jaymebc)
