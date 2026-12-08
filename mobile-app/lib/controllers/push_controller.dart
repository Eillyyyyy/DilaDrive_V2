import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/push_notice.dart';
import '../repositories/transport_repository.dart';
import '../services/push_messaging.dart';

/// Device registration and notification taps for the signed-in account.
///
/// The session controller reports sign-in and sign-out. Taps are buffered
/// until a session exists, and are dropped when they belong to a different
/// account than the one signed in, so a shared device never opens another
/// account's records.
class PushController extends ChangeNotifier {
  PushController(this._push, this._repository);

  final PushMessaging _push;
  final TransportRepository _repository;
  final _subscriptions = <StreamSubscription<Object?>>[];
  final _handled = <String>{};
  String? _accountId;
  String? _token;
  PushNotice? _pending;
  bool _started = false;

  /// True after the user declined notification permission in this session.
  bool permissionDenied = false;

  /// Increments whenever a message arrives in the foreground, so the inbox and
  /// unread badge can refresh.
  int inboxVersion = 0;

  bool get supported => _push.supported;

  /// The registered token, sent with logout so the server revokes it.
  String? get deviceToken => _token;

  Future<void> start() async {
    if (_started || !_push.supported) return;
    _started = true;
    try {
      await _push.start();
      _subscriptions
        ..add(_push.tokenRefresh.listen(_refreshed))
        ..add(_push.foreground.listen((_) {
          inboxVersion++;
          notifyListeners();
        }))
        ..add(_push.opened.listen(_queue));
      final launch = await _push.launchNotice();
      if (launch != null) _queue(launch);
    } catch (error) {
      debugPrint('Push messaging unavailable: $error');
    }
  }

  /// After a successful login or session restore with a Customer or Driver role.
  Future<void> signedIn(String accountId) async {
    _accountId = accountId;
    permissionDenied = false;
    _dropForeignTap();
    notifyListeners();
    if (!_push.supported) return;
    try {
      final allowed = await _push.requestPermission();
      if (_accountId != accountId) return;
      if (!allowed) {
        permissionDenied = true;
        notifyListeners();
        return;
      }
      final token = await _push.token();
      if (token == null || _accountId != accountId) return;
      await _repository.registerDevice(token);
      if (_accountId == accountId) _token = token;
    } catch (error) {
      // The persisted inbox still works without push.
      debugPrint('Push registration skipped: $error');
    }
  }

  /// After logout or session expiry. Deletes the device token locally; the
  /// server revokes it on logout, or on its next failed delivery after expiry.
  Future<void> signedOut() async {
    final hadAccount = _accountId != null;
    _accountId = null;
    _token = null;
    _pending = null;
    permissionDenied = false;
    if (hadAccount) notifyListeners();
    if (!_push.supported || !hadAccount) return;
    try {
      await _push.deleteToken();
    } catch (error) {
      debugPrint('Push token deletion failed: $error');
    }
  }

  /// Returns the pending tap for the signed-in account, at most once.
  PushNotice? takeTap() {
    final notice = _pending;
    final account = _accountId;
    if (notice == null || account == null) return null;
    _pending = null;
    if (notice.accountId != account) return null;
    if (!_handled.add(notice.notificationId)) return null;
    return notice;
  }

  bool get hasPendingTap => _pending != null && _accountId != null;

  Future<void> _refreshed(String token) async {
    final account = _accountId;
    if (account == null || token == _token) return;
    final previous = _token;
    try {
      await _repository.registerDevice(token, previousToken: previous);
      if (_accountId == account) _token = token;
    } catch (error) {
      debugPrint('Push token refresh not registered: $error');
    }
  }

  void _queue(PushNotice notice) {
    if (_handled.contains(notice.notificationId)) return;
    _pending = notice;
    _dropForeignTap();
    notifyListeners();
  }

  void _dropForeignTap() {
    final account = _accountId;
    if (_pending != null && account != null && _pending!.accountId != account) {
      _pending = null;
    }
  }

  @override
  void dispose() {
    for (final subscription in _subscriptions) {
      unawaited(subscription.cancel());
    }
    super.dispose();
  }
}
