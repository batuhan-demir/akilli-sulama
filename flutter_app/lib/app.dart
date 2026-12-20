import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'screens/code_screen.dart';
import 'screens/home_screen.dart';
import 'screens/phone_screen.dart';
import 'screens/questions_screen.dart';
import 'screens/welcome_screen.dart';
import 'state/session.dart';
import 'theme.dart';
import 'widgets/error_retry.dart';

class SulamaApp extends StatelessWidget {
  const SulamaApp({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        return MaterialApp(
          title: 'Sulama',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(Palette.light, Brightness.light),
          darkTheme: buildTheme(Palette.dark, Brightness.dark),
          themeMode: session.themeMode,
          home: RootView(session: session),
        );
      },
    );
  }
}

class RootView extends StatelessWidget {
  const RootView({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final icons = dark ? Brightness.light : Brightness.dark;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: icons,
        systemNavigationBarColor: palette.paper,
        systemNavigationBarIconBrightness: icons,
      ),
      child: _screen(),
    );
  }

  Widget _screen() {
    switch (session.stage) {
      case Stage.loading:
        return const Scaffold(
          body: SafeArea(child: LinearProgressIndicator(minHeight: 2)),
        );
      case Stage.loadError:
        return Scaffold(
          body: SafeArea(
            child: Center(
              child: ErrorRetry(
                message: session.startError ?? '',
                onRetry: session.start,
              ),
            ),
          ),
        );
      case Stage.welcome:
        return WelcomeScreen(session: session);
      case Stage.phone:
        return PhoneScreen(session: session);
      case Stage.code:
        return CodeScreen(session: session);
      case Stage.questions:
        return QuestionsScreen(session: session);
      case Stage.home:
        return HomeScreen(session: session);
    }
  }
}
