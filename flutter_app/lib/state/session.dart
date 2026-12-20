import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/models.dart';

enum Stage { loading, loadError, welcome, phone, code, questions, home }

class Session extends ChangeNotifier {
  Session({required this.api, required SharedPreferences prefs})
    : _prefs = prefs {
    themeMode = _readThemeMode(prefs.getString(_themeKey));
  }

  static const _tokenKey = 'token';
  static const _themeKey = 'theme_mode';

  final ApiClient api;
  final SharedPreferences _prefs;

  Stage stage = Stage.loading;
  ThemeMode themeMode = ThemeMode.system;
  Meta? meta;
  User? user;
  String? startError;
  String pendingPhone = '';
  String pendingPhoneLabel = '';

  // Çiftlik bilgisi her değiştiğinde artar; plan ve sezon buna bakıp yenilenir.
  int farmRevision = 0;

  Future<void> start() async {
    _go(Stage.loading);

    try {
      meta = await api.meta();

      final token = _prefs.getString(_tokenKey);

      if (token == null) {
        _go(Stage.welcome);

        return;
      }

      api.token = token;
      user = await api.me();
      _go(user!.onboarded ? Stage.home : Stage.questions);
    } on ApiException catch (error) {
      if (error.isUnauthorized) {
        await _clearToken();
        _go(Stage.welcome);

        return;
      }

      startError = error.message;
      _go(Stage.loadError);
    }
  }

  void showWelcome() => _go(Stage.welcome);

  void showPhone() => _go(Stage.phone);

  void showQuestions() => _go(Stage.questions);

  void showHome() => _go(Stage.home);

  Future<void> requestCode(String phone) async {
    final result = await api.requestCode(phone);

    pendingPhone = result.phone;
    pendingPhoneLabel = result.phoneLabel.isEmpty
        ? result.phone
        : result.phoneLabel;
    _go(Stage.code);
  }

  Future<void> verifyCode(String code) async {
    final result = await api.verifyCode(pendingPhone, code);

    api.token = result.token;
    await _prefs.setString(_tokenKey, result.token);
    user = result.user;
    _go(result.user.onboarded ? Stage.home : Stage.questions);
  }

  Future<void> saveProfile(String name, Farm farm) async {
    user = await api.saveProfile(name, farm);

    final token = api.token;

    if (token != null) {
      await _prefs.setString(_tokenKey, token);
    }
    farmRevision++;
    _go(Stage.home);
  }

  Future<void> logout() async {
    await _clearToken();
    user = null;
    _go(Stage.welcome);
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeMode = mode;
    notifyListeners();
    await _prefs.setString(_themeKey, mode.name);
  }

  Future<void> _clearToken() async {
    api.token = null;
    await _prefs.remove(_tokenKey);
  }

  void _go(Stage next) {
    stage = next;
    notifyListeners();
  }

  static ThemeMode _readThemeMode(String? name) {
    return ThemeMode.values.firstWhere(
      (mode) => mode.name == name,
      orElse: () => ThemeMode.system,
    );
  }
}
