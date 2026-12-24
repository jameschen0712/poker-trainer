"""把所有音效與配樂離線渲染成 WAV 並量測。用法: python3 tools/audio-check.py [songs] [sfx] [名稱...]"""
import sys, os, base64, threading, functools, http.server, json
import numpy as np
from scipy import signal
from scipy.io import wavfile
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = '/tmp/audio'; SR = 44100
os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=ROOT))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return s
def kw(x):
    x = signal.lfilter([1.5308412300498355, -2.6509799951536985, 1.1690790799210682], [1, -1.6636551132560204, .7125954280732254], x, axis=0)
    return signal.lfilter([1, -2, 1], [1, -1.9891696736297957, .9891990357870394], x, axis=0)
def lufs(x):
    y = kw(x); n = int(.4 * SR); h = n // 4
    if len(y) < n: return -.691 + 10 * np.log10((y ** 2).mean(0).sum() + 1e-12)
    p = np.array([(y[i:i + n] ** 2).mean(0).sum() for i in range(0, len(y) - n + 1, h)])
    l = -.691 + 10 * np.log10(p + 1e-12); g = p[l > -70]
    if not len(g): return -99
    r = -.691 + 10 * np.log10(g.mean()) - 10
    return -.691 + 10 * np.log10(p[(l > -70) & (l > r)].mean())
db = lambda v: 20 * np.log10(v + 1e-9)
def momentary(x):
    y = (kw(x) ** 2).sum(1); n = int(.1 * SR); c = np.convolve(y, np.ones(n) / n, 'same'); return -.691 + 10 * np.log10(c.max() + 1e-12)
def spec(x):
    f, P = signal.welch(x.mean(1), SR, nperseg=min(8192, len(x)))
    P = P + 1e-20; cen = (f * P).sum() / P.sum(); return cen, 10 * np.log10(P[f > 5000].sum() / P.sum()), 10 * np.log10(P[f < 120].sum() / P.sum())
def silence(x):
    e = np.abs(x).max(1); n = SR // 20; q = e[:len(e) // n * n].reshape(-1, n).max(1) < 1e-3; best = c = 0
    for v in q: c = c + 1 if v else 0; best = max(best, c)
    return best / 20
def chroma(x):
    f, t, Z = signal.stft(x.mean(1), SR, nperseg=16384); m = (np.abs(Z) ** 2).mean(1); c = np.zeros(12)
    for i, a in zip(f, m):
        if 100 < i < 1500: c[int(round(12 * np.log2(i / 440) + 69)) % 12] += a
    return c / c.sum()
SCALES = dict(title=[2,4,5,7,9,10,0,1], alley=[5,7,9,10,0,2,4], rooftop=[6,8,9,11,1,2,4,5], harbor=[0,2,3,5,7,8,10,11], theater=[7,9,10,0,2,3,5,6], cloud=[3,5,7,8,10,0,2,1], boss=[11,1,2,4,6,7,9,10,0], drill=[2,4,6,7,9,11,1])

def run(jobs):
    srv = serve(); res = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page()
        pg.on('pageerror', lambda e: print('PAGEERROR', e)); pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and '404' not in m.text and print('CONSOLE', m.text))
        pg.goto(f'http://127.0.0.1:{srv.server_port}/tools/audio-render.html'); pg.wait_for_function('window.ready')
        for name, j in jobs.items():
            r = pg.evaluate('(j)=>render(j)', j); x = np.frombuffer(base64.b64decode(r['data']), '<f4').reshape(-1, 2)
            wavfile.write(f'{OUT}/{name}.wav', SR, x); res[name] = (x, r['ms'])
        b.close()
    srv.shutdown(); return res
def report(name, x, ms, song=False):
    nan = not np.isfinite(x).all(); c, hi, lo = spec(x)
    s = f"{name:16s} peak {db(np.abs(x).max()):6.1f}  LUFS {lufs(x) if song else momentary(x):6.1f}  cen {c:5.0f}Hz  >5k {hi:6.1f}dB  <120 {lo:6.1f}dB  sil {silence(x):.2f}s"
    if song:
        ch = chroma(x); s += f"  調內 {100 * ch[SCALES[song]].sum():.0f}%  L/R {db(np.sqrt((x[:,0]**2).mean()/(x[:,1]**2).mean())):+.1f}  render {ms:.0f}ms"
    else:
        e = np.abs(x).max(1); on = np.nonzero(e > 10 ** (-50 / 20))[0]; s += f"  dur {(on[-1] - on[0]) / SR if len(on) else 0:.2f}s"
    print(s + ('  NaN!' if nan else ''))
if __name__ == '__main__':
    a = sys.argv[1:]; ids = [i for i in SCALES if i in a] or list(SCALES)
    if not a or 'songs' in a:
        jobs = {f'music-{i}': dict(song=i, sec=60) for i in ids}; jobs.update({f'tense-{i}': dict(song=i, sec=30, tension=1) for i in ids})
        jobs = {k: v for k, v in jobs.items()}
        for k, (x, ms) in run(jobs).items(): report(k, x, ms, k.split('-')[1])
    if not a or 'sfx' in a:
        import re
        names = re.findall(r"'(\w+)'", re.search(r'SFX_NAMES = \[(.*?)\]', open(ROOT + '/js/audio.js').read()).group(1))
        jobs = {f'sfx-{n}': dict(sfx=n, sec=3) for n in names}; jobs['sfx-combo-run'] = dict(sfx='combo', sec=4, times=[.05 + .3 * i for i in range(10)], steps=True)
        for k, (x, ms) in run(jobs).items(): report(k, x, ms)
