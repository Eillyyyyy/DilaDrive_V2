import 'package:flutter/material.dart';

/// Colour tokens from the DilaDrive Mobile handoff (`design-reference/source/shared.css`).
abstract final class AppColors {
  static const primary = Color(0xff002b41); // --ocean
  static const secondary = Color(0xff004766); // --blue2
  static const accent = Color(0xff006b91);
  static const background = Color(0xfff0f6f9);
  static const surface = Color(0xffffffff);
  static const softBlue = Color(0xffe3edf2); // --soft
  static const border = Color(0xffd5e2e9); // --line
  static const text = Color(0xff1f2937);
  static const muted = Color(0xff64748b);
  static const tint =
      Color(0xfff7fbfd); // selected card, unread row, upload area
  static const onOcean =
      Color(0xffb9d3df); // secondary text on the ocean header
  static const mapGround = Color(0xffdce9ef);
  static const unreadDot = Color(0xfff59e0b);
  static const inputError = Color(0xffdc2626);
  static const dangerBorder = Color(0xfff3b4b4);
  static const dropBorder = Color(0xff9db7c4);
  static const pending = Color(0xfffef3c7);
  static const pendingText = Color(0xff92400e);
  static const success = Color(0xffdcfce7);
  static const successText = Color(0xff166534);
  static const info = Color(0xffdbeafe);
  static const infoText = Color(0xff1e40af);
  static const error = Color(0xfffee2e2);
  static const errorText = Color(0xff991b1b);
  static const neutral = Color(0xfff1f5f9);
  static const neutralText = Color(0xff475569);
}

/// Spacing tokens from the handoff.
abstract final class AppSpacing {
  static const screen = 20.0; // horizontal screen padding
  static const bodyTop = 16.0;
  static const cardPadding = EdgeInsets.symmetric(horizontal: 18, vertical: 16);
}

abstract final class AppRadius {
  static const card = 14.0;
  static const control = 12.0; // buttons and inputs
  static const alert = 10.0;
  static const sheet = 18.0;
  static const signInSheet = 24.0;
}

abstract final class AppSizes {
  static const button = 52.0;
  static const buttonLarge = 56.0;
  static const input = 52.0;
  static const touch = 44.0;
}

const appFont = 'Figtree';

/// Text styles used by the handoff. Body copy is 15/1.5.
abstract final class AppText {
  static const body =
      TextStyle(fontSize: 15, height: 1.5, color: AppColors.text);
  static const bold = TextStyle(
      fontSize: 15,
      height: 1.5,
      fontWeight: FontWeight.w700,
      letterSpacing: -0.075,
      color: AppColors.text);
  static const sm = TextStyle(fontSize: 14, height: 1.5, color: AppColors.text);
  static const xs =
      TextStyle(fontSize: 12.5, height: 1.5, color: AppColors.text);
  static const header = TextStyle(
      fontSize: 19,
      height: 1.5,
      fontWeight: FontWeight.w700,
      letterSpacing: -0.19,
      color: AppColors.text);
  static const section = TextStyle(
      fontSize: 12,
      height: 1.5,
      fontWeight: FontWeight.w700,
      letterSpacing: 1.08,
      color: AppColors.secondary);
  static const big = TextStyle(
      fontSize: 28,
      height: 1.5,
      fontWeight: FontWeight.w800,
      letterSpacing: -0.56,
      color: AppColors.primary,
      fontFeatures: [FontFeature.tabularFigures()]);
  static const title = TextStyle(
      fontSize: 24,
      height: 1.2,
      fontWeight: FontWeight.w800,
      letterSpacing: -0.36,
      color: AppColors.primary);
  static const link = TextStyle(
      fontSize: 13,
      height: 1.5,
      fontWeight: FontWeight.w600,
      color: AppColors.accent);
  static const num = [FontFeature.tabularFigures()];
}

ThemeData appTheme() {
  return ThemeData(
    useMaterial3: true,
    fontFamily: appFont,
    colorScheme: ColorScheme.fromSeed(seedColor: AppColors.primary).copyWith(
        primary: AppColors.primary,
        secondary: AppColors.secondary,
        tertiary: AppColors.accent,
        surface: AppColors.surface,
        error: AppColors.errorText,
        onSurface: AppColors.text),
    scaffoldBackgroundColor: AppColors.background,
    textTheme: const TextTheme(
      bodyLarge: AppText.body,
      bodyMedium: AppText.body,
      bodySmall: AppText.xs,
      titleMedium: AppText.bold,
    ),
    appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.text,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleTextStyle: AppText.header,
        shape: Border(bottom: BorderSide(color: AppColors.border))),
    cardTheme: CardThemeData(
        color: AppColors.surface,
        elevation: 0,
        margin: const EdgeInsets.only(bottom: 12),
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.card),
            side: const BorderSide(color: AppColors.border))),
    dividerTheme:
        const DividerThemeData(color: AppColors.border, thickness: 1, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
      hintStyle: const TextStyle(
          color: AppColors.muted, fontSize: 16, fontWeight: FontWeight.w500),
      errorStyle: const TextStyle(color: AppColors.errorText, fontSize: 12.5),
      enabledBorder: _border(AppColors.border),
      border: _border(AppColors.border),
      disabledBorder: _border(AppColors.border),
      focusedBorder: _border(AppColors.accent),
      errorBorder: _border(AppColors.inputError),
      focusedErrorBorder: _border(AppColors.inputError),
    ),
    filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
            disabledBackgroundColor: AppColors.softBlue,
            disabledForegroundColor: AppColors.muted,
            minimumSize: const Size.fromHeight(AppSizes.button),
            textStyle: const TextStyle(
                fontFamily: appFont, fontSize: 16, fontWeight: FontWeight.w700),
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppRadius.control)))),
    outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.primary,
            backgroundColor: AppColors.surface,
            minimumSize: const Size.fromHeight(AppSizes.button),
            side: const BorderSide(color: AppColors.border),
            textStyle: const TextStyle(
                fontFamily: appFont, fontSize: 16, fontWeight: FontWeight.w700),
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppRadius.control)))),
    textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
            foregroundColor: AppColors.accent,
            textStyle: const TextStyle(
                fontFamily: appFont,
                fontSize: 14,
                fontWeight: FontWeight.w700))),
    snackBarTheme: const SnackBarThemeData(
        backgroundColor: AppColors.primary,
        behavior: SnackBarBehavior.floating),
    progressIndicatorTheme:
        const ProgressIndicatorThemeData(color: AppColors.primary),
  );
}

OutlineInputBorder _border(Color color) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(AppRadius.control),
    borderSide: BorderSide(color: color));
