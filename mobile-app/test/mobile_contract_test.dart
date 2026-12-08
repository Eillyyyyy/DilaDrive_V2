import 'dart:convert';
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/main.dart';
import 'package:diladrive_v2/models/api_models.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/routes/destinations.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  for (final role in ['CUSTOMER', 'DRIVER']) {
    testWidgets('$role home has the approved navigation destinations',
        (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 844);
      addTearDown(tester.view.reset);
      final api = ApiClient(
          base: 'http://example.test/api',
          client: MockClient((request) async {
            final body = switch (request.url.path) {
              '/api/accounts/me' => {
                  'account': {'fullName': 'Fixture', 'role': role},
                  if (role == 'CUSTOMER')
                    'customer': {'verificationStatus': 'VERIFIED'}
                },
              '/api/notifications/unread-count' => {'unreadCount': 2},
              _ => {'items': [], 'total': 0},
            };
            return http.Response(jsonEncode(body), 200);
          }));
      final controller = SessionController(TransportRepository(api))
        ..session = MobileSession('fixture', role)
        ..profile = {
          'account': {'fullName': 'Fixture', 'role': role},
          if (role == 'CUSTOMER')
            'customer': {'verificationStatus': 'VERIFIED'},
        }
        ..restoring = false;
      await tester.pumpWidget(DilaDriveApp(controller));
      await tester.pumpAndSettle();
      final bar = tester.widget<DdTabBar>(find.byType(DdTabBar));
      expect(
          bar.tabs.map((tab) => tab.label),
          role == 'CUSTOMER'
              ? ['Home', 'Bookings', 'Book', 'Notifications', 'Profile']
              : ['Home', 'Trips', 'History', 'Notifications', 'Profile']);
      expect(bar.tabs[2].create, role == 'CUSTOMER');
      expect(bar.tabs[3].dot, isTrue);
      expect(find.byTooltip('Notifications, 2 unread'), findsOneWidget);
      await tester.tap(find.byTooltip('Notifications, 2 unread'));
      await tester.pumpAndSettle();
      expect(find.text('No notifications yet.'), findsOneWidget);
      expect(bar.tabs.length, 5);
      expect(tester.widget<DdTabBar>(find.byType(DdTabBar)).selected, 3);
      expect(tester.takeException(), isNull);
    });
  }
  test('uses public login and real bearer authentication for the inbox',
      () async {
    final repo = TransportRepository(ApiClient(
        base: 'http://example.test/api',
        client: MockClient((request) async {
          if (request.url.path == '/api/auth/login') {
            expect(request.method, 'POST');
            expect(request.headers['Authorization'], isNull);
            expect(jsonDecode(request.body).keys,
                unorderedEquals(['email', 'password']));
            return http.Response(
                '{"accessToken":"fixture-token","role":"CUSTOMER"}', 200);
          }
          expect(request.headers['Authorization'], 'Bearer fixture-token');
          if (request.url.path == '/api/notifications/unread-count') {
            return http.Response('{"unreadCount":2}', 200);
          }
          expect(request.method, 'PUT');
          expect(request.url.path, '/api/notifications/example/read');
          return http.Response('', 204);
        })));
    final session = await repo.login('customer@example.test', 'synthetic');
    expect(session.customer, isTrue);
    repo.api.token = session.token;
    expect(await repo.unread(), 2);
    await repo.read('example');
  });

  test('failed login never triggers session expiry but protected 401 does',
      () async {
    final client = ApiClient(
        base: 'http://example.test/api',
        client: MockClient((_) async =>
            http.Response('{"detail":"Authentication required"}', 401)));
    var expired = 0;
    client.onExpired = () => expired++;
    await expectLater(
        client.request('POST', '/auth/login', authenticated: false),
        throwsA(isA<ApiFailure>()));
    expect(expired, 0);
    client.token = 'fixture';
    await expectLater(
        client.request('GET', '/accounts/me'), throwsA(isA<ApiFailure>()));
    expect(expired, 1);
  });

  test('form slots exclude elapsed time and use Malaysia local wire format',
      () {
    final now = malaysiaNow(DateTime.utc(2035, 1, 1, 2, 30));
    expect(pickupSlots(now, now).first, 660);
    expect(mytSlot(now, 660), '2035-01-01T11:00:00');
  });

  test('uses the exact milestone sequence and blocks unsupported deep links',
      () {
    expect(nextTripStatus('ARRIVED_DESTINATION'), 'COMPLETED');
    expect(nextTripStatus('COMPLETED'), isNull);
    final repo = TransportRepository(ApiClient());
    expect(
        notificationDestination('https://example.test/trips/123', repo,
            customer: true, corporate: false),
        isNull);
    expect(
        notificationDestination(
            '/bookings/12345678-1234-1234-1234-123456789abc', repo,
            customer: false, corporate: false),
        isNull);
    expect(
        notificationDestination(
            '/trips/12345678-1234-1234-1234-123456789abc', repo,
            customer: false, corporate: false),
        isNotNull);
  });
}
