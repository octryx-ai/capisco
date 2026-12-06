import type { IconSet } from '../../icons/builtinIcons';
import type { GraphStyleName } from './graphPresets';
import type { VizTheme } from '../../viz/theme';
import type { MappingItemDto } from '../../services/MappingListService';
import type { TFunc } from '../../../utils/translateFunction';
import { readableReferenceColor } from '../../utils/referencePresentation';
import { graphGroupSlot, graphGroupReference } from './graphGroups';
import { useCallback, useMemo, useRef } from 'react';
import { resolveI18n } from '../../utils/textResolve';
import { seriesColor, sequentialStep } from '../../viz/theme';
import { GraphData, GraphNode, graphGroups, nodeCaption } from './graphModel';
import { nodeBaseSizes, nodeSizeScale } from './graphNodeSizing';
import { flagIconUrl, iconGlyph, iconUrl } from '../../icons/iconLibrary';
import { builtinIconInfo } from '../../icons/builtinIcons';
import { countryAlpha2 } from '../../components/country/CountryValue';
import {
  BadgeKind,
  edgeCaption,
  edgeColor,
  edgeColorValue,
  glowUrl,
  highlightColor,
  mappingOrder,
  nodeBadge,
  nodeIconCandidates,
  nodeLayers,
  parseMapping,
  pickIcon,
  safeColor
} from './graphVisuals';
import {
  CARD_SIZE,
  accentColor,
  cardUrl,
  edgeBends,
  edgeInk,
  fillTone,
  presetLayers,
  radialRings,
  roundFlagSvg,
  countBadgeSvg,
  statusLevel,
  statusMarkSvg,
  statusTone,
  strokeTone,
  textChipSvg
} from './graphPresets';
import { GraphViewerState } from './GraphControls';
import { bundleLabelFor, fillBundleLabel, parseBundleLabel } from './graphBundles';
import { isOn } from './graphViewOptions';
import { edgeColorsWithCategories } from './graphCategoryColors';
import { cachedPicture, type ElementLook } from './graphElementLook';
import { captionOptions } from './graphStyle';

interface UseGraphAppearanceOptions {
  graph: GraphData;
  groupReferences: MappingItemDto[];
  props: Record<string, any>;
  theme: VizTheme;
  preset: GraphStyleName;
  iconItems: MappingItemDto[];
  typeLabel: (group?: string) => string;
  t: TFunc;
  layoutName: string;
  viewer: GraphViewerState;
  focus: Set<string>;
  iconSet: IconSet;
  edgeColorItems: MappingItemDto[];
  iconVersion: number;
}

