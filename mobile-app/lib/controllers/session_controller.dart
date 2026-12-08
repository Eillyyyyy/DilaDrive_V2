import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../models/api_models.dart';
import '../repositories/transport_repository.dart';
import 'push_controller.dart';

class SessionController extends ChangeNotifier {
  SessionController(this.repository,
      {FlutterSecureStorage? storage, PushController? push})
      : _storage = storage ?? const FlutterSecureStorage(),
        _push = push {
    repository.api.onExpired = () {
      unawaited(expire());
    };
  }
  final TransportRepository repository;
  final FlutterSecureStorage _storage;
  final PushController? _push;
  static const _key = 'diladrive.accessToken';
  Future<void>? _clearingStorage;
  MobileSession? session;
  Json profile = {};
  bool restoring = true;
  String? notice;

  Future<void> restore() async {
    try {
      final token = await _storage.read(key: _key);
      if (token == null) return;
      repository.api.token = token;
      final account = await repository.me();
      final restored =
          MobileSession(token, text(object(account['account'])['role']));
      if (!restored.supported) {
        await logout();
        notice = 'Use the Admin Web portal for this account.';
        return;
      }
      profile = account;
      session = restored;
      _registerPush(account);
    } catch (_) {
      await expire();
    } finally {
      restoring = false;
      notifyListeners();
    }
  }

  Future<void> login(String email, String password) async {
    await _clearingStorage;
    final result = await repository.login(email.trim(), password);
    repository.api.token = result.token;
    try {
      final loaded = await repository.me();
      final authorized =
          MobileSession(result.token, text(object(loaded['account'])['role']));
      if (!authorized.supported) {
        await logout();
        throw const ApiFailure(
            403, 'Use the Admin Web portal for this account.');
      }
      await _storage.write(key: _key, value: result.token);
      profile = loaded;
      session = authorized;
      notice = null;
      notifyListeners();
      _registerPush(loaded);
    } catch (_) {
      repository.api.token = null;
      rethrow;
    }
  }

  Future<void> refresh() async {
    final current = session;
    if (current == null) return;
    final latest = await repository.me();
    if (identical(session, current)) {
      if (object(latest['account'])['role'] != current.role) {
        await logout();
        return;
      }
      profile = latest;
      notifyListeners();
    }
  }

  Future<void> expire(
      [String? reason = 'Your session has expired. Sign in again.']) async {
    repository.api.token = null;
    session = null;
    profile = {};
    notice = reason;
    notifyListeners();
    unawaited(_push?.signedOut());
    final clearing = _clearingStorage ??= _deleteStoredToken();
    await clearing;
    if (identical(_clearingStorage, clearing)) _clearingStorage = null;
  }

  void _registerPush(Json account) {
    final id = text(object(account['account'])['id'], '');
    if (id.isNotEmpty) unawaited(_push?.signedIn(id));
  }

  Future<void> _deleteStoredToken() async {
    try {
      await _storage.delete(key: _key);
    } catch (_) {
      // In-memory access is already cleared.
    }
  }

  Future<void> logout() async {
    String? message;
    try {
      await repository.logout(deviceToken: _push?.deviceToken);
    } catch (_) {
      message =
          'Signed out on this device. Server sign-out could not be confirmed.';
    } finally {
      await expire(message);
    }
  }
}
