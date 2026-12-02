import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  isTurnSoundEnabled,
  setTurnSoundEnabled,
  playTurnReadyChime,
} from "@/lib/turnSound";

describe("turnSound", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("defaults to enabled and persists toggle state", () => {
    expect(isTurnSoundEnabled()).toBe(true);
    setTurnSoundEnabled(false);
    expect(isTurnSoundEnabled()).toBe(false);
    setTurnSoundEnabled(true);
    expect(isTurnSoundEnabled()).toBe(true);
  });

  it("does not play chime when sound alerts are disabled", async () => {
    setTurnSoundEnabled(false);
    expect(await playTurnReadyChime()).toBe(false);
  });

  it("plays chime when AudioContext is available and enabled", async () => {
    const startMock = vi.fn();
    const stopMock = vi.fn();
    const connectMock = vi.fn(() => ({ connect: vi.fn() }));

    (window as any).AudioContext = vi.fn(() => ({
      state: "running",
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      createOscillator: () => ({
        type: "sine",
        frequency: { value: 0 },
        connect: connectMock,
        start: startMock,
        stop: stopMock,
      }),
      createGain: () => ({
        gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
        connect: connectMock,
      }),
    }));

    expect(await playTurnReadyChime()).toBe(true);
    expect(startMock).toHaveBeenCalledTimes(6);
  });
});
