<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const signedId = (runId: string) => app.state.handoffs.some(handoff => handoff.runId === runId)
const latestSigned = computed(() => app.state.handoffs.find(handoff => app.state.runs.some(row => row.id === handoff.runId)))
const run = computed(() =>
  app.state.runs.find(row => row.id === selected.value) ??
  app.state.runs.find(row => row.id === latestSigned.value?.runId) ??
  app.state.runs[0],
)
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const signedCount = computed(() => app.state.handoffs.length)
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function submit() {
  workspace.sync()
  error.value = workspace.sign(run.value.id, note.value)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2>
          <p v-if="signedCount"><StatusPill tone="good">已签发 {{ signedCount }} 份凭证</StatusPill> 已签发的凭证不会被工作台上限移出，可随时按原样导出。</p>
          <div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入 · {{ signedId(row.id) ? '已签发' : '未签发' }}</small>
          </button>
          </div>
        </section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note" data-testid="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="submit">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
