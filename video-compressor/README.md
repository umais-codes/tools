# Media Tools

Three tools that do all their work on this PC. Nothing is uploaded to the internet, and after the setup the app also works without it.

- **Compress videos**
- **Compress images**
- **Remove background** from images

## Start

Double-click **Video Compressor** on the desktop, or `start.bat` in this folder, or run `npm start` in the terminal. The app opens in its own window (using Edge or Chrome) and is also at http://127.0.0.1:3000.
Starting it again while it is running just opens the window.

A black window opens as well (minimized in the taskbar when you use the desktop icon). **Keep it open:** closing it, or pressing Ctrl+C in it, stops the app and any work in progress. The app window itself can be closed safely, and the work continues.

The desktop icon is a shortcut to `start.bat`. If this folder is moved or renamed, make a new shortcut: right-click `start.bat`, then Send to > Desktop. Its picture is `src/app/icon.ico`.

Needs Node.js 20.11 or newer and FFmpeg. It uses `D:\VideoStudio\tools\ffmpeg\bin\ffmpeg.exe`, or `ffmpeg` from PATH if that is missing. Without FFmpeg only the image tools work, and they cannot open HEIC and BMP.

### Setup on another PC

Double-click `setup.bat` once. It needs the internet to download two packages (sharp and onnxruntime-node) and the model that finds the subject of a picture (412 MB, saved in `models/`). If it is interrupted, run it again and it continues. Until then only the video compressor works.

## What it can do

- Work on several files in a row. Add them with the button or drop them anywhere in the window. A file goes to the tool it fits.
- Presets for common uses. The last settings are remembered.
- Limit a compressed video or image by quality, percentage or file size.
- Videos: change the format and resolution, and remove the sound.
- Images: change the format and dimensions, and remove the location and camera details.
- Remove background: transparent or a new colour, at the full size of the original or trimmed to the subject.
- Compare a finished image with its original.
- Download finished files or show them in their folder, including those from earlier days.
- Light and dark theme.

## How it works

1. The page sends the file to the local server, which keeps a temporary copy in `uploads/`.
2. FFmpeg compresses videos, sharp compresses images, and the BEN3 model finds the subject to remove the background around it. The result is saved in `outputs/`.
3. The temporary copy is deleted. Your original file is never changed.

Each tool works on one file at a time, and the tools work next to each other, so an image does not wait for a long video. Image work runs in a separate process that closes after a minute without work, which frees its memory.

You need free disk space for a temporary copy of every file in the list, plus the finished files. Each copy is deleted when its file is done.

## Settings

Optional environment variables:

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port for the page |
| `MAX_UPLOAD_GB` | `4` | Largest video accepted |
| `FFMPEG_PATH` | the VideoStudio copy | Full path to `ffmpeg.exe` |

Images can be up to 200 MB. For removing the background they can have up to 50 megapixels.

In the page you choose how much to compress:

- **By quality**: the picture quality stays constant and the size depends on the file.
- **By percentage**: 10% to 90% smaller than the original.
- **To a file size**: a maximum in MB for videos and in KB for images.

### Videos

For a percentage or file size, the app works out the bitrate from the length of the video and tries again if the file comes out too big. If the result looks too rough, choose a lower resolution.

| Format | Good for |
|---|---|
| MP4 (H.264) | Plays almost everywhere |
| MP4 (H.265) | Smaller files at the same quality, for newer devices |
| MOV (H.264) | Apple editing apps |
| MKV (H.264) | Media players such as VLC |
| WebM (VP9) | Websites. The slowest, with no graphics card option |

The quality levels and formats are in `src/features/compression/server/options.js`.

### Images

For a percentage or file size, the app looks for the best quality that fits. If that would look bad, it also makes the picture smaller and says so.

| Format | Good for |
|---|---|
| JPEG | Photos. Opens everywhere |
| WebP | Websites. Smaller than JPEG and can be transparent |
| AVIF | The smallest files. Older programs cannot open it |
| PNG | Logos and screenshots. Large for photos |

It opens JPEG, PNG, WebP, AVIF, HEIC, TIFF, GIF and BMP. An animation is kept when the result is WebP. The quality levels are in `src/features/image-compression/server/options.js`.

### Remove background

| Detail | Time per picture | Free memory needed |
|---|---|---|
| Fast | 10 to 15 seconds | about 1.7 GB |
| Standard | 20 to 30 seconds | about 2.1 GB |
| Best | 50 to 90 seconds | about 3 GB |

Measured on this PC with photos of 12 to 17 megapixels. It takes longer while other programs are busy. If there is too little free memory, the app says so instead of slowing down the PC. Glass, very fine hair and objects with the same colour as the background are difficult for any model, so check the result with Compare.

## Files

The code is grouped by feature. Each feature has a `server/` folder (Node.js) and a `client/` folder (the page).

```
server.js             starts the app and connects the features
src/
  features/
    upload/           dropping files, sending them, the temporary copy
    compression/      videos: options, FFmpeg, progress
    image-compression/   images: options, sharp, search for a file size
    background-removal/  the model, cutting out, cleaning the edges
    output/           finished files: file names, list, download, open folder
  app/                the page itself, the flow of a tool, and the HTTP server
  shared/             parts used by more than one feature, such as the queue and the settings form
setup.bat, setup.js   the one-time download for the image tools
licences/             the terms of the model
```

Rules that keep it tidy:

- Features do not import each other. `server.js` and the files in `src/app/client/` connect them.
- Only a `worker.js`, and the files it loads, may import npm packages. The server itself must start without them.
- onnxruntime sends usage statistics to Microsoft by default. `background-removal/server/index.js` turns that off with `ORT_DISABLE_TELEMETRY`. Check this again after an update of the package.
- `shared/` does not import from `features/` or `app/`.
- The colours are variables at the top of `src/shared/client/base.css`. Use those instead of fixed colours, so both themes keep working.
- The browser can only load `.js`, `.css` and `.svg` files that sit directly in a `client/` folder. Name them with lowercase letters and hyphens.

## Licences

The background remover uses the [BEN3](https://huggingface.co/PramaLLC/BEN3) model by Prama LLC, under the MIT licence. It is built with DINOv3 by Meta, so the DINOv3 License applies too. Both allow commercial use. The DINOv3 License does not allow military, nuclear, espionage or weapons use, and its text must be included when the model is given to someone else. Both texts are in `licences/`.

sharp is under the Apache 2.0 licence, and its libvips library under the LGPL. onnxruntime-node is under the MIT licence.
