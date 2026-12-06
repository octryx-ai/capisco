package ai.octryx.capisco.blob;

/** Result of a content check. QUARANTINED files are never served; UNSCANNED ones only while no scan is required. */
public enum ScanStatus { UNSCANNED, CLEAN, QUARANTINED }
