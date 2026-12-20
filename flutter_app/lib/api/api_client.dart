import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'models.dart';

class ApiException implements Exception {
  const ApiException(this.status, this.code, this.message);

  const ApiException.network()
    : status = 0,
      code = 'network',
      message =
          'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.';

  final int status;
  final String code;
  final String message;

  bool get isNetwork => status == 0;

  bool get isUnauthorized => status == 401;

  @override
  String toString() => 'ApiException($status, $code, $message)';
}

class ApiClient {
  ApiClient({
    required String baseUrl,
    http.Client? client,
    this.timeout = const Duration(seconds: 8),
  }) : _base = baseUrl.replaceAll(RegExp(r'/+$'), ''),
       _client = client ?? http.Client();

  static const assistantTimeout = Duration(seconds: 45);

  final String _base;
  final http.Client _client;
  final Duration timeout;

  String? token;

  Future<bool> health() async {
    final json = await _send('GET', '/health');

    return json['ok'] == true;
  }

  Future<Meta> meta() async {
    return Meta.fromJson(await _send('GET', '/api/meta'));
  }

  Future<CodeRequest> requestCode(String phone) async {
    final json = await _send('POST', '/api/auth/code', body: {'phone': phone});

    return CodeRequest.fromJson(json);
  }

  Future<AuthResult> verifyCode(String phone, String code) async {
    final json = await _send(
      'POST',
      '/api/auth/verify',
      body: {'phone': phone, 'code': code},
    );

    return AuthResult.fromJson(json);
  }

  Future<User> me() async {
    return User.fromJson(await _send('GET', '/api/me'));
  }

  Future<User> saveProfile(String name, Farm farm) async {
    final json = await _send(
      'PUT',
      '/api/me',
      body: {'name': name, 'farm': farm.toJson()},
    );
    final refreshed = json['token'];

    // Sunucu güncel profili taşıyan yeni bir anahtar döndürür; sonraki istekler onu kullanır.
    if (refreshed is String && refreshed.isNotEmpty) {
      token = refreshed;
    }

    return User.fromJson(json);
  }

  Future<Plan> plan({String? date}) async {
    final path = date == null
        ? '/api/plan'
        : '/api/plan?date=${Uri.encodeQueryComponent(date)}';

    return Plan.fromJson(await _send('GET', path));
  }

  Future<Season> season() async {
    return Season.fromJson(await _send('GET', '/api/season'));
  }

  Future<AssistantStarters> assistantStarters() async {
    final json = await _send('GET', '/api/assistant/starters');

    return AssistantStarters.fromJson(json);
  }

  Future<AssistantReply> askAssistant({
    required String message,
    required List<Map<String, String>> history,
    String? date,
  }) async {
    final json = await _send(
      'POST',
      '/api/assistant',
      body: {'message': message, 'history': history, 'date': ?date},
      limit: assistantTimeout,
    );

    return AssistantReply.fromJson(json);
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Duration? limit,
  }) async {
    final request = http.Request(method, Uri.parse('$_base$path'));
    request.headers['Accept'] = 'application/json';

    if (token != null) {
      request.headers['Authorization'] = 'Bearer $token';
    }

    if (body != null) {
      request.headers['Content-Type'] = 'application/json; charset=utf-8';
      request.bodyBytes = utf8.encode(jsonEncode(body));
    }

    final http.Response response;

    try {
      final streamed = await _client.send(request).timeout(limit ?? timeout);
      response = await http.Response.fromStream(
        streamed,
      ).timeout(limit ?? timeout);
    } catch (_) {
      throw const ApiException.network();
    }

    final decoded = _decode(response.bodyBytes);

    if (response.statusCode >= 400) {
      final error = decoded['error'];
      final code = error is Map && error['code'] is String
          ? error['code'] as String
          : 'http_${response.statusCode}';
      final message = error is Map && error['message'] is String
          ? error['message'] as String
          : 'Beklenmeyen bir hata oluştu (${response.statusCode}).';

      throw ApiException(response.statusCode, code, message);
    }

    return decoded;
  }

  Map<String, dynamic> _decode(List<int> bytes) {
    try {
      final value = jsonDecode(utf8.decode(bytes));

      return value is Map ? value.cast<String, dynamic>() : <String, dynamic>{};
    } catch (_) {
      return <String, dynamic>{};
    }
  }
}
