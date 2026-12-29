# Running and developing Disco

How to run your own copy, work on the code and build the Android app. To put it on a server, see [Self-hosting](self-hosting.md).

- [Run it locally](#run-it-locally)
- [Development](#development)
- [Android app](#android-app)
- [Troubleshooting](#troubleshooting)
- [What happens when you download a song](#what-happens-when-you-download-a-song)

## Run it locally

It works the same on **Windows, macOS and Linux**.

### 1. Install the requirements

| You need | Windows (PowerShell) | macOS (Homebrew) | Linux (Debian/Ubuntu) |
|---|---|---|---|
| **Python 3.10+** | `winget install Python.Python.3.12` | `brew install python@3.12` | `sudo apt install python3 python3-venv` |
| **Node.js 22+** | `winget install OpenJS.NodeJS.LTS` | `brew install node` | from [nodejs.org](https://nodejs.org) or `nvm` (distro packages are often older) |
| **FFmpeg** | `winget install Gyan.FFmpeg` | `brew install ffmpeg` | `sudo apt install ffmpeg` |
| **Git** | `winget install Git.Git` | comes with the Xcode Command Line Tools | `sudo apt install git` |

Node.js builds the interface, and `yt-dlp` also uses it to solve YouTube's challenges. Open a new terminal after installing, then check the versions: `python --version` (or `python3 --version`), `node --version` and `ffmpeg -version`.

### 2. Get the code and start the server

<details open>
<summary><b>macOS and Linux (Terminal)</b></summary>

```bash
git clone https://github.com/Ten1O0/YouTube-Music-Downloader.git
cd YouTube-Music-Downloader

python3 -m venv .venv               # needs Python 3.10+; if python3 is older, use python3.12
source .venv/bin/activate
pip install -r backend/requirements.txt

npm install
npm run build                       # the server serves the built interface from dist/

# The server refuses to start without a key to sign sessions
export JWT_SECRET="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"

python backend/server.py
```

</details>

<details open>
<summary><b>Windows (PowerShell)</b></summary>

```powershell
git clone https://github.com/Ten1O0/YouTube-Music-Downloader.git
cd YouTube-Music-Downloader

py -3.12 -m venv .venv               # any Python 3.10+
.venv\Scripts\Activate.ps1           # if scripts are blocked: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r backend/requirements.txt

npm install
npm run build

# The server refuses to start without a key to sign sessions
$env:JWT_SECRET = python -c "import secrets; print(secrets.token_urlsafe(48))"

python backend/server.py
```

</details>

Open **http://localhost:5000**.

> [!IMPORTANT]
> **Port 5000 already in use?** On macOS the AirPlay Receiver takes it. Start the server on another port with `PORT=5001 python backend/server.py` (PowerShell: `$env:PORT=5001` first) and open that port instead, or turn AirPlay Receiver off in *System Settings → General → AirDrop & Handoff*.

> [!TIP]
> If downloads start failing with a YouTube error, update `yt-dlp` first: `pip install -U yt-dlp yt-dlp-ejs` (they go together). YouTube changes often and yt-dlp catches up quickly.

## Development

For hot reload, run `python backend/server.py` in one terminal and `npm run dev` in another, then open `http://localhost:5173`. Vite forwards `/api` to port 5000; if the server runs on another port, start Vite with the same one: `BACKEND_PORT=5001 npm run dev`.

```bash
pip install -r test/requirements-test.txt ruff
npm test                          # backend (pytest) and frontend (node --test); needs bash
npx playwright install chromium   # once, before the end-to-end tests
npm run test:e2e                  # end-to-end flows in a real browser (Playwright)
npm run lint                      # ESLint
ruff check .                      # Python lint
```

On Windows, `npm test` runs through bash: use Git Bash, or run the two suites directly with `python -m pytest test/backend` and `node --test "test/frontend/*.mjs"`. The visual snapshot tests (`test/e2e/estetica.spec.js`) were recorded on macOS; on other systems run only the flows with `npx playwright test test/e2e/recorridos.spec.js`.

The end-to-end tests use a fake `yt-dlp` that generates synthetic audio, so they need no internet. On every pull request and push to `main`, GitHub Actions runs the backend and frontend tests, both linters, the build and the end-to-end flows.

| Variable | Default | Purpose |
|---|---|---|
| `JWT_SECRET` | **required** | Key used to sign sessions. |
| `YTDL_DATA_DIR` | `data/` | Where the SQLite database lives. Keep it outside the project in production. |
| `PORT` / `HOST` | `5000` / `0.0.0.0` | Where `python backend/server.py` listens. Use `HOST=127.0.0.1` to keep it off your local network. |

The README screenshots come from a sample library with made-up artists: `node scripts/capturas-readme.mjs` takes them again.

## Android app

You need **JDK 17** and the **Android SDK** (the easiest way is to install Android Studio), with `ANDROID_HOME` pointing to the SDK.

```bash
npm run sync:apk -- --debug    # macOS and Linux: a debug APK
npm run sync:apk:win           # Windows: a debug APK
```

The interface is bundled **inside** the APK, which is why it works offline, but interface changes only reach the phone with a new APK. Signing and release builds are covered in [`mobile/README.md`](../mobile/README.md).

## Troubleshooting

| What you see | What to do |
|---|---|
| `pip install` says no matching version for a package | Your Python is older than 3.10. Create the venv with a newer one (`python3.12 -m venv .venv`, or `py -3.12` on Windows). |
| The server exits saying `JWT_SECRET` is missing | Set it in the same terminal where you start the server (step 2). |
| `localhost:5000` shows something else, or "address already in use" | Another program has the port. Use `PORT=5001` (see above). |
| Downloads fail, or MP3 conversion fails | Check `ffmpeg -version` works in that terminal, then update `yt-dlp` (see the tip above). |
| PowerShell won't run `Activate.ps1` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use `.venv\Scripts\activate.bat` from `cmd`. |
| Google sign-in doesn't work locally | The Google client only accepts the origins it was set up for. Everything else works without signing in; see [Self-hosting](self-hosting.md) to use your own client. |

## What happens when you download a song

1. The app asks the server for a download and gets an ID back right away; the work continues in the background.
2. The server runs `yt-dlp` to extract the audio (and `ffmpeg` to convert it, for MP3).
3. The app follows progress over Server-Sent Events, falling back to polling if needed.
4. When it's done, the app fetches the file and stores it on the device. From then on it plays offline.
5. The server deletes its copy; a periodic sweep removes anything left behind.

With an account, each device keeps its full library and also records every change in a log that syncs through your account. What you do offline is sent as soon as you're back online, and what you delete on one device disappears on all of them.
