import { describe, expect, it } from 'vitest';
import { fromYaml, toYaml, YamlParseError } from '../layoutYaml';

describe('layoutYaml lossless JSON <-> YAML roundtrip', () => {
  it('roundtrips a complete Capisco page layout with multi-line SQL, bindings, and nested containers', () => {
    const layout = {
      settings: {
        title: 'Support Ticket Queue',
        canvasMaxWidth: '1440',
        presentationPreset: 'default'
      },
      queries: [
        {
          name: 'openAlerts',
          sql: "SELECT id, severity, amount\nFROM support_alerts\nWHERE status = 'OPEN'\nORDER BY created_at DESC",
          timeoutSeconds: 30,
          autoRun: true
        }
      ],
      containers: [
        {
          id: 'container-1',
          type: 'container',
          layout: 'columns',
          layoutType: 'columns',
          disclosureTitle: 'KPI Summary',
          columnCount: 3,
          columnWidths: '1,1,1',
          minColumnWidth: 200,
          components: [
            {
              id: 'card-1',
              type: 'card',
              column: 0,
              properties: {
                title: 'Open Critical Alerts',
                subtitle: '{{queries.openAlerts.data.length}} open',
                body: 'Line 1\nLine 2\nLine 3',
                color: '#2d72d2',
                showBadge: true,
                threshold: 42.5,
                emptyNote: '',
                nullableField: null,
                tags: ['critical', 'sla', 'yes', 'true', '123'],
                emptyList: [],
                emptyObj: {}
              }
            }
          ]
        }
      ]
    };

    const yaml = toYaml(layout);
    // Multi-line SQL must render as clean YAML block scalar (no \n escapes!)
    expect(yaml).toContain('sql: |-');
    expect(yaml).toContain("FROM support_alerts");
    expect(yaml).not.toContain('\\nFROM support_alerts');

    const parsed = fromYaml(yaml);
    expect(parsed).toEqual(layout);
  });

  it('preserves Capisco {{bindings}} and colon strings without misparsing as YAML objects', () => {
    const doc = {
      label: '{{params.tenantId}} : {{queries.a.data[0].name}}',
      code: '007',
      boolWord: 'no',
      version: '3.2'
    };
    const yaml = toYaml(doc);
    expect(fromYaml(yaml)).toEqual(doc);
  });

  it('losslessly roundtrips indented first lines, trailing blank lines, and CRLF', () => {
    const tricky = {
      indentedSql: '  SELECT id\nFROM alerts',
      trailingTwo: 'alpha\n\n',
      trailingOne: 'beta\n',
      crlf: 'line1\r\nline2',
      whitespaceOnly: '\n\n',
      siblingAfterKeep: 42,
    };
    const yaml = toYaml(tricky);
    expect(yaml).toContain('indentedSql: |2-');
    expect(yaml).toContain('trailingTwo: |+');
    expect(fromYaml(yaml)).toEqual(tricky);
  });

  it('throws YamlParseError with exact line number on malformed indentation', () => {
    const badYaml = 'settings:\n  title: Ok\n    broken: true\n';
    try {
      fromYaml(badYaml);
      expect.unreachable('Should throw YamlParseError');
    } catch (err) {
      expect(err).toBeInstanceOf(YamlParseError);
      expect((err as YamlParseError).line).toBe(3);
    }
  });
});