export function useGraphAppearance({
  graph,
  groupReferences,
  props,
  theme,
  preset,
  iconItems,
  typeLabel,
  t,
  layoutName,
  viewer,
  focus,
  iconSet,
  edgeColorItems,
  iconVersion
}: UseGraphAppearanceOptions) {
  const groups = useMemo(() => graphGroups(graph.nodes), [graph.nodes]);
  const baseSizes = useMemo(() => nodeBaseSizes(graph.nodes, nodeSizeScale(props.sizeScale)), [graph.nodes, props.sizeScale]);
  const maxWeight = useMemo(() => graph.edges.reduce((m, e) => Math.max(m, e.weight ?? 1), 0), [graph.edges]);

  const nodeColors = useMemo(() => parseMapping(props.nodeColors), [props.nodeColors]);

  /** Colour of a group: the inline nodeColors entry, the reference list, otherwise a fixed slot by alphabetical position. */
  const groupColor = useCallback(
    (group?: string) => {
      const inline = group ? safeColor(nodeColors[group.trim().toLowerCase()]) : undefined;
      if (inline) return inline;
      const reference = group ? graphGroupReference(group, groupReferences) : null;
      const slot = group ? (props.edgeMode === 'evidence' ? graphGroupSlot(group, theme.categorical.length) : Math.max(0, groups.indexOf(group))) : 0;
      const color = reference?.color || seriesColor(theme, slot);
      return props.groupReferenceListId ? readableReferenceColor(color, theme.surface, 3) : color;
    },
    [groups, groupReferences, props.groupReferenceListId, props.edgeMode, theme, nodeColors]
  );

  // ------------------------------------------------------------------ Looks

  const iconRules = useMemo(
    () => ({
      // The styles outline, solid and card draw a glyph in every node unless icons are switched off explicitly
      enabled: isOn(props.nodeIcons, preset !== 'classic'),
      mapping: parseMapping(props.iconMapping),
      items: iconItems,
      typeIcons: parseMapping(props.typeIcons),
      groupItems: groupReferences,
      defaultIcon: String(props.defaultIcon || '').trim() || undefined
    }),
    [props.nodeIcons, preset, props.iconMapping, iconItems, props.typeIcons, groupReferences, props.defaultIcon]
  );
  const badgeKind: BadgeKind = props.badgeKind === 'text' || props.badgeKind === 'icon' ? props.badgeKind : 'flag';
  const highlightMap = useMemo(() => parseMapping(props.highlightColors), [props.highlightColors]);
  const highlightDefault = safeColor(props.highlightColor) || theme.status.critical;
  // The old glow only on request (highlightEffect = 'glow', classic style); otherwise a ring in the status colour
  const glowOn = preset === 'classic' && props.highlightEffect === 'glow';
  const focusColor = safeColor(props.focusColor) || (preset === 'classic' ? theme.categorical[0] : accentColor(theme));
  // A focus node whose type has a nodeColors entry keeps that colour for its ring (as the legend shows it)
  const typedFocus = useCallback(
    (group: string | undefined, drawn: string) =>
      !safeColor(props.focusColor) && group && safeColor(nodeColors[group.trim().toLowerCase()]) ? drawn : focusColor,
    [props.focusColor, nodeColors, focusColor]
  );
  // The same category is one colour on nodes and on edges (see graphCategoryColors).
  const edgeColors = useMemo(
    () => edgeColorsWithCategories(parseMapping(props.edgeColors), edgeColorItems, [...groups, ...Object.keys(nodeColors)], groupColor),
    [props.edgeColors, edgeColorItems, groups, nodeColors, groupColor]
  );
  const edgeOrder = useMemo(() => mappingOrder(props.edgeColors), [props.edgeColors]);

  /** "+12 other accounts" - the type in the page's words; bundleLabel (text or t:key with {{count}}) for a real plural. */
  const bundleLabels = useMemo(() => parseBundleLabel(props.bundleLabel), [props.bundleLabel]);
  const bundleCaption = useCallback(
    (n: GraphNode) => {
      const count = n.bundle?.count ?? 0;
      const type = typeLabel(n.group);
      const custom = bundleLabelFor(bundleLabels, n.group);
      if (custom) return fillBundleLabel(resolveI18n(custom, t, undefined, { count, type }), count, type);
      return t('widget.graph.bundleLabel', { defaultValue: '+{{count}} {{type}}', count, type });
    },
    [t, typeLabel, bundleLabels]
  );

  /** Data and classes of every element as it should look now. */
  const fitGrowth = viewer.fitGrowth ?? 1;
  const looks = useMemo(() => {
    const grow = viewer.nodeScale * fitGrowth;
    const nodes = new Map<string, ElementLook>();
    const edges = new Map<string, ElementLook>();
    const rings =
      layoutName === 'radial' || viewer.layout === 'radial'
        ? radialRings(
            graph.nodes.map(n => n.id),
            graph.edges,
            focus
          )
        : null;
    const mapped = Object.keys(highlightMap).length > 0;
    graph.nodes.forEach(n => {
      const color = groupColor(n.group);
      const base = baseSizes.get(n.id) ?? 18;
      const ring = rings ? { ring: rings.get(n.id) ?? 0 } : {};
      if (preset === 'classic') {
        const icon = pickIcon(nodeIconCandidates(n, iconRules), (key, c) => iconUrl(key, c || color, iconSet), color);
        const statusColor = highlightColor(n, highlightMap, highlightDefault);
        // Flags are round chips in every style - never the rectangle over the icon
        const roundFlag = (code: unknown) => {
          const flag = flagIconUrl(code);
          return flag ? cachedPicture(`flag|${flag.length}|${flag.slice(-48)}|${theme.surface}`, () => roundFlagSvg(flag, theme.surface, theme.grid)) : null;
        };
        const badge = n.bundle
          ? cachedPicture(`bundle|${n.bundle.count}|${color}|${theme.surface}`, () => countBadgeSvg(n.bundle!.count, color, theme.surface))
          : nodeBadge(n, badgeKind, { flagUrl: roundFlag, iconUrl: key => iconUrl(key, color, iconSet) });
        const layers = nodeLayers(glowOn && statusColor ? glowUrl(statusColor, !!icon) : null, icon?.url || null, badge);
        const size = Math.round((icon ? Math.max(base + 8, 34) : base) * grow * (layers?.box ?? 1));
        nodes.set(n.id, {
          data: {
            color,
            size,
            focusColor: typedFocus(n.group, color),
            glow: glowOn && statusColor ? statusColor : '',
            statusColor: statusColor || '',
            ...ring,
            ...(n.bundle ? { label: bundleCaption(n) } : {}),
            ...(layers ? { bgImages: layers.images, bgW: layers.widths, bgH: layers.heights, bgX: layers.xs, bgY: layers.ys } : {})
          },
          image: !!layers,
          icon: !!icon,
          focus: focus.has(n.id),
          glow: glowOn && !!statusColor && !icon,
          status: !glowOn && !!statusColor,
          bundle: !!n.bundle
        });
        return;
      }
      // outline / solid / card: the type colour toned down, a line glyph, status as ring + mark, flags round
      const mode = theme.mode;
      const tone = preset === 'solid' ? fillTone(color, mode) : strokeTone(color, mode);
      const ink = preset === 'solid' ? '#ffffff' : tone;
      const candidates = nodeIconCandidates(n, iconRules);
      let glyph: { url: string; kind: 'glyph' | 'picture' } | null = null;
      for (const c of candidates) {
        glyph = iconGlyph(c.key, ink, iconSet);
        if (glyph) break;
      }
      const active = highlightColor(n, highlightMap, highlightDefault);
      const level = active ? statusLevel(String(n.attrs?.highlight ?? ''), mapped ? active : undefined) : null;
      const statusColor = active && level ? (mapped ? active : statusTone(level, theme, highlightDefault)) : '';
      const mark = level ? cachedPicture(`mark|${level}|${statusColor}|${theme.surface}`, () => statusMarkSvg(level, statusColor, theme.surface)) : null;
      const badgeValue = String(n.attrs?.badge ?? '').trim();
      const flag = badgeKind === 'flag' && badgeValue ? flagIconUrl(badgeValue) : null;
      const round = flag ? cachedPicture(`flag|${flag.length}|${flag.slice(-48)}|${theme.surface}`, () => roundFlagSvg(flag, theme.surface, theme.grid)) : null;
      // A bundle carries its count as the chip
      const chip = n.bundle
        ? cachedPicture(`bundle|${n.bundle.count}|${tone}|${theme.surface}`, () => countBadgeSvg(n.bundle!.count, tone, theme.surface))
        : round ||
          (badgeKind === 'text' && badgeValue ? cachedPicture(`chip|${badgeValue}|${theme.mode}`, () => textChipSvg(badgeValue, theme)) : null) ||
          (badgeKind === 'icon' && badgeValue ? iconUrl(badgeValue, tone, iconSet) : null);
      const isFocus = focus.has(n.id);
      const status = !!statusColor;
      const badge = !n.bundle && badgeKind !== 'icon' && badgeValue ? badgeValue : undefined;
      if (preset === 'card') {
        const w = Math.round(CARD_SIZE.width * grow);
        const h = Math.round(CARD_SIZE.height * grow);
        const reference = n.group ? graphGroupReference(n.group, groupReferences) : null;
        const category = builtinIconInfo(String(n.attrs?.icon ?? ''));
        const sub =
          category?.group === 'category'
            ? t(`iconLibrary.builtin.${String(n.attrs?.icon).trim().toLowerCase()}`, { defaultValue: category.label })
            : reference
              ? reference.controlled
                ? resolveI18n(reference.label, t)
                : String(n.group)
              : '';
        const code = badgeKind === 'flag' ? countryAlpha2(badgeValue) || '' : badgeKind === 'text' ? badgeValue.slice(0, 6) : '';
        const url = n.bundle
          ? cardUrl({
              width: CARD_SIZE.width,
              height: CARD_SIZE.height,
              name: bundleCaption(n),
              sub: t('widget.graph.bundleSub', { defaultValue: 'click to open' }),
              icon: glyph,
              color: tone,
              flag: null,
              code: '',
              mark,
              theme
            })
          : cardUrl({ width: CARD_SIZE.width, height: CARD_SIZE.height, name: nodeCaption(n), sub, icon: glyph, color: tone, flag: round, code, mark, theme });
        nodes.set(n.id, {
          data: {
            color: tone,
            size: w,
            w,
            h,
            statusColor,
            focusColor: typedFocus(n.group, strokeTone(color, mode)),
            ...ring,
            bgImages: [url],
            bgW: ['100%'],
            bgH: ['100%'],
            bgX: ['50%'],
            bgY: ['50%'],
            ...(n.bundle ? { label: bundleCaption(n) } : {})
          },
          image: true,
          icon: false,
          focus: isFocus,
          status,
          badge,
          bundle: !!n.bundle
        });
        return;
      }
      // A bundle: the count where the status mark sits (upper right), its status mark - if any - lower right
      const layers = n.bundle ? presetLayers(glyph, mark, chip, true) : presetLayers(glyph, chip, mark, badgeKind !== 'text');
      const size = Math.round(Math.max(base + 10, 34) * grow * (isFocus ? 1.3 : n.bundle ? 1.15 : 1));
      nodes.set(n.id, {
        data: {
          color: tone,
          size,
          statusColor,
          focusColor: typedFocus(n.group, strokeTone(color, mode)),
          ...ring,
          ...(n.bundle ? { label: bundleCaption(n) } : {}),
          ...(layers ? { bgImages: layers.images, bgW: layers.widths, bgH: layers.heights, bgX: layers.xs, bgY: layers.ys } : {})
        },
        image: !!layers,
        icon: false,
        focus: isFocus,
        status,
        badge,
        bundle: !!n.bundle
      });
    });
    const bends = preset === 'classic' ? null : edgeBends(graph.edges);
    graph.edges.forEach(e => {
      const outcome = props.edgeColorField ? edgeColor(e, edgeColors, edgeOrder, edgeColorItems) : undefined;
      const share = maxWeight > 0 ? (e.weight ?? 1) / maxWeight : 0;
      const label = edgeCaption(e, props.edgeLabelFormat, props.edgeCurrency || undefined);
      if (preset === 'classic') {
        edges.set(e.id, {
          data: {
            label,
            // Edge colour from the mapping, else sequential by weight - one hue
            color: outcome || sequentialStep(theme, share),
            width: 1 + Math.min(4, Math.sqrt((e.weight ?? 1) / Math.max(1, maxWeight)) * 4)
          },
          image: false,
          icon: false,
          focus: false
        });
        return;
      }
      // Neutral line; the outcome shows in the arrow head and the caption pill. A good outcome
      // (approved) only colours its arrow - the pills that stand out are the ones that need a look.
      const neutral = edgeInk(theme);
      const values = e.colorValues || [];
      const loud = !!outcome && statusLevel(edgeColorValue(values, edgeOrder) ?? '', outcome) !== 'good';
      edges.set(e.id, {
        data: {
          label,
          color: outcome || neutral,
          arrow: outcome || neutral,
          pill: loud ? outcome : theme.grid,
          labelInk: loud ? strokeTone(outcome!, theme.mode) : theme.ink.secondary,
          bend: bends?.get(e.id) ?? 18,
          // card: width carries the amount; outline/solid: a quiet hint of it
          width: preset === 'card' ? 1 + Math.sqrt(share) * 3 : 1.1 + Math.sqrt(share) * 1.4
        },
        image: false,
        icon: false,
        focus: false
      });
    });
    return { nodes, edges };
    // iconVersion: uploaded icons / rendered glyphs / flags arrived
  }, [
    graph,
    groupColor,
    iconRules,
    highlightMap,
    highlightDefault,
    badgeKind,
    baseSizes,
    maxWeight,
    viewer.nodeScale,
    fitGrowth,
    viewer.layout,
    focus,
    props.edgeColorField,
    edgeColors,
    edgeOrder,
    edgeColorItems,
    props.edgeLabelFormat,
    props.edgeCurrency,
    theme,
    iconVersion,
    preset,
    iconSet,
    glowOn,
    layoutName,
    groupReferences,
    t,
    bundleCaption,
    typedFocus
  ]);
  const looksRef = useRef(looks);
  looksRef.current = looks;

  const large = graph.nodes.length + graph.edges.length > 600;
  const styleOptions = useMemo(
    () => ({
      curve: viewer.curve,
      nodeLabels: viewer.nodeLabels,
      edgeLabels: viewer.edgeLabels,
      focusColor,
      large,
      preset,
      ...captionOptions(props.captionSize, props.captionMaxWidth, preset, fitGrowth)
    }),
    [viewer.curve, viewer.nodeLabels, viewer.edgeLabels, focusColor, large, preset, props.captionSize, props.captionMaxWidth, fitGrowth]
  );
  const styleRef = useRef(styleOptions);
  styleRef.current = styleOptions;

  return {
    looksRef,
    styleRef,
    looks,
    styleOptions,
    edgeOrder,
    edgeColors,
    groups,
    groupColor,
    badgeKind
  };
}
