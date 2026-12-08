import 'dart:async';
import 'dart:convert';
import 'package:diladrive_v2/views/shared/trips.dart';
import 'package:diladrive_v2/controllers/push_controller.dart';
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/main.dart';
import 'package:diladrive_v2/models/push_notice.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/services/push_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Fixture-based push tests. A fake replaces Firebase, so these verify the
/// app's registration, lifecycle and tap routing, not real FCM delivery.
class FakePush implements PushMessaging {
  bool allow = true;
  String? current = 'token-1';
  int deletes = 0;
  int permissionRequests = 0;
  PushNotice? launch;
  final refresh = StreamController<String>.broadcast();
  final foregroundMessages = StreamController<PushNotice>.broadcast();
  final taps = StreamController<PushNotice>.broadcast();

  @override
  bool get supported => true;
  @override
  Future<void> start() async {}
  @override
  Future<bool> requestPermission() async {
    permissionRequests++;
    return allow;
  }

  @override
  Future<String?> token() async => current;
  @override
  Future<void> deleteToken() async {
    deletes++;
    current = null;
  }

  @override
  Stream<String> get tokenRefresh => refresh.stream;
  @override
  Stream<PushNotice> get foreground => foregroundMessages.stream;
  @override
  Stream<PushNotice> get opened => taps.stream;
  @override
  Future<PushNotice?> launchNotice() async => launch;
}

const accountId = '11111111-1111-1111-1111-111111111111';
const otherAccount = '99999999-9999-9999-9999-999999999999';
const tripId = '12345678-1234-1234-1234-123456789abc';
const token = 'header.payload.signature';

PushNotice notice(String id,
        {String account = accountId,
        String type = 'DRIVER_ASSIGNED',
        String? route = '/trips/$tripId'}) =>
    PushNotice(
        notificationId: id, accountId: account, type: type, targetRoute: route);

