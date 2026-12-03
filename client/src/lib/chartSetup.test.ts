import { Chart as ChartJS } from 'chart.js';
import { describe, expect, it } from 'vitest';
import './chartSetup';

describe('shared Chart.js setup', () => {
  it('registers scales for lazily loaded chart pages', () => {
    expect(() => ChartJS.registry.getScale('category')).not.toThrow();
    expect(() => ChartJS.registry.getScale('linear')).not.toThrow();
  });
});
