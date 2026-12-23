# Video Compressor

Compresses videos on this PC with FFmpeg. Nothing is uploaded to the internet.

## Start

Double-click **Video Compressor** on the desktop, or `start.bat` in this folder, or run `npm start` in the terminal. The app opens in its own window (using Edge or Chrome) and is also at http://127.0.0.1:3000.
Starting it again while it is running just opens the window.

A black window opens as well (minimized in the taskbar when you use the desktop icon). **Keep it open:** closing it, or pressing Ctrl+C in it, stops the app and any video being compressed. The app window itself can be closed safely, and the video continues.

The desktop icon is a shortcut to `start.bat`. If this folder is moved or renamed, make a new shortcut: right-click `start.bat`, then Send to > Desktop. Its picture is `src/app/icon.ico`.

Needs Node.js 20.11 or newer and FFmpeg. It uses `D:\VideoStudio\tools\ffmpeg\bin\ffmpeg.exe`, or `ffmpeg` from PATH if that is missing. There are no npm packages to install.

## What it can do

- Compress several videos in a row. Add them with the button or drop them anywhere in the window.
- Presets for common uses. The last settings are remembered.
- Limit the result by quality, percentage or file size.
- Change the format and resolution, and remove the sound.
- Download finished videos or show them in their folder, including those from earlier days.
- Light and dark theme.

## How it works

1. The page sends the video to the local server, which keeps a temporary copy in `uploads/`.
2. FFmpeg compresses it and saves the result in `outputs/`.
3. The temporary copy is deleted. Your original file is never changed.

You need free disk space for a temporary copy of every video in the list, plus the finished videos. Each copy is deleted when its video is done.

## Settings

Optional environment variables:

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port for the page |
| `MAX_UPLOAD_GB` | `4` | Largest video accepted |
| `FFMPEG_PATH` | the VideoStudio copy | Full path to `ffmpeg.exe` |

In the page you choose how much to compress:

- **By quality**: the picture quality stays constant and the size depends on the video.
- **By percentage**: 10% to 90% smaller than the original.
- **To a file size**: a maximum in MB.

For the last two, the app works out the bitrate from the length of the video and tries again if the file comes out too big. If the result looks too rough, choose a lower resolution.

| Format | Good for |
|---|---|
| MP4 (H.264) | Plays almost everywhere |
| MP4 (H.265) | Smaller files at the same quality, for newer devices |
| MOV (H.264) | Apple editing apps |
| MKV (H.264) | Media players such as VLC |
| WebM (VP9) | Websites. The slowest, with no graphics card option |

The quality levels and formats are in `src/features/compression/server/options.js`.

## Files

The code is grouped by feature. Each feature has a `server/` folder (Node.js) and a `client/` folder (the page).

```
server.js             starts the app and connects the features
src/
  features/
    upload/           choosing a video, sending it, the temporary copy
    compression/      options, queue, FFmpeg, progress, cancel
    output/           finished videos: file names, list, download, open folder
  app/                the page itself, its overall flow, and the HTTP server
  shared/             small helpers used by more than one feature
```

Rules that keep it tidy:

- Features do not import each other. `server.js` and `src/app/client/main.js` connect them.
- `shared/` does not import from `features/` or `app/`.
- The colours are variables at the top of `src/shared/client/base.css`. Use those instead of fixed colours, so both themes keep working.
- The browser can only load `.js`, `.css` and `.svg` files that sit directly in a `client/` folder. Name them with lowercase letters and hyphens.
