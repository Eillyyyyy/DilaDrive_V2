import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/repositories/transport_repository.dart';
import 'package:diladrive_v2/services/api_client.dart';
import 'package:diladrive_v2/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Screenshot harness for the redesign. It renders the real views at the
/// handoff size (390 × 844, 2x) with Figtree loaded and fixture API replies.
/// Images are written only when DILADRIVE_UI_CAPTURE is set to an output folder.
final captureDir = Platform.environment['DILADRIVE_UI_CAPTURE'];
final _boundary = GlobalKey();

Future<void> loadFonts() async {
  final figtree = FontLoader(appFont);
  for (final weight in ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) {
    figtree.addFont(rootBundle.load('assets/fonts/Figtree-$weight.ttf'));
  }
  await figtree.load();
}

http.Response json(Object value, [int status = 200]) =>
    http.Response(jsonEncode(value), status,
        headers: {'content-type': 'application/json'});

typedef Route = Future<http.Response> Function(http.Request request);

/// A fixture API: exact paths first, then prefixes; anything else is 404.
class FixtureApi {
  FixtureApi(this.routes, {this.offline = false});
  final Map<String, Object Function(http.Request)> routes;
  bool offline;
  final requests = <http.Request>[];

  Future<http.Response> handle(http.Request request) async {
    requests.add(request);
    if (offline) throw http.ClientException('fixture offline');
    final key =
        '${request.method} ${request.url.path.replaceFirst('/api', '')}';
    final path = request.url.path.replaceFirst('/api', '');
    final handler = routes[key] ?? routes[path];
    if (handler == null) return json({'detail': 'Not found: $key'}, 404);
    final value = await Future<Object>.value(handler(request));
    return value is http.Response ? value : json(value);
  }

  TransportRepository repository({String? token = 'fixture-token'}) =>
      TransportRepository(
          ApiClient(base: 'http://fixture.test/api', client: MockClient(handle))
            ..token = token);

  SessionController session({Map<String, dynamic>? profile}) {
    FlutterSecureStorage.setMockInitialValues({});
    final controller = SessionController(repository(token: null))
      ..restoring = false;
    if (profile != null) controller.profile = profile;
    return controller;
  }
}

Future<void> mount(WidgetTester tester, Widget child,
    {Size size = const Size(390, 844)}) async {
  tester.view.physicalSize = size * 2;
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(RepaintBoundary(
      key: _boundary,
      child: MaterialApp(
          debugShowCheckedModeBanner: false, theme: appTheme(), home: child)));
  await tester.pumpAndSettle();
}

Future<void> shot(WidgetTester tester, String name) async {
  final dir = captureDir;
  if (dir == null) return;
  await tester.runAsync(() async {
    final boundary =
        _boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await boundary.toImage(pixelRatio: 2);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    await Directory(dir).create(recursive: true);
    await File('$dir/$name.png').writeAsBytes(bytes!.buffer.asUint8List());
    image.dispose();
  });
}

/// Mounts [child] as a pushed route, so its header shows the back button.
Future<void> mountPushed(WidgetTester tester, Widget child,
    {Size size = const Size(390, 844)}) async {
  await mount(
      tester,
      Builder(
          builder: (context) => Scaffold(
                body: Center(
                  child: TextButton(
                      onPressed: () => Navigator.push(context,
                          MaterialPageRoute<void>(builder: (_) => child)),
                      child: const Text('open')),
                ),
              )),
      size: size);
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}
