import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_button.dart';

class ErrorRetry extends StatelessWidget {
  const ErrorRetry({super.key, required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: gutter, vertical: 32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Bir sorun oldu', style: serif(24)),
          const SizedBox(height: 8),
          Text(message, style: sans(16, color: context.palette.inkSoft)),
          const SizedBox(height: 16),
          AppButton(
            label: 'Yeniden dene',
            kind: AppButtonKind.quiet,
            onPressed: onRetry,
          ),
        ],
      ),
    );
  }
}
