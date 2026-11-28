<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound, X } from 'lucide-vue-next'
import companionsImage from '../../assets/auth/kubo-companions.png'
import {
  createKuboLocalSession,
  KUBO_AGREEMENT_VERSION,
  KUBO_LOCAL_CREDENTIALS,
  saveKuboLocalSession,
  validateKuboLocalCredentials,
  type KuboLocalSession
} from '../../core/kubo-demo-auth'

const { t } = useI18n()

const emit = defineEmits<{
  authenticated: [session: KuboLocalSession]
}>()

type AgreementKind = 'terms' | 'privacy'
type AuthError = 'credentials' | 'agreement' | 'storage'

const username = ref(KUBO_LOCAL_CREDENTIALS.username)
const password = ref(KUBO_LOCAL_CREDENTIALS.password)
const agreementAccepted = ref(false)
const agreedAt = ref<string | null>(null)
const passwordVisible = ref(false)
const submitting = ref(false)
const error = ref<AuthError | null>(null)
const activeAgreement = ref<AgreementKind | null>(null)
const agreementCloseRef = ref<HTMLButtonElement | null>(null)
const previousFocus = ref<HTMLElement | null>(null)

const errorMessage = computed(() => ({
  credentials: t('auth.errors.credentials'),
  agreement: t('auth.errors.agreement'),
  storage: t('auth.errors.storage')
}))

function openAgreement(kind: AgreementKind) {
  previousFocus.value = document.activeElement instanceof HTMLElement ? document.activeElement : null
  activeAgreement.value = kind
  document.body.style.overflow = 'hidden'
  void nextTick(() => agreementCloseRef.value?.focus())
}

function closeAgreement() {
  if (!activeAgreement.value) return
  activeAgreement.value = null
  document.body.style.overflow = ''
  previousFocus.value?.focus()
}

function handleKeydown(event: KeyboardEvent) {
  if (!activeAgreement.value) return
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault()
    closeAgreement()
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    agreementCloseRef.value?.focus()
  }
}

function handleAgreementChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  agreementAccepted.value = checked
  agreedAt.value = checked ? new Date().toISOString() : null
  error.value = null
}

