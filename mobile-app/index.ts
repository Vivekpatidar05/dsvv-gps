/**
 * The app's entry point.
 *
 * Android can start the app in the background for one reason only — to hand
 * group mode's screen-off task a new location — and that task must already be
 * defined when it does, before any screen is drawn. Defining it here, ahead of
 * Expo Router, is the one place that is guaranteed. On a build without
 * expo-task-manager the call does nothing.
 */
import { defineGroupTask } from './src/lib/group-background'
import 'expo-router/entry'

defineGroupTask()
