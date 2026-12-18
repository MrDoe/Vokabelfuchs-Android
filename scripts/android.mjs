#!/usr/bin/env node
/**
 * Run the Android Gradle wrapper from the project root.
 *
 * Usage: node scripts/android.mjs assembleDebug
 * With no task, assembles the debug APK.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ANDROID_DIR = path.join(ROOT, 'android')

if (!fs.existsSync(ANDROID_DIR)) {
  console.error('Der Ordner android/ fehlt. Zuerst "npm run android:sync" ausführen.')
  process.exit(1)
}

// Make a typical local Android SDK installation discoverable even when
// ANDROID_HOME was not exported in the terminal.
if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT) {
  const candidates = [
    path.join(os.homedir(), 'Android', 'Sdk'),
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '',
  ].filter(Boolean)
  const sdk = candidates.find((candidate) => fs.existsSync(candidate))
  if (sdk) process.env.ANDROID_HOME = sdk
}

const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
const tasks = process.argv.slice(2)
if (tasks.length === 0) tasks.push('assembleDebug')

const result = spawnSync(wrapper, tasks, {
  cwd: ANDROID_DIR,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
if (result.error) {
  console.error(`Gradle konnte nicht gestartet werden: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
