// One Euro filter (Casiez et al. 2012): steady when you are still, quick when you move.
export class OneEuro {
  constructor(minCutoff = 1, beta = .4, dCutoff = 1) { Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0, t: 0 }); }
  next(v, t) {
    if (this.x === null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, t - this.t); this.t = t;
    const k = (fc) => { const r = 2 * Math.PI * fc * dt; return r / (r + 1); };
    this.dx += k(this.dCutoff) * ((v - this.x) / dt - this.dx);
    this.x += k(this.minCutoff + this.beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}
