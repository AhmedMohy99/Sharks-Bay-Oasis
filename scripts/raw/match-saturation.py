# Match overall chroma (saturation) of the developed image to DJI's embedded preview.
import sys, json; sys.path.insert(0, r'D:\SharksBay\pylib')
import numpy as np
base, prev_raw, pw, ph = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
m = json.load(open(base + '.json')); W, H = m['w'], m['h']
img = np.fromfile(base + '.rgb8', dtype=np.uint8).reshape(H, W, 3).astype(np.float32) / 255
prev = np.fromfile(prev_raw, dtype=np.uint8).reshape(ph, pw, 3).astype(np.float32) / 255
Yw = np.array([0.299, 0.587, 0.114], np.float32)
chroma = lambda a: np.abs(a - (a @ Yw)[..., None]).mean()
step = max(1, W // pw)
s = chroma(prev) / chroma(img[::step, ::step]); s = float(np.clip(s, 1.0, 1.6))
Y = (img @ Yw)[..., None]
out = np.clip(Y + s * (img - Y), 0, 1)
np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8).tofile(base + '.sat.rgb8')
print('saturation x', round(s, 3))
