import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../theme.dart';
import 'app_button.dart';

Future<T?> showAppSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: builder,
  );
}

class SheetHead extends StatelessWidget {
  const SheetHead({super.key, required this.title, this.avatar});

  final String title;
  final String? avatar;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        if (avatar != null) ...[
          Image.asset(avatar!, width: 40),
          const SizedBox(width: 10),
        ],
        Expanded(child: Text(title, style: serif(24))),
        SquareIconButton(
          icon: PhosphorIconsRegular.x,
          label: 'Kapat',
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}

class SheetBody extends StatelessWidget {
  const SheetBody({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.86),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          gutter,
          20,
          gutter,
          28 + media.padding.bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: children,
        ),
      ),
    );
  }
}

void showToast(BuildContext context, String text) {
  final palette = context.palette;

  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 2),
        content: Row(
          children: [
            Icon(
              PhosphorIconsRegular.checkCircle,
              size: 22,
              color: palette.paper,
            ),
            const SizedBox(width: 8),
            Expanded(child: Text(text)),
          ],
        ),
      ),
    );
}