void main() {
  late List<http.Request> requests;
  late String role;
  late int unread;
  late bool expired;

  setUp(() {
    requests = [];
    role = 'DRIVER';
    unread = 1;
    expired = false;
    FlutterSecureStorage.setMockInitialValues({});
  });

  http.Response json(Object body, [int status = 200]) =>
      http.Response(jsonEncode(body), status,
          headers: {'content-type': 'application/json'});

  TransportRepository repository() => TransportRepository(ApiClient(
        base: 'http://example.test/api',
        client: MockClient((request) async {
          requests.add(request);
          final path = request.url.path;
          if (path == '/api/auth/login') {
            return json({'accessToken': token, 'role': role});
          }
          if (path == '/api/accounts/me') {
            if (expired) return json({'detail': 'Expired'}, 401);
            return json({
              'account': {
                'id': accountId,
                'fullName': 'Aina Rahman',
                'email': 'aina@example.test',
                'role': role
              },
              if (role == 'CUSTOMER')
                'customer': {
                  'type': 'INDIVIDUAL',
                  'verificationStatus': 'VERIFIED'
                },
              if (role == 'DRIVER') 'driver': {'licenceNumber': 'TEST-009'},
            });
          }
          if (path == '/api/notifications/device-token' ||
              path == '/api/auth/logout' ||
              path.endsWith('/read')) {
            return http.Response('', 204);
          }
          if (path == '/api/notifications/unread-count') {
            return json({'unreadCount': unread});
          }
          if (path == '/api/trips/$tripId') {
            return json({'status': 'ASSIGNED', 'bookingReference': 'BK-PUSH'});
          }
          if (path == '/api/trips' ||
              path == '/api/bookings' ||
              path == '/api/notifications' ||
              path == '/api/business-documents') {
            return json({'items': [], 'total': 0});
          }
          fail('Unexpected request: ${request.method} $path');
        }),
      ));

  List<Map<String, dynamic>> deviceCalls() => requests
      .where((r) => r.url.path == '/api/notifications/device-token')
      .map((r) => {
            'method': r.method,
            ...jsonDecode(r.body) as Map<String, dynamic>,
          })
      .toList();

  Future<void> settle() => Future<void>.delayed(Duration.zero);

  group('PushNotice payload', () {
    test('requires the inbox row and recipient account', () {
      expect(PushNotice.fromData({'accountId': accountId}), isNull);
      expect(PushNotice.fromData({'notificationId': 'n'}), isNull);
      final parsed = PushNotice.fromData({
        'notificationId': 'n',
        'accountId': accountId,
        'type': 'TRIP_ON_THE_WAY',
        'targetRoute': ''
      });
      expect(parsed?.targetRoute, isNull);
      expect(parsed?.toData()['targetRoute'], '');
    });
  });

  group('device registration lifecycle', () {
    test('registers the Android token after login', () async {
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      await push.start();
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      expect(deviceCalls(), [
        {'method': 'PUT', 'token': 'token-1', 'platform': 'ANDROID'}
      ]);
      expect(push.deviceToken, 'token-1');
    });

    test('registers after a restored session too', () async {
      FlutterSecureStorage.setMockInitialValues(
          {'diladrive.accessToken': token});
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push);
      await session.restore();
      await settle();
      expect(session.session?.role, 'DRIVER');
      expect(deviceCalls().single['token'], 'token-1');
    });

    test('permission denial keeps the app usable and registers nothing',
        () async {
      final fake = FakePush()..allow = false;
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      expect(session.session, isNotNull);
      expect(push.permissionDenied, isTrue);
      expect(deviceCalls(), isEmpty);
    });

    test('token refresh registers the new token with the previous one',
        () async {
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      await push.start();
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      fake.refresh.add('token-2');
      await settle();
      expect(deviceCalls().last, {
        'method': 'PUT',
        'token': 'token-2',
        'platform': 'ANDROID',
        'previousToken': 'token-1'
      });
      expect(push.deviceToken, 'token-2');
    });

    test('logout sends the device token, then deletes it locally', () async {
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      await session.logout();
      await settle();
      final logout =
          requests.singleWhere((r) => r.url.path == '/api/auth/logout');
      expect(jsonDecode(logout.body), {'deviceToken': 'token-1'});
      expect(fake.deletes, 1);
      expect(push.deviceToken, isNull);
    });

    test('session expiry deletes the token locally without calling the API',
        () async {
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      expired = true;
      await expectLater(session.refresh(), throwsA(anything));
      await settle();
      expect(session.session, isNull);
      expect(fake.deletes, 1);
      expect(requests.where((r) => r.url.path == '/api/auth/logout'), isEmpty);
    });

    test('Admin-only roles never register a device', () async {
      role = 'ADMIN';
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push);
      await expectLater(session.login('admin@example.test', 'fixture-password'),
          throwsA(anything));
      await settle();
      expect(fake.permissionRequests, 0);
      expect(deviceCalls(), isEmpty);
    });

    test('unsupported platforms skip registration entirely', () async {
      final repo = repository();
      final push = PushController(const DisabledPushMessaging(), repo);
      await push.start();
      final session = SessionController(repo, push: push);
      await session.login('aina@example.test', 'fixture-password');
      await settle();
      expect(deviceCalls(), isEmpty);
      await session.logout();
      final logout =
          requests.singleWhere((r) => r.url.path == '/api/auth/logout');
      expect(logout.body, isEmpty);
    });
  });

  group('notification taps', () {
    test('a tap waits for sign-in and opens only for the same account',
        () async {
      final fake = FakePush()..launch = notice('launched');
      final push = PushController(fake, repository());
      await push.start();
      expect(push.takeTap(), isNull, reason: 'no session yet');
      await push.signedIn(accountId);
      expect(push.takeTap()?.notificationId, 'launched');
      expect(push.takeTap(), isNull, reason: 'handled once');
    });

    test('taps for another account are dropped on a shared device', () async {
      final fake = FakePush()
        ..launch = notice('foreign', account: otherAccount);
      final push = PushController(fake, repository());
      await push.start();
      await push.signedIn(accountId);
      expect(push.takeTap(), isNull);
      fake.taps.add(notice('foreign-2', account: otherAccount));
      await settle();
      expect(push.takeTap(), isNull);
    });

    test('a repeated notification id opens once', () async {
      final fake = FakePush();
      final push = PushController(fake, repository());
      await push.start();
      await push.signedIn(accountId);
      fake.taps.add(notice('same'));
      await settle();
      expect(push.takeTap()?.notificationId, 'same');
      fake.taps.add(notice('same'));
      await settle();
      expect(push.takeTap(), isNull);
    });

    test('signing out discards a pending tap', () async {
      final fake = FakePush();
      final push = PushController(fake, repository());
      await push.start();
      await push.signedIn(accountId);
      fake.taps.add(notice('pending'));
      await settle();
      await push.signedOut();
      await push.signedIn(accountId);
      expect(push.takeTap(), isNull);
    });
  });

  group('shell integration', () {
    Future<(SessionController, PushController, FakePush)> signedIn(
        WidgetTester tester) async {
      final fake = FakePush();
      final repo = repository();
      final push = PushController(fake, repo);
      await push.start();
      final session = SessionController(repo, push: push)..restoring = false;
      await session.login('aina@example.test', 'fixture-password');
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(430, 932);
      addTearDown(tester.view.reset);
      await tester.pumpWidget(DilaDriveApp(session, push: push));
      await tester.pumpAndSettle();
      return (session, push, fake);
    }

    testWidgets('tapping a trip push marks it read and opens Trip details',
        (tester) async {
      final (_, _, fake) = await signedIn(tester);
      fake.taps.add(notice('tap-1'));
      await tester.pumpAndSettle();
      expect(find.byType(TripDetail), findsOneWidget);
      expect(
          requests.where((r) =>
              r.method == 'PUT' &&
              r.url.path == '/api/notifications/tap-1/read'),
          hasLength(1));
    });

    testWidgets('a removed Driver push opens the inbox instead of the trip',
        (tester) async {
      final (_, _, fake) = await signedIn(tester);
      fake.taps.add(notice('removed', type: 'DRIVER_REMOVED'));
      await tester.pumpAndSettle();
      expect(find.byType(TripDetail), findsNothing);
      expect(find.text('No notifications yet.'), findsOneWidget);
    });

    testWidgets('another account\'s tap does nothing', (tester) async {
      final (_, _, fake) = await signedIn(tester);
      fake.taps.add(notice('foreign', account: otherAccount));
      await tester.pumpAndSettle();
      expect(find.byType(TripDetail), findsNothing);
      expect(requests.where((r) => r.url.path.endsWith('/read')), isEmpty);
    });

    testWidgets('a foreground message refreshes the unread badge',
        (tester) async {
      final (_, _, fake) = await signedIn(tester);
      expect(find.byTooltip('Notifications, 1 unread'), findsOneWidget);
      unread = 3;
      fake.foregroundMessages.add(notice('live'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Notifications, 3 unread'), findsOneWidget);
    });

    testWidgets('denied permission shows one inbox reminder', (tester) async {
      final fake = FakePush()..allow = false;
      final repo = repository();
      final push = PushController(fake, repo);
      final session = SessionController(repo, push: push)..restoring = false;
      await session.login('aina@example.test', 'fixture-password');
      await tester.pumpWidget(DilaDriveApp(session, push: push));
      await tester.pumpAndSettle();
      expect(
          find.text(
              'Notifications are turned off. Updates still appear in your Notifications inbox.'),
          findsOneWidget);
    });
  });
}
