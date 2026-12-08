import 'dart:async';
import '../models/push_notice.dart';

/// Platform push messaging, behind an interface so controllers and tests do
/// not depend on Firebase. Only Android has a Firebase implementation.
abstract class PushMessaging {
  /// Whether this platform can receive push messages at all.
  bool get supported;

  /// Creates the notification channel and starts listening. Call once.
  Future<void> start();

  /// Asks for notification permission (Android 13+). True when allowed.
  Future<bool> requestPermission();

  Future<String?> token();
  Future<void> deleteToken();
  Stream<String> get tokenRefresh;

  /// Messages received while the app is in the foreground (already shown).
  Stream<PushNotice> get foreground;

  /// Notifications the user tapped while the app was running or in the background.
  Stream<PushNotice> get opened;

  /// The notification tap that launched the app from a terminated state, if any.
  Future<PushNotice?> launchNotice();
}

/// Used on Flutter Web, iOS and whenever Firebase did not start.
/// The persisted inbox still works there.
class DisabledPushMessaging implements PushMessaging {
  const DisabledPushMessaging();
  @override
  bool get supported => false;
  @override
  Future<void> start() async {}
  @override
  Future<bool> requestPermission() async => false;
  @override
  Future<String?> token() async => null;
  @override
  Future<void> deleteToken() async {}
  @override
  Stream<String> get tokenRefresh => const Stream.empty();
  @override
  Stream<PushNotice> get foreground => const Stream.empty();
  @override
  Stream<PushNotice> get opened => const Stream.empty();
  @override
  Future<PushNotice?> launchNotice() async => null;
}
