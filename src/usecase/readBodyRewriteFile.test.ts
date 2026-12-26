import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MockBodyFileReader } from './ports/mockBodyFileReader';
import { readBodyRewriteFile } from './readBodyRewriteFile';

function recordingReader(bytes = Buffer.from('file')): { reader: MockBodyFileReader; seen: string[] } {
  const seen: string[] = [];
  return {
    seen,
    reader: {
      read: (filePath) => {
        seen.push(filePath);
        return bytes;
      },
    },
  };
}

describe('readBodyRewriteFile', () => {
  it('returns undefined without reading anything when setFile is not set', () => {
    const { reader, seen } = recordingReader();
    expect(readBodyRewriteFile({ set: 'x' }, 'response', { basePath: '/base', fileReader: reader })).toBeUndefined();
    expect(seen).toEqual([]);
  });

  it('reads setFile via the injected reader, resolved against basePath', () => {
    const { reader, seen } = recordingReader(Buffer.from('{"a":1}'));
    const bytes = readBodyRewriteFile({ setFile: 'fixtures/a.json' }, 'response', {
      basePath: '/base',
      fileReader: reader,
    });
    expect(bytes?.toString('utf8')).toBe('{"a":1}');
    expect(seen).toEqual([path.resolve('/base', 'fixtures/a.json')]);
  });

  it('rejects a path outside basePath before reading, naming the field', () => {
    const { reader, seen } = recordingReader();
    expect(() =>
      readBodyRewriteFile({ setFile: '../secret.json' }, 'request', { basePath: '/base', fileReader: reader }),
    ).toThrow(/rewrite\.request\.body\.setFile/);
    expect(seen).toEqual([]);
  });

  it('allows a path outside basePath when allowExternalPaths is set', () => {
    const { reader, seen } = recordingReader();
    readBodyRewriteFile({ setFile: '/elsewhere/a.json' }, 'response', {
      basePath: '/base',
      fileReader: reader,
      allowExternalPaths: true,
    });
    expect(seen).toEqual([path.resolve('/elsewhere/a.json')]);
  });
});
