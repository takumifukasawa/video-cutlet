class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.n = 0;
    this.l = new Float32Array(4096);
    this.r = this.l.slice();
    this.port.onmessage = () => {
      this.flush();
      this.port.postMessage(null);
    };
  }
  flush() {
    if (this.n)
      this.port.postMessage({
        t: this.t,
        l: this.l.slice(0, this.n),
        r: this.r.slice(0, this.n),
      });
    this.n = 0;
  }
  process([channels]) {
    if (channels.length) {
      // A disconnected input can leave a gap inside a partially filled block.
      if (this.n && Math.round((currentTime - this.t) * sampleRate) !== this.n)
        this.flush();
      if (!this.n) this.t = currentTime;
      this.l.set(channels[0], this.n);
      this.r.set(channels[1] || channels[0], this.n);
      this.n += channels[0].length;
      if (this.n === 4096) this.flush();
    }
    return true;
  }
}
registerProcessor("cutlet", Recorder);
