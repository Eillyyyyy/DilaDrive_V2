import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:diladrive_v2/views/shared/trips.dart';
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/main.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  final capture = GlobalKey();
  const token = 'fixture-token';
  String role = 'CUSTOMER';
  String verification = 'PENDING';
  bool duplicate = false;
  bool expired = false;
  bool offline = false;
  bool read = false;
  int logouts = 0;
  Map<String, dynamic>? registered;
  Finder tab(String label) =>
      find.descendant(of: find.byType(DdTabBar), matching: find.text(label));

  setUpAll(() async {
    final fontDir = Platform.environment['DILADRIVE_CAPTURE_10A'];
    if (fontDir == null) return;
    final text = FontLoader('Roboto');
    for (final weight in ['regular', 'medium', 'bold']) {
      text.addFont(File('$fontDir/roboto-$weight.ttf')
          .readAsBytes()
          .then(ByteData.sublistView));
    }
    await text.load();
    await (FontLoader('MaterialIcons')
          ..addFont(File('$fontDir/materialicons-regular.otf')
              .readAsBytes()
              .then(ByteData.sublistView)))
        .load();
  });

  http.Response json(Object value, [int status = 200]) =>
      http.Response(jsonEncode(value), status,
          headers: {'content-type': 'application/json'});

  setUp(() {
    role = 'CUSTOMER';
    verification = 'PENDING';
    duplicate = expired = offline = read = false;
    logouts = 0;
    registered = null;
    FlutterSecureStorage.setMockInitialValues({});
  });

  SessionController controller() =>
      SessionController(TransportRepository(ApiClient(
        base: 'http://example.test/api',
        client: MockClient((request) async {
          if (offline) throw http.ClientException('fixture offline');
          switch (request.url.path) {
            case '/api/auth/login':
              return json({'accessToken': token, 'role': 'CUSTOMER'});
            case '/api/accounts/register':
              registered = jsonDecode(request.body) as Map<String, dynamic>;
              return duplicate
                  ? json({'detail': 'Email already in use'}, 409)
                  : json({}, 201);
            case '/api/accounts/me':
              expect(request.headers['Authorization'], 'Bearer $token');
              if (expired) return json({'detail': 'Expired'}, 401);
              return json({
                'account': {
                  'fullName': 'Aina Rahman',
                  'email': 'aina@example.test',
                  'phone': '0123456789',
                  'role': role
                },
                if (role == 'CUSTOMER')
                  'customer': {
                    'type': 'CORPORATE',
                    'companyName': 'Example Transport',
                    'verificationStatus': verification,
                    if (verification == 'REJECTED')
                      'rejectionReason':
                          'Company address could not be verified.',
                  },
                if (role == 'DRIVER')
                  'driver': {
                    'licenceNumber': 'TEST-009',
                    'licenceExpiryDate': '2030-12-01'
                  },
              });
            case '/api/auth/logout':
              expect(request.headers['Authorization'], 'Bearer $token');
              logouts++;
              return http.Response('', 204);
            case '/api/bookings':
            case '/api/trips':
            case '/api/business-documents':
              return json({'items': [], 'total': 0});
            case '/api/trips/12345678-1234-1234-1234-123456789abc':
              return json(
                  {'status': 'ASSIGNED', 'bookingReference': 'BK-TEST'});
            case '/api/notifications/unread-count':
              return json({'unreadCount': read ? 0 : 1});
            case '/api/notifications':
              return json({
                'items': [
                  {
                    'id': 'example',
                    'type': 'TRIP_ASSIGNED',
                    'title': 'Trip assigned',
                    'message': 'Your assignment was confirmed.',
                    'read': read,
                    'createdAt': '2026-12-03T08:00:00Z',
                    'targetRoute': '/trips/12345678-1234-1234-1234-123456789abc'
                  }
                ],
                'page': 0,
                'size': 20,
                'total': 1,
              });
            case '/api/notifications/example/read':
              expect(request.method, 'PUT');
              read = true;
              return http.Response('', 204);
            default:
              fail('Unexpected request: ${request.method} ${request.url.path}');
          }
        }),
      )));

  Future<void> mount(WidgetTester tester, SessionController session) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(430, 932);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
        RepaintBoundary(key: capture, child: DilaDriveApp(session)));
    await tester.pumpAndSettle();
  }

  Future<void> shot(WidgetTester tester, String name) async {
    if (!Platform.environment.containsKey('DILADRIVE_CAPTURE_10A')) return;
    await tester.runAsync(() async {
      final boundary =
          capture.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final rendered = await boundary.toImage();
      final bytes = await rendered.toByteData(format: ui.ImageByteFormat.png);
      final directory = Directory('../docs/phase-10a-screenshots');
      await directory.create(recursive: true);
      await File('${directory.path}/$name.png')
          .writeAsBytes(bytes!.buffer.asUint8List());
      rendered.dispose();
    });
  }

  testWidgets(
      'shared login validates inputs, toggles password and reports connection failure',
      (tester) async {
    final session = controller()..restoring = false;
    await mount(tester, session);
    await shot(tester, '01-shared-login');
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    await tester.tap(find.byTooltip('Show password'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Hide password'), findsOneWidget);
    await tester.enterText(
        find.byType(TextFormField).at(0), 'aina@example.test');
    await tester.enterText(
        find.byType(TextFormField).at(1), 'fixture-password');
    offline = true;
    tester.view.viewInsets = const FakeViewPadding(bottom: 360);
    addTearDown(tester.view.resetViewInsets);
    await tester.ensureVisible(find.text('Sign In'));
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    expect(find.text("Can't reach the server."), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  for (final corporate in [false, true]) {
    testWidgets(
        '${corporate ? 'Corporate' : 'Individual'} registration sends the nested contract',
        (tester) async {
      await mount(tester, controller()..restoring = false);
      await tester.tap(find.text('Create an account'));
      await tester.pumpAndSettle();
      // The handoff has one password field with a show/hide toggle.
      final show = find.byTooltip('Show password');
      await tester.ensureVisible(show);
      await tester.tap(show);
      await tester.pumpAndSettle();
      final hide = find.byTooltip('Hide password');
      expect(hide, findsOneWidget);
      await tester.tap(hide);
      await tester.pumpAndSettle();
      if (corporate) {
        await tester.tap(find.text('Corporate'));
        await tester.pumpAndSettle();
      }
      await shot(
          tester,
          corporate
              ? '03-corporate-registration'
              : '02-individual-registration');

      Finder input(String label) => find.descendant(
          of: find.ancestor(
              of: find.text(label), matching: find.byType(DdTextField)),
          matching: find.byType(TextFormField));
      Future<void> scrollTo(String label) async {
        await tester.scrollUntilVisible(find.text(label), 175,
            scrollable: find.byType(Scrollable).first);
      }

      for (final (label, value) in [
        if (corporate) ...[
          ('Company name', 'Example Transport'),
          ('Company address', 'Test Address'),
          ('Contact person', 'Aina'),
        ] else
          ('Full name', 'Test Customer'),
        ('Email', 'aina@example.test'),
        ('Phone number', '0123456789'),
        ('Password', 'fixture-password'),
      ]) {
        await scrollTo(label);
        await tester.enterText(input(label), value);
      }
      await scrollTo('Submit registration');
      if (!corporate) {
        duplicate = true;
        await tester.tap(find.text('Submit registration'));
        await tester.pumpAndSettle();
        await tester.scrollUntilVisible(
            find.text('This email address is already registered.'), -175,
            scrollable: find.byType(Scrollable).first);
        await tester.pumpAndSettle();
        expect(find.text('This email address is already registered.'),
            findsOneWidget);
        duplicate = false;
        await scrollTo('Email');
        await tester.enterText(input('Email'), 'different@example.test');
        await scrollTo('Submit registration');
      }
      await tester.ensureVisible(find.text('Submit registration'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Submit registration'));
      await tester.pumpAndSettle();
      expect(find.text('Registration submitted'), findsOneWidget);
      expect(registered!['identity'], isNot(contains('confirmation')));
      expect(registered!['customer']['type'],
          corporate ? 'CORPORATE' : 'INDIVIDUAL');
      expect(registered!['customer'], isNot(contains('companyRegNo')));
      if (corporate) {
        expect(registered!['customer']['companyAddress'], 'Test Address');
      } else {
        await shot(tester, '04-registration-success');
      }
    });
  }

  for (final accountRole in ['ADMIN', 'SUPER_ADMIN']) {
    test(
        '$accountRole is rejected based on the authorized account and logged out',
        () async {
      role = accountRole;
      final session = controller();
      await expectLater(session.login('aina@example.test', 'fixture-password'),
          throwsA(anything));
      expect(session.session, isNull);
      expect(logouts, 1);
      await session.restore();
      expect(session.session, isNull);
    });
  }

  for (final entry in ['PENDING', 'VERIFIED', 'REJECTED', 'DRIVER'].indexed) {
    final (index, state) = entry;
    testWidgets('$state role shell and session flow', (tester) async {
      if (state == 'DRIVER') {
        role = 'DRIVER';
      } else {
        verification = state;
      }
      final session = controller()..restoring = false;
      await session.login('aina@example.test', 'fixture-password');
      final restored = controller();
      await restored.restore();
      expect(restored.session?.role, role);
      await mount(tester, restored);
      expect(find.text('Aina Rahman'), findsOneWidget);
      await shot(
          tester,
          [
            '05-pending-home',
            '06-verified-home',
            '07-rejected-home',
            '10-driver-home'
          ][index]);
      if (state == 'REJECTED') {
        expect(find.text('Company address could not be verified.'),
            findsOneWidget);
      }
      if (role == 'CUSTOMER') {
        await tester.tap(tab('Book'));
        await tester.pumpAndSettle();
        expect(
            find.text(switch (state) {
              'VERIFIED' => 'Step 1 of 3 · Route',
              'REJECTED' => 'Company address could not be verified.',
              _ =>
                'An administrator must verify your account before you can book.',
            }),
            findsOneWidget);
        await tester.pageBack();
        await tester.pumpAndSettle();
      }
      if (state == 'PENDING') {
        expired = true;
        final request = restored.refresh();
        await expectLater(request, throwsA(anything));
        await tester.pumpAndSettle();
        expect(find.text('Your session has expired. Sign in again.'),
            findsOneWidget);
        return;
      }
      if (state == 'REJECTED') return;
      await tester.tap(tab('Profile'));
      await tester.pumpAndSettle();
      await shot(tester,
          role == 'DRIVER' ? '11-driver-profile' : '08-customer-profile');
      expect(find.bySemanticsLabel('Notifications, unread'), findsOneWidget);
      await tester.tap(tab('Notifications'));
      await tester.pumpAndSettle();
      // Both roles open the inbox as tab 3; the unread item offers Mark all read.
      expect(tester.widget<DdTabBar>(find.byType(DdTabBar)).selected, 3);
      expect(find.text('Mark all read'), findsOneWidget);
      await shot(
          tester,
          role == 'DRIVER'
              ? '12-driver-notifications'
              : '09-customer-notifications');
      await tester.tap(find.text('Trip assigned'));
      await tester.pumpAndSettle();
      expect(find.byType(TripDetail), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text('Mark all read'), findsNothing);
      expect(read, isTrue);
      await tester.tap(tab('Profile'));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Sign out'), 200,
          scrollable: find.byType(Scrollable).first);
      await tester.ensureVisible(find.text('Sign out'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign out'));
      await tester.pumpAndSettle();
      expect(find.text('Sign out?'), findsOneWidget);
      if (role == 'DRIVER') await shot(tester, '13-logout-confirmation');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign out'));
      await tester.pumpAndSettle();
      expect(logouts, 1);
      expect(find.text('Create an account'), findsOneWidget);
    });
  }
}
