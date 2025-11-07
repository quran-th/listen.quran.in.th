<template>
    <div class="mb-4">
        <div class="relative">
            <input
                v-model="localSearchQuery"
                type="text"
                placeholder="ค้นหาซูเราะฮ์..."
                class="w-full px-4 py-3 pr-24 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[rgb(191,179,147)] dark:focus:ring-[rgb(245,162,116)] focus:border-transparent transition-all"
                @input="handleInput"
                @keydown.enter="handleSubmit"
            />

            <!-- Right side icons container -->
            <div
                class="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-2"
            >
                <!-- Clear button (X icon) -->
                <button
                    v-if="localSearchQuery"
                    type="button"
                    class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                    @click="handleClear"
                >
                    <UIcon name="i-heroicons-x-mark" class="w-5 h-5" />
                </button>

                <!-- Search icon button -->
                <button
                    type="button"
                    class="w-8 h-8 flex items-center justify-center rounded-full bg-[rgb(191,179,147)] dark:bg-[rgb(245,162,116)] text-white dark:text-slate-800 hover:bg-[rgb(171,159,127)] dark:hover:bg-[rgb(225,142,96)] transition-colors"
                    @click="handleSubmit"
                >
                    <UIcon
                        name="i-heroicons-magnifying-glass"
                        class="w-5 h-5"
                    />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
/**
 * SurahSearchInput Component
 *
 * Search input component for filtering surahs by Thai name.
 * Features real-time filtering as user types, with search icon button and clear button.
 *
 * @component
 */
const { searchQuery } = useSurahs();

// Local reactive state for input value
const localSearchQuery = ref(searchQuery.value);

// Handle input changes (real-time filtering)
const handleInput = () => {
    searchQuery.value = localSearchQuery.value;
};

// Handle search submit (when clicking search icon or pressing Enter)
const handleSubmit = () => {
    searchQuery.value = localSearchQuery.value;
    // Focus can be maintained or removed based on UX preference
};

// Handle clear button
const handleClear = () => {
    localSearchQuery.value = "";
    searchQuery.value = "";
};

// Sync local state with global state when it changes externally
watch(searchQuery, (newValue) => {
    if (localSearchQuery.value !== newValue) {
        localSearchQuery.value = newValue;
    }
});
</script>
