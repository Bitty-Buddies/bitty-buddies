// Lets pets grab other app windows and tug them about (Windows only, Mischief mode).
// Uses koffi to call a few user32 functions. Everything here fails safe: if anything
// goes wrong we simply report "no window" and the pet does something else.
const { screen } = require('electron');

let api = null;
if (process.platform === 'win32') {
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const RECT = koffi.struct('BB_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    api = {
      koffi,
      GetForegroundWindow: user32.func('void *GetForegroundWindow()'),
      GetWindowRect: user32.func('bool GetWindowRect(void *hWnd, _Out_ BB_RECT *rect)'),
      IsWindowVisible: user32.func('bool IsWindowVisible(void *hWnd)'),
      IsIconic: user32.func('bool IsIconic(void *hWnd)'),
      IsZoomed: user32.func('bool IsZoomed(void *hWnd)'),
      GetWindowThreadProcessId: user32.func('uint32 GetWindowThreadProcessId(void *hWnd, _Out_ uint32 *pid)'),
      SetWindowPos: user32.func('bool SetWindowPos(void *hWnd, void *after, int x, int y, int cx, int cy, uint32 flags)'),
      RECT
    };
    // For "react to what you're doing" (1.4): which apps have windows open. Titles and program names stay on this PC.
    const kernel32 = koffi.load('kernel32.dll');
    koffi.proto('bool __stdcall BB_EnumProc(void *hwnd, intptr_t lp)');
    Object.assign(api, {
      EnumWindows: user32.func('bool __stdcall EnumWindows(BB_EnumProc *cb, intptr_t lp)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(void *hWnd, _Out_ uint8_t *buf, int max)'),
      OpenProcess: kernel32.func('void * __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
      QueryFullProcessImageNameW: kernel32.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32 flags, _Out_ uint8_t *buf, _Inout_ uint32 *size)'),
      CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *h)')
    });
  } catch { api = null; }
}

const SWP_NOSIZE = 0x1, SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10;
let held = null; // { hwnd, orig: physical rect, scale }

function rectOf(hwnd) {
  const r = {};
  if (!api.GetWindowRect(hwnd, r)) return null;
  return r;
}

// Finds the window the user is working in, if a pet could reasonably grab it.
// Returns its bounds in overlay (DIP) coordinates, or null.
function pickWindow(overlayBounds, ownPids) {
  if (!api) return null;
  try {
    const hwnd = api.GetForegroundWindow();
    if (!hwnd || !api.IsWindowVisible(hwnd) || api.IsIconic(hwnd) || api.IsZoomed(hwnd)) return null;
    const pid = [0];
    api.GetWindowThreadProcessId(hwnd, pid);
    if (ownPids.includes(pid[0])) return null;
    const r = rectOf(hwnd);
    if (!r) return null;
    const dip = screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
    const wa = overlayBounds;
    // Skip the desktop, taskbar, full-screen apps and tiny popups.
    if (dip.width >= wa.width * 0.95 || dip.height >= wa.height * 0.95) return null;
    if (dip.width < 160 || dip.height < 100) return null;
    // Must be on this screen with its bottom edge visible above the taskbar.
    if (dip.x + dip.width < wa.x + 40 || dip.x > wa.x + wa.width - 40) return null;
    const bottom = dip.y + dip.height;
    if (bottom > wa.y + wa.height - 10 || bottom < wa.y + 60) return null;
    const scale = screen.getDisplayMatching(dip).scaleFactor || 1;
    held = { hwnd, orig: r, scale, last: r, offset: 0 };
    return { x: dip.x - wa.x, y: dip.y - wa.y, width: dip.width, height: dip.height };
  } catch { held = null; return null; }
}

// Moves the grabbed window `dx` DIPs from where it started. Returns false if the
// window has gone, or the user moved it themselves (then we let go).
function moveWindow(dx) {
  if (!api || !held) return false;
  try {
    const now = rectOf(held.hwnd);
    if (!now || now.left !== held.last.left || now.top !== held.last.top) { held = null; return false; }
    const x = held.orig.left + Math.round(dx * held.scale);
    api.SetWindowPos(held.hwnd, null, x, held.orig.top, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    held.last = { ...held.last, left: x, top: held.orig.top };
    return true;
  } catch { held = null; return false; }
}

function release() { held = null; }

// Every visible, titled top-level window: [{ title, exe, path }]. [] if this isn't Windows or anything fails.
function listWindows() {
  if (!api || !api.EnumWindows) return [];
  const out = [], paths = new Map();
  try {
    const title = Buffer.alloc(512);
    api.EnumWindows((hwnd) => {
      try {
        if (out.length >= 300 || !api.IsWindowVisible(hwnd)) return true;
        title.fill(0);
        const n = api.GetWindowTextW(hwnd, title, 256);
        if (n <= 0) return true;
        const pid = [0];
        api.GetWindowThreadProcessId(hwnd, pid);
        if (pid[0] === process.pid) return true;
        let full = paths.get(pid[0]);
        if (full === undefined) {
          full = '';
          const h = api.OpenProcess(0x1000, false, pid[0]);   // PROCESS_QUERY_LIMITED_INFORMATION
          if (h) {
            const buf = Buffer.alloc(1040), size = [520];
            if (api.QueryFullProcessImageNameW(h, 0, buf, size)) full = buf.toString('utf16le', 0, size[0] * 2);
            api.CloseHandle(h);
          }
          paths.set(pid[0], full);
        }
        out.push({ title: title.toString('utf16le', 0, n * 2), path: full, exe: full.split('\\').pop().toLowerCase() });
      } catch { /* skip this one */ }
      return true;
    }, 0);
  } catch { return []; }
  return out;
}

// The window in front right now: its title and program (Bitty Focus uses this to spot distractions).
function foreground() {
  if (!api) return null;
  try {
    const hwnd = api.GetForegroundWindow(); if (!hwnd) return null;
    const title = Buffer.alloc(512); const n = api.GetWindowTextW(hwnd, title, 256);
    const pid = [0]; api.GetWindowThreadProcessId(hwnd, pid);
    if (pid[0] === process.pid) return { title: '', exe: '', own: true };
    let full = '';
    const h = api.OpenProcess(0x1000, false, pid[0]);
    if (h) { const buf = Buffer.alloc(1040), size = [520]; if (api.QueryFullProcessImageNameW(h, 0, buf, size)) full = buf.toString('utf16le', 0, size[0] * 2); api.CloseHandle(h); }
    return { title: n > 0 ? title.toString('utf16le', 0, n * 2) : '', path: full, exe: full.split('\\').pop().toLowerCase() };
  } catch { return null; }
}

module.exports = { supported: () => !!api, pickWindow, moveWindow, release, listWindows, foreground };
