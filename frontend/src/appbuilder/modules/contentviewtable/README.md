# ContentViewTable Module Documentation

## Overview
The ContentViewTable module is a flexible table component for displaying key-value pairs with customizable styling, formatting options, and interactive features.

## Module Structure

```
contentviewtable/
├── ContentViewTableComponent.tsx     # Main rendering component
├── ContentViewTableProperties.tsx    # Properties/configuration UI
├── types.ts                         # TypeScript interfaces and types
├── utils.ts                         # Helper functions
├── index.ts                         # Module exports
├── components/                      # Shared components
│   └── ...
├── properties/                      # Properties-related components
│   ├── modals/                      # Modal dialogs
│   │   ├── RowConfigurationModal.tsx
│   │   └── RowsListModal.tsx
│   ├── sections/                    # Property sections
│   │   ├── BasicInformationSection.tsx
│   │   ├── VariableConfigurationSection.tsx
│   │   ├── ConcatenationSettingsSection.tsx
│   │   ├── LinkSettingsSection.tsx
│   │   ├── CopySettingsSection.tsx
│   │   └── FormattingOptionsSection.tsx
│   ├── components/                  # Property UI components
│   └── utils/                       # Property utilities
├── renderers/                       # Special value renderers
│   ├── BadgeRenderer.tsx
│   ├── CopyRenderer.tsx
│   ├── FlagRenderer.tsx
│   ├── LinkRenderer.tsx
│   └── ProgressRenderer.tsx
└── README.md                        # This document
```

## Key Components

### 1. ContentViewTableComponent.tsx
**Purpose**: Main rendering component that displays the table
**Key Features**:
- Renders rows with labels and values
- Applies styling from TableStyle
- Handles data binding and variable replacement
- Integrates special renderers for different value types

**When to modify**: When changing how the table is displayed, adding new value types, or modifying the overall layout

### 2. ContentViewTableProperties.tsx
**Purpose**: Properties panel UI for configuring the table
**Key Features**:
- Table style configuration (colors, fonts, sizing)
- Row management (add, edit, delete, reorder)
- Header configuration (titles, visibility, custom title)
- Data source configuration

**When to modify**: When adding new configuration options, modifying existing properties, or changing the properties UI

### 3. types.ts
**Purpose**: TypeScript type definitions
**Key Interfaces**:
- `TableStyle`: Table appearance settings
- `TableRow`: Individual row configuration
- `RowVariable`: Variable configuration within rows
- `ValueType`: Supported value types

**When to modify**: When adding new configuration options, new value types, or extending existing interfaces

### 4. utils.ts
**Purpose**: Helper functions for parsing, formatting, and processing
**Key Functions**:
- `parseRows()`: Parse row configuration from JSON
- `parseStyle()`: Parse style configuration from JSON
- `formatValue()`: Format values based on type and settings
- `concatenateVariables()`: Combine multiple variables

**When to modify**: When adding new formatting options, value processing logic, or utility functions

## Configuration Options

### Table Style Properties (TableStyle interface)
Located in: `types.ts` and `utils.ts`

- `headerBackgroundColor`: Background color for header row
- `headerTextColor`: Text color for header row
- `rowBackgroundColor`: Background color for data rows
- `rowAlternateBackgroundColor`: Background for alternating rows
- `borderColor`: Table border color
- `width`: Table width
- `maxHeight`: Maximum table height
- `fontSize`: Global font size
- `labelFontSize`: Font size for labels
- `valueFontSize`: Font size for values
- `labelHeaderTitle`: Custom title for label column header
- `valueHeaderTitle`: Custom title for value column header
- `showHeader`: Toggle header row visibility
- `tableTitle`: Title displayed above the table

### Row Configuration
Located in: `TableRow` interface in `types.ts`

- `label`: Row label/title
- `icon`: Icon to display with label
- `variables`: Array of variables to display
- `concatenation`: Settings for combining variables
- `formatting`: Row-specific formatting options

## Common Tasks and File Locations

### Adding a New Value Type
1. **types.ts**: Add to `ValueType` union type
2. **ContentViewTableProperties.tsx**: Add to `getValueTypes()` function
3. **utils.ts**: Add case in `formatValue()` function
4. **ContentViewTableComponent.tsx**: Add rendering logic if needed

