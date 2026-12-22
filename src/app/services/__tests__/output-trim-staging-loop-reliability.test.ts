import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runOutputTrimStagingLoop } from '../output-trim-staging-loop';
import { measureBufferLoudness, buildExportQualityReport } from '../../utils/measure-buffer-loudness';
import { measureBufferTruePeak } from '../../utils/measure-buffer-true-peak';

vi.mock('../../utils/measure-buffer-loudness', () => ({
  measureBufferLoudness: vi.fn(),
  buildExportQualityReport: vi.fn(),
}));
vi.mock('../../utils/measure-buffer-true-peak', () => ({
  measureBufferTruePeak: vi.fn(),
}));

describe('output-trim staging reliability', () => {
  const buffer = {} as AudioBuffer;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(measureBufferLoudness).mockResolvedValue({ integrated: -18 } as Awaited<ReturnType<typeof measureBufferLoudness>>);
    vi.mocked(measureBufferTruePeak).mockResolvedValue({ truePeakDBTP: -6 } as Awaited<ReturnType<typeof measureBufferTruePeak>>);
    vi.mocked(buildExportQualityReport).mockReturnValue({ integratedLUFS: -18, truePeakDBTP: -6, onTarget: false } as ReturnType<typeof buildExportQualityReport>);
  });

  it('returns the trim actually rendered when the pass budget is exhausted', async () => {
    const renderWithTrim = vi.fn(async (_trim: number) => buffer);
    const result = await runOutputTrimStagingLoop({
      initialOutputTrimDB: 0, targetLUFS: -14, ceilingDBTP: -1,
      maxIterations: 2, renderWithTrim,
    });
    expect(renderWithTrim).toHaveBeenCalledTimes(2);
    expect(result.outputTrimDB).toBe(renderWithTrim.mock.calls[1][0]);
    expect(result.outputTrimDB).toBeCloseTo(0.5);
    expect(result.buffer).toBe(buffer);
  });

  it('does not start meter work after a preview has been superseded', async () => {
    let current = true;
    const renderWithTrim = vi.fn(async (_trim: number) => {
      current = false;
      return buffer;
    });
    await expect(runOutputTrimStagingLoop({
      targetLUFS: -14, ceilingDBTP: -1, renderWithTrim, isCurrent: () => current,
    })).rejects.toThrow('Render superseded');
    expect(renderWithTrim).toHaveBeenCalledTimes(1);
    expect(measureBufferLoudness).not.toHaveBeenCalled();
    expect(measureBufferTruePeak).not.toHaveBeenCalled();
  });
});
