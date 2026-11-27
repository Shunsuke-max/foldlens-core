import { expect, it } from 'vitest';
import { createTeachingSample } from './teachingSamples';
import { predictionProvenance } from './predictionProvenance';
it('distinguishes five samples of one seed, unknown records and matching output contents', () => {
  const result = createTeachingSample('stable');
  result.predictions = result.predictions.map((p, sample) => ({ ...p, seed: '0', sample }));
  expect(predictionProvenance(result)).toMatchObject({ recordCount: 5, knownSeedCount: 1, unknownSeedRecordCount: 0, knownSampleRecordCount: 5 });
  result.predictions.push({ ...result.predictions[0], id: 'copied', seed: undefined, sample: undefined });
  expect(predictionProvenance(result)).toMatchObject({ recordCount: 6, knownSeedCount: 1, unknownSeedRecordCount: 1, knownSampleRecordCount: 5, duplicateOutputGroups: [[result.predictions[0].id, 'copied']] });
});
