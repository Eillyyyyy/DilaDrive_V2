import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/models/api_models.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/routes/destinations.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/services/document_opener.dart';
import 'package:diladrive_v2/services/place_lookup.dart';
import 'package:diladrive_v2/views/customer/booking_form.dart';
import 'package:diladrive_v2/views/customer/bookings.dart';
import 'package:diladrive_v2/views/customer/documents.dart';
import 'package:diladrive_v2/views/customer/customer_home.dart';
import 'package:diladrive_v2/views/customer/update_account.dart';
import 'package:diladrive_v2/views/shared/notifications.dart';
import 'package:diladrive_v2/views/shared/profile.dart';
import 'package:diladrive_v2/views/shared/trips.dart';
import 'package:diladrive_v2/theme/app_theme.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const id = '12345678-1234-1234-1234-123456789abc';
const category = 'vehicle-sedan';
const pickup = {'address': 'KL Sentral', 'latitude': 3.13, 'longitude': 101.68};
const dropoff = {'address': 'KLIA', 'latitude': 2.75, 'longitude': 101.71};
const booking = {
  'id': id,
  'reference': 'BK-TEST',
  'status': 'PENDING',
  'pickup': pickup,
  'dropoff': dropoff,
  'pickupAt': '2090-12-02T11:30:00+08:00',
  'passengers': 1,
  'luggage': {'small': 1, 'medium': 1, 'large': 0},
  'category': {'id': category, 'name': 'Sedan'},
  'estimatedFare': 30,
};

http.Response reply(Object value, [int status = 200]) => http.Response(
      jsonEncode(value),
      status,
      headers: {'content-type': 'application/json'},
    );
TransportRepository repository(
        Future<http.Response> Function(http.Request) handle) =>
    TransportRepository(
        ApiClient(base: 'http://fixture.test/api', client: MockClient(handle))
          ..token = 'test-customer');

