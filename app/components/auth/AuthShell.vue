<script setup lang="ts">
import classroomImage from '~/assets/images/vitaly-gariev-RDf6Cvns88Q-unsplash.webp'
import primarySchoolImage from '~/assets/images/fiqih-alfarish-gc6MB1U0zgg-unsplash-2.webp'
import examImage from '~/assets/images/fajar-herlambang-studio-TmdrCRVDOnQ-unsplash.webp'

const slides = [
  {
    image: classroomImage,
    title: 'Belajar bersama, tumbuh bersama',
    description: 'Buat pengalaman belajar yang lebih terarah dan menyenangkan.',
  },
  {
    image: primarySchoolImage,
    title: 'Dukung perjalanan belajar siswa',
    description: 'Guru dan siswa terhubung dalam satu ruang belajar digital.',
  },
  {
    image: examImage,
    title: 'Ujian yang lebih sederhana',
    description: 'Kerjakan ujian dengan fokus dan lihat hasilnya dengan cepat.',
  },
]
</script>

<template>
  <div class="auth-shell relative isolate min-h-screen overflow-x-hidden">
    <div class="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
      <header class="flex items-center">
        <NuxtLink
          to="/"
          class="auth-brand inline-flex items-center gap-3 rounded-md px-1 py-1 focus-visible:outline-2 focus-visible:outline-offset-4"
          aria-label="Expecto Patronum"
        >
          <img
            src="/logo.webp"
            alt=""
            width="32"
            height="32"
            class="auth-brand__logo"
          >
          <span class="auth-brand__name font-medium">Expecto Patronum</span>
        </NuxtLink>
      </header>

      <main class="flex flex-1 items-center justify-center py-10 lg:py-14">
        <div class="auth-shell__layout grid w-full max-w-6xl gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(28rem,1.1fr)] lg:gap-16">
          <section class="auth-shell__form order-1 flex min-w-0 items-center px-1 py-10 sm:px-8 lg:px-12 lg:py-16">
            <div class="w-full max-w-md">
              <slot />
            </div>
          </section>

          <section class="auth-shell__visual order-2 min-h-64 overflow-hidden rounded-2xl sm:min-h-80 lg:min-h-[36rem]">
            <UCarousel
              :items="slides"
              :autoplay="{ delay: 5000 }"
              :loop="true"
              :dots="true"
              class="h-64 sm:h-80 lg:h-full"
              :ui="{
                root: 'h-full',
                viewport: 'h-full',
                container: 'h-full',
                item: 'h-64 min-w-0 sm:h-80 lg:h-full',
                controls: 'absolute inset-x-0 bottom-0 z-10 h-12',
                dots: '!bottom-0 bg-black/20 py-2',
              }"
            >
              <template #default="{ item }">
                <div class="relative h-full overflow-hidden">
                  <img
                    :src="item.image"
                    :alt="item.title"
                    class="absolute inset-0 h-full w-full object-cover"
                  >
                  <div class="absolute inset-0 bg-linear-to-t from-black/85 via-black/10 to-transparent" />
                  <div class="absolute inset-x-0 bottom-0 p-4 pb-12 text-white sm:p-10 sm:pb-20">
                    <p class="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-white/70 sm:mb-3 sm:text-xs sm:tracking-[0.2em]">
                      Expecto Patronum
                    </p>
                    <h2 class="max-w-md text-lg leading-6 font-semibold tracking-tight sm:text-3xl sm:leading-normal">
                      {{ item.title }}
                    </h2>
                    <p class="mt-1.5 max-w-md text-xs leading-5 text-white/80 sm:mt-2 sm:text-base sm:leading-6">
                      {{ item.description }}
                    </p>
                  </div>
                </div>
              </template>
            </UCarousel>
          </section>
        </div>
      </main>
    </div>
  </div>
</template>
