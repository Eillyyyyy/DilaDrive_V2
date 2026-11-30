import 'dart:async';
import 'package:flutter/material.dart';
import 'controllers/session_controller.dart';
import 'repositories/transport_repository.dart';
import 'services/api_client.dart';
import 'theme/app_theme.dart';
import 'views/shared/mobile_shell.dart';
import 'views/shared/sign_in.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final session = SessionController(TransportRepository(ApiClient()));
  runApp(DilaDriveApp(session));
  unawaited(session.restore());
}

class DilaDriveApp extends StatelessWidget {
  const DilaDriveApp(this.session, {super.key});
  final SessionController session;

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
                  : MobileShell(session),
        ),
      );
}
