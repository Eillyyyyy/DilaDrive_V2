package com.diladrive.util;

import java.util.Locale;

public final class AccountEmail {
    private AccountEmail() {}

    public static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
