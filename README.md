<h1 align="center"><img src="docs/capturas/cabecera.svg" alt="Disco"></h1>

<p align="center">
  Find a song on YouTube, keep it on your device and listen offline.<br>
  A full music player for the browser and Android, free and with no ads.
</p>

<p align="center">
  <a href="https://music.dannarita.com"><b>Open the web app</b></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://github.com/Ten1O0/YouTube-Music-Downloader/releases/latest"><b>Download for Android</b></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="docs/development.md"><b>Run it yourself</b></a>
</p>

<p align="center">
  <a href="https://github.com/Ten1O0/YouTube-Music-Downloader/releases/latest"><img src="https://img.shields.io/github/v/release/Ten1O0/YouTube-Music-Downloader?style=flat-square&label=release&color=FFC421" alt="Latest release"></a>
  <a href="https://github.com/Ten1O0/YouTube-Music-Downloader/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Ten1O0/YouTube-Music-Downloader/ci.yml?branch=main&style=flat-square&label=tests" alt="Test status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-FFC421?style=flat-square" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/capturas/portada.webp" alt="The Home screen on a computer, with the player open on a phone in front of it">
</p>

## At a glance

| | |
|---|---|
| **[Download](#add-music)** | Songs or whole YouTube playlists, as M4A or MP3, with cover art and tags. |
| **[Import](#add-music)** | Bring playlists from Spotify and other services as a CSV file or plain text. |
| **[Listen offline](#listen)** | Queue, synced lyrics, crossfade, even volume and lock-screen controls. |
| **[Radio](#listen)** | When the queue ends, similar songs keep playing. |
| **[DJ](#the-dj)** | Plays your music style by style and takes requests, typed or spoken. |
| **[Playlists](#playlists)** | Your own, automatic ones, and suggestions for each list you make. |
| **[In the car](#in-the-car)** | Large buttons for small screens, plus Bluetooth and Android Auto. |
| **[Your year](#your-year-on-a-record)** | Twelve months of listening drawn as a vinyl record you can share. |
| **[Sync](#account-and-privacy)** | An optional account keeps your library the same on every device. |

Available in English, Spanish, French, German, Portuguese and Chinese.

## Add music

Search by name or paste a YouTube link. You can hear part of a song before deciding, and the app shows roughly how much space it will take.

<p align="center">
  <img src="docs/capturas/anadir.webp" alt="Four phone screens: search results, a playlist with songs still in the cloud, the import review and the playlists page">
</p>

- **M4A** is the default: it is YouTube's own audio, saved without converting it. **MP3** is there for older players.
- A playlist downloads up to 100 songs at once, with a single notification when it finishes.
- Songs you add without downloading stay **in the cloud**. You can play 15 of those a day, or 30 with an account. Downloaded songs have no limit.
- When you import a list, the app looks up each song and puts the doubtful matches first, so you can fix them. The list is saved as a playlist, and you download only what you want.

## Listen

Downloaded songs live on your device and play without a connection. On Android they are ordinary files in `Documents/YTMusic`, so other players can open them too.

<p align="center">
  <img src="docs/capturas/escuchar.webp" alt="Four phone screens: the player, synced lyrics, the play queue and the library">
</p>

- Lyrics follow the song line by line when [LRCLIB](https://lrclib.net) has them.
- Drag songs to reorder the queue. Play them without gaps, or blend one into the next.
- Start a **radio** from any song. It mixes many artists of the same style, and one tap keeps the song you like.
- If YouTube gets a title or an artist wrong, you can correct it.
- The background takes its colours from the cover that is playing.

## The DJ

Press play and the DJ picks a style from what you listen to, plays a few songs and moves on to another. Skip several in a row and it changes sooner.

<p align="center">
  <img src="docs/capturas/dj.webp" alt="The DJ playing on a computer, and its own page on a phone">
</p>

Ask for something by typing or by talking: "some 90s rock", "songs from my gym playlist". Simple requests are understood on your device. Longer ones, and speech, go to two small models on the server, and recordings are never stored. In Spanish, the DJ also talks between styles.

## Playlists

Each list has its own page, with search, sorting, a cover you can change and a button to download whatever is missing. The recommendations beside it come from several of its songs, so one artist doesn't take over.

<p align="center">
  <img src="docs/capturas/lista.webp" alt="A playlist on a computer, with recommended songs on the right">
</p>

*Most played*, *Recently added* and *Not played yet* fill themselves. Home also suggests YouTube playlists based on the artists you listen to, and with an account you can follow one and receive its new songs.

## In the car

On a head unit, or a phone turned sideways, the app switches to a layout with fewer and larger controls. The DJ's microphone is on the first screen, so there is no need to type.

<p align="center">
  <img src="docs/capturas/coche.webp" alt="The Home screen and the player on a car display">
</p>

The Android app also works with Android Auto and with the buttons of a Bluetooth car stereo.

## Your year on a record

Every day you listened becomes a groove, coloured by the artist you played most. The record then tells the story of your year: your song, your artist, your hour of the day and the animal you turned out to be.

<p align="center">
  <img src="docs/capturas/anio.webp" alt="Four screens of the yearly recap: the blank record, the song of the year, the listener's animal and the finished record">
</p>

It appears on Home from December 1 to January 6, and in Settings all year round. You can share it as an image or a video.

## Account and privacy

You don't need an account. Without one, your music and playlists exist only on your device.

If you sign in with Google, your library, playlists, favourites and listening history sync between devices. The server then stores your email, name, profile picture and what you sync. Deleted songs wait 30 days in a trash bin, you can export a backup at any time, and you can delete the account and its data from Settings.

There are no ads and no trackers. A log of downloads, used to measure how much the service is used, is deleted after 90 days. The [privacy policy](https://music.dannarita.com/privacidad) has the details.

## Install

| Device | How |
|---|---|
| **Computer** | Open [music.dannarita.com](https://music.dannarita.com). There is nothing to install. |
| **Android** | Download `ytmusic.apk` from the [latest release](https://github.com/Ten1O0/YouTube-Music-Downloader/releases/latest) and allow the installation when Android asks. New versions install from inside the app. |
| **iPhone and iPad** | Open the web app in Safari and choose *Add to Home Screen*. |

<details>
<summary>Checking the APK signature, or updating from a version before 2.0</summary>

<br>

Version 2.0 changed the signing key, so Android won't install it over an older one. Uninstall the old app once and install the new one. Your data comes back when you sign in, or from a backup.

SHA-256 fingerprint of the signing certificate:

```
07:28:11:95:C2:A9:F3:7A:21:C4:7D:97:14:01:61:9E:28:F1:E2:91:53:C0:AD:D5:91:9D:C1:53:07:89:BA:0F
```

</details>

## For developers

You need Python 3.10+, Node.js 22+ and FFmpeg.

```bash
git clone https://github.com/Ten1O0/YouTube-Music-Downloader.git
cd YouTube-Music-Downloader

python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
npm install && npm run build

export JWT_SECRET="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
python backend/server.py            # http://localhost:5000
```

On macOS, AirPlay often holds port 5000: use `PORT=5001 python backend/server.py`.

```mermaid
graph LR
    WEB["Browser<br/>songs in IndexedDB"] --> API
    APK["Android app<br/>songs in Documents/YTMusic"] --> API
    API["Flask server"] --> YTDLP["yt-dlp + ffmpeg"]
    API --> DB[("SQLite<br/>accounts and sync")]
    API -.-> IA["DJ models<br/>optional"]
```

The interface is plain JavaScript modules built with Vite, with no framework. Capacitor packages the same code as the Android app.

| Read more | |
|---|---|
| [Running and developing](docs/development.md) | Windows steps, tests, building the APK, troubleshooting |
| [Self-hosting](docs/self-hosting.md) | Your own domain, reverse proxy, scheduled tasks, the DJ's models |
| [Android project](mobile/README.md) | Signing and release builds (in Spanish) |
| [Tests](test/README.md) | How the suites are organised (in Spanish) |
| [Design notes](docs/planes/INDEX.md) | The plan behind every change (in Spanish) |

## Good to know

- When YouTube changes something, downloads can fail until [yt-dlp](https://github.com/yt-dlp/yt-dlp) catches up.
- Google Play doesn't allow apps that download from YouTube, so the Android app is only available here.
- This is a personal project, not affiliated with YouTube or Google. Downloading from YouTube may go against its terms or the rights of whoever published the content. Use it only for content you have the right to download.
- It was built with the help of AI coding assistants. Every change was reviewed, tested and decided on by its author.

Released under the [MIT License](LICENSE). The bundled fonts (Inter, Plus Jakarta Sans and [Anybody](https://github.com/Etcetera-Type-Co/Anybody)) use the SIL Open Font License. All artists, songs and covers in the screenshots are made up.
