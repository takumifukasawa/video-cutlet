(() => {
  if (navigator.serviceWorker)
    navigator.serviceWorker.register = async () => ({});
  const taps = new WeakMap(),
    proto = AudioNode.prototype,
    connect = proto.connect;
  for (const method of ["connect", "disconnect"]) {
    const original = proto[method];
    proto[method] = function (...args) {
      const ctx = this.context;
      if (
        args[0] === ctx.destination &&
        ctx instanceof AudioContext &&
        this !== taps.get(ctx)
      ) {
        if (!taps.has(ctx)) {
          const output = ctx.createGain();
          connect.call(output, ctx.destination);
          taps.set(ctx, output);
          window.__tap = { context: ctx, output };
        }
        original.call(this, taps.get(ctx), ...args.slice(1));
        return method === "connect" ? ctx.destination : undefined;
      }
      return original.apply(this, args);
    };
  }
})();