function handleSubmit() {
  if (submitting.value) return
  error.value = null

  if (!agreementAccepted.value || !agreedAt.value) {
    error.value = 'agreement'
    return
  }
  if (!validateKuboLocalCredentials(username.value, password.value)) {
    error.value = 'credentials'
    return
  }

  submitting.value = true
  const session = createKuboLocalSession(agreedAt.value)
  if (!saveKuboLocalSession(session)) {
    error.value = 'storage'
    submitting.value = false
    return
  }

  emit('authenticated', session)
  submitting.value = false
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <section
    data-testid="kubo-auth-gate"
    :aria-label="t('auth.loginTitle')"
    class="fixed inset-0 z-[70] overflow-y-auto bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100"
  >
    <div class="grid min-h-dvh w-full grid-cols-1 lg:grid-cols-2">
      <div class="relative flex min-h-[42dvh] items-start overflow-hidden bg-[#eaf5ff] px-6 py-10 sm:min-h-[48dvh] lg:min-h-dvh lg:px-14 lg:py-14 dark:bg-[#111c2a]">
        <img
          :src="companionsImage"
          :alt="t('auth.illustrationAlt')"
          class="absolute inset-0 h-full w-full object-cover"
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#eaf5ff]/90 via-[#eaf5ff]/35 to-transparent lg:from-[#eaf5ff]/85 lg:via-[#eaf5ff]/20 dark:from-[#111c2a]/90 dark:via-[#111c2a]/30" />
        <div class="relative z-10 mx-auto w-full max-w-xl text-center">
          <div class="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/65 px-3.5 py-1.5 text-xs font-bold tracking-[0.16em] text-[#0288da] shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/8 dark:text-[#52bcff]">
            <ShieldCheck class="h-4 w-4" />
            <span>Kubo</span>
          </div>
          <h1 class="mt-5 text-3xl font-bold tracking-tight text-balance text-zinc-950 sm:text-4xl dark:text-white">
            {{ t('auth.heroTitle') }}
          </h1>
          <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-pretty text-zinc-600 sm:text-base dark:text-zinc-300">
            {{ t('auth.heroDescription') }}
          </p>
        </div>
      </div>

      <div class="flex min-h-dvh items-center justify-center bg-[#f5f5f2] px-5 py-10 sm:px-10 lg:px-16 dark:bg-[#111214]">
        <div class="w-full max-w-md">
          <div class="kubo-glass rounded-[32px] border border-white/75 p-6 shadow-[0_24px_70px_rgba(24,24,27,0.10)] sm:p-8 dark:border-white/10 dark:shadow-[0_28px_80px_rgba(0,0,0,0.42)]">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {{ t('auth.loginTitle') }}
                </h2>
                <p class="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {{ t('auth.loginDescription') }}
                </p>
              </div>
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15">
                <ShieldCheck class="h-5 w-5" />
              </span>
            </div>

            <form class="mt-7 space-y-5" novalidate @submit.prevent="handleSubmit">
              <div class="space-y-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                <label for="kubo-auth-username">{{ t('auth.username') }}</label>
                <div class="relative">
                  <UserRound class="pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="kubo-auth-username"
                    v-model="username"
                    type="text"
                    autocomplete="username"
                    autocapitalize="none"
                    spellcheck="false"
                    data-testid="kubo-auth-username"
                    class="h-12 w-full rounded-2xl border border-zinc-900/8 bg-white/85 pr-4 pl-11 text-sm font-medium text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-[#02A3FE]/60 focus:ring-4 focus:ring-[#02A3FE]/12 dark:border-white/10 dark:bg-[#22242a] dark:text-zinc-100"
                    @input="error = null"
                  />
                </div>
              </div>

              <div class="space-y-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                <label for="kubo-auth-password">{{ t('auth.password') }}</label>
                <div class="relative">
                  <LockKeyhole class="pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="kubo-auth-password"
                    v-model="password"
                    :type="passwordVisible ? 'text' : 'password'"
                    :autocomplete="passwordVisible ? 'off' : 'current-password'"
                    data-testid="kubo-auth-password"
                    class="h-12 w-full rounded-2xl border border-zinc-900/8 bg-white/85 pr-12 pl-11 text-sm font-medium text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-[#02A3FE]/60 focus:ring-4 focus:ring-[#02A3FE]/12 dark:border-white/10 dark:bg-[#22242a] dark:text-zinc-100"
                    @input="error = null"
                  />
                  <button
                    type="button"
                    :aria-label="passwordVisible ? t('auth.hidePassword') : t('auth.showPassword')"
                    :aria-pressed="passwordVisible"
                    class="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-900/5 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A3FE] dark:hover:bg-white/10 dark:hover:text-zinc-100"
                    @click="passwordVisible = !passwordVisible"
                  >
                    <Eye v-if="passwordVisible" class="h-4.5 w-4.5" />
                    <EyeOff v-else class="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              <div class="flex items-start gap-3 pt-1">
                <input
                  id="kubo-auth-agreement"
                  :checked="agreementAccepted"
                  type="checkbox"
                  data-testid="kubo-auth-agreement"
                  class="peer sr-only"
                  @change="handleAgreementChange"
                />
                <label
                  for="kubo-auth-agreement"
                  data-testid="kubo-auth-agreement-box"
                  class="mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-300 bg-white text-transparent shadow-xs transition peer-checked:border-[#02A3FE] peer-checked:bg-[#02A3FE] peer-checked:text-white peer-focus-visible:ring-4 peer-focus-visible:ring-[#02A3FE]/20 dark:border-white/20 dark:bg-[#22242a]"
                  aria-hidden="true"
                >
                  <Check class="h-3.5 w-3.5" stroke-width="3" />
                </label>
                <p class="text-xs leading-relaxed text-zinc-500 select-none dark:text-zinc-400">
                  <label for="kubo-auth-agreement" class="cursor-pointer">{{ t('auth.agreementPrefix') }}</label>
                  <button
                    type="button"
                    data-testid="kubo-open-terms"
                    class="font-semibold text-[#0288da] underline decoration-[#02A3FE]/30 underline-offset-2 transition hover:text-[#02A3FE] hover:decoration-[#02A3FE] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A3FE] dark:text-[#52bcff]"
                    @click="openAgreement('terms')"
                  >
                    {{ t('auth.termsTitle') }}
                  </button>
                  {{ t('auth.agreementJoiner') }}
                  <button
                    type="button"
                    data-testid="kubo-open-privacy"
                    class="font-semibold text-[#0288da] underline decoration-[#02A3FE]/30 underline-offset-2 transition hover:text-[#02A3FE] hover:decoration-[#02A3FE] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A3FE] dark:text-[#52bcff]"
                    @click="openAgreement('privacy')"
                  >
                    {{ t('auth.privacyTitle') }}
                  </button>
                </p>
              </div>

              <p v-if="error" role="alert" data-testid="kubo-auth-error" class="rounded-2xl bg-red-500/8 px-4 py-3 text-xs leading-relaxed font-medium text-red-600 dark:bg-red-500/12 dark:text-red-300">
                {{ errorMessage[error] }}
              </p>

              <button
                type="submit"
                data-testid="kubo-auth-submit"
                :disabled="submitting"
                :aria-busy="submitting"
                class="group flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#02A3FE] text-sm font-bold text-white shadow-[0_10px_24px_rgba(2,163,254,0.24)] transition hover:-translate-y-0.5 hover:bg-[#0094eb] hover:shadow-[0_14px_30px_rgba(2,163,254,0.30)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#02A3FE]/25 active:translate-y-0 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
              >
                <span>{{ t('auth.login') }}</span>
                <ArrowRight class="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </form>

            <p class="mt-5 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {{ t('auth.prefilledNotice') }}
            </p>
          </div>
          <p class="mt-5 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
            {{ t('auth.localSessionNotice') }}
          </p>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-160 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="activeAgreement"
          class="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-950/30 p-0 backdrop-blur-sm sm:items-center sm:p-6 dark:bg-black/60"
          @click.self="closeAgreement"
        >
          <section
            role="dialog"
            aria-modal="true"
            :aria-labelledby="activeAgreement === 'terms' ? 'kubo-terms-title' : 'kubo-privacy-title'"
            data-testid="kubo-agreement-dialog"
            class="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[30px] border border-white/70 bg-[#fafaf8] text-zinc-900 shadow-[0_28px_90px_rgba(24,24,27,0.28)] sm:max-w-xl sm:rounded-[30px] dark:border-white/10 dark:bg-[#1b1c20] dark:text-zinc-100 dark:shadow-[0_32px_100px_rgba(0,0,0,0.65)]"
          >
            <header class="flex items-start justify-between gap-4 border-b border-zinc-900/8 px-6 py-5 dark:border-white/10">
              <div>
                <p class="text-[11px] font-bold tracking-[0.16em] text-[#02A3FE]">Kubo</p>
                <h2
                  :id="activeAgreement === 'terms' ? 'kubo-terms-title' : 'kubo-privacy-title'"
                  class="mt-1 text-xl font-bold tracking-tight text-zinc-950 dark:text-white"
                >
                  {{ activeAgreement === 'terms' ? t('auth.termsTitle') : t('auth.privacyTitle') }}
                </h2>
              </div>
              <button
                ref="agreementCloseRef"
                type="button"
                :aria-label="t('common.close')"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900/5 text-zinc-500 transition hover:bg-zinc-900/10 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A3FE] dark:bg-white/8 dark:text-zinc-300 dark:hover:bg-white/12 dark:hover:text-white"
                @click="closeAgreement"
              >
                <X class="h-5 w-5" />
              </button>
            </header>

            <div class="flex-1 space-y-6 overflow-y-auto px-6 py-6 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              <template v-if="activeAgreement === 'terms'">
                <p>{{ t('auth.terms.intro') }}</p>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.terms.localTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.terms.localBody') }}</p>
                </section>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.terms.useTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.terms.useBody') }}</p>
                </section>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.terms.updatesTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.terms.updatesBody') }}</p>
                </section>
              </template>
              <template v-else>
                <p>{{ t('auth.privacy.intro') }}</p>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.privacy.storedTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.privacy.storedBody') }}</p>
                </section>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.privacy.notStoredTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.privacy.notStoredBody') }}</p>
                </section>
                <section>
                  <h3 class="text-sm font-bold text-zinc-900 dark:text-white">{{ t('auth.privacy.controlTitle') }}</h3>
                  <p class="mt-2">{{ t('auth.privacy.controlBody') }}</p>
                </section>
              </template>
            </div>

            <footer class="flex items-center justify-between gap-4 border-t border-zinc-900/8 px-6 py-4 dark:border-white/10">
              <span class="text-[11px] text-zinc-400 dark:text-zinc-500">{{ t('auth.agreementVersion', { version: KUBO_AGREEMENT_VERSION }) }}</span>
              <button
                type="button"
                class="h-10 rounded-full bg-[#02A3FE] px-5 text-xs font-bold text-white transition hover:bg-[#0094eb] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#02A3FE]/25"
                @click="closeAgreement"
              >
                {{ t('auth.understood') }}
              </button>
            </footer>
          </section>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>
