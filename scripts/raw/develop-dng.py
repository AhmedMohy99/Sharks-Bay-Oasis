# Develop a DJI DNG: LibRaw (camera WB, AHD, linear sRGB 16-bit) + the DNG's own GainMap
# (OpcodeList3, vignetting) + tone curve matched to DJI's embedded preview. Writes 8-bit RGB.
import sys, struct, json; sys.path.insert(0, r'D:\SharksBay\pylib')
import numpy as np, rawpy
src, out, prev_raw, pw, ph = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
b = open(src, 'rb').read(); E = '<' if b[:2] == b'II' else '>'
u16 = lambda o: struct.unpack_from(E + 'H', b, o)[0]; u32 = lambda o: struct.unpack_from(E + 'I', b, o)[0]
ops = []
def walk(off):
    n = u16(off)
    for i in range(n):
        e = off + 2 + i * 12; tag, cnt = u16(e), u32(e + 4)
        if tag == 51022: ops.append(b[u32(e + 8):u32(e + 8) + cnt])
        if tag == 330:
            at = u32(e + 8) if cnt > 1 else e + 8
            for k in range(cnt): walk(u32(at + 4 * k))
walk(u32(4))
gm = None
for raw in ops:
    n = struct.unpack_from('>I', raw, 0)[0]; o = 4
    for _ in range(n):
        oid, ver, flags, size = struct.unpack_from('>IIII', raw, o); o += 16; p = raw[o:o + size]; o += size
        if oid == 9:
            top, left, bottom, right, plane, planes, rp, cp, nv, nh = struct.unpack_from('>10I', p, 0)
            sv, sh, ov, oh = struct.unpack_from('>4d', p, 40); mp = struct.unpack_from('>I', p, 72)[0]
            g = np.frombuffer(p, dtype='>f4', count=nv * nh * mp, offset=76).astype(np.float32).reshape(nv, nh, mp)
            gm = dict(area=(top, left, bottom, right), nv=nv, nh=nh, sv=sv, sh=sh, ov=ov, oh=oh, g=g)
            print('GainMap', gm['area'], nv, 'x', nh, 'planes', mp, 'range', g.min().round(3), g.max().round(3))
with rawpy.imread(src) as r:
    lin = r.postprocess(use_camera_wb=True, output_bps=16, no_auto_bright=True, gamma=(1, 1),
                        highlight_mode=rawpy.HighlightMode.Blend, output_color=rawpy.ColorSpace.sRGB,
                        demosaic_algorithm=rawpy.DemosaicAlgorithm.AHD).astype(np.float32) / 65535
H, W = lin.shape[:2]
if gm:
    t, l, bt, rt = gm['area']; AH, AW = bt - t, rt - l
    # map coordinates in normalized image space; sample gains at each row/col (separable bilinear)
    def axis(n, size, origin, spacing):
        x = (np.arange(n) + 0.5) / size
        idx = np.clip((x - origin) / spacing, 0, None)
        return idx
    iy = np.clip(axis(H, AH, gm['ov'], gm['sv']), 0, gm['nv'] - 1); ix = np.clip(axis(W, AW, gm['oh'], gm['sh']), 0, gm['nh'] - 1)
    y0 = np.floor(iy).astype(int); x0 = np.floor(ix).astype(int); y1 = np.minimum(y0 + 1, gm['nv'] - 1); x1 = np.minimum(x0 + 1, gm['nh'] - 1)
    fy = (iy - y0)[:, None]; fx = (ix - x0)[None, :]
    G = gm['g'][..., 0]
    gain = (G[y0][:, x0] * (1 - fy) * (1 - fx) + G[y0][:, x1] * (1 - fy) * fx + G[y1][:, x0] * fy * (1 - fx) + G[y1][:, x1] * fy * fx)
    lin *= gain[..., None]
    print('gain applied: centre', gain[H // 2, W // 2].round(3), 'corner', gain[0, 0].round(3))
prev = np.fromfile(prev_raw, dtype=np.uint8).reshape(ph, pw, 3).astype(np.float32) / 255
s2l = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
l2s = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
Yw = np.array([0.2126, 0.7152, 0.0722], np.float32)
ys = lin @ Yw; step = max(1, W // pw)
plin = s2l(prev)
q = np.linspace(0, 100, 1025); xs = np.percentile(ys[::step, ::step], q); xt = np.percentile(plin @ Yw, q)
xs = np.maximum.accumulate(xs + np.arange(len(xs)) * 1e-9)
outl = lin * (np.interp(ys, xs, xt, right=xt[-1]) / np.maximum(ys, 1e-6))[..., None]
gain = plin.reshape(-1, 3).mean(0) / outl[::step, ::step].reshape(-1, 3).mean(0); gain /= gain @ Yw
outl *= gain
mx = outl.max(-1, keepdims=True); outl *= np.where(mx > 0.9, (0.9 + 0.1 * np.tanh((mx - 0.9) / 0.1)) / np.maximum(mx, 1e-6), 1.0)
np.clip(l2s(np.clip(outl, 0, 1)) * 255 + 0.5, 0, 255).astype(np.uint8).tofile(out + '.rgb8')
json.dump({'w': W, 'h': H}, open(out + '.json', 'w')); print('wb balance', gain.round(3), W, H)
