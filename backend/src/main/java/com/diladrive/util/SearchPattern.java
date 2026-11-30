package com.diladrive.util;

import java.util.Locale;

public final class SearchPattern {
    private SearchPattern() {}

    public static String contains(String query) {
        if (query == null || query.isBlank()) return "%";
        return "%" + query.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
