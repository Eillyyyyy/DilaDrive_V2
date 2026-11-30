import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../models/api_models.dart';
import '../repositories/transport_repository.dart';

class SessionController extends ChangeNotifier {
  SessionController(this.repository, {FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage() {
    repository.api.onExpired = () {
      unawaited(expire());
    };
  }
  final TransportRepository repository;
  final FlutterSecureStorage _storage;
  static const _key = 'diladrive.accessToken';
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
        await expire();
        return;
      }
      profile = account;
      session = restored;
    } catch (_) {
      await expire();
    } finally {
      restoring = false;
      notifyListeners();
    }
  }

  Future<void> login(String email, String password) async {
    final result = await repository.login(email.trim(), password);
    if (!result.supported) {
      throw const ApiFailure(403, 'Use the Admin Web portal for this account.');
    }
    repository.api.token = result.token;
    try {
      final loaded = await repository.me();
      await _storage.write(key: _key, value: result.token);
      profile = loaded;
      session = result;
      notice = null;
      notifyListeners();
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
    try {
      await _storage.delete(key: _key);
    } catch (_) {}
  }

  Future<void> logout() async {
    String? message;
    try {
      await repository.logout();
    } catch (_) {
      message =
          'Signed out on this device. Server sign-out could not be confirmed.';
    } finally {
      await expire(message);
    }
  }
}
