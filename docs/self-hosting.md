# Self-hosting

To try the app on your own computer first, see [Running and developing](development.md).

Before deploying under your own domain, change:

- `ALLOWED_ORIGINS` in `backend/server.py`: the origins allowed to call the API.
- `SERVIDOR` in `frontend/src/config/env.js`: the server the Android app talks to.
- `GOOGLE_CLIENT_ID` in `backend/server.py` and `frontend/src/features/auth.js`, if you want Google sign-in. You need your own client ID with your domain authorised.
- The APK signing key (see [`mobile/README.md`](../mobile/README.md)).

Run it with gunicorn behind a reverse proxy, using **one worker with many threads**: download progress lives in the process's memory, so several workers would lose track of it. Gunicorn runs on Linux and macOS; a Linux server is the usual choice.

```bash
gunicorn --workers 1 --threads 32 --timeout 120 \
    --bind 127.0.0.1:5000 --chdir backend server:app
```

- Bind to `127.0.0.1`, never `0.0.0.0`: the proxy must be the only way in.
- Pass `X-Forwarded-For` and `X-Forwarded-Proto` from the proxy; the server uses them to rate-limit by real client IP.
- The server sends `X-Accel-Buffering: no` for `/api/progress/stream/`, which nginx honours; with another proxy, turn off buffering for that path, or progress only shows up at the end.
- `scripts/servidor/` has the systemd timers used in production: a daily `yt-dlp` update that checks it still extracts audio, and an hourly check of followed playlists. Adjust their paths and host to your server before installing them.
- The DJ's models are optional and live in `scripts/servidor/dj/`: three Docker services with no internet access. The app finds them through `DJ_MODELO_URL`, `DJ_OIDO_URL` and `DJ_VOZ_URL`; without them, typed requests still work with the built-in rules, and the DJ writes instead of talking. The proxy must send `Permissions-Policy: microphone=(self)`.
- Optional: with `SALIDA_MOVIL_PUERTO` set, the Android app can carry its own downloads' YouTube traffic over the phone's connection. The proxy must forward WebSocket requests for `/api/salida/enlace` to that port, which should not be exposed any other way.

To avoid drawing YouTube's attention, downloads are capped at 200 songs per hour per IP address (per account for batch downloads) and 1,000 per hour for the whole server. If YouTube starts asking the server to prove it isn't a bot, new downloads pause for 10 minutes.
