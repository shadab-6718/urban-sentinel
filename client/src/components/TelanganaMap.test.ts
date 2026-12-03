import { describe, expect, it } from 'vitest';
import { createSafeTooltip } from './TelanganaMap';

describe('map tooltip content', () => {
  it('renders source text as text rather than HTML', () => {
    const unsafe = '<img src=x onerror=alert(1)>';
    const tooltip = createSafeTooltip(['Incident', unsafe]);

    expect(tooltip.querySelector('img')).toBeNull();
    expect(tooltip.textContent).toBe(`Incident${unsafe}`);
  });
});
