const defaultApiBaseUrl = 'http://localhost/api'

function getApiBaseUrl() {
  return (import.meta.env.VITE_CAREER_DOCS_API_BASE_URL || defaultApiBaseUrl).replace(/\/$/, '')
}

function getTenantHeader() {
  return import.meta.env.VITE_CAREER_DOCS_TENANT || 'portfolio'
}

function getEndpoint(path) {
  return `${getApiBaseUrl()}/career-docs/${path}`
}

async function parseErrorResponse(response) {
  const contentType = response.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    const body = await response.json()
    return body.message || 'Request failed.'
  }

  return await response.text()
}

export async function renderPreview(payload) {
  const response = await fetch(getEndpoint('render-preview'), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Tenant': getTenantHeader(),
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }

  return await response.json()
}

export async function downloadPdf(payload) {
  const response = await fetch(getEndpoint('generate-pdf'), {
    method: 'POST',
    headers: {
      Accept: 'application/pdf, application/json',
      'Content-Type': 'application/json',
      'X-Tenant': getTenantHeader(),
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }

  return await response.blob()
}
