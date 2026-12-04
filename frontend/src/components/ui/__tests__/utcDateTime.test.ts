import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { exclusiveUTCBound, storedISOToUTCInput, storedISOToZoneInput, utcDateTimeInputProps, utcInputToISO, zoneInputToISO } from '../utcDateTime';

it('UTC selections canonicalize minute, second and millisecond precision without selecting a default date', () => {
  expect(utcInputToISO('2026-10-14T06:00')).toBe('2026-10-14T06:00:00.000Z');
  expect(utcInputToISO('2026-10-14T06:00:13')).toBe('2026-10-14T06:00:13.000Z');
  expect(utcInputToISO('2026-10-14T06:00:13.025')).toBe('2026-10-14T06:00:13.025Z');
  expect(utcInputToISO('2026-10-14T06:00:13.1')).toBe('2026-10-14T06:00:13.100Z');
  expect(utcInputToISO('2026-10-14T06:00:13.01')).toBe('2026-10-14T06:00:13.010Z');
  expect(utcInputToISO('')).toBe('');
  expect(storedISOToUTCInput('')).toBe('');
});
it('explicit stored offsets display UTC and keep DST fold instances distinct', () => {
  expect(storedISOToUTCInput('2026-03-29T03:30:13.025+02:00')).toBe('2026-03-29T01:30:13.025');
  expect(storedISOToUTCInput('2026-10-25T02:30:00+02:00')).toBe('2026-10-25T00:30:00.000');
  expect(storedISOToUTCInput('2026-10-25T02:30:00+01:00')).toBe('2026-10-25T01:30:00.000');
  expect(storedISOToUTCInput('2026-01-01T00:30:00-03:30')).toBe('2026-01-01T04:00:00.000');
});
it('strict UTC calendar conversion rejects invalid, inferred-zone and out-of-range native values', () => {
  for (const value of [
    'not-a-date',
    '2025-02-29T00:00',
    '2026-02-30T00:00',
    '2026-00-01T00:00',
    '2026-01-00T00:00',
    '2026-01-01T24:00',
    '2026-01-01T00:60',
    '2026-01-01T00:00:60',
    '2026-01-01T00:00:00.0001',
    '2026-01-01T00:00Z',
    '2026-01-01T00:00+01:00',
    '0000-01-01T00:00'
  ])
    expect(utcInputToISO(value)).toBe('');
  expect(utcInputToISO('2024-02-29T00:00')).toBe('2024-02-29T00:00:00.000Z');
  expect(utcInputToISO('0001-01-01T00:00')).toBe('0001-01-01T00:00:00.000Z');
  expect(utcInputToISO('0099-12-31T23:59:59.999')).toBe('0099-12-31T23:59:59.999Z');
  for (const value of ['2026-01-01T00:00', '2026-02-30T00:00Z', '2026-01-01T00:00+24:00', '2026-01-01T00:00+01:60'])
    expect(storedISOToUTCInput(value)).toBe('');
});
it('exclusive native bounds preserve one-millisecond ordering across calendar boundaries', () => {
  expect(exclusiveUTCBound('2026-12-31T23:59:59.999Z', 1)).toBe('2027-01-01T00:00:00.000');
  expect(exclusiveUTCBound('2024-03-01T00:00:00.000Z', -1)).toBe('2024-02-29T23:59:59.999');
  expect(exclusiveUTCBound('2026-10-25T02:30:00.025+02:00', 1)).toBe('2026-10-25T00:30:00.026');
  expect(exclusiveUTCBound('0001-01-01T00:00:00Z', -1)).toBeUndefined();
  expect(exclusiveUTCBound('9999-12-31T23:59:59.999Z', 1)).toBeUndefined();
  expect(exclusiveUTCBound('', 1)).toBeUndefined();
});
it('reusable Input props do not mutate existing pins or invent bounds for an empty draft', () => {
  const stored = '2026-10-25T02:30:00.025+02:00';
  expect(utcDateTimeInputProps(stored, { before: '2026-10-25T02:30:00.075+02:00' })).toEqual({
    type: 'datetime-local',
    step: '0.001',
    value: '2026-10-25T00:30:00.025',
    min: undefined,
    max: '2026-10-25T00:30:00.074'
  });
  expect(stored).toBe('2026-10-25T02:30:00.025+02:00');
  expect(utcDateTimeInputProps('')).toEqual({ type: 'datetime-local', step: '0.001', value: '', min: undefined, max: undefined });
});
it('conversion is identical in real Node processes under UTC, Paris, New York and Apia DST settings', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/components/ui/utcDateTime.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const expression = `JSON.stringify([
    exports.utcInputToISO('2026-03-29T02:30:00.025'),
    exports.utcInputToISO('2026-11-01T01:30:00.075'),
    exports.storedISOToUTCInput('2026-10-25T02:30:00.025+02:00'),
    exports.storedISOToUTCInput('2026-10-25T02:30:00.025+01:00'),
    exports.exclusiveUTCBound('2026-12-31T23:59:59.999Z', 1)
  ])`;
  const expected = ['2026-03-29T02:30:00.025Z', '2026-11-01T01:30:00.075Z', '2026-10-25T00:30:00.025', '2026-10-25T01:30:00.025', '2027-01-01T00:00:00.000'];
  for (const timezone of ['UTC', 'Europe/Paris', 'America/New_York', 'Pacific/Apia']) {
    const child = spawnSync(process.execPath, ['-e', `${compiled}\nprocess.stdout.write(${expression});`], {
      env: { ...process.env, TZ: timezone },
      encoding: 'utf8'
    });
    expect(child.status).toBe(0);
    expect(child.stderr).toBe('');
    expect(JSON.parse(child.stdout)).toEqual(expected);
  }
});

it('zone wall clock round-trips to UTC across summer, winter and both DST changes', () => {
  const z = 'Europe/Paris';
  expect(zoneInputToISO('2026-07-01T14:30', z)).toBe('2026-07-01T12:30:00.000Z');
  expect(zoneInputToISO('2026-11-03T09:30', z)).toBe('2026-11-03T08:30:00.000Z');
  expect(storedISOToZoneInput('2026-11-03T08:30:00.000Z', z)).toBe('2026-11-03T09:30');
  expect(storedISOToZoneInput('2026-07-01T12:30:15.250Z', z)).toBe('2026-07-01T14:30:15.250');
  expect(storedISOToZoneInput('2026-07-01T14:30:00+02:00', z)).toBe('2026-07-01T14:30');
  // spring gap: 02:30 does not exist, moves forward to 03:30 CEST; fall: repeated 02:30 is the earlier instant
  expect(zoneInputToISO('2026-03-29T02:30', z)).toBe('2026-03-29T01:30:00.000Z');
  expect(zoneInputToISO('2026-10-25T02:30', z)).toBe('2026-10-25T00:30:00.000Z');
  expect(zoneInputToISO('2026-10-25T03:30', z)).toBe('2026-10-25T02:30:00.000Z');
  expect(zoneInputToISO('', z)).toBe('');
  expect(zoneInputToISO('2026-02-30T10:00', z)).toBe('');
  expect(zoneInputToISO('2026-07-01T14:30', 'Not/AZone')).toBe('');
  expect(storedISOToZoneInput('2026-07-01T12:30:00', z)).toBe('');
});
