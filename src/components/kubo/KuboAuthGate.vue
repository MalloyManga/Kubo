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

const props = defineProps<{ leaving?: boolean }>()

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
    :class="[ 'fixed inset-0 z-[70] overflow-hidden bg-kubo-bg text-zinc-900 transition-[opacity,transform] duration-320 ease-[cubic-bezier(0.4,0,1,1)] dark:text-zinc-100', props.leaving ? 'pointer-events-none opacity-0 scale-[0.98]' : 'opacity-100 scale-100' ]"
  >
    <img
      :src="companionsImage"
      :alt="t('auth.illustrationAlt')"
      class="absolute inset-0 h-full w-full object-cover lg:hidden"
    />
    <div class="absolute inset-0 bg-zinc-950/10 lg:hidden dark:bg-black/25"></div>

    <div class="relative flex min-h-dvh w-full items-center justify-center p-4 sm:p-6 lg:grid lg:grid-cols-2 lg:p-0">
      <div class="relative hidden min-h-dvh overflow-hidden bg-[#eaf5ff] lg:block dark:bg-[#111c2a]">
        <img
          :src="companionsImage"
          :alt="t('auth.illustrationAlt')"
          class="absolute inset-0 h-full w-full object-cover"
        />
      </div>

      <div class="flex w-full items-center justify-center lg:min-h-dvh lg:bg-white lg:px-10 lg:py-10 xl:px-16 dark:lg:bg-kubo-bg">
        <div class="w-full max-w-md">
          <div class="kubo-glass max-h-[calc(100dvh-32px)] w-full overflow-y-auto rounded-[28px] border border-white/75 p-5 shadow-[0_24px_70px_rgba(24,24,27,0.16)] sm:rounded-[32px] sm:p-8 dark:border-white/10 dark:shadow-[0_28px_80px_rgba(0,0,0,0.48)]">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {{ t('auth.loginTitle') }}
                </h2>
                <p class="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {{ t('auth.loginDescription') }}
                </p>
              </div>
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kubo-accent/10 text-kubo-accent-ink dark:bg-kubo-accent/15">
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
                    class="h-12 w-full rounded-2xl border border-zinc-900/8 bg-white/85 pr-4 pl-11 text-sm font-medium text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-kubo-accent/60 focus:ring-4 focus:ring-kubo-accent/12 dark:border-white/10 dark:bg-kubo-inset dark:text-zinc-100"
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
                    class="h-12 w-full rounded-2xl border border-zinc-900/8 bg-white/85 pr-12 pl-11 text-sm font-medium text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-kubo-accent/60 focus:ring-4 focus:ring-kubo-accent/12 dark:border-white/10 dark:bg-kubo-inset dark:text-zinc-100"
                    @input="error = null"
                  />
                  <button
                    type="button"
                    :aria-label="passwordVisible ? t('auth.hidePassword') : t('auth.showPassword')"
                    :aria-pressed="passwordVisible"
                    class="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-900/5 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kubo-accent dark:hover:bg-white/10 dark:hover:text-zinc-100"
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
                  class="mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-300 bg-white text-transparent shadow-xs transition peer-checked:border-kubo-accent peer-checked:bg-kubo-accent-solid peer-checked:text-white peer-focus-visible:ring-4 peer-focus-visible:ring-kubo-accent/20 dark:border-white/20 dark:bg-kubo-inset"
                  aria-hidden="true"
                >
                  <Check class="h-3.5 w-3.5" stroke-width="3" />
                </label>
                <p class="text-xs leading-relaxed text-zinc-500 select-none dark:text-zinc-400">
                  <label for="kubo-auth-agreement" class="cursor-pointer">{{ t('auth.agreementPrefix') }}</label>
                  <button
                    type="button"
                    data-testid="kubo-open-terms"
                    class="font-semibold text-kubo-accent-ink underline decoration-kubo-accent/30 underline-offset-2 transition hover:text-kubo-accent-ink hover:decoration-kubo-accent focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kubo-accent"
                    @click="openAgreement('terms')"
                  >
                    {{ t('auth.termsTitle') }}
                  </button>
                  {{ t('auth.agreementJoiner') }}
                  <button
                    type="button"
                    data-testid="kubo-open-privacy"
                    class="font-semibold text-kubo-accent-ink underline decoration-kubo-accent/30 underline-offset-2 transition hover:text-kubo-accent-ink hover:decoration-kubo-accent focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kubo-accent"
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
                class="group flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-kubo-accent-solid text-sm font-bold text-white shadow-[0_10px_24px_rgba(2,163,254,0.24)] transition hover:-translate-y-0.5 hover:bg-kubo-accent-hover hover:shadow-[0_14px_30px_rgba(2,163,254,0.30)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-kubo-accent/25 active:translate-y-0 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
              >
                <span>{{ t('auth.login') }}</span>
                <ArrowRight class="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </form>

            <p class="mt-5 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {{ t('auth.prefilledNotice') }}
            </p>
            <p class="mt-2 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {{ t('auth.localSessionNotice') }}
            </p>
          </div>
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
          class="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-950/30 p-0 backdrop-blur-md sm:items-center sm:p-6 dark:bg-black/60"
          @click.self="closeAgreement"
        >
          <section
            role="dialog"
            aria-modal="true"
            :aria-labelledby="activeAgreement === 'terms' ? 'kubo-terms-title' : 'kubo-privacy-title'"
            data-testid="kubo-agreement-dialog"
            class="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[30px] border border-white/70 bg-kubo-surface-raised text-zinc-900 shadow-[0_28px_90px_rgba(24,24,27,0.28)] sm:max-w-xl sm:rounded-[30px] dark:border-white/10 dark:bg-kubo-surface dark:text-zinc-100 dark:shadow-[0_32px_100px_rgba(0,0,0,0.65)]"
          >
            <header class="flex items-start justify-between gap-4 border-b border-zinc-900/8 px-6 py-5 dark:border-white/10">
              <div>
                <p class="text-[11px] font-bold tracking-[0.16em] text-kubo-accent-ink">Kubo</p>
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
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900/5 text-zinc-500 transition hover:bg-zinc-900/10 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kubo-accent dark:bg-white/8 dark:text-zinc-300 dark:hover:bg-white/12 dark:hover:text-white"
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
                class="h-10 rounded-full bg-kubo-accent-solid px-5 text-xs font-bold text-white transition hover:bg-kubo-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-kubo-accent/25"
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
