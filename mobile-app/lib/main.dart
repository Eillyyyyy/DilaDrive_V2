import 'dart:async';
import 'package:flutter/material.dart';
import 'controllers/push_controller.dart';
import 'controllers/session_controller.dart';
import 'repositories/transport_repository.dart';
import 'services/api_client.dart';
import 'services/firebase_bootstrap.dart';
import 'services/firebase_push_messaging.dart';
import 'services/push_messaging.dart';
import 'theme/app_theme.dart';
import 'views/shared/mobile_shell.dart';
import 'views/shared/sign_in.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await FirebaseBootstrap.initialize();
  final repository = TransportRepository(ApiClient());
  // Firebase runs on Android only. Web and failed starts use the inbox alone.
  final push = PushController(
      FirebaseBootstrap.isReady
          ? FirebasePushMessaging()
          : const DisabledPushMessaging(),
      repository);
  await push.start();
  final session = SessionController(repository, push: push);
  runApp(DilaDriveApp(session, push: push));
  unawaited(session.restore());
}

class DilaDriveApp extends StatelessWidget {
  const DilaDriveApp(this.session, {this.push, super.key});
  final SessionController session;
  final PushController? push;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: session,
        builder: (context, _) => MaterialApp(
          key: ValueKey(session.session),
          debugShowCheckedModeBanner: false,
          title: 'DilaDrive',
          theme: appTheme(),
          home: session.restoring
              ? const Scaffold(body: Center(child: CircularProgressIndicator()))
              : session.session == null
                  ? SignIn(session)
                  : MobileShell(session, push: push),
        ),
      );
}
