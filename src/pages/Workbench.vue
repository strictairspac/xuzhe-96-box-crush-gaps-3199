<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { RUN_CAPACITY } from '../core/retention'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const run = computed(() => app.state.runs[0])
const retention = computed(() => app.state.retention)
const kept = computed(() => retention.value?.kept ?? [])
const dropped = computed(() => retention.value?.dropped ?? [])
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  workspace.sync()
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <div class="result-stack">
        <section v-if="retention && dropped.length" class="panel" data-testid="retention">
          <h2>工作台保留结果</h2>
          <p>工作台最多保留 {{ retention.capacity ?? RUN_CAPACITY }} 份演算，当前 {{ app.state.runs.length }} 份。已签发的交接凭证不会被移出；超出上限时只从尚未签发的底稿里移出最早的一份。</p>
          <ul class="retention-list">
            <li v-for="item in kept" :key="'kept-' + item.id" data-testid="kept-run">
              <StatusPill tone="good">留下</StatusPill>
              <span>{{ item.scenario }}</span><small>{{ rowTime(item.at) }}</small>
            </li>
            <li v-for="item in dropped" :key="'dropped-' + item.id" data-testid="dropped-run">
              <StatusPill tone="warn">移出</StatusPill>
              <span>{{ item.scenario }}</span><small>{{ rowTime(item.at) }} · 已不在工作台底稿中</small>
            </li>
          </ul>
          <p class="feedback" role="alert">被移出的底稿已无法再翻查，需要对照时请先确认留下的是哪一份。</p>
        </section>
        <ResultPanel v-if="run" :result="run.result" />
        <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
      </div>
    </div>
  </main>
</template>
