import 'dart:async';
import 'dart:convert';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import '../models/push_notice.dart';
import 'push_messaging.dart';

/// Background and terminated-state messages. Android shows FCM notification
/// messages in the system tray by itself, so this handler does nothing: it
/// makes no API calls and stores no message content.
@pragma('vm:entry-point')
Future<void> firebaseBackgroundMessage(RemoteMessage message) async {}

/// Android push through Firebase Cloud Messaging, with flutter_local_notifications
/// for messages that arrive while the app is open (FCM does not display those).
class FirebasePushMessaging implements PushMessaging {
  FirebasePushMessaging(
      {FirebaseMessaging? messaging, FlutterLocalNotificationsPlugin? local})
      : _messaging = messaging ?? FirebaseMessaging.instance,
        _local = local ?? FlutterLocalNotificationsPlugin();

  static const channel = AndroidNotificationChannel(
    'diladrive_updates',
    'DilaDrive updates',
    description: 'Booking, trip and document updates',
    importance: Importance.high,
  );
  static const _icon = 'ic_stat_notification';

  final FirebaseMessaging _messaging;
  final FlutterLocalNotificationsPlugin _local;
  final _foreground = StreamController<PushNotice>.broadcast();
  final _opened = StreamController<PushNotice>.broadcast();
  // Inbox rows already shown in the foreground, so a repeated delivery is not shown twice.
  final _shown = <String>{};

  @override
  bool get supported => true;

  @override
  Future<void> start() async {
    FirebaseMessaging.onBackgroundMessage(firebaseBackgroundMessage);
    await _local.initialize(
      settings: const InitializationSettings(
          android: AndroidInitializationSettings(_icon)),
      onDidReceiveNotificationResponse: (response) {
        final notice = _fromPayload(response.payload);
        if (notice != null) _opened.add(notice);
      },
    );
    await _local
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(channel);
    FirebaseMessaging.onMessage.listen(_showForeground);
    FirebaseMessaging.onMessageOpenedApp.listen((message) {
      final notice = _fromMessage(message);
      if (notice != null) _opened.add(notice);
    });
  }

  @override
  Future<PushNotice?> launchNotice() async {
    final initial = await _messaging.getInitialMessage();
    if (initial != null) return _fromMessage(initial);
    final details = await _local.getNotificationAppLaunchDetails();
    if (details?.didNotificationLaunchApp == true) {
      return _fromPayload(details!.notificationResponse?.payload);
    }
    return null;
  }

  @override
  Future<bool> requestPermission() async {
    final settings = await _messaging.requestPermission();
    return settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
  }

  // Registration tokens are used deliberately: they are deprecated in
  // firebase_messaging 17 in favour of installation-ID (FID) registration, but
  // remain supported, and are what the backend addresses with Message.setToken.
  // Moving to register()/onRegistered and setFid is a planned follow-up.
  @override
  // ignore: deprecated_member_use
  Future<String?> token() => _messaging.getToken();

  @override
  // ignore: deprecated_member_use
  Future<void> deleteToken() => _messaging.deleteToken();

  @override
  // ignore: deprecated_member_use
  Stream<String> get tokenRefresh => _messaging.onTokenRefresh;

  @override
  Stream<PushNotice> get foreground => _foreground.stream;

  @override
  Stream<PushNotice> get opened => _opened.stream;

  Future<void> _showForeground(RemoteMessage message) async {
    final notice = _fromMessage(message);
    if (notice == null || !_shown.add(notice.notificationId)) return;
    if (_shown.length > 100) _shown.remove(_shown.first);
    await _local.show(
      id: notice.notificationId.hashCode & 0x7fffffff,
      title: notice.title ?? 'DilaDrive',
      body: notice.body,
      notificationDetails: NotificationDetails(
        android: AndroidNotificationDetails(
          channel.id,
          channel.name,
          channelDescription: channel.description,
          importance: Importance.high,
          priority: Priority.high,
          icon: _icon,
          tag: notice.notificationId,
        ),
      ),
      payload: jsonEncode(notice.toData()),
    );
    _foreground.add(notice);
  }

  static PushNotice? _fromMessage(RemoteMessage message) =>
      PushNotice.fromData(message.data,
          title: message.notification?.title, body: message.notification?.body);

  static PushNotice? _fromPayload(String? payload) {
    if (payload == null) return null;
    try {
      final data = jsonDecode(payload);
      return data is Map<String, dynamic> ? PushNotice.fromData(data) : null;
    } catch (_) {
      return null;
    }
  }
}
