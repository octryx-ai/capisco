import '../workbenchPresentation.css';
import { initializeRegistry } from './registry';

// Core
import { ButtonModule } from './button';
import { TextModule } from './text';
import { HeadingModule } from './heading';
import { DelimitedTableModule } from './delimitedtable';
import { CommentModule } from './comment';
import { ConversationModule } from './conversation';
import { ObjectFieldsModule } from './objectfields';
import { ServiceTargetsModule } from './servicetargets';
import { LogViewModule, TelemetryStatModule, TimeSeriesModule, TraceViewModule } from './telemetry';
import { DocumentModule } from './document';
import { AGGridModule } from './aggrid';
import { ContentViewTableModule } from './contentviewtable';
import { DynamicTabsModule } from './dynamictabs';
import { HtmlModule } from './html';
import { ChartModule } from './chart';
import { FormModule } from './form';
import { FormBuilderModule } from './formbuilder';
import { ParameterFormModule } from './parameterform';
import { ApprovalPanelModule } from './approvalpanel';
import { QueryMonitorModule } from './querymonitor';
import { FilterBarModule } from './filterbar';

// Inputs
import { InputModule } from './input';
import { TextareaModule } from './textarea';
import { SelectModule } from './select';
import { MultiSelectModule } from './multiselect';
import { CheckboxModule } from './checkbox';
import { RadioGroupModule } from './radiogroup';
import { SwitchModule } from './switch';
import { DatePickerModule } from './datepicker';
import { SliderModule } from './slider';
import { RatingModule } from './rating';
import { FilePickerModule } from './filepicker';

// Layout and navigation
import { TabsModule } from './tabs';
import { CardModule } from './card';
import { ModalModule } from './modal';
import { AccordionModule } from './accordion';
import { DividerModule } from './divider';
import { StatModule } from './stat';
import { ProgressModule } from './progress';
import { BreadcrumbModule } from './breadcrumb';
import { ButtonGroupModule } from './buttongroup';

// Data and display
import { ListModule } from './list';
import { JsonViewerModule } from './jsonviewer';
import { ContextLinksModule } from './contextlinks';
import { ImageModule } from './image';
import { IconModule } from './icon';
import { TimelineModule } from './timeline';
import { ReferenceComparisonModule } from './referencecomparison';
import { CountryContextModule } from './countrycontext';
import { CountryHistoryModule } from './countryhistory';
import { RecordTimelineModule } from './recordtimeline';
import { RecordSummaryModule } from './recordsummary';
import { SignalListModule } from './signallist';
import { TreeModule } from './tree';
import { BadgeModule } from './badge';
import { CodeViewerModule } from './codeviewer';
import { KeyValueModule } from './keyvalue';
import { IframeModule } from './iframe';
import { PivotModule } from './pivot';
import { RocModule } from './roc';
import { ConfusionModule } from './confusion';
import { BigNumberModule } from './bignumber';
import { FunnelModule } from './funnel';
import { GaugeModule } from './gauge';
import { ScatterModule } from './scatter';
import { HeatmapModule } from './heatmap';
import { HistogramModule } from './histogram';
import { GraphModule } from './graph';

// Analytics charts (radar, treemap, sparkline, sankey, waterfall, state
// timeline, boxplot, geo map, word cloud)
import { RadarModule } from './radar';
import { TreemapModule } from './treemap';
import { SparklineModule } from './sparkline';
import { SankeyModule } from './sankey';
import { WaterfallModule } from './waterfall';
import { StateTimelineModule } from './statetimeline';
import { EventTimelineModule } from './eventtimeline';
import { BoxplotModule } from './boxplot';
import { GeomapModule } from './geomap';
import { WordcloudModule } from './wordcloud';
import { ChordModule } from './chord';
import { ParcoordsModule } from './parcoords';

// Further chart types: calendar heatmap, sunburst, partition,
// choropleth, time-series table, bullet, gantt, horizon - shared parts in ./vizkit
import { CalendarHeatmapModule } from './calendarheatmap';
import { SunburstModule } from './sunburst';
import { PartitionModule } from './partition';
import { ChoroplethModule } from './choropleth';
import { TimeSeriesTableModule } from './timeseriestable';
import { BulletModule } from './bullet';
import { GanttModule } from './gantt';
import { HorizonModule } from './horizon';

// Report components: page break and table of contents
import { PageBreakModule } from './pagebreak';
import { TocModule } from './toc';

