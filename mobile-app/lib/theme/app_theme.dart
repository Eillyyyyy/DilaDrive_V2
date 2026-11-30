import 'package:flutter/material.dart';

abstract final class AppColors {
  static const primary = Color(0xff002b41);
  static const secondary = Color(0xff004766);
  static const accent = Color(0xff006b91);
  static const background = Color(0xfff0f6f9);
  static const surface = Color(0xffffffff);
  static const softBlue = Color(0xffe3edf2);
  static const border = Color(0xffd5e2e9);
  static const text = Color(0xff1f2937);
  static const muted = Color(0xff64748b);
  static const pending = Color(0xfffef3c7);
  static const pendingText = Color(0xff92400e);
  static const success = Color(0xffdcfce7);
  static const successText = Color(0xff166534);
  static const error = Color(0xfffee2e2);
  static const errorText = Color(0xff991b1b);
}

ThemeData appTheme() {
  final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
      side: const BorderSide(color: AppColors.border));
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: AppColors.primary).copyWith(
        primary: AppColors.primary,
        secondary: AppColors.secondary,
        tertiary: AppColors.accent,
        surface: AppColors.surface,
        error: AppColors.errorText,
        onSurface: AppColors.text),
    scaffoldBackgroundColor: AppColors.background,
    appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.primary,
        foregroundColor: AppColors.surface,
        elevation: 0),
    cardTheme: CardThemeData(
        elevation: 0, margin: const EdgeInsets.only(bottom: 12), shape: shape),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.border)),
    ),
    filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
            minimumSize: const Size(48, 48),
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10)))),
    navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: AppColors.surface, indicatorColor: AppColors.softBlue),
  );
}