### Adding New Formatting Options
1. **types.ts**: Add new interface (e.g., `CustomFormatting`) and update `RowFormatting`
2. **ContentViewTableProperties.tsx**: Add UI controls in appropriate section
3. **utils.ts`: Update `formatValue()` or add new formatting functions
4. **ContentViewTableComponent.tsx**: Apply formatting in render functions

### Adding New Configuration Properties
1. **types.ts**: Add property to appropriate interface
2. **utils.ts**: Update `parseStyle()` or `parseRows()` with default value
3. **ContentViewTableProperties.tsx**: Add UI controls in appropriate section
4. **ContentViewTableComponent.tsx**: Use the property in rendering logic

### Modifying Table Appearance
1. **ContentViewTableProperties.tsx**: Update style configuration UI
2. **types.ts**: Update `TableStyle` interface
3. **utils.ts**: Update default values in `parseStyle()`
4. **ContentViewTableComponent.tsx**: Apply styling in render functions

### Adding New Row Features
1. **types.ts**: Update `TableRow` or related interfaces
2. **ContentViewTableProperties.tsx**: Add configuration UI in modal sections
3. **properties/sections/**: Create or modify section components
4. **ContentViewTableComponent.tsx**: Implement rendering logic

## Modal Components

### RowConfigurationModal.tsx
**Purpose**: Detailed configuration for individual rows
**Sections**:
- Basic Information (label, icon)
- Variables (variable selection and configuration)
- Concatenation (combining variables)
- Link Settings (URL generation)
- Copy Settings (copy to clipboard functionality)
- Formatting Options (value formatting)

### RowsListModal.tsx
**Purpose**: Overview of all rows with management controls
**Features**:
- List all configured rows
- Add/remove rows
- Reorder rows
- Edit individual rows

## Renderer Components

### CopyRenderer.tsx
**Purpose**: Button with copy-to-clipboard functionality
**Used in**: Direct rendering and within ContentViewTableComponent

### LinkRenderer.tsx
**Purpose**: Render values as clickable links
**Used in**: ContentViewTableComponent for link value types

### BadgeRenderer.tsx
**Purpose**: Render values as styled badges
**Used in**: ContentViewTableComponent for badge value types

### ProgressRenderer.tsx
**Purpose**: Render numeric values as progress bars
**Used in**: ContentViewTableComponent for progress value types

### FlagRenderer.tsx
**Purpose**: Render country codes as flag icons
**Used in**: ContentViewTableComponent for flag value types

## Troubleshooting Guide

### Header Not Hiding
**Files to check**:
1. `ContentViewTableComponent.tsx` - Ensure conditional rendering logic for header
2. `ContentViewTableProperties.tsx` - Verify showHeader checkbox exists and works
3. `types.ts` - Confirm showHeader property in TableStyle
4. `utils.ts` - Check default value in parseStyle()

### Title Not Showing
**Files to check**:
1. `ContentViewTableComponent.tsx` - Ensure tableTitle div is rendered
2. `ContentViewTableProperties.tsx` - Verify tableTitle input exists and works
3. `types.ts` - Confirm tableTitle property in TableStyle
4. `utils.ts` - Check default value in parseStyle()

### Value Types Not Working
**Files to check**:
1. `types.ts` - Confirm ValueType includes the type
2. `ContentViewTableProperties.tsx` - Check getValueTypes() function
3. `utils.ts` - Verify formatValue() handles the type
4. `ContentViewTableComponent.tsx` - Confirm rendering logic

### Copy Functionality Issues
**Files to check**:
1. `renderers/CopyRenderer.tsx` - Standalone copy button
2. `ContentViewTableComponent.tsx` - Inline copy buttons in table
3. `properties/sections/CopySettingsSection.tsx` - Copy configuration UI
4. `utils/notification.ts` - Notification system

## Recent Enhancements

### Timestamp Value Type
- Added 'timestamp' to ValueType union
- Added formatting logic for Unix timestamps
- Added auto-detection for timestamp variables

### Header Customization
- Added showHeader property to hide header row
- Added tableTitle property to show title above table
- Added custom header titles for columns

### Copy Button Improvements
- Show only icon when buttonText is empty
- Added notifications when copying values

## Testing

### Component Tests
Located in: `*.test.tsx` files (if they exist)
Focus areas:
- Rendering with different configurations
- Value formatting
- Copy functionality
- Styling application

### Integration Points
- Data binding with global variables
- Icon rendering
- Special value type rendering
- Responsive behavior