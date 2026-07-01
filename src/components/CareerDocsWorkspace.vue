<template>
  <section class="workspace">
    <div class="editor-pane">
      <div class="control-grid">
        <q-select
          v-model="metadataDocumentType"
          :options="documentTypes"
          label="Document type"
          dense
          emit-value
          map-options
          outlined
        />

        <q-input v-model="metadataTargetRole" label="Target role" dense outlined />
        <q-input v-model="metadataTargetCompany" label="Target company" dense outlined />
        <q-input v-model="metadataGenerated" label="Generated" dense outlined />
        <q-input
          v-model="metadataSourceNote"
          label="Source note"
          dense
          outlined
          class="source-note-control"
        />
      </div>

      <q-input
        v-model="markdown"
        type="textarea"
        label="Markdown"
        class="markdown-editor"
        input-class="markdown-editor__input"
        outlined
      />
    </div>

    <div class="preview-pane">
      <div class="preview-toolbar">
        <div>
          <div class="toolbar-title">Preview</div>
          <div class="toolbar-status">{{ previewStatus }}</div>
        </div>

        <div class="toolbar-actions">
          <q-btn
            color="primary"
            icon="refresh"
            aria-label="Refresh preview"
            :loading="isPreviewLoading"
            round
            unelevated
            @click="refreshPreview"
          >
            <q-tooltip>Refresh preview</q-tooltip>
          </q-btn>

          <q-btn
            color="secondary"
            icon="download"
            aria-label="Download PDF"
            :disable="!canDownload"
            :loading="isPdfLoading"
            round
            unelevated
            @click="handlePdfDownload"
          >
            <q-tooltip>Download PDF</q-tooltip>
          </q-btn>
        </div>
      </div>

      <div v-if="previewError" class="preview-error">
        {{ previewError }}
      </div>

      <div v-if="previewDocument" ref="previewStage" class="preview-stage">
        <div class="preview-page-shell" :style="previewPageShellStyle">
          <iframe
            :srcdoc="previewDocument"
            title="Career document preview"
            sandbox=""
            class="preview-frame"
            :style="previewFrameStyle"
          />
        </div>
      </div>

      <div v-else class="preview-empty">
        <q-spinner color="primary" size="2rem" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Notify } from 'quasar'
import { downloadPdf, renderPreview } from '@/services/careerDocsApi'

const documentTypes = [
  { label: 'Resume', value: 'resume' },
  { label: 'Cover letter', value: 'cover_letter' },
]

const documentType = ref('resume')
const markdown = ref(`# Chad Kohl

Colorado Springs, CO

## Summary

Frontend-focused full stack developer with experience building Vue, Quasar, Laravel, and API-driven business tools.

## Experience

### Independent Software Developer

- Built Markdown-first workflows for career, portfolio, and operational content.
- Implemented Laravel API surfaces with tenant-aware request handling.
- Created Quasar interfaces for document editing, preview, and export workflows.

## Projects

### CareerDocs

- Markdown-to-preview and Markdown-to-PDF career document generation workflow.
- Backend-rendered preview contract designed to keep browser preview and PDF output aligned.
`)

const previewResponse = ref(null)
const previewError = ref('')
const isPreviewLoading = ref(false)
const isPdfLoading = ref(false)
const previewStage = ref(null)
const previewScale = ref(1)
let previewTimer = null
let previewRequestId = 0
let previewResizeObserver = null

const letterPageSize = {
  width: 816,
  height: 1056,
}

