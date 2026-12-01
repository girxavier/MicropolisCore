import { describe, expect, it, vi } from 'vitest';
import { MicropolisSimulator, browserCitySaveId } from './MicropolisSimulator';

describe('MicropolisSimulator editor pause lock', () => {
  function createEngine() {
    let funds = 250_000;
    return {
      get totalFunds() { return funds; },
      setFunds: vi.fn((value: number) => { funds = value; }),
      pause: vi.fn(),
      resume: vi.fn(),
      simTick: vi.fn(),
      animateTiles: vi.fn()
    };
  }

  it('keeps time frozen if another caller tries to resume during editing', () => {
    const simulator = new MicropolisSimulator();
    const engine = createEngine();
    simulator.micropolis = engine as never;

    simulator.enterEditorMode();
    expect(simulator.paused).toBe(true);
    expect(engine.totalFunds).toBe(250_000);
    expect(engine.setFunds).not.toHaveBeenCalled();

    simulator.setPaused(false);
    simulator.tick();

    expect(simulator.paused).toBe(true);
    expect(engine.resume).not.toHaveBeenCalled();
    expect(engine.simTick).not.toHaveBeenCalled();
    expect(engine.animateTiles).not.toHaveBeenCalled();

    simulator.exitEditorMode();
    expect(engine.totalFunds).toBe(250_000);
    expect(engine.setFunds).not.toHaveBeenCalled();
    expect(simulator.paused).toBe(false);
    expect(engine.resume).toHaveBeenCalledOnce();
  });

  it('restores a pause that was already active before entering edit mode', () => {
    const simulator = new MicropolisSimulator();
    const engine = createEngine();
    simulator.micropolis = engine as never;

    simulator.setPaused(true);
    simulator.enterEditorMode();
    simulator.exitEditorMode();

    expect(simulator.paused).toBe(true);
    expect(engine.resume).not.toHaveBeenCalled();
    expect(engine.totalFunds).toBe(250_000);
  });
});

describe('browserCitySaveId', () => {
  it('uses a distinct local-save path while remaining stable on repeated saves', () => {
    expect(browserCitySaveId('/cities/orleans.cty')).toBe('orleans-smcity');
    expect(browserCitySaveId('/cities/orleans-smcity.cty')).toBe('orleans-smcity');
    expect(browserCitySaveId('/cities/my-town.cty')).toBe('my-town');
    expect(browserCitySaveId('Orléans')).toBe('orleans-smcity');
  });
});
