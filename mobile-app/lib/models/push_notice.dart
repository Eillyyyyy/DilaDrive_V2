/// A push message as the app sees it: identifiers for routing a tap, plus the
/// display text. Built only from the minimal FCM data payload.
class PushNotice {
  const PushNotice({
    required this.notificationId,
    required this.accountId,
    required this.type,
    this.targetRoute,
    this.title,
    this.body,
  });

  final String notificationId;
  final String accountId;
  final String type;
  final String? targetRoute;
  final String? title;
  final String? body;

  /// Returns null when the payload lacks the inbox row or recipient account.
  static PushNotice? fromData(Map<String, dynamic> data,
      {String? title, String? body}) {
    final id = data['notificationId'];
    final account = data['accountId'];
    if (id is! String || id.isEmpty || account is! String || account.isEmpty) {
      return null;
    }
    final type = data['type'];
    final route = data['targetRoute'];
    return PushNotice(
      notificationId: id,
      accountId: account,
      type: type is String ? type : '',
      targetRoute: route is String && route.isNotEmpty ? route : null,
      title: title,
      body: body,
    );
  }

  Map<String, String> toData() => {
        'notificationId': notificationId,
        'accountId': accountId,
        'type': type,
        'targetRoute': targetRoute ?? '',
      };
}