const parsedDocument = computed(() => parseMarkdownDocument(markdown.value))
const renderMarkdown = computed(() => parsedDocument.value.body)
const frontMatter = computed(() => parsedDocument.value.frontMatter)
const resolvedDocumentType = computed(() => {
  const frontMatterType = frontMatter.value.document_type

  if (frontMatterType === 'resume' || frontMatterType === 'cover_letter') {
    return frontMatterType
  }

  return documentType.value
})
const documentMetadata = computed(() => {
  const metadata = {}

  if (frontMatter.value.target_role) {
    metadata.target_role = frontMatter.value.target_role
  }

  if (frontMatter.value.target_company) {
    metadata.target_company = frontMatter.value.target_company
  }

  if (frontMatter.value.generated) {
    metadata.generated = frontMatter.value.generated
  }

  return metadata
})
const documentSource = computed(() => {
  const source = {
    kind: frontMatter.value.source_note ? 'brain_note' : 'direct_entry',
  }

  if (frontMatter.value.source_note) {
    source.path = frontMatter.value.source_note
  }

  return source
})
const metadataDocumentType = computed({
  get() {
    return resolvedDocumentType.value
  },
  set(value) {
    documentType.value = value
    updateFrontMatterField('document_type', value)
  },
})
const metadataTargetRole = computed({
  get() {
    return frontMatter.value.target_role || ''
  },
  set(value) {
    updateFrontMatterField('target_role', value)
  },
})
const metadataTargetCompany = computed({
  get() {
    return frontMatter.value.target_company || ''
  },
  set(value) {
    updateFrontMatterField('target_company', value)
  },
})
const metadataGenerated = computed({
  get() {
    return frontMatter.value.generated || ''
  },
  set(value) {
    updateFrontMatterField('generated', value)
  },
})
const metadataSourceNote = computed({
  get() {
    return frontMatter.value.source_note || ''
  },
  set(value) {
    updateFrontMatterField('source_note', value)
  },
})

const payload = computed(() => ({
  document: {
    type: resolvedDocumentType.value,
    title: documentTitle.value,
    markdown: renderMarkdown.value,
    source: documentSource.value,
    metadata: documentMetadata.value,
  },
  template: {
    id: 'ats-clean-v1',
    version: '1.0.0',
  },
  pdf: {
    paper: 'letter',
    orientation: 'portrait',
    margin: {
      top: '0.5in',
      right: '0.5in',
      bottom: '0.5in',
      left: '0.5in',
    },
    print_background: true,
  },
  output: {
    mode: 'download',
    filename: filename.value,
    store: false,
  },
  preview: {
    render_profile: 'career-docs-markdown-v1',
  },
}))

