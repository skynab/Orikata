import { describe, expect, it } from 'vitest';
import { printing } from './patterns';

const WHITE = '#f6f3ec';

describe('printing patterned paper', () => {
  it('prints only the coloured side on one side, the other keeping its own colour', () => {
    // The crane: coloured front, white back.
    expect(printing('#d94a6a', WHITE, false)).toEqual({ front: '#d94a6a', back: null });
    // Most models: white front, coloured back.
    expect(printing(WHITE, '#3f7cc0', false)).toEqual({ front: null, back: '#3f7cc0' });
  });

  it('prints a white other side on both sides in a paler shade of the coloured side', () => {
    const { front, back } = printing('#d94a6a', WHITE, true);
    expect(front).toBe('#d94a6a');
    expect(back).not.toBe(WHITE);
    // The same hue, most of the way to white: lighter than the front in every channel, still coloured.
    const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    channels(back!).forEach((c, i) => expect(c).toBeGreaterThan(channels(front!)[i]));
    expect(back).toBe('#f0b7c3');
  });

  it('prints a side already coloured in its own colour on both sides', () => {
    expect(printing('#2f8f4e', '#d94a6a', true)).toEqual({ front: '#2f8f4e', back: '#d94a6a' });
    expect(printing('#2f8f4e', '#d94a6a', false)).toEqual({ front: null, back: '#d94a6a' });
  });

  it('leaves paper white on both sides plain either way', () => {
    expect(printing(WHITE, '#ffffff', false)).toEqual({ front: null, back: null });
    expect(printing(WHITE, '#ffffff', true)).toEqual({ front: null, back: null });
  });
});
