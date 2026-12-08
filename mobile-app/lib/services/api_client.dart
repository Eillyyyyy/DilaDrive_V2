import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import '../config/environment.dart';
import '../models/api_models.dart';

class ApiClient {
  ApiClient({http.Client? client, String? base})
      : _client = client ?? http.Client(),
        _base = Uri.tryParse(base ?? Environment.apiBase ?? '');
  final http.Client _client;
  final Uri? _base;
  String? token;
  void Function()? onExpired;

  Uri uri(String path, [Map<String, String>? query]) {
    final base = _base;
    if (base == null ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.hasQuery ||
        base.hasFragment ||
        !(base.scheme == 'https' || (kDebugMode && base.scheme == 'http'))) {
      throw const ApiFailure(0,
          'Configure a valid API_BASE_URL. HTTPS is required outside debug builds.');
    }
    return base.replace(
        path: '${base.path.replaceFirst(RegExp(r'/$'), '')}$path',
        queryParameters: query);
  }

  Map<String, String> get headers => {
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<http.Response> _check(Future<http.Response> pending,
      {required String? authorization}) async {
    final http.Response response;
    try {
      response = await pending.timeout(const Duration(seconds: 25));
    } on TimeoutException {
      throw const ApiFailure(0, 'The server did not respond in time.');
    } on http.ClientException {
      throw const ApiFailure(0, 'Could not connect to DilaDrive.');
    }
    if (response.statusCode >= 200 && response.statusCode < 300) {
      return response;
    }
    if (response.statusCode == 401 &&
        authorization != null &&
        authorization == headers['Authorization']) {
      onExpired?.call();
    }
    String? detail;
    try {
      detail = object(jsonDecode(response.body))['detail'] as String?;
    } catch (_) {}
    throw ApiFailure(
        response.statusCode,
        detail ??
            (response.statusCode == 401
                ? 'Sign-in failed or your session expired.'
                : 'Request failed (${response.statusCode}).'));
  }

  Future<Object?> request(String method, String path,
      {Json? body,
      Map<String, String>? query,
      bool authenticated = true}) async {
    final req = http.Request(method, uri(path, query));
    if (authenticated) req.headers.addAll(headers);
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    final response = await _check(
        _client.send(req).then(http.Response.fromStream),
        authorization: req.headers['Authorization']);
    return response.bodyBytes.isEmpty
        ? null
        : jsonDecode(utf8.decode(response.bodyBytes));
  }

  Future<Uint8List> bytes(String path,
      {bool download = false, String? contentType}) async {
    final requestHeaders = headers;
    final response = await _check(
        _client.get(uri(path, download ? {'download': 'true'} : null),
            headers: requestHeaders),
        authorization: requestHeaders['Authorization']);
    if (contentType != null &&
        response.headers['content-type']
                ?.split(';')
                .first
                .trim()
                .toLowerCase() !=
            contentType) {
      throw const ApiFailure(0, 'The server did not send a PDF.');
    }
    return response.bodyBytes;
  }

  Future<Json> image(String method, String path, String part, Uint8List bytes,
      {required String extension,
      String? jsonPart,
      Json? metadata,
      void Function(double)? progress}) async {
    final request = _ProgressRequest(method, uri(path), progress);
    request.headers.addAll(headers);
    request.files.add(http.MultipartFile.fromBytes(part, bytes,
        filename: 'image.$extension',
        contentType: MediaType('image', extension == 'png' ? 'png' : 'jpeg')));
    if (jsonPart != null) {
      request.files.add(http.MultipartFile.fromString(
          jsonPart, jsonEncode(metadata),
          contentType: MediaType('application', 'json')));
    }
    final response = await _check(
        _client.send(request).then(http.Response.fromStream),
        authorization: request.headers['Authorization']);
    return object(jsonDecode(utf8.decode(response.bodyBytes)));
  }
}

class _ProgressRequest extends http.MultipartRequest {
  _ProgressRequest(super.method, super.url, this.progress);
  final void Function(double)? progress;
  @override
  http.ByteStream finalize() {
    final stream = super.finalize();
    final total = contentLength;
    var sent = 0;
    return http.ByteStream(stream.map((chunk) {
      sent += chunk.length;
      progress?.call(sent / total);
      return chunk;
    }));
  }
}
