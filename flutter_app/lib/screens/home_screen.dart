import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../state/home_controller.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/sheet.dart';
import 'assistant_sheet.dart';
import 'plan_screen.dart';
import 'season_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.session});

  final Session session;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _controller = HomeController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _openAssistant() {
    showAppSheet<void>(
      context,
      builder: (_) =>
          AssistantSheet(session: widget.session, controller: _controller),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return ListenableBuilder(
      listenable: _controller,
      builder: (context, _) {
        return Scaffold(
          body: SafeArea(
            bottom: false,
            child: IndexedStack(
              index: _controller.tab,
              children: [
                PlanScreen(session: widget.session, controller: _controller),
                SeasonScreen(session: widget.session),
              ],
            ),
          ),
          floatingActionButton: Semantics(
            button: true,
            label: 'Shann',
            child: Material(
              color: palette.surface,
              shape: CircleBorder(
                side: BorderSide(color: palette.accent, width: 2),
              ),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: _openAssistant,
                child: SizedBox(
                  width: 56,
                  height: 56,
                  child: Padding(
                    padding: const EdgeInsets.all(7),
                    child: Image.asset('assets/maskot/shann-merhaba.png'),
                  ),
                ),
              ),
            ),
          ),
          bottomNavigationBar: Container(
            decoration: BoxDecoration(
              color: palette.surface,
              border: Border(top: BorderSide(color: palette.line)),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gutter, 6, gutter, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: _Tab(
                        icon: PhosphorIconsRegular.calendarCheck,
                        label: 'Plan',
                        current: _controller.tab == HomeController.planTab,
                        onTap: () =>
                            _controller.openTab(HomeController.planTab),
                      ),
                    ),
                    Expanded(
                      child: _Tab(
                        icon: PhosphorIconsRegular.chartBar,
                        label: 'Sezon',
                        current: _controller.tab == HomeController.seasonTab,
                        onTap: () =>
                            _controller.openTab(HomeController.seasonTab),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({
    required this.icon,
    required this.label,
    required this.current,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool current;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final color = current ? palette.accent : palette.inkSoft;

    return Semantics(
      button: true,
      selected: current,
      child: InkWell(
        borderRadius: BorderRadius.circular(radiusM),
        onTap: onTap,
        child: SizedBox(
          height: 52,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 22, color: color),
              const SizedBox(height: 2),
              Text(
                label,
                style: sans(
                  13,
                  weight: current ? 600 : 500,
                  color: color,
                  height: 1.2,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
