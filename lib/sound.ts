export const soundKey = "prompting-ground:sound:v1";

export function createSound() {
  let audio: AudioContext | undefined;
  let output: GainNode | undefined;

  function stop() {
    output?.disconnect();
    output = undefined;
  }

  function prepare() {
    try {
      audio ??= new AudioContext({ latencyHint: "interactive" });
      if (audio.state !== "running") void audio.resume().catch(() => {});
    } catch {}
  }

  function tick(bus: GainNode, time: number, final: boolean) {
    const tone = bus.context.createOscillator();
    const gain = bus.context.createGain();
    tone.frequency.value = final ? 520 : 920;
    gain.gain.setValueAtTime(final ? 0.07 : 0.04, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    tone.connect(gain).connect(bus);
    tone.start(time);
    tone.stop(time + 0.05);
  }

  function start() {
    stop();
    prepare();
    if (!audio) return;
    output = audio.createGain();
    output.connect(audio.destination);
    tick(output, audio.currentTime, false);
  }

  async function sync(animation: Animation, offsets: number[]) {
    const context = audio;
    const bus = output;
    if (!context || !bus) return;
    try {
      await animation.ready;
      if (context.state !== "running") await context.resume();
      if (bus !== output || animation.playState !== "running") return;

      // Schedule on the audio clock so a busy main thread cannot bunch up ticks.
      const latency = context.baseLatency + (context.outputLatency || 0);
      const now = context.currentTime;
      const start = now + (Number(animation.startTime) - performance.now()) / 1000 - latency;
      offsets.forEach((ms, i) => {
        const time = start + ms / 1000;
        if (time >= now) tick(bus, time, i === offsets.length - 1);
      });
    } catch {
      // Cancelling a spin can reject animation.ready.
    }
  }

  function close() {
    stop();
    try {
      void audio?.close().catch(() => {});
    } catch {}
    audio = undefined;
  }

  return { prepare, start, sync, stop, close };
}
