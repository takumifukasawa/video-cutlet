import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("録音入力が途切れても次の音の開始位置を保つ", () => {
  const chunks: number[][] = [];
  const scope = {
    currentTime: 0,
    sampleRate: 48000,
    AudioWorkletProcessor: class {
      port = {
        postMessage(chunk: { t: number; l: Float32Array } | null) {
          if (chunk) chunks.push([chunk.t, chunk.l.length]);
        },
      };
    },
    registerProcessor: (_: string, Recorder: any) => new Recorder(),
  };
  const recorder = runInNewContext(
    readFileSync("public/audio.js", "utf8"),
    scope,
  );
  const input = [[new Float32Array(128).fill(1)]];
  recorder.process(input);
  scope.currentTime = 128 / scope.sampleRate;
  recorder.process([[]]);
  scope.currentTime = 1;
  recorder.process(input);
  recorder.port.onmessage();
  expect(chunks).toEqual([
    [0, 128],
    [1, 128],
  ]);
});
