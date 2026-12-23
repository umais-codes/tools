import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const { ProgramFiles = '', 'ProgramFiles(x86)': ProgramFilesX86 = '' } = process.env;
const BROWSERS = [
  path.join(ProgramFilesX86, 'Microsoft/Edge/Application/msedge.exe'),
  path.join(ProgramFiles, 'Microsoft/Edge/Application/msedge.exe'),
  path.join(ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
];

// Opens the app in a window of its own, without tabs or an address bar.
// Without Edge or Chrome it opens in the default browser.
export function openWindow(address) {
  const browser = BROWSERS.find((file) => fs.existsSync(file));
  const [command, args] = browser
    ? [browser, [`--app=${address}`, '--window-size=1200,860']]
    : ['cmd', ['/c', 'start', '', address]];
  spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
}
