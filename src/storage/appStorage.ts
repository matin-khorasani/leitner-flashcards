import { createInitialState } from '../domain/models'
import type { AppState, ValidationResult } from '../domain/models'
import { parseAppStateJson, validateAppState } from '../domain/validation'

export const STORAGE_KEY = 'leitner.state'
export const RECOVERY_PREFIX = 'leitner.recovery.'

export interface StoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type LoadResult =
  | { status: 'ready'; state: AppState }
  | { status: 'blocked'; state: AppState; error: string; recoverable: boolean }

// Resolving localStorage can itself throw when browser storage is disabled.
export function createAppStorage(getStorage: () => StoragePort = () => window.localStorage) {
  let baseline: string | null = null
  let loaded = false
  let writable = false

  function load(): LoadResult {
    writable = false
    loaded = false
    try {
      baseline = getStorage().getItem(STORAGE_KEY)
      loaded = true
      if (baseline === null) {
        writable = true
        return { status: 'ready', state: createInitialState() }
      }
      const parsed = parseAppStateJson(baseline)
      if (!parsed.ok) {
        return {
          status: 'blocked', state: createInitialState(), recoverable: true,
          error: `اطلاعات ذخیره‌شده قابل خواندن نیست. ${parsed.error} اطلاعات قبلی دست‌نخورده باقی مانده‌اند.`,
        }
      }
      writable = true
      return { status: 'ready', state: parsed.value }
    } catch {
      return {
        status: 'blocked', state: createInitialState(), recoverable: false,
        error: 'دسترسی به اطلاعات ذخیره‌شده ممکن نیست. تنظیمات ذخیره‌سازی مرورگر را بررسی کنید و دوباره تلاش کنید.',
      }
    }
  }

  function save(value: unknown): ValidationResult<AppState> {
    if (!loaded || !writable) return { ok: false, error: 'ابتدا مشکل خواندن اطلاعات را برطرف کنید.' }
    const validated = validateAppState(value)
    if (!validated.ok) return validated
    try {
      const storage = getStorage()
      if (storage.getItem(STORAGE_KEY) !== baseline) {
        return { ok: false, error: 'اطلاعات در جای دیگری تغییر کرده است. ابتدا اطلاعات را دوباره بارگذاری کنید.' }
      }
      const serialized = JSON.stringify(validated.value)
      // Validate the actual serialized payload too (for example, non-JSON extra fields).
      const serializedState = parseAppStateJson(serialized)
      if (!serializedState.ok) return serializedState
      storage.setItem(STORAGE_KEY, serialized)
      baseline = serialized
      return serializedState
    } catch {
      return { ok: false, error: 'تغییرات ذخیره نشدند؛ فضای ذخیره‌سازی یا دسترسی مرورگر را بررسی کنید.' }
    }
  }

  // Only for explicitly confirmed recovery. Never invoked during loading.
  function recover(): ValidationResult<AppState> {
    if (!loaded || writable || baseline === null) {
      return { ok: false, error: 'بازیابی فقط برای اطلاعات ذخیره‌شدهٔ نامعتبر امکان‌پذیر است.' }
    }
    try {
      const storage = getStorage()
      if (storage.getItem(STORAGE_KEY) !== baseline) {
        return { ok: false, error: 'اطلاعات تغییر کرده است؛ پیش از بازیابی دوباره آن را بارگذاری کنید.' }
      }
      const backupKey = RECOVERY_PREFIX + crypto.randomUUID()
      if (storage.getItem(backupKey) !== null) return { ok: false, error: 'نسخهٔ بازیابی قبلاً وجود دارد؛ دوباره تلاش کنید.' }
      storage.setItem(backupKey, baseline)
      const state = createInitialState()
      const serialized = JSON.stringify(state)
      storage.setItem(STORAGE_KEY, serialized)
      baseline = serialized
      writable = true
      return { ok: true, value: state }
    } catch {
      return { ok: false, error: 'بازیابی انجام نشد. اطلاعات اصلی حذف نشده‌اند؛ فضای ذخیره‌سازی و دسترسی مرورگر را بررسی کنید.' }
    }
  }

  return { load, save, recover }
}
