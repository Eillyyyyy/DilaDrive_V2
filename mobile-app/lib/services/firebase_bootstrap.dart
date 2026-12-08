import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Starts the Firebase SDK on Android only.
///
/// Android reads its configuration from android/app/google-services.json
/// through the Google Services Gradle plugin, so no options or keys are kept
/// in Dart code. Web and other platforms have no Firebase configuration yet,
/// so they skip initialization and the Flutter Web preview keeps working.
///
/// A failure is logged and swallowed: sign-in, bookings and trips do not
/// depend on Firebase, and push notifications are not wired up yet.
abstract final class FirebaseBootstrap {
  static bool _ready = false;

  /// Whether Firebase was initialized in this process.
  static bool get isReady => _ready;

  /// Whether this platform has a Firebase configuration.
  static bool get isSupported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  static Future<void> initialize() async {
    if (_ready || !isSupported) return;
    try {
      await Firebase.initializeApp();
      _ready = true;
    } catch (error) {
      debugPrint('Firebase initialization skipped: $error');
    }
  }
}
