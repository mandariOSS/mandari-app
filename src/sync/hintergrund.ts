/**
 * Abgleich im Hintergrund: Das System entscheidet, wann (Akku, Netz); frühestens stündlich. So sind die
 * Unterlagen am Morgen der Sitzung schon da, auch ohne die App vorher zu öffnen.
 */
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { allesAbgleichen } from './alles';

const NAME = 'mandari-abgleich';

TaskManager.defineTask(NAME, async () => {
  try {
    await allesAbgleichen();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function hintergrundAnmelden(): Promise<void> {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
    if (!(await TaskManager.isTaskRegisteredAsync(NAME))) {
      await BackgroundTask.registerTaskAsync(NAME, { minimumInterval: 60 });
    }
  } catch {
    // nicht verfügbar (z. B. Simulator ohne Hintergrundmodus)
  }
}