// Collect all modules in one array. The order determines the display in the
// palette; grouping there is by the module's category field.
const modules = [
  // Basic
  TextModule,
  HeadingModule,
  HtmlModule,
  DividerModule,
  IconModule,
  ImageModule,

  // Input
  InputModule,
  TextareaModule,
  SelectModule,
  MultiSelectModule,
  CheckboxModule,
  RadioGroupModule,
  SwitchModule,
  DatePickerModule,
  SliderModule,
  RatingModule,
  FilePickerModule,
  ButtonModule,
  FormModule,
  FormBuilderModule,
  ParameterFormModule,
  ApprovalPanelModule,
  QueryMonitorModule,
  FilterBarModule,

  // Layout
  CardModule,
  ModalModule,
  AccordionModule,
  StatModule,
  ProgressModule,

  // Navigation
  TabsModule,
  DynamicTabsModule,
  BreadcrumbModule,
  ButtonGroupModule,

  // Data
  AGGridModule,
  DelimitedTableModule,
  CommentModule,
  ConversationModule,
  ObjectFieldsModule,
  ServiceTargetsModule,
  LogViewModule,
  TraceViewModule,
  TimeSeriesModule,
  TelemetryStatModule,
  DocumentModule,
  ChartModule,
  ContentViewTableModule,
  ListModule,
  KeyValueModule,
  TimelineModule,
  CountryContextModule,
  CountryHistoryModule,
  ReferenceComparisonModule,
  RecordTimelineModule,
  RecordSummaryModule,
  SignalListModule,
  TreeModule,
  BadgeModule,
  JsonViewerModule,
  ContextLinksModule,
  CodeViewerModule,
  IframeModule,
  PivotModule,
  RocModule,
  ConfusionModule,
  BigNumberModule,
  FunnelModule,
  GaugeModule,
  ScatterModule,
  HeatmapModule,
  HistogramModule,
  GraphModule,
  RadarModule,
  TreemapModule,
  SparklineModule,
  SankeyModule,
  WaterfallModule,
  StateTimelineModule,
  EventTimelineModule,
  BoxplotModule,
  GeomapModule,
  WordcloudModule,
  ChordModule,
  ParcoordsModule,
  CalendarHeatmapModule,
  SunburstModule,
  PartitionModule,
  ChoroplethModule,
  TimeSeriesTableModule,
  BulletModule,
  GanttModule,
  HorizonModule,
  PageBreakModule,
  TocModule
];

// Initialise the registry
initializeRegistry(modules);

// Export the modules so that other parts of the application can use them
export {
  ButtonModule,
  TextModule,
  HeadingModule,
  DelimitedTableModule,
  CommentModule,
  DocumentModule,
  AGGridModule,
  ContentViewTableModule,
  DynamicTabsModule,
  HtmlModule,
  ChartModule,
  FormModule,
  FormBuilderModule,
  ParameterFormModule,
  ApprovalPanelModule,
  QueryMonitorModule,
  FilterBarModule,
  InputModule,
  TextareaModule,
  SelectModule,
  MultiSelectModule,
  CheckboxModule,
  RadioGroupModule,
  SwitchModule,
  DatePickerModule,
  SliderModule,
  RatingModule,
  FilePickerModule,
  TabsModule,
  CardModule,
  ModalModule,
  AccordionModule,
  DividerModule,
  StatModule,
  ProgressModule,
  BreadcrumbModule,
  ButtonGroupModule,
  ListModule,
  JsonViewerModule,
  ContextLinksModule,
  ImageModule,
  IconModule,
  TimelineModule,
  CountryContextModule,
  CountryHistoryModule,
  ReferenceComparisonModule,
  RecordTimelineModule,
  RecordSummaryModule,
  SignalListModule,
  TreeModule,
  BadgeModule,
  CodeViewerModule,
  KeyValueModule,
  IframeModule,
  PivotModule,
  RocModule,
  ConfusionModule,
  BigNumberModule,
  FunnelModule,
  GaugeModule,
  ScatterModule,
  HeatmapModule,
  HistogramModule,
  GraphModule,
  RadarModule,
  TreemapModule,
  SparklineModule,
  SankeyModule,
  WaterfallModule,
  StateTimelineModule,
  EventTimelineModule,
  BoxplotModule,
  GeomapModule,
  WordcloudModule,
  ChordModule,
  ParcoordsModule,
  CalendarHeatmapModule,
  SunburstModule,
  PartitionModule,
  ChoroplethModule,
  TimeSeriesTableModule,
  BulletModule,
  GanttModule,
  HorizonModule,
  PageBreakModule,
  TocModule
};

// Re-export registry functions
export { getComponentModule, getAllComponentTypes } from './registry';
