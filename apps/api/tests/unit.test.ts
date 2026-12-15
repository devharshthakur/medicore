import { describe, expect, it } from 'vitest';

import { flagResult, resolveRange } from '../server/services/lab.ts';
import { validateUploadFile } from '../server/utils/storage.ts';

describe('lab reference ranges', () => {
  const item = {
    referenceMinMale: 13,
    referenceMaxMale: 17.5,
    referenceMinFemale: 12,
    referenceMaxFemale: 15.5,
  };

  it('uses sex-specific ranges', () => {
    expect(resolveRange('male', item)).toEqual({ min: 13, max: 17.5 });
    expect(resolveRange('female', item)).toEqual({ min: 12, max: 15.5 });
  });

  it('flags low and high values', () => {
    const range = resolveRange('male', item);
    expect(flagResult(10, range)).toBe('low');
    expect(flagResult(20, range)).toBe('high');
    expect(flagResult(15, range)).toBe('normal');
    expect(flagResult(null, range)).toBeNull();
  });
});

describe('upload validation', () => {
  it('accepts PDFs under the size limit', () => {
    expect(
      validateUploadFile({
        name: 'report.pdf',
        type: 'application/pdf',
        size: 1024,
      }),
    ).toEqual({ extension: 'pdf' });
  });

  it('rejects executables and oversized files', () => {
    expect(() =>
      validateUploadFile({
        name: 'evil.exe',
        type: 'application/octet-stream',
        size: 10,
      }),
    ).toThrow();
    expect(() =>
      validateUploadFile({
        name: 'big.pdf',
        type: 'application/pdf',
        size: 21 * 1024 * 1024,
      }),
    ).toThrow();
    expect(() =>
      validateUploadFile({ name: 'notes.txt', type: 'text/plain', size: 10 }),
    ).toThrow();
  });
});
