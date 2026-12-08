import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/models/api_models.dart';
import 'package:diladrive_v2/models/private_image.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/routes/destinations.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/services/private_image_picker.dart';
import 'package:diladrive_v2/theme/app_theme.dart';
import 'package:diladrive_v2/views/driver/driver_profile.dart';
import 'package:diladrive_v2/views/driver/driver_trips.dart';
import 'package:diladrive_v2/views/shared/notifications.dart';
import 'package:diladrive_v2/views/shared/trips.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:image_picker/image_picker.dart';

const tripId = '12345678-1234-1234-1234-123456789abc';
const path = '/api/trips/$tripId';
const when = '2026-12-03T14:30:00+08:00';
final sampleImage = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAALQAAABoCAYAAABYMdpmAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAG0SURBVHhe7dJBaQMAEATA2ojLSquI6IiV1MA9AhtYWOYxDubn7/l6wwqhmSI0U4RmitBMEZopQjNFaKYIzRShmSI0U4RmitBMEZopQjNFaKYIzRShmSI0U4RmitBMEZopQjNFaKYIzRShmSI0U4RmitBMEZopXw/9ePzCx65DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUEJoqq5DCaGpug4lhKbqOpQQmqrrUOLroaFJaKYIzRShmSI0U4RmitBMEZopQjNFaKYIzRShmSI0U4RmitBMEZopQjNFaKYIzRShmSI0U4RmyOv9D9lx8+iOphEiAAAAAElFTkSuQmCC',
);

class FixtureImagePicker extends PrivateImagePicker {
  final sources = <ImageSource>[];
  @override
  Future<PrivateImage?> pick(ImageSource source) async {
    sources.add(source);
    return PrivateImage(sampleImage, 'png');
  }
}

class UnavailableImagePicker extends PrivateImagePicker {
  @override
  Future<PrivateImage?> pick(ImageSource source) async {
    throw const ApiFailure(0,
        'Image selection is unavailable. Check camera or photo permissions and try again.');
  }
}

const statuses = [
  'ASSIGNED',
  'ON_THE_WAY',
  'ARRIVED_PICKUP',
  'PICKED_UP',
  'ARRIVED_DESTINATION',
  'COMPLETED',
];
const milestones = [
  'onTheWayAt',
  'arrivedPickupAt',
  'pickedUpAt',
  'arrivedDestinationAt',
  'completedAt',
];
const actions = [
  'Start Trip',
  'Arrived at Pickup',
  'Passenger Picked Up',
  'Arrived at Destination',
  'Complete Trip',
];

Map<String, dynamic> trip(int current, {bool proof = false}) => {
      'id': tripId,
      'bookingReference': 'BK-26-10000',
      'status': statuses[current],
      'pickupAt': when,
      'pickupAddress': 'KL Sentral',
      'dropoffAddress': 'KLIA Terminal 1',
      'customer': {'name': 'Synthetic Customer', 'phone': '0123456789'},
      'vehicle': {
        'brand': 'Test',
        'model': 'Van',
        'registrationNumber': 'TEST 813'
      },
      'passengers': 3,
      'luggage': {'small': 2, 'large': 1},
      'specialRequest': 'Meet at the main entrance.',
      'flight': {'number': 'TEST123', 'at': when},
      'proofAvailable': proof,
      'milestones': {for (var i = 0; i < current; i++) milestones[i]: when},
    };

http.Response json(Object result, [int status = 200]) =>
    http.Response(jsonEncode(result), status,
        headers: {'content-type': 'application/json'});

TransportRepository repo(
        Future<http.Response> Function(http.Request) handler) =>
    TransportRepository(ApiClient(
        base: 'https://fixture.test/api',
        client: MockClient((request) {
          expect(request.headers['Authorization'], 'Bearer fixture-driver');
          return handler(request);
        }))
      ..token = 'fixture-driver');

