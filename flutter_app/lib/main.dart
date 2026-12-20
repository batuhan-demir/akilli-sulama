import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'config.dart';
import 'state/session.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final prefs = await SharedPreferences.getInstance();
  final session = Session(
    api: ApiClient(baseUrl: apiBase),
    prefs: prefs,
  );

  session.start();
  runApp(SulamaApp(session: session));
}
