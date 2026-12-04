package ai.octryx.capisco.help;

/**
 * What a help page can be attached to. The order is the order of the search:
 * the most specific target wins.
 */
public enum HelpTargetType {
    PAGE,
    MENU_ITEM,
    APPLICATION
}