void main() {
  final surface = GlobalKey();
  setUpAll(() async {
    final dir = Platform.environment['DILADRIVE_CAPTURE_10C'];
    if (dir == null) return;
    final font = FontLoader('Roboto');
    for (final weight in ['regular', 'medium', 'bold']) {
      font.addFont(File('$dir/roboto-$weight.ttf')
          .readAsBytes()
          .then(ByteData.sublistView));
    }
    await font.load();
    await (FontLoader('MaterialIcons')
          ..addFont(File('$dir/materialicons-regular.otf')
              .readAsBytes()
              .then(ByteData.sublistView)))
        .load();
  });

  Future<void> mount(WidgetTester tester, Widget view) async {
    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(RepaintBoundary(
        key: surface,
        child: MaterialApp(
            theme: appTheme(), debugShowCheckedModeBanner: false, home: view)));
    await tester.pumpAndSettle();
  }

  Future<void> shot(WidgetTester tester, String name) async {
    if (!Platform.environment.containsKey('DILADRIVE_CAPTURE_10C')) return;
    await tester.runAsync(() async {
      final boundary =
          surface.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await boundary.toImage();
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final folder = Directory('../docs/phase-10c-screenshots');
      await folder.create(recursive: true);
      await File('${folder.path}/$name.png')
          .writeAsBytes(bytes!.buffer.asUint8List());
      image.dispose();
    });
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    if (finder.evaluate().isEmpty) {
      await tester.scrollUntilVisible(finder, 270,
          scrollable: find.byType(Scrollable).last);
    }
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  testWidgets('loads actionable and empty Driver Home from authorized lists',
      (tester) async {
    var empty = false;
    var current = 0;
    final requests = <String>[];
    final advanced = <Object?>[];
    final api = repo((request) async {
      if (request.method == 'PATCH') {
        expect(request.url.path, '/api/trips/$tripId/status');
        advanced.add(jsonDecode(request.body)['status']);
        current = 1;
        return json(trip(current));
      }
      expect(request.url.path, '/api/trips');
      final scope = request.url.queryParameters['scope']!;
      requests.add(scope);
      final items = empty ? [] : [trip(current)];
      return json({'items': items, 'total': items.length});
    });
    await mount(
        tester, Scaffold(body: DriverHome(api, name: 'Synthetic Driver')));
    // Completed trips are in the History tab; Home loads active and upcoming.
    expect(requests.toSet(), {'ACTIVE', 'UPCOMING'});
    expect(find.text('NEXT TRIP'), findsOneWidget);
    expect(find.text('Test Van · TEST 813'), findsOneWidget);
    await shot(tester, '01-driver-home');

    // The primary action is the single next status, after confirmation.
    await tap(tester, find.text('Start Trip'));
    expect(find.text('Start Trip?'), findsOneWidget);
    await tap(tester, find.text('Confirm'));
    expect(advanced, ['ON_THE_WAY']);
    expect(find.text('ACTIVE TRIP'), findsOneWidget);
    expect(find.text('Arrived at Pickup'), findsOneWidget);

    empty = true;
    await tester.fling(
        find.byType(Scrollable).first, const Offset(0, 400), 1000);
    await tester.pumpAndSettle();
    expect(find.text('No trips assigned'), findsOneWidget);
    await shot(tester, '02-empty-driver-home');
  });

  testWidgets(
      'assigned list and completed history open their authorized detail',
      (tester) async {
    final api = repo((request) async {
      if (request.url.path == path) return json(trip(5, proof: true));
      expect(request.url.path, '/api/trips');
      final completed = request.url.queryParameters['scope'] == 'COMPLETED';
      return json({
        'items': [trip(completed ? 5 : 0, proof: completed)],
        'total': 1
      });
    });
    await mount(tester, Scaffold(body: DriverTrips(api)));
    expect(find.textContaining('BK-26-10000'), findsOneWidget);
    expect(find.text('Today'), findsOneWidget);
    await shot(tester, '03-assigned-trips');
    await tester.pumpWidget(const SizedBox.shrink());
    await mount(tester, Scaffold(body: DriverTrips(api, history: true)));
    expect(find.text(monthHeading(when).toUpperCase()), findsOneWidget);
    expect(find.textContaining('Proof uploaded'), findsOneWidget);
    expect(find.text('Completed'), findsOneWidget);
    await shot(tester, '15-trip-history');
    await tap(tester, find.textContaining('BK-26-10000'));
    expect(find.byType(TripDetail), findsOneWidget);
    expect(find.text('Complete Trip'), findsNothing);
    expect(find.text('Open directions'), findsNothing);
    await shot(tester, '16-historical-trip-detail');
  });

  testWidgets(
      'sequential milestones require confirmation and proof; failed upload keeps selection for retry',
      (tester) async {
    var index = 0;
    var writes = 0;
    var uploads = 0;
    var proof = false;
    var conflict = true;
    final images = FixtureImagePicker();
    final api = repo((request) async {
      if (request.url.path == '$path/status') {
        final next = jsonDecode(request.body)['status'];
        expect(next, statuses[index + 1]);
        writes++;
        if (conflict) {
          conflict = false;
          return json(
              {'detail': 'An earlier unfinished trip is still active.'}, 409);
        }
        if (next == 'COMPLETED') expect(proof, isTrue);
        index++;
      } else if (request.url.path == '$path/proof' && request.method == 'PUT') {
        expect(request.headers['content-type'],
            startsWith('multipart/form-data; boundary='));
        expect(latin1.decode(request.bodyBytes), contains('name="image"'));
        expect(latin1.decode(request.bodyBytes), contains('image/png'));
        uploads++;
        if (uploads == 1) {
          return json({'detail': 'The image upload failed.'}, 500);
        }
        proof = true;
      } else {
        expect(request.url.path, path);
      }
      return json(trip(index, proof: proof));
    });
    await mount(
        tester, TripDetail(api, tripId, driver: true, imagePicker: images));
    await shot(tester, '04-trip-detail');
    for (var i = 0; i < 4; i++) {
      final action = find.widgetWithText(DdButton, actions[i]);
      await tap(tester, action);
      if (i == 0) {
        await tap(tester, find.widgetWithText(FilledButton, 'Confirm'));
        expect(index, 0);
        await tap(tester, action);
      }
      expect(index, i);
      await shot(
          tester,
          [
            '05-assigned-milestone',
            '06-on-the-way',
            '07-arrived-at-pickup',
            '08-passenger-picked-up'
          ][i]);
      await tap(tester, find.widgetWithText(FilledButton, 'Confirm'));
      expect(index, i + 1);
    }
    // Completion is not offered until a proof photo is on file.
    expect(find.text('Complete Trip'), findsNothing);
    await shot(tester, '09-arrived-at-destination');
    await tap(tester, find.widgetWithText(DdButton, 'Add proof of service'));
    expect(find.byType(ProofOfService), findsOneWidget);
    final submit =
        find.widgetWithText(DdButton, 'Upload proof and complete trip');
    expect(tester.widget<DdButton>(submit).onPressed, isNull);
    await tap(tester, find.text('Take a photo'));
    await shot(tester, '10-proof-selection');
    await tap(tester, find.text('Choose from gallery'));
    await shot(tester, '11-image-preview');
    expect(images.sources, [ImageSource.camera, ImageSource.gallery]);
    expect(find.text('Ready to upload'), findsOneWidget);
    await tap(tester, submit);
    await tap(tester, find.widgetWithText(FilledButton, 'Confirm'));
    expect(find.text('The image upload failed.'), findsOneWidget);
    // The photo stays selected for a retry, and the trip is not completed.
    expect(find.text('Proof photo (PNG)'), findsOneWidget);
    expect(index, 4);
    await shot(tester, '12-upload-failure');
    await tap(tester, find.widgetWithText(DdButton, 'Retry upload'));
    await shot(tester, '13-complete-confirmation');
    await tap(tester, find.widgetWithText(FilledButton, 'Confirm'));
    expect(uploads, 2);
    expect(proof, isTrue);
    expect(index, 5);
    expect(writes, 6);
    // Back on Trip details, which shows the completed trip without actions.
    expect(find.byType(ProofOfService), findsNothing);
    expect(find.text('Complete Trip'), findsNothing);
    expect(find.text('Open directions'), findsNothing);
    await shot(tester, '14-completed-trip');
  });

  testWidgets('reassignment removes the old trip from actionable detail',
      (tester) async {
    var allowed = true;
    final api = repo((_) async =>
        allowed ? json(trip(0)) : json({'detail': 'Trip not found'}, 404));
    await mount(tester, TripDetail(api, tripId, driver: true));
    allowed = false;
    await tester.fling(
        find.byType(Scrollable).first, const Offset(0, 400), 1000);
    await tester.pumpAndSettle();
    expect(find.text('This trip is no longer available to your account.'),
        findsOneWidget);
    expect(find.text('Start Trip'), findsNothing);
  });

  testWidgets(
      'permission failure leaves proof and completion unchanged on a narrow screen',
      (tester) async {
    final api = repo((request) async {
      expect(request.method, 'GET');
      return json(trip(4));
    });
    await mount(
        tester,
        TripDetail(api, tripId,
            driver: true, imagePicker: UnavailableImagePicker()));
    tester.view.physicalSize = const Size(320, 650);
    await tester.pumpAndSettle();
    await tap(tester, find.widgetWithText(DdButton, 'Add proof of service'));
    await tap(tester, find.text('Take a photo'));
    expect(find.textContaining('Check camera or photo permissions'),
        findsOneWidget);
    final submit =
        find.widgetWithText(DdButton, 'Upload proof and complete trip');
    expect(tester.widget<DdButton>(submit).onPressed, isNull);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'profile opens protected document and replaces licence using multipart',
      (tester) async {
    var updated = false;
    final account = {
      'account': {
        'id': tripId,
        'fullName': 'Synthetic Driver',
        'phone': '0123456789',
        'email': 'driver@example.test',
        'role': 'DRIVER',
        'status': 'ACTIVE'
      },
      'driver': {
        'licenceNumber': 'TEST-LICENCE',
        'licenceExpiryDate': '2030-02-01'
      },
    };
    final api = repo((request) async {
      if (request.url.path == '/api/accounts/$tripId/documents/LICENCE') {
        return http.Response.bytes(sampleImage, 200);
      }
      expect(request.url.path, '/api/accounts/me');
      if (request.method == 'PATCH') {
        final body = latin1.decode(request.bodyBytes);
        expect(body, contains('name="account"'));
        expect(body, contains('name="licenceImage"'));
        expect(body, contains('"licenceExpiryDate":"2030-02-01"'));
        updated = true;
      }
      return json(account);
    });
    final session = SessionController(api)..profile = account;
    await mount(tester, Scaffold(body: DriverProfile(session)));
    expect(find.text('Synthetic Driver'), findsOneWidget);
    await shot(tester, '17-driver-profile');
    await tap(tester, find.text('View licence document'));
    expect(find.byType(Image), findsOneWidget);
    await shot(tester, '19-licence-preview');
    await tester.pumpWidget(const SizedBox.shrink());
    await mount(
        tester, DriverAccountEdit(session, imagePicker: FixtureImagePicker()));
    await shot(tester, '18-update-account');
    await tap(tester, find.text('Select replacement licence image'));
    await tap(tester, find.text('Save changes'));
    expect(updated, isTrue);
  });

  testWidgets('driver inbox opens owned trips and rejects other route types',
      (tester) async {
    var read = false;
    final api = repo((request) async {
      if (request.url.path.endsWith('/read')) {
        read = true;
        return json({});
      }
      if (request.url.path.endsWith('unread-count')) {
        return json({'unreadCount': read ? 0 : 1});
      }
      if (request.url.path == path) {
        return json({'detail': 'Trip not found'}, 404);
      }
      return json({
        'items': [
          {
            'id': tripId,
            'title': 'Trip reassigned',
            'type': 'DRIVER_REMOVED',
            'message': 'Assignment updated.',
            'targetRoute': '/trips/$tripId',
            'read': read
          }
        ],
        'total': 1
      });
    });
    await mount(tester, Notifications(api, customer: false, onRead: () {}));
    await shot(tester, '20-driver-notifications');
    await tap(tester, find.text('Trip reassigned'));
    expect(read, isTrue);
    expect(find.text('This trip is no longer available to your account.'),
        findsOneWidget);
    expect(
        notificationDestination('/bookings/$tripId', api,
            customer: false, corporate: false),
        isNull);
    expect(
        notificationDestination('/invoices/$tripId', api,
            customer: false, corporate: false),
        isNull);
  });
}