void main() {
  final capture = GlobalKey();

  setUpAll(() async {
    final dir = Platform.environment['DILADRIVE_CAPTURE_11B1'] ??
        Platform.environment['DILADRIVE_CAPTURE_10B'];
    if (dir == null) return;
    final fonts = FontLoader('Roboto');
    for (final weight in ['regular', 'medium', 'bold']) {
      fonts.addFont(File('$dir/roboto-$weight.ttf')
          .readAsBytes()
          .then(ByteData.sublistView));
    }
    await fonts.load();
    await (FontLoader('MaterialIcons')
          ..addFont(File('$dir/materialicons-regular.otf')
              .readAsBytes()
              .then(ByteData.sublistView)))
        .load();
  });
  Future<void> mount(WidgetTester tester, Widget widget,
      {bool settle = true}) async {
    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(RepaintBoundary(
        key: capture,
        child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: appTheme(),
            home: widget)));
    if (settle) await tester.pumpAndSettle();
  }

  Future<void> shot(WidgetTester tester, String name) async {
    final capture11 =
        Platform.environment.containsKey('DILADRIVE_CAPTURE_11B1');
    if (capture11 &&
        !['11-location-suggestions', '12-new-booking-locations']
            .contains(name)) {
      return;
    }
    if (!capture11 &&
        !Platform.environment.containsKey('DILADRIVE_CAPTURE_10B')) {
      return;
    }
    await tester.runAsync(() async {
      final boundary =
          capture.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await boundary.toImage();
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      final folder = Directory(capture11
          ? '../docs/phase-11b1-screenshots'
          : '../docs/phase-10b-screenshots');
      await folder.create(recursive: true);
      await File('${folder.path}/$name.png')
          .writeAsBytes(data!.buffer.asUint8List());
      image.dispose();
    });
  }

  Future<void> tap(WidgetTester tester, String label) async {
    final matches = find.text(label);
    if (matches.evaluate().isEmpty &&
        find.byType(BookingForm).evaluate().isNotEmpty) {
      await tester.scrollUntilVisible(matches, 140,
          scrollable: find.byType(Scrollable).first);
    }
    final target = matches.last;
    await tester.ensureVisible(target);
    await tester.pumpAndSettle();
    await tester.tap(target);
    await tester.pumpAndSettle();
  }

  /// Opens the pickup or drop-off row on the route sheet, chosen or empty.
  Future<void> openRow(WidgetTester tester, String label) async {
    await tester.tap(find.bySemanticsLabel(RegExp('^(Choose )?$label')));
    await tester.pumpAndSettle();
  }

  /// Lets the debounced estimate request run and complete.
  Future<void> settleEstimate(WidgetTester tester) async {
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pumpAndSettle();
  }

  test('rejects invalid coordinates and accepts resolved locations', () {
    expect(validBookingLocation(pickup), isTrue);
    expect(validBookingLocation({...pickup, 'latitude': 91}), isFalse);
    expect(validBookingLocation({...pickup, 'longitude': double.nan}), isFalse);
    expect(validBookingLocation({...pickup, 'address': ' '}), isFalse);
  });

  test(
      'notification destinations reject malformed IDs and enforce corporate PO visibility',
      () {
    final repo = repository((_) async => reply({}));
    expect(
        notificationDestination('/purchase-orders/$id', repo,
            customer: true, corporate: false),
        isNull);
    expect(
        notificationDestination('/purchase-orders/$id', repo,
            customer: true, corporate: true),
        isA<DocumentDetail>());
    expect(
        notificationDestination('/quotations/$id', repo,
            customer: true, corporate: false),
        isA<QuotationDetail>());
    expect(
        notificationDestination('/trips/$id', repo,
            customer: true, corporate: false),
        isA<TripDetail>());
    expect(
        notificationDestination('/bookings/${'-' * 36}', repo,
            customer: true, corporate: true),
        isNull);
  });

  test(
      'profile PATCH supplies the authorized nested DTO and excludes immutable fields',
      () async {
    final bodies = <Object?>[];
    final repo = repository((request) async {
      expect(request.method, 'PATCH');
      expect(request.url.path, '/api/accounts/me');
      bodies.add(jsonDecode(request.body));
      return reply({});
    });
    await repo.updateCustomer(fullName: 'Aina', phone: '0123456789');
    await repo.updateCustomer(
        fullName: 'Aina',
        phone: '0123456789',
        company: {'companyName': 'Example'});
    expect(bodies, [
      {'fullName': 'Aina', 'phone': '0123456789'},
      {
        'fullName': 'Aina',
        'phone': '0123456789',
        'customer': {'companyName': 'Example'}
      },
    ]);
  });

  for (final outcome in [
    'route unavailable',
    'no priced vehicle',
    'fare change'
  ]) {
    testWidgets('booking edit handles $outcome', (tester) async {
      var writes = 0;
      final repo = repository((request) async {
        expect(request.headers['Authorization'], 'Bearer test-customer');
        if (request.url.path == '/api/locations/route') {
          if (outcome == 'route unavailable') {
            return reply(
                {'detail': 'Trusted road routing is not configured.'}, 503);
          }
          final input = jsonDecode(request.body) as Map;
          return reply({
            'distanceKm': 14.25,
            'durationMillis': 900000,
            'geometry': [
              [input['pickup'], input['dropoff']]
            ],
          });
        }
        if (request.url.path.endsWith('/estimate')) {
          expect(request.url.path, '/api/bookings/$id/estimate');
          final input = jsonDecode(request.body) as Map;
          expect(input['pickupAt'], '2090-12-02T11:30:00');
          expect(input['luggage'], booking['luggage']);
          return reply({
            'distanceKm': 14.25,
            'pickupAt': booking['pickupAt'],
            'estimatedEndAt': '2090-12-02T12:15:00+08:00',
            'recommendedCategoryId': category,
            'categories': [
              if (outcome == 'fare change')
                {'id': category, 'name': 'Sedan', 'estimatedFare': 35}
            ],
          });
        }
        expect(request.method, 'PUT');
        expect(request.url.path, '/api/bookings/$id');
        final payload = jsonDecode(request.body) as Map;
        expect(payload['acceptance'],
            {'categoryId': category, 'estimatedFare': 35});
        writes++;
        if (writes == 1) {
          return reply({'detail': 'The original hold was kept.'}, 409);
        }
        return reply({...booking, 'estimatedFare': 35});
      });
      await mount(
          tester, BookingForm(repo, corporate: true, existing: booking));
      if (outcome == 'fare change') {
        await shot(tester, '01-edit-pickup-dropoff');
      }
      await openRow(tester, 'Pickup');
      expect(find.text('Search for a place'), findsOneWidget);
      if (outcome == 'fare change') await shot(tester, '02-location-search');
      await tester.pageBack();
      await tester.pumpAndSettle();
      if (outcome == 'route unavailable') {
        expect(find.textContaining('Trusted road routing is not configured.'),
            findsOneWidget);
        expect(
            tester
                .widget<DdButton>(find.widgetWithText(DdButton, 'Continue'))
                .onPressed,
            isNull);
        return;
      }
      await tap(tester, 'Continue');
      expect(find.text('11:30'), findsOneWidget);
      if (outcome == 'fare change') {
        await shot(tester, '03-trip-details');
        await tap(tester, '11:30');
        await shot(tester, '23-pickup-time-selector');
        await tap(tester, '11:30');
      }
      // The estimate runs by itself once the trip details are valid.
      await settleEstimate(tester);
      if (outcome == 'no priced vehicle') {
        expect(find.textContaining('No suitable vehicles'), findsOneWidget);
        await shot(tester, '04-no-vehicle');
      } else {
        await shot(tester, '05-vehicle-selection');
        await tap(tester, 'Save changes');
        expect(find.text('Accept changed booking'), findsOneWidget);
        await tap(tester, 'Accept and save');
        expect(find.text('The original hold was kept.'), findsOneWidget);
        await tap(tester, 'Refresh estimate');
        await tap(tester, 'Save changes');
        await tap(tester, 'Accept and save');
        expect(find.text('BK-TEST'), findsOneWidget);
        expect(find.text('Booking updated'), findsOneWidget);
        expect(writes, 2);
        await shot(tester, '07-server-confirmation');
      }
    });
  }

  testWidgets(
      'pending booking cancellation refreshes status and disables the mutation',
      (tester) async {
    var cancelled = false;
    final repo = repository((request) async {
      if (request.url.path.endsWith('/cancel')) {
        expect(request.method, 'POST');
        cancelled = true;
      }
      return reply({...booking, if (cancelled) 'status': 'CANCELLED'});
    });
    await mount(tester, BookingDetail(repo, id, corporate: true));
    await shot(tester, '08-booking-detail');
    await tap(tester, 'Cancel booking');
    expect(find.text('Cancel booking?'), findsOneWidget);
    await shot(tester, '09-cancel-confirmation');
    await tap(tester, 'Cancel booking');
    expect(cancelled, isTrue);
    expect(find.text('Cancelled'), findsOneWidget);
    expect(find.text('Cancel booking'), findsNothing);
  });

  testWidgets(
      'customer trip displays persisted milestones and no driver controls',
      (tester) async {
    await mount(
        tester,
        TripDetail(
            repository((_) async => reply({
                  'bookingReference': 'BK-TEST',
                  'status': 'ARRIVED_PICKUP',
                  'pickupAddress': pickup['address'],
                  'dropoffAddress': dropoff['address'],
                  'driverName': 'Test Driver',
                  'vehicle': {'registrationNumber': 'TEST 123'},
                  'milestones': {
                    'onTheWayAt': '2090-12-02T10:55:00+08:00',
                    'arrivedPickupAt': '2090-12-02T11:25:00+08:00'
                  },
                })),
            id,
            driver: false));
    expect(find.text('Assigned'), findsOneWidget);
    expect(find.text('Passenger Picked Up'), findsOneWidget);
    expect(find.text('Upload proof'), findsNothing);
    await shot(tester, '10-trip-timeline');
  });

  test('expiry hides persisted issued quotation response', () {
    expect(
        quotationCanRespond(
            {'status': 'ISSUED', 'validUntil': '2020-01-01T00:00:00Z'}),
        isFalse);
    expect(
        quotationCanRespond(
            {'status': 'ISSUED', 'validUntil': '2090-01-01T00:00:00Z'}),
        isTrue);
    expect(
        quotationCanRespond(
            {'status': 'SUPERSEDED', 'validUntil': '2090-01-01T00:00:00Z'}),
        isFalse);
  });

  testWidgets('refreshes a changed fare and creates one confirmed booking',
      (tester) async {
    var writes = 0;
    var estimates = 0;
    var previews = 0;
    final repo = repository((request) async {
      if (request.url.path == '/api/locations/autocomplete') {
        expect(request.headers['Authorization'], 'Bearer test-customer');
        return reply([
          request.url.queryParameters['text'] == 'pickup' ? pickup : dropoff
        ]);
      }
      final payload = jsonDecode(request.body) as Map;
      if (request.url.path == '/api/locations/route') {
        expect(payload['pickup'], {'latitude': 3.13, 'longitude': 101.68});
        expect(payload['dropoff'], {'latitude': 2.75, 'longitude': 101.71});
        previews++;
        return reply({
          'distanceKm': 23.53,
          'durationMillis': 2400000,
          'airportRelated': true,
          'geometry': [
            [payload['pickup'], payload['dropoff']]
          ],
        });
      }
      expect(payload['pickup'], pickup);
      expect(payload['dropoff'], dropoff);
      expect(payload.containsKey('flight'), isFalse);
      if (request.url.path.endsWith('/estimate')) {
        expect(request.url.path, '/api/bookings/estimate');
        estimates++;
        return reply({
          'distanceKm': estimates == 1 ? 23.53 : 24.53,
          'recommendedCategoryId': category,
          'categories': [
            {
              'id': category,
              'name': 'Sedan',
              'maxPassengers': 4,
              'estimatedFare': estimates == 1 ? 47.06 : 49.06,
              'ratePerKm': 2.00
            }
          ],
        });
      }
      expect(request.method, 'POST');
      expect(request.url.path, '/api/bookings');
      expect(payload['categoryId'], category);
      writes++;
      if (writes == 1) {
        expect(payload['acceptedFare'], 47.06);
        return reply({'detail': 'Estimated fare changed.'}, 409);
      }
      expect(payload['acceptedFare'], 49.06);
      return reply(booking, 201);
    });
    await mount(tester, BookingForm(repo, corporate: false));
    expect(
        tester
            .widget<DdButton>(find.widgetWithText(DdButton, 'Continue'))
            .onPressed,
        isNull);
    for (final (label, query, address) in [
      ('Pickup', 'pickup', 'KL Sentral'),
      ('Drop-off', 'dropoff', 'KLIA'),
    ]) {
      await openRow(tester, label);
      await tester.enterText(find.byType(TextField), query);
      await tester.tap(find.byTooltip('Search places'));
      await tester.pumpAndSettle();
      if (query == 'pickup') await shot(tester, '11-location-suggestions');
      await tap(tester, address);
      await tap(tester, 'Use this location');
    }
    expect(previews, 1);
    expect(find.textContaining('23.53 km'), findsOneWidget);
    expect(find.byType(PolylineLayer), findsOneWidget);
    await shot(tester, '12-new-booking-locations');
    await tap(tester, 'Continue');
    // Airport route: the optional flight number is offered.
    expect(find.textContaining('Flight number'), findsOneWidget);
    expect(find.text('Choose a pickup time to see vehicles and fares.'),
        findsOneWidget);
    expect(estimates, 0);
    // Late at night the date moves to tomorrow, where every slot is open.
    var slots = pickupSlots(malaysiaNow(), malaysiaNow());
    if (slots.isEmpty) {
      final now = malaysiaNow();
      final next = DateTime(now.year, now.month, now.day + 1);
      await tap(
          tester,
          longDate(DateTime.utc(now.year, now.month, now.day)
              .subtract(const Duration(hours: 8))));
      // Month ends need the picker's next-month arrow.
      if (next.month != now.month) {
        await tester.tap(find.byTooltip('Next month'));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('${next.day}').last);
      await tap(tester, 'OK');
      slots = pickupSlots(next, malaysiaNow());
    }
    await tap(tester, 'Select');
    await tap(tester, '${two(slots.last ~/ 60)}:${two(slots.last % 60)}');
    await settleEstimate(tester);
    expect(find.text('Up to 4 passengers'), findsOneWidget);
    expect(find.text('Recommended'), findsOneWidget);
    expect(estimates, 1);
    expect(find.text('RM 47.06'), findsNWidgets(2));
    await tap(tester, 'Submit booking request');
    final confirm = find.widgetWithText(FilledButton, 'Confirm');
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(writes, 1);
    expect(find.text('BK-TEST'), findsNothing);
    expect(find.text('Estimated fare changed.'), findsOneWidget);
    await tap(tester, 'Refresh estimate');
    expect(estimates, 2);
    expect(find.text('RM 49.06'), findsNWidgets(2));
    await tap(tester, 'Submit booking request');
    await tap(tester, 'Confirm');
    expect(writes, 2);
    expect(previews, 1);
    expect(find.text('BK-TEST'), findsOneWidget);
    expect(find.text('Pending'), findsOneWidget);
    await shot(tester, '13-new-booking-success');
  });

  testWidgets('late autocomplete results cannot replace a newer search',
      (tester) async {
    final first = Completer<http.Response>();
    final repo = repository((request) async {
      expect(request.url.path, '/api/locations/autocomplete');
      if (request.url.queryParameters['text'] == 'KLIA') return first.future;
      return reply([
        dropoff,
        {'address': 'Missing coordinate', 'latitude': 2.75}
      ]);
    });
    await mount(tester, BookingForm(repo, corporate: false));
    await openRow(tester, 'Pickup');
    final field = find.byType(TextField);
    await tester.enterText(field, 'KLIA');
    await tester.pump(const Duration(milliseconds: 550));
    await tester.enterText(field, 'KLIA Terminal 2');
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pumpAndSettle();
    expect(find.text(dropoff['address'] as String), findsOneWidget);
    expect(find.text('Missing coordinate'), findsNothing);
    first.complete(reply([pickup]));
    await tester.pumpAndSettle();
    expect(find.text(pickup['address'] as String), findsNothing);
    await tester.enterText(field, '');
    await tester.pumpAndSettle();
    expect(find.text(dropoff['address'] as String), findsNothing);
  });

  testWidgets('a late route preview cannot replace the newer location',
      (tester) async {
    const city = {
      'address': 'Putrajaya',
      'latitude': 2.92,
      'longitude': 101.68,
    };
    final originalPreview = Completer<http.Response>();
    final repo = repository((request) async {
      if (request.url.path.endsWith('/autocomplete')) return reply([city]);
      final payload = jsonDecode(request.body) as Map;
      if (payload['dropoff']['latitude'] == dropoff['latitude']) {
        return originalPreview.future;
      }
      return reply({
        'distanceKm': 22,
        'durationMillis': 900000,
        'airportRelated': false,
        'geometry': [
          [payload['pickup'], payload['dropoff']]
        ],
      });
    });
    await mount(tester, BookingForm(repo, corporate: false, existing: booking),
        settle: false);
    await openRow(tester, 'Drop-off');
    await tester.enterText(find.byType(TextField), 'putrajaya');
    await tester.tap(find.byTooltip('Search places'));
    await tester.pumpAndSettle();
    await tap(tester, 'Putrajaya');
    await tap(tester, 'Use this location');
    expect(find.textContaining('22.00 km'), findsOneWidget);
    originalPreview.complete(reply({
      'distanceKm': 99,
      'durationMillis': 900000,
      'airportRelated': true,
      'geometry': [
        [pickup, dropoff]
      ],
    }));
    await tester.pumpAndSettle();
    expect(find.textContaining('22.00 km'), findsOneWidget);
    expect(find.textContaining('99.00 km'), findsNothing);
  });

  testWidgets('location changes hide and clear stale airport flight details',
      (tester) async {
    const city = {
      'address': 'Putrajaya',
      'latitude': 2.92,
      'longitude': 101.68,
    };
    final repo = repository((request) async {
      if (request.url.path.endsWith('/autocomplete')) {
        return reply([
          request.url.queryParameters['text'] == 'putrajaya' ? city : dropoff
        ]);
      }
      final payload = jsonDecode(request.body) as Map;
      expect(request.url.path, '/api/locations/route');
      return reply({
        'distanceKm': 22,
        'durationMillis': 900000,
        'airportRelated': payload['dropoff']['latitude'] == dropoff['latitude'],
        'geometry': [
          [payload['pickup'], payload['dropoff']]
        ],
      });
    });
    await mount(
        tester,
        BookingForm(repo, corporate: false, existing: {
          ...booking,
          'flight': {'number': 'TEST123', 'at': '2090-12-02T09:00:00+08:00'},
        }));
    await tap(tester, 'Continue');
    expect(find.text('TEST123'), findsOneWidget);
    for (final (query, address) in [
      ('putrajaya', 'Putrajaya'),
      ('klia', 'KLIA')
    ]) {
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      await openRow(tester, 'Drop-off');
      await tester.enterText(find.byType(TextField), query);
      await tester.tap(find.byTooltip('Search places'));
      await tester.pumpAndSettle();
      await tap(tester, address);
      await tap(tester, 'Use this location');
      await tap(tester, 'Continue');
      expect(find.text('TEST123'), findsNothing);
      // Only an airport route offers the (now empty) flight number.
      expect(find.textContaining('Flight number'),
          query == 'klia' ? findsOneWidget : findsNothing);
    }
  });

  for (final corporate in [false, true]) {
    testWidgets(
        'profile and update UI for ${corporate ? 'corporate' : 'individual'} customer',
        (tester) async {
      final profile = {
        'account': {
          'fullName': 'Aina Rahman',
          'email': 'aina@example.test',
          'role': 'CUSTOMER',
          'phone': '0123456789'
        },
        'customer': {
          'type': corporate ? 'CORPORATE' : 'INDIVIDUAL',
          'verificationStatus': 'VERIFIED',
          if (corporate) ...{
            'companyName': 'Example Sdn Bhd',
            'companyAddress': 'KL Sentral',
            'contactPerson': 'Aina'
          },
        },
      };
      final session =
          SessionController(repository((request) async => reply(profile)))
            ..profile = profile;
      await mount(
          tester, Scaffold(body: Profile(session, notifications: () {})));
      await shot(
          tester, corporate ? '15-corporate-profile' : '14-individual-profile');
      await tap(tester, 'Edit profile');
      expect(find.byType(UpdateAccount), findsOneWidget);
      expect(
          find.text('Company name'), corporate ? findsOneWidget : findsNothing);
      if (corporate) await shot(tester, '16-update-account');
    });
  }

  testWidgets(
      'customer home, booking list, documents and inbox display authorized records',
      (tester) async {
    const bookingReference = 'BK-26-10000';
    const invoiceNumber = 'INV-26-0001';
    final repo = repository((request) async {
      if (request.url.path.endsWith('unread-count')) {
        return reply({'unreadCount': 1});
      }
      if (request.url.path == '/api/business-documents/INVOICE/$id') {
        return reply({
          'document': {'number': invoiceNumber, 'amount': 30}
        });
      }
      final items = switch (request.url.path) {
        '/api/bookings' => [
            {...booking, 'reference': bookingReference}
          ],
        '/api/business-documents' => [
            {
              'type': 'INVOICE',
              'reference': invoiceNumber,
              'id': id,
              'amount': 30,
            }
          ],
        '/api/notifications' => [
            {
              'id': id,
              'title': 'Booking updated',
              'type': 'BOOKING_UPDATED',
              'read': false,
              'message': 'Your booking was updated.',
              'targetRoute': '/bookings/$id',
            }
          ],
        _ => <Json>[],
      };
      return reply(
          {'items': items, 'page': 0, 'size': 20, 'total': items.length});
    });
    final session = SessionController(repo)
      ..profile = {
        'account': {'fullName': 'Aina Rahman'},
        'customer': {'type': 'INDIVIDUAL', 'verificationStatus': 'VERIFIED'},
      };
    await mount(tester,
        Scaffold(body: CustomerHome(session, corporate: false, onBook: () {})));
    await shot(tester, '17-customer-home');
    await tester.pumpWidget(
        MaterialApp(theme: appTheme(), home: const SizedBox.shrink()));
    await mount(tester, Scaffold(body: Bookings(repo, corporate: false)));
    expect(find.text(bookingReference), findsOneWidget);
    await shot(tester, '18-my-bookings');
    await tester.pumpWidget(const SizedBox.shrink());
    await mount(tester, Documents(repo));
    expect(find.textContaining(invoiceNumber), findsOneWidget);
    await shot(tester, '19-business-documents');
    await tester.tap(find.textContaining(invoiceNumber));
    await tester.pumpAndSettle();
    expect(find.text('Preview PDF'), findsOneWidget);
    await shot(tester, '24-pdf-actions');
    await tester.pumpWidget(const SizedBox.shrink());
    await mount(tester, Notifications(repo, customer: true, onRead: () {}));
    expect(find.text('Booking updated'), findsOneWidget);
    await shot(tester, '20-notifications');
  });

  test(
      'protected PDF uses a private Bearer request and rejects invalid content',
      () async {
    final repo = repository((request) async {
      expect(request.headers['Authorization'], 'Bearer test-customer');
      expect(request.url.path, '/api/business-documents/INVOICE/$id/pdf');
      expect(request.url.queryParameters, {'download': 'true'});
      return http.Response('not a PDF', 200);
    });
    await expectLater(
        DocumentOpener(repo)
            .pdf('/business-documents/INVOICE/$id/pdf', id, download: true),
        throwsA(isA<ApiFailure>()));
  });

  for (final approve in [true, false]) {
    testWidgets('quotation response sends the authorized decision',
        (tester) async {
      var responded = false;
      final repo = repository((request) async {
        if (request.url.path.startsWith('/api/bookings/')) {
          return reply(booking);
        }
        if (request.method == 'POST') {
          expect(request.url.path, '/api/quotations/$id/response');
          final payload = jsonDecode(request.body) as Map;
          expect(payload['decision'], approve ? 'APPROVE' : 'REJECT');
          expect(payload['rejectionReason'], approve ? null : 'Please revise.');
          responded = true;
          return reply({});
        }
        return reply({
          'id': id,
          'bookingId': id,
          'number': 'QUO-TEST',
          'amount': 30,
          'revision': 1,
          'validUntil': '2090-12-02T11:30:00+08:00',
          'status': responded
              ? approve
                  ? 'APPROVED'
                  : 'REJECTED'
              : 'ISSUED',
        });
      });
      await mount(tester, QuotationDetail(repo, id));
      if (approve) await shot(tester, '21-quotation-detail');
      await tap(tester, approve ? 'Approve quotation' : 'Reject');
      if (approve) await shot(tester, '22-quotation-response');
      await tap(tester, 'Confirm');
      if (!approve) {
        await tester.enterText(find.byType(TextField), 'Please revise.');
        await tap(tester, 'Reject quotation');
      }
      expect(responded, isTrue);
      expect(find.text('Approve quotation'), findsNothing);
    });
  }
}