const documentTitle = computed(() => {
  const firstHeading = renderMarkdown.value.match(/^#\s+(.+)$/m)?.[1]?.trim()
  const documentLabel = resolvedDocumentType.value === 'resume' ? 'Resume' : 'Cover Letter'
  const targetRole = frontMatter.value.target_role

  if (firstHeading && targetRole) {
    return `${firstHeading} - ${targetRole} ${documentLabel}`
  }

  return firstHeading ? `${firstHeading} ${documentLabel}` : `CareerDocs ${documentLabel}`
})

const filename = computed(() => {
  const normalizedTitle = documentTitle.value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  return `${normalizedTitle}.pdf`
})

const previewDocument = computed(() => {
  if (!previewResponse.value?.render) {
    return ''
  }

  const title = previewResponse.value.render.head?.title || documentTitle.value
  const css = previewResponse.value.render.css || ''
  const html = previewResponse.value.render.html || ''

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${css}</style></head><body>${html}</body></html>`
})

const previewPageShellStyle = computed(() => ({
  height: `${letterPageSize.height * previewScale.value}px`,
  width: `${letterPageSize.width * previewScale.value}px`,
}))

const previewFrameStyle = computed(() => ({
  height: `${letterPageSize.height}px`,
  transform: `scale(${previewScale.value})`,
  width: `${letterPageSize.width}px`,
}))

const canDownload = computed(
  () => !isPreviewLoading.value && !isPdfLoading.value && renderMarkdown.value.trim() !== '',
)

const previewStatus = computed(() => {
  if (isPreviewLoading.value) {
    return 'Rendering from backend'
  }

  if (previewError.value) {
    return 'Preview needs attention'
  }

  return previewResponse.value?.diagnostics?.content_hash || 'Ready'
})

watch([documentType, markdown], () => {
  schedulePreview()
})

onMounted(() => {
  refreshPreview()
})

onBeforeUnmount(() => {
  clearTimeout(previewTimer)
  previewResizeObserver?.disconnect()
})

function schedulePreview() {
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => {
    refreshPreview()
  }, 500)
}

function parseMarkdownDocument(rawMarkdown) {
  const normalizedMarkdown = rawMarkdown.replace(/\r\n/g, '\n')
  const lines = normalizedMarkdown.split('\n')
  const startsWithDelimiter = lines[0]?.trim() === '---'
  const frontMatterStartIndex = startsWithDelimiter ? 1 : 0
  const frontMatterEndIndex = lines.findIndex(
    (line, index) => index >= frontMatterStartIndex && line.trim() === '---',
  )

  if (frontMatterEndIndex <= frontMatterStartIndex) {
    return {
      frontMatter: {},
      body: rawMarkdown,
    }
  }

  const possibleFrontMatter = lines.slice(frontMatterStartIndex, frontMatterEndIndex)

  if (!possibleFrontMatter.some((line) => /^[a-zA-Z0-9_-]+:\s*/.test(line))) {
    return {
      frontMatter: {},
      body: rawMarkdown,
    }
  }

  return {
    frontMatter: parseFrontMatter(possibleFrontMatter),
    body: lines
      .slice(frontMatterEndIndex + 1)
      .join('\n')
      .replace(/^\n+/, ''),
  }
}

function parseFrontMatter(lines) {
  return lines.reduce((metadata, line) => {
    const match = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/)

    if (match) {
      metadata[match[1]] = match[2].trim()
    }

    return metadata
  }, {})
}

function updateFrontMatterField(key, value) {
  const nextFrontMatter = {
    ...frontMatter.value,
  }
  const normalizedValue = String(value || '').trim()

  if (normalizedValue) {
    nextFrontMatter[key] = normalizedValue
  } else {
    delete nextFrontMatter[key]
  }

  markdown.value = buildMarkdownDocument(nextFrontMatter, renderMarkdown.value)
}

function buildMarkdownDocument(metadata, body) {
  const preferredOrder = [
    'document_type',
    'target_role',
    'target_company',
    'source_note',
    'generated',
  ]
  const orderedKeys = [
    ...preferredOrder.filter((key) => metadata[key]),
    ...Object.keys(metadata)
      .filter((key) => metadata[key] && !preferredOrder.includes(key))
      .sort(),
  ]

  if (orderedKeys.length === 0) {
    return body.replace(/^\n+/, '')
  }

  const frontMatterLines = orderedKeys.map((key) => `${key}: ${metadata[key]}`)

  return `---\n${frontMatterLines.join('\n')}\n---\n\n${body.replace(/^\n+/, '')}`
}

async function refreshPreview() {
  const requestId = ++previewRequestId

  isPreviewLoading.value = true
  previewError.value = ''

  try {
    const response = await renderPreview(payload.value)

    if (requestId === previewRequestId) {
      previewResponse.value = response
      await nextTick()
      setupPreviewResizeObserver()
      updatePreviewScale()
    }
  } catch (error) {
    if (requestId === previewRequestId) {
      previewError.value = error.message || 'Unable to render preview.'
    }
  } finally {
    if (requestId === previewRequestId) {
      isPreviewLoading.value = false
    }
  }
}

function setupPreviewResizeObserver() {
  if (!previewStage.value || previewResizeObserver) {
    return
  }

  previewResizeObserver = new ResizeObserver(() => {
    updatePreviewScale()
  })
  previewResizeObserver.observe(previewStage.value)
  updatePreviewScale()
}

function updatePreviewScale() {
  if (!previewStage.value) {
    return
  }

  const horizontalPadding = 32
  const availableWidth = previewStage.value.clientWidth - horizontalPadding
  previewScale.value = Math.min(1, Math.max(0.45, availableWidth / letterPageSize.width))
}

async function handlePdfDownload() {
  isPdfLoading.value = true

  try {
    const blob = await downloadPdf(payload.value)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')

    anchor.href = url
    anchor.download = filename.value
    anchor.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    Notify.create({
      type: 'negative',
      message: error.message || 'Unable to generate PDF.',
    })
  } finally {
    isPdfLoading.value = false
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const replacements = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    }

    return replacements[character]
  })
}
</script>
