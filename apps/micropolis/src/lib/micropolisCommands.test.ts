import { describe, expect, it } from 'vitest';
import { commandBus } from './CommandBus';
import { registerMicropolisCommands } from './micropolisCommands';

describe('simulation keyboard shortcuts', () => {
  it('does not bind Space to the tile-rotation cellular automata command', async () => {
    registerMicropolisCommands();
    const result = await commandBus.dispatchShortcut(' ', { source: 'keyboard' });
    expect(result.handled).toBe(false);
    expect(result.message).toContain('No command bound to shortcut');
  });
});
