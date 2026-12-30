# Detailed installation

Pick one path: [command line](#a-docker-compose-command-line),
[Synology with Portainer](#b-synology-with-portainer) or
[building the image from source](#c-build-the-image-from-source). To learn how to use the
dashboard, see the [README](README.md).

## Before you start

- **Docker** installed. Follow the [official documentation](https://docs.docker.com/engine/install/).
- The server's IP address, preferably fixed (reserve it in your router) so shortcuts keep working.
- A free port. The examples use `3000`.

## A. Docker Compose (command line)

1. Create the folder and enter it:

```bash
mkdir -p ~/dashboard/data && cd ~/dashboard
```

2. Create a `docker-compose.yml` file with the contents of the
   [template in this repository](docker-compose.yml). To edit it in the terminal:

```bash
nano docker-compose.yml
```

3. Start the container:

```bash
docker compose up -d
```

4. Check that it is running:

```bash
docker compose ps
```

5. Open `http://SERVER-IP:3000`. To test the server alone, open
   `http://SERVER-IP:3000/api/dashboard`: you should see text containing `categories` and `apps`.

## B. Synology with Portainer

Requires **Container Manager** (Package Center) and
[Portainer](https://docs.portainer.io/start/install-ce).

1. In **File Station**, create a `data` folder for the dashboard, such as `docker/dashboard/data`.
2. Find its full path: right-click the folder, **Properties**, field **Location** (something like
   `/volume1/docker/dashboard/data`).
3. In Portainer: **Stacks → Add stack**. Set **Name** to `dashboard`.
4. In the **Web editor**, paste [docker-compose.yml](docker-compose.yml) and replace `./data`
   with the full path from step 2:

```yaml
    volumes:
      - /volume1/docker/dashboard/data:/app/data
```

5. Click **Deploy the stack** and open `http://SYNOLOGY-IP:3000`.

**To update:** **Stacks → dashboard → Editor**, turn on **Re-pull image and redeploy** and click
**Update the stack**.

On other NAS systems with Portainer the steps are the same; only the folder path changes.

## C. Build the image from source

Use this path if you want to change the project or if the ready-made image is not available.

1. Get the code (the repository must be accessible to you):

```bash
git clone https://github.com/jaymebc/homelab-dashboard.git
```

```bash
cd homelab-dashboard
```

2. In `docker-compose.yml`, replace the `image: ghcr.io/...` line with:

```yaml
    build: .
```

3. Build and start:

```bash
docker compose up -d --build
```

**To update:** run `git pull` and repeat step 3.

## Import from gethomepage/homepage

The importer reads `services.yaml` and creates categories, apps and addresses. An icon is chosen
when the icon name or app name exists in the catalog; pick the others on the page. Nested groups
are skipped, and widgets and API keys are not imported. The importer messages are in Portuguese.

1. Copy `services.yaml` into the dashboard's `data/` folder.
2. With the container running:

```bash
docker exec dashboard node backend/import/parse-homepage.js
```

If a `config.yaml` already exists, the importer stops without changing anything. To replace your
current apps and layout, **back up first** and add `--force` at the end of the command.

3. Reload the page and delete `services.yaml` from `data/`, since it often contains passwords and
   API keys.

In Portainer, the same command (`node backend/import/parse-homepage.js`) can be run from
**Containers → dashboard → Console**.

## Make it yours

Open **Settings** (**Ajustes** in Portuguese) to choose a theme, a background picture, fonts, opacity and your
city for the weather. If the clock or the category names are hard to read over a picture, raise
**Opacity → Header (with picture)** and **Categories**. See
[Appearance](README.md#appearance) in the README.

## Access away from home

Do not open the port to the internet, because the dashboard has no password. Use a VPN such as
[Tailscale](https://tailscale.com/kb/1017/install). If your shortcuts point to local IPs, set up a
[subnet router](https://tailscale.com/kb/1019/subnets) so they work from outside.

## Remove

In the folder with `docker-compose.yml`:

```bash
docker compose down
```

The `data/` folder stays. Delete it only if you no longer want your apps.
