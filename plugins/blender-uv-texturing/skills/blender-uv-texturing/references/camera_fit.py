"""Match a render camera to a concept image from point correspondences (reference section 21, SKILL.md rule 47).
Coconut Post, 2026-12. Pure numpy/stdlib: run with any python, feed it measured data.

    P3 = Nx3 world points (object centres of recognisable parts, from bpy), P2 = Nx2 pixel positions read off the concept
    (draw a 100 px grid on the image and read the landmarks), T0 = scene centre, image W x H (principal point starts at the middle).
    p, rms = fit(P3, P2, T0, list(range(len(P3))), p0)        # p = [az_deg, el_deg, log(dist), log(focal_px), u0, v0]
Then in Blender: camera at T0 + d*dist, look at T0, lens_mm = focal_px * 36 / W_px (sensor 36 mm), shift_x = (u0 - W/2)/W,
shift_y = (H/2 - v0)/W. Use >= 9 points spread over the image, then leave-one-out (drop each point, refit): az/el must stay within ~2 deg.
Seed with several (az, el, focal) starts and keep the lowest rms. Landmarks that are 3D-ambiguous (a part CENTRE vs its visible
tip) give the 10-20 px rms you should expect; Coconut Post: rms 12.8 px on a 1254 px image, az 32.7, el 20.8, f 3070 px = 88 mm.
"""
import numpy as np


def project(p, P3, T0):
    az, el, ld, lf, u0, v0 = p[:6]; dist = np.exp(ld); f = np.exp(lf); a, e = np.radians(az), np.radians(el)
    d = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)]); C = np.asarray(T0) + d * dist
    fw = -d; rt = np.cross(fw, [0, 0, 1.0]); rt /= np.linalg.norm(rt); u = np.cross(rt, fw); X = np.asarray(P3) - C
    x, y, z = X @ rt, X @ u, X @ fw
    return np.stack([u0 + f * x / z, v0 - f * y / z], 1)


def fit(P3, P2, T0, idx, p0, iters=300):
    P3 = np.asarray(P3)[idx]; P2 = np.asarray(P2, float)[idx]; p = np.array(p0, float); lam = 1e-2
    res = lambda q: (project(q, P3, T0) - P2).ravel()
    for _ in range(iters):
        r = res(p); J = np.zeros((len(r), len(p)))
        for k in range(len(p)):
            q = p.copy(); h = 1e-4 * max(1, abs(p[k])); q[k] += h; J[:, k] = (res(q) - r) / h
        try:
            dp = -np.linalg.solve(J.T @ J + lam * np.eye(len(p)), J.T @ r)
        except np.linalg.LinAlgError:
            break
        pn = p + dp
        if np.sum(res(pn) ** 2) < np.sum(r ** 2):
            p = pn; lam = max(lam / 3, 1e-9)
        else:
            lam *= 4
    return p, float(np.sqrt(np.mean(res(p) ** 2)))
