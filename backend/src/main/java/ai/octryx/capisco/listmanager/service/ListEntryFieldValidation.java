package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import ai.octryx.capisco.listmanager.model.EntryValue;
import ai.octryx.capisco.listmanager.model.ListEntry;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Validates an entry's column values and writes them into the entry's own value collection. */
final class ListEntryFieldValidation {

    private ListEntryFieldValidation() {
    }

    /**
     * Brings the entry's values to {@code values} (the complete set), changing existing rows in place. Never "delete
     * all, insert again": an IDENTITY insert runs before the scheduled removals and broke unique_entry_column.
     */
    static void apply(ListEntry entry, List<ColumnDefinition> columns, Map<String, String> values) {
        check(columns, values);
        Map<Long, EntryValue> stored = new HashMap<>();
        for (EntryValue value : entry.getValues()) {
            stored.putIfAbsent(value.getColumnDefinition().getId(), value);
        }
        for (ColumnDefinition column : columns) {
            String value = values.get(column.getColumnName());
            String wanted = value == null || value.trim().isEmpty() ? null : value.trim();
            EntryValue current = stored.get(column.getId());
            if (wanted == null) {
                if (current != null) {
                    entry.getValues().remove(current); // orphanRemoval deletes the row
                }
            } else if (current == null) {
                entry.getValues().add(new EntryValue(entry, column, wanted)); // cascade inserts the row
            } else if (!wanted.equals(current.getValue())) {
                current.setValue(wanted);
            }
        }
    }

    /** Every check an entry's values get before they are written. */
    static void check(List<ColumnDefinition> columns, Map<String, String> values) {
        for (ColumnDefinition column : columns) {
            String value = values.get(column.getColumnName());
            if (value != null && !value.trim().isEmpty()) {
                validate(column, value.trim());
            } else if (column.getIsRequired() != null && column.getIsRequired()) {
                throw new RuntimeException("Required field '" + column.getColumnName() + "' cannot be empty");
            }
        }
    }

    private static void validate(ColumnDefinition column, String value) {
        if (column.getValidationRegex() != null && !column.getValidationRegex().trim().isEmpty()) {
            try {
                if (!value.matches(column.getValidationRegex())) {
                    String errorMessage = column.getValidationMessage();
                    if (errorMessage == null || errorMessage.trim().isEmpty()) {
                        errorMessage = "Invalid format for field '" + column.getColumnName() + "'";
                    }
                    throw new RuntimeException(errorMessage);
                }
            } catch (java.util.regex.PatternSyntaxException e) {
                throw new RuntimeException("Invalid regex pattern for column '" + column.getColumnName() + "': " + e.getMessage());
            }
        }
        if (column.getColumnSize() != null && value.length() > column.getColumnSize()) {
            throw new RuntimeException("Value for field '" + column.getColumnName() +
                "' exceeds maximum length of " + column.getColumnSize() + " characters");
        }
    }
}
